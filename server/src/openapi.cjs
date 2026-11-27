const version = '3.0.3';
const string = { type: 'string' };
const id = { ...string, pattern: '^[a-fA-F0-9]{24}$' };
const roles = { ...string, enum: ['Admin', 'Member', 'Viewer'] };
const name = { ...string, minLength: 1, maxLength: 80 };
const object = (properties, required = []) => ({ type: 'object', properties, required });
const array = (items) => ({ type: 'array', items });
const email = { ...string, format: 'email' };
const password = { ...string, format: 'password', minLength: 10 };
const task = {
  title: { ...string, maxLength: 180 },
  description: string,
  priority: { ...string, enum: ['Low', 'Normal', 'High', 'Urgent'] },
  dueDate: { ...string, format: 'date-time', nullable: true },
  assignedTo: { ...id, nullable: true },
  labels: array(string),
  subtasks: array(object({ title: string, done: { type: 'boolean' } }, ['title', 'done'])),
};
const token = { ...string, pattern: '^[a-f0-9]{64}$' };
const listParams = ['offset', 'limit'].map((name, index) => ({
  name,
  in: 'query',
  schema: { type: 'integer', minimum: index ? 1 : 0, default: index ? 100 : 0 },
}));
const paths = {};
function endpoint(
  method,
  path,
  summary,
  { body, public: open, cookie, paging, created, file, result } = {},
) {
  const parameters = [...path.matchAll(/\{([^}]+)\}/g)].map(([, name]) => ({
    name,
    in: 'path',
    required: true,
    schema: id,
  }));
  if (paging) parameters.push(...listParams);
  if (method === 'get' && path === '/projects/{projectId}') {
    parameters.push(
      ...Object.entries({
        q: { ...string, maxLength: 100 },
        priority: task.priority,
        assignee: id,
        label: { ...string, maxLength: 30 },
        due: { ...string, enum: ['overdue'] },
      }).map(([name, schema]) => ({ name, in: 'query', schema })),
    );
  }
  const schema = file ? object({ file: { ...string, format: 'binary' } }, ['file']) : body;
  const status = created ? 201 : 200;
  (paths[path] ??= {})[method] = {
    summary,
    tags: [path.split('/')[1]],
    parameters,
    security: open ? [] : cookie ? [{ refreshCookie: [] }] : [{ bearerAuth: [] }],
    ...(schema
      ? {
          requestBody: {
            required: true,
            content: { [file ? 'multipart/form-data' : 'application/json']: { schema } },
          },
        }
      : {}),
    responses: {
      [status]: {
        description: created ? 'Created' : 'OK',
        content: { 'application/json': { schema: object({ data: result || {} }, ['data']) } },
      },
      default: {
        description: 'Orbit could not complete the request',
        content: {
          'application/json': {
            schema: object({ error: object({ message: string }, ['message']) }, ['error']),
          },
        },
      },
    },
  };
}
endpoint('get', '/health', 'Check API health', { public: true });
endpoint('post', '/auth/register', 'Create an account', {
  public: true,
  created: true,
  body: object({ name, email, password }, ['name', 'email', 'password']),
});
endpoint('post', '/auth/login', 'Sign in', {
  public: true,
  body: object({ email, password }, ['email', 'password']),
});
endpoint('post', '/auth/refresh', 'Rotate the session cookie', { cookie: true });
endpoint('post', '/auth/logout', 'Clear the session cookie', { cookie: true });
endpoint('post', '/auth/forgot', 'Request a password reset email', {
  public: true,
  body: object({ email }, ['email']),
});
endpoint('post', '/auth/reset', 'Set a new password', {
  public: true,
  body: object({ token, password }, ['token', 'password']),
});
endpoint('get', '/auth/me', 'Read the active account');
endpoint('get', '/workspaces', 'List workspaces and recent work', { paging: true });
endpoint('post', '/workspaces', 'Create a workspace', {
  created: true,
  body: object({ name }, ['name']),
});
endpoint('get', '/workspaces/{workspaceId}', 'Read workspace membership');
endpoint('post', '/workspaces/{workspaceId}/projects', 'Create a project with default columns', {
  created: true,
  body: object({ name }, ['name']),
});
endpoint('post', '/workspaces/{workspaceId}/invites', 'Create a one-time workspace invite', {
  created: true,
  body: object({ role: { ...roles, enum: ['Member', 'Viewer'] }, email }, ['role']),
});
endpoint('post', '/workspaces/invites/accept', 'Redeem an invite', {
  body: object({ token }, ['token']),
});
endpoint('patch', '/workspaces/{workspaceId}/members/{memberId}', 'Change a workspace role', {
  body: object({ role: roles }, ['role']),
});
const project = '/projects/{projectId}';
const taskPath = project + '/tasks/{taskId}';
endpoint('get', project, 'Read a project board and tasks', { paging: true });
endpoint('post', project + '/columns', 'Create a column', {
  created: true,
  body: object({ name, status: { ...string, enum: ['todo', 'active', 'done'] } }, [
    'name',
    'status',
  ]),
});
endpoint('put', project + '/columns/order', 'Reorder all columns', {
  body: object({ ids: array(id) }, ['ids']),
});
endpoint('post', project + '/tasks', 'Create a task', {
  created: true,
  body: object({ ...task, columnId: id }, ['title', 'columnId']),
});
endpoint('get', taskPath, 'Read task details, comments, and activity');
endpoint('patch', taskPath, 'Edit task details', { body: object(task) });
endpoint('post', taskPath + '/move', 'Move a task before another task or to the end', {
  body: object({ columnId: id, beforeId: { ...id, nullable: true } }, ['columnId', 'beforeId']),
});
endpoint('post', taskPath + '/comments', 'Post a comment and notify mentioned members', {
  created: true,
  body: object({ body: { ...string, maxLength: 4000 }, mentions: array(id) }, ['body']),
});
endpoint('post', taskPath + '/attachments', 'Upload an attachment up to 5 MB', {
  created: true,
  file: true,
});
endpoint('get', taskPath + '/attachments/{attachmentId}', 'Get a short-lived download URL');
endpoint('get', '/users/me', 'Read your profile and settings');
endpoint('patch', '/users/me', 'Update your profile and settings', {
  body: object({ name, notifications: { type: 'boolean' } }, ['name', 'notifications']),
});
endpoint('get', '/users/me/notifications', 'Read mention notifications');
endpoint('patch', '/users/me/notifications/{notificationId}', 'Mark a notification as read');
endpoint('get', '/analytics/{projectId}', 'Read project counts and 14-day burndown');
endpoint('post', '/ai/{projectId}/subtasks', 'Generate suggested subtasks', {
  body: object({ title: task.title, description: task.description }, ['title', 'description']),
  result: object({ items: array(string) }),
});
endpoint('post', '/ai/{projectId}/summary', 'Summarize project progress', {
  result: object({ summary: string }),
});

module.exports = {
  openapi: version,
  info: { title: 'Orbit API', version: '1.0.0' },
  servers: [{ url: '/api/v1' }],
  paths,
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      refreshCookie: { type: 'apiKey', in: 'cookie', name: 'orbit_refresh' },
    },
  },
};
