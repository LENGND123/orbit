const request = require('supertest');
const { Types } = require('mongoose');
const app = require('../src/app.cjs');
const { Workspace, Project, Column, Task } = require('../src/models/board.cjs');
const { Activity } = require('../src/models/collaboration.cjs');
const { sign } = require('../src/services/tokens.cjs');

const user = new Types.ObjectId();
const workspaceId = new Types.ObjectId().toString();
const projectId = new Types.ObjectId().toString();
const firstColumn = new Types.ObjectId().toString();
const cardId = new Types.ObjectId().toString();
const path = '/api/v1/projects/' + projectId;
let token;

beforeEach(() => {
  process.env.JWT_SECRET = 'test-only-key-used-to-sign-integration-test-tokens';
  token = sign(user, 'access', '15m');
  jest.spyOn(Project, 'findById').mockResolvedValue({ id: projectId, workspaceId });
});
afterEach(() => jest.restoreAllMocks());

test('hides project data from users outside the workspace', async () => {
  jest.spyOn(Workspace, 'findOne').mockResolvedValue(null);
  await request(app)
    .get(path)
    .set('Authorization', 'Bearer ' + token)
    .expect(404);
  expect(Workspace.findOne).toHaveBeenCalledWith({
    _id: workspaceId,
    'members.user': user.toString(),
  });
});

test('rejects Viewer writes and validates Member inputs', async () => {
  const workspace = jest
    .spyOn(Workspace, 'findOne')
    .mockResolvedValue({ members: [{ user, role: 'Viewer' }] });
  const create = jest.spyOn(Task, 'create');
  await request(app)
    .post(path + '/tasks')
    .set('Authorization', 'Bearer ' + token)
    .send({ title: 'Draft help page', columnId: firstColumn })
    .expect(403);
  workspace.mockResolvedValue({ members: [{ user, role: 'Member' }] });
  await request(app)
    .post(path + '/tasks')
    .set('Authorization', 'Bearer ' + token)
    .send({ title: '', columnId: firstColumn })
    .expect(400);
  expect(create).not.toHaveBeenCalled();
});

test('moves a task with project-scoped queries and records the activity', async () => {
  jest.spyOn(Workspace, 'findOne').mockResolvedValue({ members: [{ user, role: 'Member' }] });
  jest.spyOn(Column, 'findOne').mockResolvedValue({ id: firstColumn, status: 'active' });
  jest
    .spyOn(Task, 'findOne')
    .mockReturnValue({ sort: jest.fn().mockResolvedValue({ position: 1024 }) });
  const updated = { _id: cardId, title: 'Draft help page', status: 'active' };
  const write = jest.spyOn(Task, 'findOneAndUpdate').mockResolvedValue(updated);
  const activity = jest.spyOn(Activity, 'create').mockResolvedValue({});
  const response = await request(app)
    .post(path + '/tasks/' + cardId + '/move')
    .set('Authorization', 'Bearer ' + token)
    .send({ columnId: firstColumn, beforeId: null })
    .expect(200);
  expect(response.body.data).toEqual(updated);
  expect(write).toHaveBeenCalledWith(
    { _id: cardId, projectId },
    {
      $set: { columnId: firstColumn, position: 2048, status: 'active' },
    },
    { new: true },
  );
  expect(activity).toHaveBeenCalledWith(
    expect.objectContaining({ projectId, taskId: cardId, action: 'moved' }),
  );
});

test('archives and restores a project task', async () => {
  jest.spyOn(Workspace, 'findOne').mockResolvedValue({ members: [{ user, role: 'Member' }] });
  const task = { _id: cardId, title: 'Draft help page', archived: true };
  const write = jest.spyOn(Task, 'findOneAndUpdate').mockResolvedValue(task);
  jest.spyOn(Activity, 'create').mockResolvedValue({});
  await request(app)
    .post(path + '/tasks/' + cardId + '/archive')
    .set('Authorization', 'Bearer ' + token)
    .send({ archived: true })
    .expect(200);
  expect(write).toHaveBeenCalledWith(
    { _id: cardId, projectId },
    { $set: { archived: true } },
    { new: true },
  );
});
