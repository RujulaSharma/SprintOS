import { Router } from 'express';
import { z } from 'zod';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'crypto';
import { db } from '../lib/db';
import { asyncRoute, ApiError } from '../lib/errors';
import { managers, SessionRequest } from '../middleware/auth';
import { ensureMember, ensureProject, scopedTask, taskInclude } from '../services/tasks';
import { record } from '../services/activity';
export const tasks = Router();
const schema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().max(20000).optional(),
  projectId: z.string().uuid(),
  status: z.enum(['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'COMPLETED']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  assigneeId: z.string().uuid().nullable().optional(),
  dueDate: z.string().datetime().nullable().optional(),
  estimatedHours: z.number().min(0).max(10000).optional(),
  actualHours: z.number().min(0).max(10000).optional(),
  position: z.number().finite().optional(),
});
tasks.get(
  '/',
  asyncRoute(async (req: SessionRequest, res) => {
    const q = z
      .object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(200).default(100),
        search: z.string().max(200).optional(),
        projectId: z.string().uuid().optional(),
        assigneeId: z.string().uuid().optional(),
        status: schema.shape.status,
        priority: schema.shape.priority,
        overdue: z.enum(['true', 'false']).optional(),
        excludeCompleted: z.enum(['true', 'false']).optional(),
        sort: z.enum(['position', 'dueDate', 'createdAt']).default('position'),
      })
      .parse(req.query);
    const where = {
      project: { organizationId: req.session.organizationId },
      ...(q.projectId ? { projectId: q.projectId } : {}),
      ...(q.assigneeId ? { assigneeId: q.assigneeId } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.priority ? { priority: q.priority } : {}),
      ...(q.search ? { title: { contains: q.search, mode: 'insensitive' as const } } : {}),
      ...(q.excludeCompleted === 'true' ? { NOT: { status: 'COMPLETED' as const } } : {}),
      ...(q.overdue === 'true'
        ? { dueDate: { lt: new Date() }, NOT: { status: 'COMPLETED' as const } }
        : {}),
    };
    const [data, total] = await db.$transaction([
      db.task.findMany({
        where,
        include: taskInclude,
        orderBy: [{ [q.sort]: 'asc' }, { id: 'asc' }],
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
      db.task.count({ where }),
    ]);
    res.json({
      data,
      meta: { total, page: q.page, limit: q.limit, pages: Math.ceil(total / q.limit) },
    });
  }),
);
tasks.post(
  '/',
  managers,
  asyncRoute(async (req: SessionRequest, res) => {
    const data = schema.parse(req.body);
    await ensureProject(req.session.organizationId, data.projectId);
    await ensureMember(req.session.organizationId, data.assigneeId);
    const t = await db.task.create({
      data: { ...data, completedAt: data.status === 'COMPLETED' ? new Date() : null },
      include: taskInclude,
    });
    if (t.assigneeId)
      await db.notification.create({
        data: {
          userId: t.assigneeId,
          organizationId: req.session.organizationId,
          title: 'A new task for you',
          message: t.title,
          taskId: t.id,
        },
      });
    await record(req.session.organizationId, req.session.userId, `created ${t.title}`, t.id);
    res.status(201).json({ data: t });
  }),
);
tasks.get(
  '/:id',
  asyncRoute(async (req: SessionRequest, res) => {
    await scopedTask(req, req.params.id);
    const data = await db.task.findUnique({
      where: { id: req.params.id },
      include: {
        ...taskInclude,
        subtasks: true,
        dependencies: {
          include: { dependsOn: { select: { id: true, title: true, status: true } } },
        },
        comments: {
          include: { user: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'asc' },
        },
        attachments: {
          select: { id: true, name: true, size: true, mimeType: true, createdAt: true },
        },
      },
    });
    res.json({ data });
  }),
);
tasks.get(
  '/:id/activity',
  asyncRoute(async (req: SessionRequest, res) => {
    await scopedTask(req, req.params.id);
    res.json({
      data: await db.activityLog.findMany({
        where: { organizationId: req.session.organizationId, entityId: req.params.id },
        include: { user: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    });
  }),
);

tasks.patch(
  '/:id',
  asyncRoute(async (req: SessionRequest, res) => {
    const old = await scopedTask(req, req.params.id, true);
    const data = schema.omit({ projectId: true }).partial().parse(req.body);
    if (
      req.session.role === 'EMPLOYEE' &&
      Object.keys(data).some((k) => !['status', 'actualHours', 'position'].includes(k))
    )
      throw new ApiError(403, 'Only managers may edit task details.');
    await ensureMember(req.session.organizationId, data.assigneeId);
    if (data.status === 'COMPLETED') {
      const blockers = await db.taskDependency.count({
        where: { taskId: old.id, dependsOn: { status: { not: 'COMPLETED' } } },
      });
      if (blockers) throw new ApiError(409, 'Complete the blocking tasks first.');
    }
    const t = await db.task.update({
      where: { id: old.id },
      data: {
        ...data,
        ...(data.status
          ? { completedAt: data.status === 'COMPLETED' ? old.completedAt || new Date() : null }
          : {}),
      },
      include: taskInclude,
    });
    if (data.assigneeId && data.assigneeId !== old.assigneeId)
      await db.notification.create({
        data: {
          userId: data.assigneeId,
          organizationId: req.session.organizationId,
          title: 'Task assigned to you',
          message: t.title,
          taskId: t.id,
        },
      });
    await record(
      req.session.organizationId,
      req.session.userId,
      `${data.status ? 'moved' : 'updated'} ${t.title}${data.status ? ` to ${data.status.toLowerCase().replaceAll('_', ' ')}` : ''}`,
      t.id,
    );
    res.json({ data: t });
  }),
);
tasks.delete(
  '/:id',
  managers,
  asyncRoute(async (req: SessionRequest, res) => {
    const t = await scopedTask(req, req.params.id);
    await db.task.delete({ where: { id: t.id } });
    await record(req.session.organizationId, req.session.userId, `deleted ${t.title}`, t.id);
    res.json({ data: { id: t.id } });
  }),
);
tasks.post(
  '/:id/comments',
  asyncRoute(async (req: SessionRequest, res) => {
    const t = await scopedTask(req, req.params.id);
    const { content } = z.object({ content: z.string().trim().min(1).max(10000) }).parse(req.body);
    const comment = await db.comment.create({
      data: { taskId: t.id, userId: req.session.userId, content },
      include: { user: { select: { id: true, name: true } } },
    });
    const members = await db.organizationMember.findMany({
      where: { organizationId: req.session.organizationId },
      include: { user: true },
    });
    const recipients = members.filter(
      (m) =>
        m.userId !== req.session.userId &&
        (m.userId === t.assigneeId ||
          content.toLowerCase().includes('@' + m.user.name.toLowerCase())),
    );
    if (recipients.length)
      await db.notification.createMany({
        data: recipients.map((m) => ({
          organizationId: req.session.organizationId,
          userId: m.userId,
          title: 'New comment',
          message: content.slice(0, 200),
          taskId: t.id,
        })),
      });
    await record(req.session.organizationId, req.session.userId, `commented on ${t.title}`, t.id);
    res.status(201).json({ data: comment });
  }),
);
tasks.post(
  '/:id/subtasks',
  asyncRoute(async (req: SessionRequest, res) => {
    await scopedTask(req, req.params.id, true);
    const data = z.object({ title: z.string().trim().min(2).max(200) }).parse(req.body);
    res
      .status(201)
      .json({ data: await db.subtask.create({ data: { taskId: req.params.id, ...data } }) });
    await record(
      req.session.organizationId,
      req.session.userId,
      'added a checklist item',
      req.params.id,
    );
  }),
);
tasks.patch(
  '/:id/subtasks/:subtaskId',
  asyncRoute(async (req: SessionRequest, res) => {
    await scopedTask(req, req.params.id, true);
    const data = z.object({ completed: z.boolean() }).parse(req.body);
    await db.subtask.updateMany({
      where: { id: req.params.subtaskId, taskId: req.params.id },
      data,
    });
    res.json({ data });
    await record(
      req.session.organizationId,
      req.session.userId,
      'updated a checklist item',
      req.params.id,
    );
  }),
);
tasks.post(
  '/:id/dependencies',
  managers,
  asyncRoute(async (req: SessionRequest, res) => {
    const t = await scopedTask(req, req.params.id);
    const { dependsOnId } = z.object({ dependsOnId: z.string().uuid() }).parse(req.body);
    await scopedTask(req, dependsOnId);
    // Serialize dependency edits per organization before cycle detection.
    const dep = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${req.session.organizationId}))`;
      const edges = await tx.taskDependency.findMany({
        where: { task: { project: { organizationId: req.session.organizationId } } },
      });
      const seen = new Set<string>();
      const stack = [dependsOnId];
      while (stack.length) {
        const id = stack.pop()!;
        if (id === t.id) throw new ApiError(409, 'This dependency would create a cycle.');
        if (seen.has(id)) continue;
        seen.add(id);
        stack.push(...edges.filter((e) => e.taskId === id).map((e) => e.dependsOnId));
      }
      return tx.taskDependency.create({ data: { taskId: t.id, dependsOnId } });
    });
    res.status(201).json({ data: dep });
    await record(req.session.organizationId, req.session.userId, 'added a task dependency', t.id);
  }),
);
tasks.delete(
  '/:id/dependencies/:dependsOnId',
  managers,
  asyncRoute(async (req: SessionRequest, res) => {
    await scopedTask(req, req.params.id);
    await db.taskDependency.deleteMany({
      where: { taskId: req.params.id, dependsOnId: req.params.dependsOnId },
    });
    res.json({ data: { deleted: true } });
    await record(
      req.session.organizationId,
      req.session.userId,
      'removed a dependency',
      req.params.id,
    );
  }),
);
const uploadRoot = path.resolve('uploads');
fs.mkdirSync(uploadRoot, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: uploadRoot,
    filename: (_req, _file, cb) => cb(null, randomUUID()),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (
      !['image/png', 'image/jpeg', 'application/pdf', 'text/plain', 'text/csv'].includes(
        file.mimetype,
      )
    )
      return cb(new ApiError(400, 'Upload PNG, JPEG, PDF, TXT, or CSV files only.'));
    cb(null, true);
  },
});
tasks.post(
  '/:id/attachments',
  asyncRoute(async (req: SessionRequest, _res, next) => {
    await scopedTask(req, req.params.id);
    next();
  }),
  upload.single('file'),
  asyncRoute(async (req: SessionRequest, res) => {
    if (!req.file) throw new ApiError(400, 'Choose a file to upload.');
    const bytes = fs.readFileSync(req.file.path).subarray(0, 8);
    const mime = req.file.mimetype;
    const valid =
      mime === 'image/png'
        ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        : mime === 'image/jpeg'
          ? bytes[0] === 255 && bytes[1] === 216
          : mime === 'application/pdf'
            ? bytes.subarray(0, 5).toString() === '%PDF-'
            : !fs.readFileSync(req.file.path).includes(0);
    if (!valid) {
      fs.unlinkSync(req.file.path);
      throw new ApiError(400, 'File content does not match its declared type.');
    }
    try {
      const file = await db.attachment.create({
        data: {
          taskId: req.params.id,
          userId: req.session.userId,
          name: path.basename(req.file.originalname),
          path: req.file.filename,
          mimeType: mime,
          size: req.file.size,
        },
      });
      res.status(201).json({ data: { id: file.id, name: file.name } });
      await record(
        req.session.organizationId,
        req.session.userId,
        'attached a file',
        req.params.id,
      );
    } catch (e) {
      fs.unlinkSync(req.file.path);
      throw e;
    }
  }),
);
tasks.get(
  '/:id/attachments/:attachmentId',
  asyncRoute(async (req: SessionRequest, res) => {
    await scopedTask(req, req.params.id);
    const file = await db.attachment.findFirst({
      where: { id: req.params.attachmentId, taskId: req.params.id },
    });
    if (!file) throw new ApiError(404, 'File not found.');
    res.download(path.join(uploadRoot, file.path), file.name);
  }),
);
tasks.post(
  '/:id/labels',
  managers,
  asyncRoute(async (req: SessionRequest, res) => {
    await scopedTask(req, req.params.id);
    const { name } = z.object({ name: z.string().trim().min(1).max(40) }).parse(req.body);
    const label = await db.label.upsert({
      where: { organizationId_name: { organizationId: req.session.organizationId, name } },
      update: {},
      create: { organizationId: req.session.organizationId, name },
    });
    res.json({
      data: await db.taskLabel.upsert({
        where: { taskId_labelId: { taskId: req.params.id, labelId: label.id } },
        update: {},
        create: { taskId: req.params.id, labelId: label.id },
      }),
    });
    await record(req.session.organizationId, req.session.userId, 'added a label', req.params.id);
  }),
);
