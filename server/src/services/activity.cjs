const { Activity } = require('../models/collaboration.cjs');
const { publish } = require('./live.cjs');

exports.record = async (req, action, entity) => {
  await Activity.create({
    projectId: req.project.id,
    actor: req.userId,
    action,
    taskId: entity?._id,
    title: entity?.title || req.project.name,
    status: entity?.status,
  });
  if (entity) publish(req.project.id, action, entity);
};
