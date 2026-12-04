import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomBytes, createHash } from 'crypto';
import { z } from 'zod';
import { rateLimit } from 'express-rate-limit';
import { db } from '../lib/db';
import { asyncRoute, ApiError } from '../lib/errors';
import { authenticate, secret, SessionRequest } from '../middleware/auth';
import { sendLink, sendVerificationCode } from '../services/mail';
import {
  createVerification,
  matchesVerification,
  invalidCode,
  verificationLifetime,
  verificationCooldown,
} from '../services/verification';
import { realtime } from '../services/activity';
export const auth = Router();
auth.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  }),
);
const hash = (v: string) => createHash('sha256').update(v).digest('hex');
const credentials = z.object({
  email: z
    .string()
    .email()
    .transform((s) => s.toLowerCase()),
  password: z.string().min(10).max(128),
});
const cookieOptions = {
  httpOnly: true,
  secure: process.env.COOKIE_SECURE
    ? process.env.COOKIE_SECURE === 'true'
    : process.env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  path: '/api/auth',
  maxAge: 7 * 86400000,
};
async function tokens(userId: string, organizationId: string, res: any) {
  const token = randomBytes(48).toString('hex');
  const session = await db.refreshToken.create({
    data: { userId, tokenHash: hash(token), expiresAt: new Date(Date.now() + 7 * 86400000) },
  });
  res.cookie('refresh', token, cookieOptions);
  return jwt.sign({ org: organizationId, sid: session.id }, secret(), {
    subject: userId,
    expiresIn: '15m',
  });
}
auth.post(
  '/register',
  asyncRoute(async (req, res) => {
    const data = credentials
      .extend({
        name: z.string().trim().min(2).max(80),
        organization: z.string().trim().min(2).max(100),
      })
      .parse(req.body);
    if (await db.user.findUnique({ where: { email: data.email } }))
      throw new ApiError(409, 'An account with this email already exists.');
    const { code, ...verification } = createVerification(data.email);
    const password = await bcrypt.hash(data.password, 12);
    const user = await db.$transaction(async (tx) => {
      const role = await tx.role.upsert({
        where: { name: 'ADMIN' },
        update: {},
        create: { name: 'ADMIN' },
      });
      return tx.user.create({
        data: {
          email: data.email,
          name: data.name,
          password,
          ...verification,
          memberships: {
            create: {
              role: { connect: { id: role.id } },
              organization: { create: { name: data.organization } },
            },
          },
        },
      });
    });
    await sendVerificationCode(user.email, user.name, code);
    res.status(201).json({ data: { message: 'Enter the six-digit code sent to your email.' } });
  }),
);
auth.post(
  '/verify',
  asyncRoute(async (req, res) => {
    const { email, code } = z
      .object({
        email: credentials.shape.email,
        code: z.string().regex(/^\d{6}$/, 'Enter the six-digit verification code.'),
      })
      .parse(req.body);
    // Commit failed attempts too. The conditional claim serializes concurrent submissions.
    const userId = await db.$transaction(async (tx) => {
      const user = await tx.user.findUnique({ where: { email } });
      if (!user || user.verified || !user.verificationHash) return null;
      const claimed = await tx.user.updateMany({
        where: {
          id: user.id,
          verified: false,
          verificationHash: user.verificationHash,
          verificationExpires: { gt: new Date() },
          verificationAttempts: { lt: 5 },
        },
        data: { verificationAttempts: { increment: 1 } },
      });
      if (!claimed.count || !matchesVerification(email, code, user.verificationHash)) return null;
      await tx.user.update({
        where: { id: user.id },
        data: {
          verified: true,
          verificationHash: null,
          verificationExpires: null,
          verificationAttempts: 0,
        },
      });
      return user.id;
    });
    if (!userId) throw new ApiError(400, invalidCode);
    const membership = await db.organizationMember.findFirst({ where: { userId } });
    if (!membership) throw new ApiError(403, 'No workspace membership.');
    res.json({
      data: {
        message: 'Email verified.',
        accessToken: await tokens(userId, membership.organizationId, res),
      },
    });
  }),
);
auth.post(
  '/resend-verification',
  asyncRoute(async (req, res) => {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
    if (user && !user.verified) {
      if (
        user.verificationExpires &&
        user.verificationExpires.getTime() >
          Date.now() + verificationLifetime - verificationCooldown
      )
        throw new ApiError(429, 'Please wait 60 seconds before requesting a new code.');
      const { code, ...verification } = createVerification(user.email);
      const updated = await db.user.updateMany({
        where: { id: user.id, verified: false, verificationHash: user.verificationHash },
        data: verification,
      });
      if (!updated.count)
        throw new ApiError(429, 'Please wait 60 seconds before requesting a new code.');
      await sendVerificationCode(user.email, user.name, code);
    }
    res.json({
      data: { message: 'If your account needs verification, a six-digit code has been sent.' },
    });
  }),
);
auth.post(
  '/login',
  asyncRoute(async (req, res) => {
    const { email, password } = credentials.parse(req.body);
    const user = await db.user.findUnique({ where: { email }, include: { memberships: true } });
    if (!user || !(await bcrypt.compare(password, user.password)))
      throw new ApiError(401, 'Email or password is incorrect.');
    if (!user.verified) throw new ApiError(403, 'Please verify your email before signing in.');
    if (!user.memberships.length) throw new ApiError(403, 'No workspace membership.');
    res.json({
      data: { accessToken: await tokens(user.id, user.memberships[0].organizationId, res) },
    });
  }),
);
auth.post(
  '/refresh',
  asyncRoute(async (req, res) => {
    const value = req.cookies.refresh;
    if (!value) throw new ApiError(401, 'Please sign in.');
    const token = await db.refreshToken.findUnique({
      where: { tokenHash: hash(value) },
      include: { user: { include: { memberships: true } } },
    });
    if (
      !token ||
      token.expiresAt < new Date() ||
      !token.user.verified ||
      !token.user.memberships.length
    )
      throw new ApiError(401, 'Please sign in again.');
    // Deleting with deleteMany makes refresh tokens single-use even under concurrent requests.
    const consumed = await db.refreshToken.deleteMany({ where: { id: token.id } });
    if (consumed.count !== 1) throw new ApiError(401, 'Session was already refreshed.');
    realtime?.in('session:' + token.id).disconnectSockets(true);
    res.json({
      data: {
        accessToken: await tokens(token.userId, token.user.memberships[0].organizationId, res),
      },
    });
  }),
);
auth.post(
  '/logout',
  asyncRoute(async (req, res) => {
    if (req.cookies.refresh) {
      const session = await db.refreshToken.findUnique({
        where: { tokenHash: hash(req.cookies.refresh) },
      });
      await db.refreshToken.deleteMany({ where: { tokenHash: hash(req.cookies.refresh) } });
      if (session) realtime?.in('session:' + session.id).disconnectSockets(true);
    }
    const { maxAge: _maxAge, ...clearOptions } = cookieOptions;
    res.clearCookie('refresh', clearOptions).json({ data: { message: 'Signed out.' } });
  }),
);
auth.post(
  '/forgot',
  asyncRoute(async (req, res) => {
    const { email } = z.object({ email: z.string().email() }).parse(req.body);
    const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
    if (user) {
      const token = randomBytes(32).toString('hex');
      await db.user.update({
        where: { id: user.id },
        data: { resetHash: hash(token), resetExpires: new Date(Date.now() + 1800000) },
      });
      await sendLink(user.email, user.name, token, 'reset');
    }
    res.json({ data: { message: 'If the account exists, a reset link has been sent.' } });
  }),
);
auth.post(
  '/reset',
  asyncRoute(async (req, res) => {
    const { token, password } = z
      .object({ token: z.string().min(32), password: credentials.shape.password })
      .parse(req.body);
    const user = await db.user.findUnique({ where: { resetHash: hash(token) } });
    if (!user || !user.resetExpires || user.resetExpires < new Date())
      throw new ApiError(400, 'This reset link is invalid or expired.');
    const passwordHash = await bcrypt.hash(password, 12);
    await db.$transaction(async (tx) => {
      const consumed = await tx.user.updateMany({
        where: { id: user.id, resetHash: hash(token), resetExpires: { gt: new Date() } },
        data: {
          password: passwordHash,
          verified: true,
          resetHash: null,
          resetExpires: null,
        },
      });
      if (consumed.count !== 1) throw new ApiError(400, 'This reset link is invalid or expired.');
      await tx.refreshToken.deleteMany({ where: { userId: user.id } });
    });
    realtime?.in('user:' + user.id).disconnectSockets(true);
    res.json({ data: { message: 'Password updated. Sign in with your new password.' } });
  }),
);
auth.get(
  '/me',
  authenticate,
  asyncRoute(async (req: SessionRequest, res) => {
    const user = await db.user.findUniqueOrThrow({
      where: { id: req.session.userId },
      select: { id: true, name: true, email: true, preferences: true },
    });
    const organization = await db.organization.findUniqueOrThrow({
      where: { id: req.session.organizationId },
    });
    res.json({ data: { ...user, role: req.session.role, organization } });
  }),
);
