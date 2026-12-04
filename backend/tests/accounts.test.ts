import 'dotenv/config';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { app } from '../src/app';
import { db } from '../src/lib/db';
import { sendLink, sendVerificationCode } from '../src/services/mail';
import { matchesVerification } from '../src/services/verification';
jest.mock('../src/services/mail', () => ({
  sendLink: jest.fn().mockResolvedValue(undefined),
  sendVerificationCode: jest.fn().mockResolvedValue(undefined),
}));
const delivered = jest.mocked(sendLink);
const codes = jest.mocked(sendVerificationCode);
const email = `account-${randomUUID()}@example.test`;
const password = 'Account-' + randomUUID();
let organizationId = '';
let userId = '';
afterAll(async () => {
  if (organizationId) await db.organization.deleteMany({ where: { id: organizationId } });
  if (userId) await db.user.deleteMany({ where: { id: userId } });
  await db.$disconnect();
});
test('registration, verification, resend, reset and password change enforce token lifecycle', async () => {
  const created = await request(app)
    .post('/api/auth/register')
    .send({ email, password, name: 'Account Test', organization: 'Account Lifecycle Test' });
  expect(created.status).toBe(201);
  const user = await db.user.findUniqueOrThrow({
    where: { email },
    include: { memberships: true },
  });
  userId = user.id;
  organizationId = user.memberships[0].organizationId;
  expect(user.password).not.toBe(password);
  expect(user.verified).toBe(false);
  expect((await request(app).post('/api/auth/login').send({ email, password })).status).toBe(403);
  const originalToken = codes.mock.calls.at(-1)![2];
  expect(originalToken).toMatch(/^\d{6}$/);
  expect(matchesVerification(email, originalToken, user.verificationHash!)).toBe(true);
  expect((await request(app).post('/api/auth/resend-verification').send({ email })).status).toBe(
    429,
  );
  await db.user.update({
    where: { id: user.id },
    data: { verificationExpires: new Date(Date.now() - 1000) },
  });
  expect(
    (await request(app).post('/api/auth/verify').send({ email, code: originalToken })).status,
  ).toBe(400);
  await request(app).post('/api/auth/resend-verification').send({ email });
  const token = codes.mock.calls.at(-1)![2];
  expect((await request(app).post('/api/auth/verify').send({ token: originalToken })).status).toBe(
    400,
  );
  expect(
    (await request(app).post('/api/auth/verify').send({ email: 'other@example.test', code: token }))
      .status,
  ).toBe(400);
  const verified = await request(app).post('/api/auth/verify').send({ email, code: token });
  expect(verified.status).toBe(200);
  expect(verified.body.data.accessToken).toBeTruthy();
  expect(verified.headers['set-cookie']).toBeDefined();
  expect((await request(app).post('/api/auth/verify').send({ email, code: token })).status).toBe(
    400,
  );
  const session = await request(app).post('/api/auth/login').send({ email, password });
  expect(session.status).toBe(200);
  await request(app).post('/api/auth/forgot').send({ email });
  const reset = delivered.mock.calls.at(-1)![2];
  const nextPassword = 'Reset-' + randomUUID();
  expect(
    (await request(app).post('/api/auth/reset').send({ token: reset, password: nextPassword }))
      .status,
  ).toBe(200);
  expect(
    (await request(app).post('/api/auth/reset').send({ token: reset, password: nextPassword }))
      .status,
  ).toBe(400);
  expect(
    (
      await request(app)
        .get('/api/projects')
        .set('Authorization', 'Bearer ' + session.body.data.accessToken)
    ).status,
  ).toBe(401);
  expect((await request(app).post('/api/auth/login').send({ email, password })).status).toBe(401);
  const fresh = await request(app).post('/api/auth/login').send({ email, password: nextPassword });
  expect(fresh.status).toBe(200);
  expect(
    (
      await request(app)
        .post('/api/workspace/password')
        .set('Authorization', 'Bearer ' + fresh.body.data.accessToken)
        .send({ currentPassword: 'wrong', password })
    ).status,
  ).toBe(400);
  expect(
    (
      await request(app)
        .post('/api/workspace/password')
        .set('Authorization', 'Bearer ' + fresh.body.data.accessToken)
        .send({ currentPassword: nextPassword, password })
    ).status,
  ).toBe(200);
  expect((await request(app).post('/api/auth/login').send({ email, password })).status).toBe(200);
});

test('verification code attempts persist, are capped at five and reset only on resend', async () => {
  const testEmail = `otp-${randomUUID()}@example.test`;
  let testOrg = '';
  let testUser = '';
  try {
    expect(
      (
        await request(app).post('/api/auth/register').send({
          email: testEmail,
          password,
          name: 'OTP Test',
          organization: 'OTP Test',
        })
      ).status,
    ).toBe(201);
    const user = await db.user.findUniqueOrThrow({
      where: { email: testEmail },
      include: { memberships: true },
    });
    testUser = user.id;
    testOrg = user.memberships[0].organizationId;
    const code = codes.mock.calls.at(-1)![2];
    const wrong = code === '000000' ? '111111' : '000000';
    await Promise.all(
      Array.from({ length: 7 }, () =>
        request(app).post('/api/auth/verify').send({ email: testEmail, code: wrong }).expect(400),
      ),
    );
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).verificationAttempts).toBe(
      5,
    );
    await request(app).post('/api/auth/verify').send({ email: testEmail, code }).expect(400);
    await db.user.update({
      where: { id: user.id },
      data: { verificationExpires: new Date(Date.now() - 1000) },
    });
    await request(app).post('/api/auth/resend-verification').send({ email: testEmail }).expect(200);
    const replacement = codes.mock.calls.at(-1)![2];
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).verificationAttempts).toBe(
      0,
    );
    const outcomes = await Promise.all(
      [1, 2].map(() =>
        request(app).post('/api/auth/verify').send({ email: testEmail, code: replacement }),
      ),
    );
    expect(outcomes.map((r) => r.status).sort()).toEqual([200, 400]);
  } finally {
    if (testOrg) await db.organization.deleteMany({ where: { id: testOrg } });
    if (testUser) await db.user.deleteMany({ where: { id: testUser } });
  }
});
test('rejects foreign origins before consuming refresh cookies', async () => {
  expect(
    (await request(app).post('/api/auth/refresh').set('Origin', 'https://foreign.example')).status,
  ).toBe(403);
});
