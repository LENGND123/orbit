const { Workspace, Project, Column, Task } = require('../models/board.cjs');
const { validId } = require('../middleware/board.cjs');
const { problem, reply } = require('../middleware/http.cjs');
const { record } = require('../services/activity.cjs');
const { Activity } = require('../models/collaboration.cjs');
const { publish } = require('../services/live.cjs');

const columnSeeds = [
  ['Backlog', 'todo'],
  ['In progress', 'active'],
  ['In review', 'active'],
  ['Done', 'done'],
];

exports.workspaces = async (req, res) => {
  const workspaces = await Workspace.find({ 'members.user': req.userId })
    .sort({ updatedAt: -1 })
    .limit(req.page.limit)
    .skip(req.page.offset);
  const projects = await Project.find({ workspaceId: { $in: workspaces.map((item) => item.id) } })
    .sort({ updatedAt: -1 })
    .limit(100);
  const projectIds = projects.map((item) => item._id);
  const [assigned, activity] = await Promise.all([
    Task.find({
      projectId: { $in: projectIds },
      assignedTo: req.userId,
      status: { $ne: 'done' },
      archived: { $ne: true },
    })
      .sort({ dueDate: 1 })
      .limit(12),
    Activity.find({ projectId: { $in: projectIds } })
      .sort({ createdAt: -1 })
      .limit(12)
      .populate('actor', 'name'),
  ]);
  return reply(res, { workspaces, projects, assigned, activity });
};
exports.createWorkspace = async (req, res) => {
  const workspace = await Workspace.create({
    name: req.input.name,
    members: [{ user: req.userId, role: 'Admin' }],
  });
  return reply(res, workspace, 201);
};
exports.createProject = async (req, res) => {
  const project = await Project.create({ workspaceId: req.workspace.id, name: req.input.name });
  try {
    await Column.insertMany(
      columnSeeds.map(([name, status], position) => ({
        projectId: project.id,
        name,
        status,
        position,
      })),
    );
  } catch (error) {
    await Column.deleteMany({ projectId: project.id });
    await Project.deleteOne({ _id: project.id });
    throw error;
  }
  return reply(res, project, 201);
};
exports.board = async (req, res) => {
  const scope = { projectId: req.project.id };
  const filter = { ...scope, archived: { $ne: true } };
  const { q, priority, assignee, label, due } = req.page;
  if (q) {
    const safe = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const text = new RegExp(safe, 'i');
    filter.$or = [{ title: text }, { description: text }];
  }
  if (priority) filter.priority = priority;
  if (assignee) filter.assignedTo = assignee;
  if (label) filter.labels = label;
  if (due) {
    filter.status = { $ne: 'done' };
    filter.dueDate = { $lt: new Date(new Date().toISOString().slice(0, 10)) };
  }
  const [columns, tasks, total, labels] = await Promise.all([
    Column.find(scope).sort({ position: 1, _id: 1 }),
    Task.find(filter).sort({ position: 1, _id: 1 }).skip(req.page.offset).limit(req.page.limit),
    Task.countDocuments(filter),
    Task.distinct('labels', scope),
  ]);
  await req.workspace.populate('members.user', 'name');
  return reply(res, {
    project: req.project,
    workspace: req.workspace,
    role: req.role,
    columns,
    tasks,
    total,
    labels: labels.sort(),
  });
};
exports.createColumn = async (req, res) => {
  const filter = { projectId: req.project.id };
  const [count, last] = await Promise.all([
    Column.countDocuments(filter),
    Column.findOne(filter).sort({ position: -1 }),
  ]);
  if (count >= 24) throw problem(400, 'A board can have up to 24 columns.');
  const column = await Column.create({
    ...req.input,
    projectId: req.project.id,
    position: (last?.position ?? -1) + 1,
  });
  await record(req, 'added a column to');
  publish(req.project.id, 'Column created.');
  return reply(res, column, 201);
};
exports.orderColumns = async (req, res) => {
  const columns = await Column.find({ projectId: req.project.id }).select('_id');
  const { ids } = req.input;
  if (ids.length !== columns.length || !columns.every((column) => ids.includes(column.id))) {
    throw problem(409, 'Columns changed. Reload and try again.');
  }
  await Column.bulkWrite(
    ids.map((id, position) => ({
      updateOne: { filter: { _id: id, projectId: req.project.id }, update: { $set: { position } } },
    })),
  );
  await record(req, 'reordered columns in');
  publish(req.project.id, 'Columns reordered.');
  return reply(res, null);
};
async function findColumn(projectId, columnId) {
  const column = await Column.findOne({ _id: columnId, projectId });
  if (!column) throw problem(404, 'Column not found.');
  return column;
}
function validateAssignee(workspace, userId) {
  if (userId && !workspace.members.some((member) => member.user.equals(userId))) {
    throw problem(400, 'Choose an assignee from this workspace.');
  }
}
exports.createTask = async (req, res) => {
  const { columnId, ...fields } = req.input;
  validateAssignee(req.workspace, fields.assignedTo);
  const column = await findColumn(req.project.id, columnId);
  const last = await Task.findOne({ projectId: req.project.id, columnId }).sort({ position: -1 });
  const task = await Task.create({
    ...fields,
    columnId,
    projectId: req.project.id,
    status: column.status,
    position: (last?.position ?? 0) + 1024,
  });
  await record(req, 'created', task);
  return reply(res, task, 201);
};
exports.editTask = async (req, res) => {
  if (!validId.test(req.params.taskId)) throw problem(404, 'Task not found.');
  validateAssignee(req.workspace, req.input.assignedTo);
  const task = await Task.findOneAndUpdate(
    { _id: req.params.taskId, projectId: req.project.id },
    { $set: req.input },
    { new: true },
  );
  if (!task) throw problem(404, 'Task not found.');
  await record(req, 'edited', task);
  return reply(res, task);
};
exports.archiveTask = async (req, res) => {
  if (!validId.test(req.params.taskId)) throw problem(404, 'Task not found.');
  const task = await Task.findOneAndUpdate(
    { _id: req.params.taskId, projectId: req.project.id },
    { $set: { archived: req.input.archived } },
    { new: true },
  );
  if (!task) throw problem(404, 'Task not found.');
  await record(req, req.input.archived ? 'archived' : 'restored', task);
  publish(req.project.id, req.input.archived ? 'Task archived.' : 'Task restored.');
  return reply(res, task);
};
exports.moveTask = async (req, res) => {
  if (!validId.test(req.params.taskId)) throw problem(404, 'Task not found.');
  const { columnId, beforeId } = req.input;
  const column = await findColumn(req.project.id, columnId);
  const scope = { projectId: req.project.id, columnId, _id: { $ne: req.params.taskId } };
  let next = null;
  if (beforeId) {
    next = await Task.findOne({ projectId: req.project.id, columnId, _id: beforeId });
    if (!next || next.id === req.params.taskId)
      throw problem(409, 'The board changed. Try moving the task again.');
  }
  let previous = await Task.findOne(
    next
      ? {
          ...scope,
          $or: [
            { position: { $lt: next.position } },
            { position: next.position, _id: { $lt: next.id, $ne: req.params.taskId } },
          ],
        }
      : scope,
  ).sort({ position: -1, _id: -1 });
  if (next && previous && next.position - previous.position < 0.000001) {
    const ordered = await Task.find({ projectId: req.project.id, columnId }).sort({
      position: 1,
      _id: 1,
    });
    await Task.bulkWrite(
      ordered.map((task, index) => ({
        updateOne: {
          filter: { _id: task.id, columnId },
          update: { $set: { position: (index + 1) * 1024 } },
        },
      })),
    );
    next = ordered.find((task) => task.id === next.id);
    next.position = (ordered.indexOf(next) + 1) * 1024;
    previous = ordered.find((task) => task.id === previous.id);
    previous.position = (ordered.indexOf(previous) + 1) * 1024;
  }
  const position = next
    ? previous
      ? (next.position + previous.position) / 2
      : next.position - 1024
    : (previous?.position ?? 0) + 1024;
  const task = await Task.findOneAndUpdate(
    { _id: req.params.taskId, projectId: req.project.id },
    { $set: { columnId, position, status: column.status } },
    { new: true },
  );
  if (!task) throw problem(404, 'Task not found.');
  await record(req, 'moved', task);
  return reply(res, task);
};
