import 'dotenv/config';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { app } from '../src/app';
import { db } from '../src/lib/db';
const prefix = 'test-' + randomUUID();
const password = 'Test-' + randomUUID();
const state: {
  org: string;
  otherOrg: string;
  admin: string;
  employee: string;
  outsider: string;
  token: string;
  employeeToken: string;
  outsiderToken: string;
  project: string;
  foreignProject: string;
  task: string;
  blocking: string;
  cookie: string[];
} = {
  org: '',
  otherOrg: '',
  admin: '',
  employee: '',
  outsider: '',
  token: '',
  employeeToken: '',
  outsiderToken: '',
  project: '',
  foreignProject: '',
  task: '',
  blocking: '',
  cookie: [],
};
const authorized = (
  method: 'get' | 'post' | 'patch' | 'delete',
  path: string,
  token = state.token,
) =>
  request(app)
    [method]('/api' + path)
    .set('Authorization', 'Bearer ' + token);
beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  if (!process.env.JWT_SECRET) process.env.JWT_SECRET = randomUUID() + randomUUID();
  const [adminRole, employeeRole] = await Promise.all(
    ['ADMIN', 'EMPLOYEE'].map((name) =>
      db.role.upsert({ where: { name }, update: {}, create: { name } }),
    ),
  );
  state.org = (await db.organization.create({ data: { name: prefix } })).id;
  state.otherOrg = (await db.organization.create({ data: { name: prefix + '-other' } })).id;
  const hashed = await bcrypt.hash(password, 4);
  for (const [name, role, org, key] of [
    ['admin', adminRole.id, state.org, 'admin'],
    ['employee', employeeRole.id, state.org, 'employee'],
    ['outsider', adminRole.id, state.otherOrg, 'outsider'],
  ] as const) {
    const user = await db.user.create({
      data: {
        email: prefix + '-' + name + '@example.test',
        name: prefix + ' ' + name,
        password: hashed,
        verified: true,
        memberships: { create: { organizationId: org, roleId: role } },
      },
    });
    state[key] = user.id;
  }
  for (const [name, key] of [
    ['admin', 'token'],
    ['employee', 'employeeToken'],
    ['outsider', 'outsiderToken'],
  ] as const) {
    const r = await request(app)
      .post('/api/auth/login')
      .send({ email: prefix + '-' + name + '@example.test', password });
    expect(r.status).toBe(200);
    state[key] = r.body.data.accessToken;
    if (name === 'admin') state.cookie = r.headers['set-cookie'] as unknown as string[];
  }
  state.project = (
    await authorized('post', '/projects').send({ name: 'Integration project', key: 'TST' })
  ).body.data.id;
  state.foreignProject = (
    await authorized('post', '/projects', state.outsiderToken).send({
      name: 'Private foreign project',
      key: 'PVT',
    })
  ).body.data.id;
});
afterAll(async () => {
  // Remove only this run's isolated test organizations and users.
  await db.organization.deleteMany({
    where: { id: { in: [state.org, state.otherOrg].filter(Boolean) } },
  });
  await db.user.deleteMany({ where: { email: { startsWith: prefix } } });
  await db.$disconnect();
});
describe('Authentication and tenant isolation', () => {
  test('health, unauthenticated access, and invalid credentials', async () => {
    expect((await request(app).get('/api/health')).status).toBe(200);
    expect((await request(app).get('/api/projects')).status).toBe(401);
    expect(
      (await request(app).post('/api/auth/login').send({ email: 'missing@example.test', password }))
        .status,
    ).toBe(401);
  });
  test('login never returns password hashes or refresh tokens in JSON', async () => {
    const r = await authorized('get', '/auth/me');
    expect(r.body.data.id).toBe(state.admin);
    expect(r.body.data.password).toBeUndefined();
    expect(r.body.data.refreshTokens).toBeUndefined();
  });
  test('blocks reads and writes across organization boundaries', async () => {
    expect((await authorized('get', '/projects/' + state.foreignProject)).status).toBe(404);
    expect(
      (await authorized('patch', '/projects/' + state.foreignProject).send({ name: 'Attack' }))
        .status,
    ).toBe(404);
    expect((await authorized('delete', '/projects/' + state.foreignProject)).status).toBe(404);
    expect(
      (
        await authorized('post', '/tasks').send({
          title: 'Cross-tenant',
          projectId: state.foreignProject,
        })
      ).status,
    ).toBe(404);
  });
  test('employees cannot create projects, tasks, teams, or access audit logs', async () => {
    for (const path of ['/projects', '/tasks', '/workspace/teams'])
      expect(
        (
          await authorized('post', path, state.employeeToken).send({
            name: 'No',
            title: 'No',
            projectId: state.project,
          })
        ).status,
      ).toBe(403);
    expect((await authorized('get', '/workspace/audit', state.employeeToken)).status).toBe(403);
  });
  test('rejects malformed inputs and out-of-organization assignees', async () => {
    expect(
      (await authorized('post', '/tasks').send({ title: 'x', projectId: state.project })).status,
    ).toBe(400);
    expect((await authorized('get', '/tasks?limit=1000')).status).toBe(400);
    expect(
      (
        await authorized('post', '/tasks').send({
          title: 'No outsider',
          projectId: state.project,
          assigneeId: state.outsider,
        })
      ).status,
    ).toBe(400);
  });
});
describe('Tasks, dependencies, collaboration, and reports', () => {
  test('creates and persists tasks with assignment notifications', async () => {
    const r = await authorized('post', '/tasks').send({
      title: 'Implement scoped API',
      projectId: state.project,
      assigneeId: state.employee,
      priority: 'HIGH',
      estimatedHours: 4,
      dueDate: new Date().toISOString(),
    });
    expect(r.status).toBe(201);
    state.task = r.body.data.id;
    expect(r.body.data.assignee.id).toBe(state.employee);
    const notices = await authorized('get', '/workspace/notifications', state.employeeToken);
    expect(notices.body.data.some((n: any) => n.taskId === state.task)).toBe(true);
    state.blocking = (
      await authorized('post', '/tasks').send({ title: 'Blocker', projectId: state.project })
    ).body.data.id;
  });
  test('updates position and status, with employee field restrictions', async () => {
    expect(
      (
        await authorized('patch', '/tasks/' + state.task, state.employeeToken).send({
          title: 'Cannot rename',
        })
      ).status,
    ).toBe(403);
    const r = await authorized('patch', '/tasks/' + state.task, state.employeeToken).send({
      status: 'IN_PROGRESS',
      position: 123.5,
    });
    expect(r.status).toBe(200);
    const saved = await authorized('get', '/tasks/' + state.task);
    expect(saved.body.data.position).toBe(123.5);
    expect(saved.body.data.status).toBe('IN_PROGRESS');
    expect(
      (
        await authorized('patch', '/tasks/' + state.blocking, state.employeeToken).send({
          status: 'IN_PROGRESS',
        })
      ).status,
    ).toBe(403);
  });
  test('prevents dependency cycles, self references, and premature completion', async () => {
    expect(
      (
        await authorized('post', '/tasks/' + state.task + '/dependencies').send({
          dependsOnId: state.blocking,
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await authorized('post', '/tasks/' + state.blocking + '/dependencies').send({
          dependsOnId: state.task,
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await authorized('post', '/tasks/' + state.task + '/dependencies').send({
          dependsOnId: state.task,
        })
      ).status,
    ).toBe(409);
    expect(
      (await authorized('patch', '/tasks/' + state.task).send({ status: 'COMPLETED' })).status,
    ).toBe(409);
    expect(
      (await authorized('patch', '/tasks/' + state.blocking).send({ status: 'COMPLETED' })).status,
    ).toBe(200);
    expect(
      (
        await authorized('patch', '/tasks/' + state.task, state.employeeToken).send({
          status: 'COMPLETED',
        })
      ).status,
    ).toBe(200);
  });
  test('comments, mentions, checklist updates, and labels persist', async () => {
    expect(
      (
        await authorized('post', '/tasks/' + state.task + '/comments', state.employeeToken).send({
          content: 'Ready for review @' + prefix + ' admin',
        })
      ).status,
    ).toBe(201);
    const sub = await authorized(
      'post',
      '/tasks/' + state.task + '/subtasks',
      state.employeeToken,
    ).send({ title: 'Review checks' });
    expect(sub.status).toBe(201);
    expect(
      (
        await authorized(
          'patch',
          '/tasks/' + state.task + '/subtasks/' + sub.body.data.id,
          state.employeeToken,
        ).send({ completed: true })
      ).status,
    ).toBe(200);
    await authorized('post', '/tasks/' + state.task + '/labels').send({ name: 'Backend' });
    const saved = await authorized('get', '/tasks/' + state.task);
    expect(saved.body.data.comments).toHaveLength(1);
    expect(saved.body.data.subtasks[0].completed).toBe(true);
    expect(saved.body.data.labels[0].label.name).toBe('Backend');
  });
  test('validates upload bytes and protects downloads', async () => {
    expect(
      (
        await authorized('post', '/tasks/' + state.task + '/attachments').attach(
          'file',
          Buffer.from('<script>bad</script>'),
          { filename: 'fake.png', contentType: 'image/png' },
        )
      ).status,
    ).toBe(400);
    const upload = await authorized(
      'post',
      '/tasks/' + state.task + '/attachments',
      state.employeeToken,
    ).attach('file', Buffer.from('Reviewed the acceptance criteria.'), {
      filename: 'review.txt',
      contentType: 'text/plain',
    });
    expect(upload.status).toBe(201);
    expect(
      (
        await authorized(
          'get',
          '/tasks/' + state.task + '/attachments/' + upload.body.data.id,
          state.outsiderToken,
        )
      ).status,
    ).toBe(404);
    expect(
      (await authorized('get', '/tasks/' + state.task + '/attachments/' + upload.body.data.id))
        .status,
    ).toBe(200);
  });
  test('pagination and tenant-scoped search return real records', async () => {
    const r = await authorized('get', '/tasks?limit=1');
    expect(r.body.data).toHaveLength(1);
    expect(r.body.meta.total).toBe(2);
    const found = await authorized('get', '/workspace/search?q=scoped');
    expect(found.body.data.tasks.some((t: any) => t.id === state.task)).toBe(true);
    const foreign = await authorized('get', '/workspace/search?q=foreign');
    expect(foreign.body.data.projects).toHaveLength(0);
  });
  test('analytics are calculated from stored task records', async () => {
    const r = await authorized('get', '/workspace/overview');
    expect(r.status).toBe(200);
    expect(r.body.data.stats).toMatchObject({
      projects: 1,
      tasks: 2,
      completed: 2,
      pending: 0,
      completionRate: 100,
    });
    expect(r.body.data.activity.length).toBeGreaterThan(0);
    expect((await authorized('get', '/workspace/reports/csv')).text).toContain(
      'Implement scoped API',
    );
  });
  test('employee cannot mutate organization roles or settings', async () => {
    expect(
      (
        await authorized('patch', '/workspace/members/' + state.admin, state.employeeToken).send({
          role: 'EMPLOYEE',
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await authorized('patch', '/workspace/organization', state.employeeToken).send({
          name: 'Hijack',
        })
      ).status,
    ).toBe(403);
  });
  test('archiving a project retains its tasks', async () => {
    expect(
      (await authorized('patch', '/projects/' + state.project).send({ status: 'ARCHIVED' })).status,
    ).toBe(200);
    expect((await authorized('get', '/tasks/' + state.task)).status).toBe(200);
  });
});
describe('Session rotation and logout', () => {
  test('rotates refresh tokens, rejects replay, and invalidates old access', async () => {
    const r = await request(app).post('/api/auth/refresh').set('Cookie', state.cookie);
    expect(r.status).toBe(200);
    expect((await request(app).post('/api/auth/refresh').set('Cookie', state.cookie)).status).toBe(
      401,
    );
    expect((await authorized('get', '/projects')).status).toBe(401);
    state.token = r.body.data.accessToken;
    state.cookie = r.headers['set-cookie'] as unknown as string[];
    expect((await authorized('get', '/projects')).status).toBe(200);
  });
  test('logout revokes both refresh and access credentials', async () => {
    expect((await request(app).post('/api/auth/logout').set('Cookie', state.cookie)).status).toBe(
      200,
    );
    expect((await authorized('get', '/projects')).status).toBe(401);
    expect((await request(app).post('/api/auth/refresh').set('Cookie', state.cookie)).status).toBe(
      401,
    );
  });
});
