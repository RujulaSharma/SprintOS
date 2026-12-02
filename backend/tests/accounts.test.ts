import 'dotenv/config';
import { randomUUID, createHash } from 'crypto';
import request from 'supertest';
import { app } from '../src/app';
import { db } from '../src/lib/db';
import { sendLink } from '../src/services/mail';
jest.mock('../src/services/mail', () => ({ sendLink: jest.fn().mockResolvedValue(undefined) }));
const delivered = jest.mocked(sendLink);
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
  const originalToken = delivered.mock.calls.at(-1)![2];
  expect(user.verificationHash).toBe(createHash('sha256').update(originalToken).digest('hex'));
  await request(app).post('/api/auth/resend-verification').send({ email });
  const token = delivered.mock.calls.at(-1)![2];
  expect(token).not.toBe(originalToken);
  expect((await request(app).post('/api/auth/verify').send({ token: originalToken })).status).toBe(
    400,
  );
  expect((await request(app).post('/api/auth/verify').send({ token })).status).toBe(200);
  expect((await request(app).post('/api/auth/verify').send({ token })).status).toBe(400);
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
test('rejects foreign origins before consuming refresh cookies', async () => {
  expect(
    (await request(app).post('/api/auth/refresh').set('Origin', 'https://foreign.example')).status,
  ).toBe(403);
});
