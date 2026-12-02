import { Router } from 'express';
import { z } from 'zod';
import { db } from '../lib/db';
import { asyncRoute } from '../lib/errors';
import { managers, SessionRequest } from '../middleware/auth';
import { ensureMember, ensureProject } from '../services/tasks';
import { record } from '../services/activity';
export const projects = Router();
const schema = z.object({
  name: z.string().trim().min(2).max(100),
  key: z.string().regex(/^[A-Z]{2,8}$/),
  description: z.string().max(5000).default(''),
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
  status: z.enum(['ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED']).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().nullable().optional(),
});
projects.get(
  '/',
  asyncRoute(async (req: SessionRequest, res) => {
    const data = await db.project.findMany({
      where: { organizationId: req.session.organizationId },
      include: {
        tasks: { select: { status: true, dueDate: true } },
        members: { include: { user: { select: { id: true, name: true } } } },
        _count: { select: { tasks: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    res.json({
      data: data.map((p) => ({
        ...p,
        progress: p.tasks.length
          ? Math.round(
              (p.tasks.filter((t) => t.status === 'COMPLETED').length / p.tasks.length) * 100,
            )
          : 0,
      })),
    });
  }),
);
projects.post(
  '/',
  managers,
  asyncRoute(async (req: SessionRequest, res) => {
    const data = schema.parse(req.body);
    const p = await db.project.create({
      data: {
        ...data,
        organizationId: req.session.organizationId,
        members: { create: { userId: req.session.userId, isManager: true } },
      },
    });
    await record(req.session.organizationId, req.session.userId, `created ${p.name}`, p.id);
    res.status(201).json({ data: p });
  }),
);
projects.get(
  '/:id',
  asyncRoute(async (req: SessionRequest, res) => {
    await ensureProject(req.session.organizationId, req.params.id);
    res.json({
      data: await db.project.findUnique({
        where: { id: req.params.id },
        include: {
          milestones: true,
          members: { include: { user: { select: { id: true, name: true } } } },
        },
      }),
    });
  }),
);
projects.patch(
  '/:id',
  managers,
  asyncRoute(async (req: SessionRequest, res) => {
    await ensureProject(req.session.organizationId, req.params.id);
    const data = schema.partial().parse(req.body);
    const p = await db.project.update({ where: { id: req.params.id }, data });
    await record(req.session.organizationId, req.session.userId, `updated ${p.name}`, p.id);
    res.json({ data: p });
  }),
);
projects.delete(
  '/:id',
  managers,
  asyncRoute(async (req: SessionRequest, res) => {
    const p = await ensureProject(req.session.organizationId, req.params.id);
    await db.project.delete({ where: { id: p.id } });
    await record(req.session.organizationId, req.session.userId, `deleted ${p.name}`, p.id);
    res.json({ data: { id: p.id } });
  }),
);
projects.post(
  '/:id/members',
  managers,
  asyncRoute(async (req: SessionRequest, res) => {
    await ensureProject(req.session.organizationId, req.params.id);
    const data = z
      .object({ userId: z.string().uuid(), isManager: z.boolean().default(false) })
      .parse(req.body);
    await ensureMember(req.session.organizationId, data.userId);
    res.json({
      data: await db.projectMember.upsert({
        where: { projectId_userId: { projectId: req.params.id, userId: data.userId } },
        update: { isManager: data.isManager },
        create: { projectId: req.params.id, ...data },
      }),
    });
  }),
);
projects.post(
  '/:id/milestones',
  managers,
  asyncRoute(async (req: SessionRequest, res) => {
    await ensureProject(req.session.organizationId, req.params.id);
    const data = z
      .object({ title: z.string().min(2).max(150), dueDate: z.string().datetime() })
      .parse(req.body);
    res
      .status(201)
      .json({ data: await db.milestone.create({ data: { ...data, projectId: req.params.id } }) });
    await record(
      req.session.organizationId,
      req.session.userId,
      `added milestone ${data.title}`,
      req.params.id,
    );
  }),
);
projects.patch(
  '/:id/milestones/:milestoneId',
  managers,
  asyncRoute(async (req: SessionRequest, res) => {
    await ensureProject(req.session.organizationId, req.params.id);
    const data = z.object({ completed: z.boolean() }).parse(req.body);
    await db.milestone.updateMany({
      where: { id: req.params.milestoneId, projectId: req.params.id },
      data,
    });
    res.json({ data });
    await record(
      req.session.organizationId,
      req.session.userId,
      'updated a milestone',
      req.params.id,
    );
  }),
);
