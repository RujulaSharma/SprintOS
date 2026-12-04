import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { randomBytes, createHash } from 'crypto';
import { db } from '../lib/db';
import { asyncRoute, ApiError } from '../lib/errors';
import { managers, roles, SessionRequest } from '../middleware/auth';
import { ensureMember } from '../services/tasks';
import { record, realtime } from '../services/activity';
import { sendLink } from '../services/mail';
export const workspace = Router();
workspace.get(
  '/overview',
  asyncRoute(async (req: SessionRequest, res) => {
    const organizationId = req.session.organizationId;
    const [projects, tasks, members, activity, milestones] = await Promise.all([
      db.project.findMany({
        where: { organizationId },
        include: { _count: { select: { tasks: true } } },
      }),
      db.task.findMany({
        where: { project: { organizationId } },
        select: {
          id: true,
          title: true,
          status: true,
          priority: true,
          assigneeId: true,
          dueDate: true,
          createdAt: true,
          completedAt: true,
          estimatedHours: true,
          actualHours: true,
          projectId: true,
        },
      }),
      db.organizationMember.findMany({
        where: { organizationId },
        include: { user: { select: { id: true, name: true, email: true } }, role: true },
      }),
      db.activityLog.findMany({
        where: { organizationId },
        take: 12,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { id: true, name: true } } },
      }),
      db.milestone.findMany({
        where: { project: { organizationId } },
        include: { project: { select: { name: true, color: true } } },
        orderBy: { dueDate: 'asc' },
      }),
    ]);
    const completed = tasks.filter((t) => t.status === 'COMPLETED').length;
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, i) => {
      const start = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
      const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
      return {
        month: start.toLocaleString('en', { month: 'short' }),
        created: tasks.filter((t) => t.createdAt >= start && t.createdAt < end).length,
        completed: tasks.filter(
          (t) => t.completedAt && t.completedAt >= start && t.completedAt < end,
        ).length,
      };
    });
    res.json({
      data: {
        stats: {
          projects: projects.length,
          activeProjects: projects.filter((p) => p.status === 'ACTIVE').length,
          tasks: tasks.length,
          completed,
          pending: tasks.length - completed,
          overdue: tasks.filter((t) => t.status !== 'COMPLETED' && t.dueDate && t.dueDate < now)
            .length,
          completionRate: tasks.length ? Math.round((completed / tasks.length) * 100) : 0,
        },
        trend: months,
        statuses: ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'COMPLETED'].map((status) => ({
          name: status,
          value: tasks.filter((t) => t.status === status).length,
        })),
        workload: members.map((m) => ({
          ...m.user,
          role: m.role.name,
          assigned: tasks.filter((t) => t.assigneeId === m.userId).length,
          completed: tasks.filter((t) => t.assigneeId === m.userId && t.status === 'COMPLETED')
            .length,
          hours: tasks
            .filter((t) => t.assigneeId === m.userId && t.status !== 'COMPLETED')
            .reduce((s, t) => s + t.estimatedHours, 0),
          overdue: tasks.filter(
            (t) =>
              t.assigneeId === m.userId && t.status !== 'COMPLETED' && t.dueDate && t.dueDate < now,
          ).length,
        })),
        deadlines: tasks
          .filter((t) => t.status !== 'COMPLETED' && t.dueDate)
          .sort((a, b) => a.dueDate!.getTime() - b.dueDate!.getTime())
          .slice(0, 6),
        activity,
        milestones,
      },
    });
  }),
);
workspace.get(
  '/members',
  asyncRoute(async (req: SessionRequest, res) => {
    const members = await db.organizationMember.findMany({
      where: { organizationId: req.session.organizationId },
      include: {
        user: { select: { id: true, name: true, email: true, verified: true, createdAt: true } },
        role: true,
      },
    });
    res.json({ data: members.map((m) => ({ ...m.user, role: m.role.name })) });
  }),
);
workspace.post(
  '/members/invite',
  managers,
  asyncRoute(async (req: SessionRequest, res) => {
    const data = z
      .object({
        email: z
          .string()
          .email()
          .transform((s) => s.toLowerCase()),
        name: z.string().trim().min(2).max(80),
        role: z.enum(['ADMIN', 'MANAGER', 'EMPLOYEE']).default('EMPLOYEE'),
      })
      .parse(req.body);
    if (req.session.role !== 'ADMIN' && data.role !== 'EMPLOYEE')
      throw new ApiError(403, 'Only admins may assign elevated roles.');
    const token = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    let user = await db.user.findUnique({ where: { email: data.email } });
    if (
      user &&
      (await db.organizationMember.findUnique({
        where: {
          organizationId_userId: { organizationId: req.session.organizationId, userId: user.id },
        },
      }))
    )
      throw new ApiError(409, 'This person is already in your workspace.');
    const role = await db.role.upsert({
      where: { name: data.role },
      update: {},
      create: { name: data.role },
    });
    if (!user)
      user = await db.user.create({
        data: {
          email: data.email,
          name: data.name,
          password: await bcrypt.hash(randomBytes(32).toString('hex'), 12),
          resetHash: tokenHash,
          resetExpires: new Date(Date.now() + 1800000),
        },
      });
    else if (!user.verified)
      user = await db.user.update({
        where: { id: user.id },
        data: { resetHash: tokenHash, resetExpires: new Date(Date.now() + 1800000) },
      });
    await db.organizationMember.create({
      data: { organizationId: req.session.organizationId, userId: user.id, roleId: role.id },
    });
    if (!user.verified) await sendLink(user.email, user.name, token, 'reset');
    await record(req.session.organizationId, req.session.userId, `invited ${data.name}`, user.id);
    res.status(201).json({
      data: {
        message: user.verified
          ? 'Existing account added to workspace.'
          : 'Invitation sent. The link expires in 30 minutes.',
      },
    });
  }),
);
workspace.patch(
  '/members/:id',
  roles('ADMIN'),
  asyncRoute(async (req: SessionRequest, res) => {
    const { role } = z.object({ role: z.enum(['ADMIN', 'MANAGER', 'EMPLOYEE']) }).parse(req.body);
    await ensureMember(req.session.organizationId, req.params.id);
    if (req.params.id === req.session.userId)
      throw new ApiError(400, 'Ask another administrator to change your role.');
    const target = await db.role.upsert({
      where: { name: role },
      update: {},
      create: { name: role },
    });
    await db.organizationMember.update({
      where: {
        organizationId_userId: {
          organizationId: req.session.organizationId,
          userId: req.params.id,
        },
      },
      data: { roleId: target.id },
    });
    await record(
      req.session.organizationId,
      req.session.userId,
      `changed a member role to ${role}`,
      req.params.id,
    );
    res.json({ data: { role } });
  }),
);
workspace.get(
  '/teams',
  asyncRoute(async (req: SessionRequest, res) => {
    res.json({
      data: await db.team.findMany({
        where: { organizationId: req.session.organizationId },
        include: {
          members: { include: { user: { select: { id: true, name: true, email: true } } } },
        },
      }),
    });
  }),
);
workspace.post(
  '/teams',
  roles('ADMIN'),
  asyncRoute(async (req: SessionRequest, res) => {
    const data = z
      .object({
        name: z.string().trim().min(2).max(100),
        department: z.string().trim().min(2).max(100),
        memberIds: z.array(z.string().uuid()).max(100).default([]),
      })
      .parse(req.body);
    for (const id of data.memberIds) await ensureMember(req.session.organizationId, id);
    const team = await db.team.create({
      data: {
        name: data.name,
        department: data.department,
        organizationId: req.session.organizationId,
        members: { create: [...new Set(data.memberIds)].map((userId) => ({ userId })) },
      },
    });
    await record(
      req.session.organizationId,
      req.session.userId,
      `created team ${team.name}`,
      team.id,
    );
    res.status(201).json({ data: team });
  }),
);
workspace.get(
  '/notifications',
  asyncRoute(async (req: SessionRequest, res) => {
    const user = await db.user.findUniqueOrThrow({
      where: { id: req.session.userId },
      select: { preferences: true },
    });
    if ((user.preferences as Record<string, unknown>).taskNotifications === false) {
      res.json({ data: [] });
      return;
    }
    res.json({
      data: await db.notification.findMany({
        where: { organizationId: req.session.organizationId, userId: req.session.userId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    });
  }),
);
workspace.patch(
  '/notifications',
  asyncRoute(async (req: SessionRequest, res) => {
    const { id } = z.object({ id: z.string().uuid().optional() }).parse(req.body);
    await db.notification.updateMany({
      where: {
        organizationId: req.session.organizationId,
        userId: req.session.userId,
        ...(id ? { id } : {}),
      },
      data: { read: true },
    });
    res.json({ data: { read: true } });
  }),
);
workspace.get(
  '/audit',
  roles('ADMIN'),
  asyncRoute(async (req: SessionRequest, res) => {
    const page = z.coerce.number().int().min(1).default(1).parse(req.query.page);
    const where = { organizationId: req.session.organizationId };
    const [data, total] = await db.$transaction([
      db.activityLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 30,
        skip: (page - 1) * 30,
        include: { user: { select: { id: true, name: true } } },
      }),
      db.activityLog.count({ where }),
    ]);
    res.json({ data, meta: { total, page } });
  }),
);
workspace.patch(
  '/organization',
  roles('ADMIN'),
  asyncRoute(async (req: SessionRequest, res) => {
    const { name } = z.object({ name: z.string().trim().min(2).max(100) }).parse(req.body);
    res.json({
      data: await db.organization.update({
        where: { id: req.session.organizationId },
        data: { name },
      }),
    });
    await record(req.session.organizationId, req.session.userId, 'updated workspace settings');
  }),
);
workspace.patch(
  '/profile',
  asyncRoute(async (req: SessionRequest, res) => {
    const data = z
      .object({
        name: z.string().trim().min(2).max(80).optional(),
        preferences: z
          .object({
            theme: z.enum(['light', 'dark']).optional(),
            emailNotifications: z.boolean().optional(),
            taskNotifications: z.boolean().optional(),
          })
          .optional(),
      })
      .parse(req.body);
    res.json({
      data: await db.user.update({
        where: { id: req.session.userId },
        data,
        select: { id: true, name: true, email: true, preferences: true },
      }),
    });
  }),
);
workspace.post(
  '/password',
  asyncRoute(async (req: SessionRequest, res) => {
    const data = z
      .object({ currentPassword: z.string(), password: z.string().min(10).max(128) })
      .parse(req.body);
    const user = await db.user.findUniqueOrThrow({ where: { id: req.session.userId } });
    if (!(await bcrypt.compare(data.currentPassword, user.password)))
      throw new ApiError(400, 'Current password is incorrect.');
    await db.$transaction([
      db.user.update({
        where: { id: user.id },
        data: { password: await bcrypt.hash(data.password, 12) },
      }),
      db.refreshToken.deleteMany({ where: { userId: user.id } }),
    ]);
    realtime?.in('user:' + user.id).disconnectSockets(true);
    res.json({ data: { message: 'Password changed. Sign in again with your new password.' } });
  }),
);
workspace.get(
  '/search',
  asyncRoute(async (req: SessionRequest, res) => {
    const q = z.string().min(1).max(100).parse(req.query.q);
    const organizationId = req.session.organizationId;
    const [projects, tasks, users] = await Promise.all([
      db.project.findMany({
        where: { organizationId, name: { contains: q, mode: 'insensitive' } },
        take: 8,
        select: { id: true, name: true, key: true },
      }),
      db.task.findMany({
        where: { project: { organizationId }, title: { contains: q, mode: 'insensitive' } },
        take: 12,
        select: { id: true, title: true, number: true },
      }),
      db.user.findMany({
        where: {
          memberships: { some: { organizationId } },
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 8,
        select: { id: true, name: true, email: true },
      }),
    ]);
    res.json({ data: { projects, tasks, users } });
  }),
);
workspace.get(
  '/reports/csv',
  asyncRoute(async (req: SessionRequest, res) => {
    const tasks = await db.task.findMany({
      where: { project: { organizationId: req.session.organizationId } },
      include: { project: true, assignee: { select: { name: true } } },
    });
    const cell = (s: unknown) => {
      let v = String(s ?? '');
      if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
      return '"' + v.replaceAll('"', '""') + '"';
    };
    res
      .type('text/csv')
      .attachment('sprintos-report.csv')
      .send(
        [
          [
            'Task',
            'Project',
            'Status',
            'Priority',
            'Assignee',
            'Due date',
            'Estimated hours',
            'Actual hours',
          ],
          ...tasks.map((t) => [
            t.title,
            t.project.name,
            t.status,
            t.priority,
            t.assignee?.name,
            t.dueDate?.toISOString(),
            t.estimatedHours,
            t.actualHours,
          ]),
        ]
          .map((row) => row.map(cell).join(','))
          .join('\r\n'),
      );
  }),
);
