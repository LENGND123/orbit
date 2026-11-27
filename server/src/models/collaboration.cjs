const { Schema, model } = require('mongoose');
const id = Schema.Types.ObjectId;
const reference = (ref, extra = {}) => ({ type: id, ref, required: true, ...extra });
const make = (name, fields) => model(name, new Schema(fields, { timestamps: true }));

exports.Comment = make('Comment', {
  taskId: reference('Task', { index: true }),
  projectId: reference('Project'),
  author: reference('User'),
  body: { type: String, required: true },
});
exports.Activity = make('ActivityLog', {
  projectId: reference('Project', { index: true }),
  actor: reference('User'),
  taskId: { type: id, ref: 'Task', index: true },
  action: String,
  title: String,
  status: String,
});
exports.Notification = make('Notification', {
  user: reference('User', { index: true }),
  projectId: reference('Project'),
  taskId: reference('Task'),
  actor: reference('User'),
  title: String,
  read: { type: Boolean, default: false },
});
exports.Invite = make('Invite', {
  workspaceId: reference('Workspace', { index: true }),
  email: String,
  role: { type: String, enum: ['Member', 'Viewer'], required: true },
  digest: { type: String, unique: true, required: true },
  expiresAt: { type: Date, expires: 0 },
});
