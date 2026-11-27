const { Workspace, Project } = require('../models/board.cjs');
const { problem } = require('./http.cjs');
const validId = /^[0-9a-f]{24}$/i;

async function membership(workspaceId, userId) {
  if (!validId.test(workspaceId)) throw problem(404, 'Workspace not found.');
  const workspace = await Workspace.findOne({ _id: workspaceId, 'members.user': userId });
  if (!workspace) throw problem(404, 'Workspace not found.');
  return { workspace, role: workspace.members.find((member) => member.user.equals(userId)).role };
}
async function projectAccess(projectId, userId) {
  if (!validId.test(projectId)) throw problem(404, 'Project not found.');
  const project = await Project.findById(projectId);
  if (!project) throw problem(404, 'Project not found.');
  return { project, ...(await membership(project.workspaceId, userId)) };
}

exports.validId = validId;
exports.membership = membership;
exports.projectAccess = projectAccess;
exports.workspace = async (req, res, next) => {
  Object.assign(req, await membership(req.params.workspaceId, req.userId));
  next();
};
exports.project = async (req, res, next) => {
  Object.assign(req, await projectAccess(req.params.projectId, req.userId));
  next();
};
exports.writer = (req, res, next) => {
  if (req.role === 'Viewer') throw problem(403, 'Viewers can read this project.');
  next();
};
