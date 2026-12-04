const uuid = { type: 'string', format: 'uuid' };
const text = { type: 'string' };
const status = {
  type: 'string',
  enum: ['BACKLOG', 'TODO', 'IN_PROGRESS', 'IN_REVIEW', 'COMPLETED'],
};
const role = { type: 'string', enum: ['ADMIN', 'MANAGER', 'EMPLOYEE'] };
const priority = { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] };
const object = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: 'object',
  properties,
  required,
});
const task = object(
  {
    title: { type: 'string', minLength: 2, maxLength: 200 },
    projectId: uuid,
    description: text,
    status,
    priority,
    assigneeId: { ...uuid, nullable: true },
    dueDate: { type: 'string', format: 'date-time', nullable: true },
    estimatedHours: { type: 'number', minimum: 0 },
    actualHours: { type: 'number', minimum: 0 },
    position: { type: 'number' },
  },
  ['title', 'projectId'],
);
const project = object(
  {
    name: { type: 'string', minLength: 2 },
    key: { type: 'string', pattern: '^[A-Z]{2,8}$' },
    description: text,
    color: { type: 'string', example: '#7871e8' },
    status: { type: 'string', enum: ['ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'] },
    startDate: { type: 'string', format: 'date-time' },
    endDate: { type: 'string', format: 'date-time', nullable: true },
  },
  ['name', 'key'],
);
const bodies: Record<string, unknown> = {
  'post /auth/register': object(
    {
      email: { type: 'string', format: 'email' },
      password: { type: 'string', minLength: 10 },
      name: text,
      organization: text,
    },
    ['email', 'password', 'name', 'organization'],
  ),
  'post /auth/login': object(
    { email: { type: 'string', format: 'email' }, password: { type: 'string', minLength: 10 } },
    ['email', 'password'],
  ),
  'post /auth/verify': object(
    { email: { type: 'string', format: 'email' }, code: { type: 'string', pattern: '^\\d{6}$' } },
    ['email', 'code'],
  ),
  'post /auth/resend-verification': object({ email: { type: 'string', format: 'email' } }, [
    'email',
  ]),
  'post /auth/forgot': object({ email: { type: 'string', format: 'email' } }, ['email']),
  'post /auth/reset': object({ token: text, password: { type: 'string', minLength: 10 } }, [
    'token',
    'password',
  ]),
  'post /projects': project,
  'patch /projects/{id}': { ...project, required: [] },
  'post /projects/{id}/members': object({ userId: uuid, isManager: { type: 'boolean' } }, [
    'userId',
  ]),
  'post /projects/{id}/milestones': object(
    { title: text, dueDate: { type: 'string', format: 'date-time' } },
    ['title', 'dueDate'],
  ),
  'patch /projects/{id}/milestones/{milestoneId}': object({ completed: { type: 'boolean' } }, [
    'completed',
  ]),
  'post /tasks': task,
  'patch /tasks/{id}': { ...task, required: [] },
  'post /tasks/{id}/comments': object({ content: { type: 'string', maxLength: 10000 } }, [
    'content',
  ]),
  'post /tasks/{id}/subtasks': object({ title: text }, ['title']),
  'patch /tasks/{id}/subtasks/{subtaskId}': object({ completed: { type: 'boolean' } }, [
    'completed',
  ]),
  'post /tasks/{id}/dependencies': object({ dependsOnId: uuid }, ['dependsOnId']),
  'post /tasks/{id}/labels': object({ name: { type: 'string', maxLength: 40 } }, ['name']),
  'post /workspace/members/invite': object(
    { name: text, email: { type: 'string', format: 'email' }, role },
    ['name', 'email'],
  ),
  'patch /workspace/members/{id}': object({ role }, ['role']),
  'post /workspace/teams': object(
    { name: text, department: text, memberIds: { type: 'array', items: uuid } },
    ['name', 'department'],
  ),
  'patch /workspace/notifications': object({ id: uuid }),
  'patch /workspace/organization': object({ name: text }, ['name']),
  'patch /workspace/profile': object({
    name: text,
    preferences: object({
      theme: { type: 'string', enum: ['light', 'dark'] },
      emailNotifications: { type: 'boolean' },
      taskNotifications: { type: 'boolean' },
    }),
  }),
  'post /workspace/password': object(
    { currentPassword: text, password: { type: 'string', minLength: 10 } },
    ['currentPassword', 'password'],
  ),
};
const operations: Record<string, string[]> = {
  '/auth/register': ['post'],
  '/auth/login': ['post'],
  '/auth/verify': ['post'],
  '/auth/resend-verification': ['post'],
  '/auth/forgot': ['post'],
  '/auth/reset': ['post'],
  '/auth/refresh': ['post'],
  '/auth/logout': ['post'],
  '/auth/me': ['get'],
  '/projects': ['get', 'post'],
  '/projects/{id}': ['get', 'patch', 'delete'],
  '/projects/{id}/members': ['post'],
  '/projects/{id}/milestones': ['post'],
  '/projects/{id}/milestones/{milestoneId}': ['patch'],
  '/tasks': ['get', 'post'],
  '/tasks/{id}': ['get', 'patch', 'delete'],
  '/tasks/{id}/activity': ['get'],
  '/tasks/{id}/comments': ['post'],
  '/tasks/{id}/subtasks': ['post'],
  '/tasks/{id}/subtasks/{subtaskId}': ['patch'],
  '/tasks/{id}/dependencies': ['post'],
  '/tasks/{id}/dependencies/{dependsOnId}': ['delete'],
  '/tasks/{id}/attachments': ['post'],
  '/tasks/{id}/attachments/{attachmentId}': ['get'],
  '/tasks/{id}/labels': ['post'],
  '/workspace/overview': ['get'],
  '/workspace/members': ['get'],
  '/workspace/members/invite': ['post'],
  '/workspace/members/{id}': ['patch'],
  '/workspace/teams': ['get', 'post'],
  '/workspace/notifications': ['get', 'patch'],
  '/workspace/audit': ['get'],
  '/workspace/organization': ['patch'],
  '/workspace/profile': ['patch'],
  '/workspace/password': ['post'],
  '/workspace/search': ['get'],
  '/workspace/reports/csv': ['get'],
};
export const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'SprintOS API',
    version: '1.0.0',
    description:
      'Organization-scoped REST API. Login returns a 15-minute bearer token. Authorize with that token using the lock button. Refresh and logout use a rotating HttpOnly cookie. Managers and admins manage projects/tasks; members update their assigned tasks and collaborate. All examples require IDs from your own workspace.',
  },
  servers: [{ url: '/api' }],
  components: {
    securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
  },
  security: [{ bearer: [] }],
  paths: Object.fromEntries(
    Object.entries(operations).map(([path, methods]) => [
      path,
      Object.fromEntries(
        methods.map((method) => [
          method,
          {
            summary: `${method.toUpperCase()} ${path}`,
            tags: [path.split('/')[1]],
            ...(path.startsWith('/auth/') && path !== '/auth/me' ? { security: [] } : {}),
            parameters: [
              ...Array.from(path.matchAll(/\{(\w+)\}/g)).map((m) => ({
                name: m[1],
                in: 'path',
                required: true,
                schema: uuid,
              })),
              ...(path === '/tasks' && method === 'get'
                ? [
                    {
                      name: 'page',
                      in: 'query',
                      schema: { type: 'integer', minimum: 1, default: 1 },
                    },
                    {
                      name: 'limit',
                      in: 'query',
                      schema: { type: 'integer', minimum: 1, maximum: 200, default: 100 },
                    },
                    { name: 'search', in: 'query', schema: text },
                    { name: 'status', in: 'query', schema: status },
                    { name: 'priority', in: 'query', schema: priority },
                    { name: 'assigneeId', in: 'query', schema: uuid },
                    { name: 'projectId', in: 'query', schema: uuid },
                    {
                      name: 'overdue',
                      in: 'query',
                      schema: { type: 'string', enum: ['true', 'false'] },
                    },
                    {
                      name: 'sort',
                      in: 'query',
                      schema: { type: 'string', enum: ['position', 'dueDate', 'createdAt'] },
                    },
                  ]
                : []),
              ...(path === '/workspace/search'
                ? [
                    {
                      name: 'q',
                      in: 'query',
                      required: true,
                      schema: { type: 'string', minLength: 1 },
                    },
                  ]
                : []),
              ...(path === '/workspace/audit'
                ? [
                    {
                      name: 'page',
                      in: 'query',
                      schema: { type: 'integer', minimum: 1, default: 1 },
                    },
                  ]
                : []),
            ],
            ...(path === '/tasks/{id}/attachments' && method === 'post'
              ? {
                  requestBody: {
                    required: true,
                    content: {
                      'multipart/form-data': {
                        schema: object({ file: { type: 'string', format: 'binary' } }, ['file']),
                      },
                    },
                  },
                }
              : bodies[method + ' ' + path]
                ? {
                    requestBody: {
                      required: true,
                      content: { 'application/json': { schema: bodies[method + ' ' + path] } },
                    },
                  }
                : {}),
            responses: {
              [method === 'post' && !path.startsWith('/auth') ? '201' : '200']: {
                description: 'Successful response: { data, meta? }',
              },
              '400': { description: 'Validation error: { error }' },
              '401': { description: 'Authentication required' },
              '403': { description: 'Insufficient permissions' },
              '404': { description: 'Record not found in your workspace' },
              '409': { description: 'Conflict, duplicate record, or blocking dependency' },
            },
          },
        ]),
      ),
    ]),
  ),
};
