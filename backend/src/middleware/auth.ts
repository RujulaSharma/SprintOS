import { Request, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../lib/db';
import { ApiError, asyncRoute } from '../lib/errors';
export type SessionRequest = Request & {
  session: { userId: string; organizationId: string; role: string };
};
export const secret = () => {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');
  return s;
};
export const authenticate = asyncRoute(async (req: SessionRequest, _res, next) => {
  const token = req.headers.authorization?.replace(/^Bearer /, '');
  if (!token) throw new ApiError(401, 'Please sign in.');
  let claims: any;
  try {
    claims = jwt.verify(token, secret());
  } catch {
    throw new ApiError(401, 'Your session has expired.');
  }
  if (
    !claims.sid ||
    !(await db.refreshToken.findFirst({
      where: { id: claims.sid, userId: claims.sub, expiresAt: { gt: new Date() } },
    }))
  )
    throw new ApiError(401, 'This session has been signed out.');
  const member = await db.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId: claims.org, userId: claims.sub } },
    include: { role: true, user: { select: { verified: true } } },
  });
  if (!member || !member.user.verified) throw new ApiError(401, 'Session is no longer valid.');
  req.session = {
    userId: member.userId,
    organizationId: member.organizationId,
    role: member.role.name,
  };
  next();
});
export const roles =
  (...allowed: string[]): RequestHandler =>
  (req, _res, next) => {
    if (!allowed.includes((req as SessionRequest).session.role))
      return next(new ApiError(403, 'You do not have permission to do this.'));
    next();
  };
export const managers = roles('ADMIN', 'MANAGER');
