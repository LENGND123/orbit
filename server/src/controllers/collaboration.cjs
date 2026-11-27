const { randomBytes } = require('node:crypto');
const { v2: cloudinary } = require('cloudinary');
const nodemailer = require('nodemailer');
const { Comment, Activity, Notification, Invite } = require('../models/collaboration.cjs');
const { Workspace, Task } = require('../models/board.cjs');
const { User } = require('../models/auth.cjs');
const { hash } = require('../services/tokens.cjs');
const { record } = require('../services/activity.cjs');
const { problem, reply } = require('../middleware/http.cjs');

exports.task = async (req, res, next) => {
  req.task = await Task.findOne({ _id: req.params.taskId, projectId: req.project.id });
  if (!req.task) throw problem(404, 'Task not found.');
  next();
};
exports.details = async (req, res) => {
  const [comments, activity] = await Promise.all([
    Comment.find({ taskId: req.task.id })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('author', 'name'),
    Activity.find({ taskId: req.task.id })
      .sort({ createdAt: -1 })
      .limit(30)
      .populate('actor', 'name'),
  ]);
  return reply(res, { comments, activity, task: req.task });
};
exports.comment = async (req, res) => {
  const { body, mentions } = req.input;
  const comment = await Comment.create({
    taskId: req.task.id,
    projectId: req.project.id,
    author: req.userId,
    body,
  });
  const recipients = req.workspace.members
    .map((member) => String(member.user))
    .filter((id) => id !== req.userId && mentions.includes(id));
  const subscribed = await User.find({
    _id: { $in: recipients },
    notifications: { $ne: false },
  }).select('_id');
  if (subscribed.length)
    await Notification.insertMany(
      subscribed.map((user) => ({
        user: user.id,
        taskId: req.task.id,
        projectId: req.project.id,
        actor: req.userId,
        title: req.task.title,
      })),
    );
  await record(req, 'commented on', req.task);
  await comment.populate('author', 'name');
  return reply(res, comment, 201);
};
exports.upload = async (req, res) => {
  if (!req.file) throw problem(400, 'Choose a file to upload.');
  if (!process.env.CLOUDINARY_URL) throw problem(503, 'File storage is unavailable.');
  if (req.task.attachments.length >= 20)
    throw problem(400, 'A task can have up to 20 attachments.');
  const result = await new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        {
          resource_type: 'raw',
          type: 'authenticated',
          folder: 'orbit',
          public_id: randomBytes(24).toString('hex'),
        },
        (error, asset) => (error ? reject(error) : resolve(asset)),
      )
      .end(req.file.buffer);
  });
  req.task.attachments.push({
    name: req.file.originalname,
    publicId: result.public_id,
    resourceType: result.resource_type,
    bytes: result.bytes,
  });
  try {
    await req.task.save();
  } catch (error) {
    await cloudinary.uploader.destroy(result.public_id, {
      resource_type: result.resource_type,
      type: 'authenticated',
    });
    throw error;
  }
  await record(req, 'attached a file to', req.task);
  return reply(res, req.task, 201);
};
exports.attachment = (req, res) => {
  const asset = req.task.attachments.id(req.params.attachmentId);
  if (!asset) throw problem(404, 'Attachment not found.');
  if (!process.env.CLOUDINARY_URL) throw problem(503, 'File storage is unavailable.');
  const url = cloudinary.utils.private_download_url(asset.publicId, '', {
    type: 'authenticated',
    resource_type: asset.resourceType,
    expires_at: Math.floor(Date.now() / 1000) + 60,
    attachment: true,
  });
  return reply(res, { url });
};
exports.settings = async (req, res) => {
  await req.workspace.populate('members.user', 'name');
  return reply(res, { workspace: req.workspace, role: req.role });
};
exports.role = async (req, res) => {
  if (req.params.memberId === req.userId)
    throw problem(400, 'Another admin must change your role.');
  const changed = await Workspace.updateOne(
    { _id: req.workspace.id, 'members.user': req.params.memberId },
    {
      $set: { 'members.$.role': req.input.role },
    },
  );
  if (!changed.matchedCount) throw problem(404, 'Member not found.');
  return reply(res, null);
};
exports.invite = async (req, res) => {
  const { role, email } = req.input;
  if (email && (!process.env.SMTP_URL || !process.env.MAIL_FROM))
    throw problem(503, 'Email invites are unavailable. Create an invite link instead.');
  const token = randomBytes(32).toString('hex');
  await Invite.create({
    workspaceId: req.workspace.id,
    digest: hash(token),
    role,
    email,
    expiresAt: new Date(Date.now() + 7 * 86400000),
  });
  const link = new URL(
    `/app/invite/${token}`,
    process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  );
  if (email)
    await nodemailer.createTransport(process.env.SMTP_URL).sendMail({
      from: process.env.MAIL_FROM,
      to: email,
      subject: `Join ${req.workspace.name} on Orbit`,
      text: `Open this link within 7 days: ${link}`,
    });
  return reply(res, { link: String(link) }, 201);
};
exports.accept = async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw problem(401, 'Sign in to continue.');
  const invite = await Invite.findOneAndDelete({
    digest: hash(req.input.token),
    expiresAt: { $gt: new Date() },
    $or: [{ email: null }, { email: user.email }],
  });
  if (!invite)
    throw problem(404, 'This invite has expired, was used, or belongs to a different email.');
  await Workspace.updateOne(
    { _id: invite.workspaceId, 'members.user': { $ne: user.id } },
    {
      $push: { members: { user: user.id, role: invite.role } },
    },
  );
  return reply(res, { workspaceId: invite.workspaceId });
};
exports.profile = async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw problem(401, 'Sign in to continue.');
  return reply(res, user);
};
exports.updateProfile = async (req, res) => {
  const user = await User.findByIdAndUpdate(req.userId, { $set: req.input }, { new: true });
  if (!user) throw problem(401, 'Sign in to continue.');
  return reply(res, user);
};
exports.notifications = async (req, res) =>
  reply(
    res,
    await Notification.find({ user: req.userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('actor', 'name'),
  );
exports.read = async (req, res) => {
  await Notification.updateOne(
    { _id: req.params.notificationId, user: req.userId },
    { $set: { read: true } },
  );
  return reply(res, null);
};
exports.analytics = async (req, res) => {
  const projectId = req.project._id;
  const [result] = await Task.aggregate([
    { $match: { projectId } },
    {
      $facet: {
        status: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        members: [{ $group: { _id: '$assignedTo', count: { $sum: 1 } } }],
        overdue: [
          {
            $match: {
              status: { $ne: 'done' },
              dueDate: { $lt: new Date(new Date().toISOString().slice(0, 10)) },
            },
          },
          { $count: 'count' },
        ],
      },
    },
  ]);
  await req.workspace.populate('members.user', 'name');
  const start = new Date(new Date().toISOString().slice(0, 10));
  start.setUTCDate(start.getUTCDate() - 13);
  const [byDay] = await Activity.aggregate([
    { $match: { projectId, action: { $in: ['created', 'moved'] } } },
    { $sort: { createdAt: 1, _id: 1 } },
    { $group: { _id: '$taskId', events: { $push: { date: '$createdAt', status: '$status' } } } },
    {
      $facet: Object.fromEntries(
        Array.from({ length: 14 }, (_, index) => {
          const end = new Date(start.getTime() + (index + 1) * 86400000);
          return [
            String(index),
            [
              {
                $project: {
                  last: {
                    $arrayElemAt: [
                      { $filter: { input: '$events', cond: { $lt: ['$$this.date', end] } } },
                      -1,
                    ],
                  },
                },
              },
              { $match: { 'last.status': { $exists: true, $ne: 'done' } } },
              { $count: 'count' },
            ],
          ];
        }),
      ),
    },
  ]);
  return reply(res, {
    project: req.project.name,
    status: result.status,
    overdue: result.overdue[0]?.count || 0,
    members: result.members.map((row) => ({
      name:
        req.workspace.members.find((member) => member.user?.id === String(row._id))?.user.name ||
        'Unassigned',
      count: row.count,
    })),
    burndown: Array.from({ length: 14 }, (_, index) => ({
      date: new Date(start.getTime() + index * 86400000).toISOString().slice(0, 10),
      remaining: byDay?.[index]?.[0]?.count || 0,
    })),
  });
};
