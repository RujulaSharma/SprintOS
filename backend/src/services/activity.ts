import { Server } from 'socket.io';
import { db } from '../lib/db';
export let realtime: Server | undefined;
export const setRealtime = (io: Server) => {
  realtime = io;
};
export async function record(
  organizationId: string,
  userId: string,
  action: string,
  entityId?: string,
) {
  const activity = await db.activityLog.create({
    data: { organizationId, userId, action, entityId },
  });
  realtime?.to(organizationId).emit('workspace:updated', { entityId });
  return activity;
}
