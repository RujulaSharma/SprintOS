import { db } from '../lib/db';
import { ApiError } from '../lib/errors';
import { SessionRequest } from '../middleware/auth';
export const taskInclude = {
  assignee: { select: { id: true, name: true, email: true } },
  project: { select: { id: true, name: true, key: true, color: true } },
  labels: { include: { label: true } },
  _count: { select: { comments: true, subtasks: true, attachments: true } },
};
export async function scopedTask(req: SessionRequest, id: string, write = false) {
  const task = await db.task.findFirst({
    where: { id, project: { organizationId: req.session.organizationId } },
  });
  if (!task) throw new ApiError(404, 'Task not found.');
  if (write && req.session.role === 'EMPLOYEE' && task.assigneeId !== req.session.userId)
    throw new ApiError(403, 'You may only update your assigned tasks.');
  return task;
}
export async function ensureMember(organizationId: string, userId?: string | null) {
  if (
    userId &&
    !(await db.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    }))
  )
    throw new ApiError(400, 'Assignee must belong to this organization.');
}
export async function ensureProject(organizationId: string, id: string) {
  const project = await db.project.findFirst({ where: { id, organizationId } });
  if (!project) throw new ApiError(404, 'Project not found.');
  return project;
}
