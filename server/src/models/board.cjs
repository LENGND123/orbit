const { Schema, model } = require('mongoose');
const ref = (name, options = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...options });
const workspace = new Schema(
  {
    name: { type: String, required: true },
    members: [
      {
        _id: false,
        user: ref('User', { required: true }),
        role: { type: String, enum: ['Admin', 'Member', 'Viewer'], required: true },
      },
    ],
  },
  { timestamps: true },
);
workspace.index({ 'members.user': 1 });
const project = new Schema(
  {
    workspaceId: ref('Workspace', { index: true, required: true }),
    name: { type: String, required: true },
  },
  { timestamps: true },
);
const column = new Schema(
  {
    projectId: ref('Project', { index: true, required: true }),
    name: { type: String, required: true },
    status: { type: String, enum: ['todo', 'active', 'done'], default: 'todo' },
    position: Number,
  },
  { timestamps: true },
);
const task = new Schema(
  {
    projectId: ref('Project', { index: true, required: true }),
    columnId: ref('Column', { required: true }),
    position: { type: Number, required: true },
    status: { type: String, index: true },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    priority: { type: String, default: 'Normal' },
    assignedTo: ref('User', { index: true }),
    dueDate: Date,
    labels: [String],
    subtasks: [{ title: String, done: Boolean }],
    archived: { type: Boolean, default: false, index: true },
    attachments: [{ name: String, publicId: String, resourceType: String, bytes: Number }],
  },
  { timestamps: true },
);
task.index({ projectId: 1, columnId: 1, position: 1, _id: 1 });

exports.Workspace = model('Workspace', workspace);
exports.Project = model('Project', project);
exports.Column = model('Column', column);
exports.Task = model('Task', task);
