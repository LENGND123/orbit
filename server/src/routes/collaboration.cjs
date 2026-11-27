const { Router } = require('express');
const multer = require('multer');
const { z } = require('zod');
const { auth, validate, problem } = require('../middleware/http.cjs');
const { project, workspace, writer, validId } = require('../middleware/board.cjs');
const handlers = require('../controllers/collaboration.cjs');

const router = Router();
const id = z.string().regex(validId);
const parameter = (key) => (req, res, next) => {
  id.parse(req.params[key]);
  next();
};
const admin = (req, res, next) => {
  if (req.role !== 'Admin') throw problem(403, 'Only workspace admins can do that.');
  next();
};
const taskPath = '/projects/:projectId/tasks/:taskId';
const task = [auth, project, parameter('taskId'), handlers.task];
const upload = multer({ limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 } });
router.get(taskPath, ...task, handlers.details);
router.post(
  taskPath + '/comments',
  ...task,
  writer,
  validate(
    z.object({
      body: z.string().trim().min(1).max(4000),
      mentions: z.array(id).max(20).default([]),
    }),
  ),
  handlers.comment,
);
router.post(taskPath + '/attachments', ...task, writer, upload.single('file'), handlers.upload);
router.get(
  taskPath + '/attachments/:attachmentId',
  ...task,
  parameter('attachmentId'),
  handlers.attachment,
);
router.get('/workspaces/:workspaceId', auth, workspace, handlers.settings);
router.patch(
  '/workspaces/:workspaceId/members/:memberId',
  auth,
  workspace,
  admin,
  parameter('memberId'),
  validate(z.object({ role: z.enum(['Admin', 'Member', 'Viewer']) })),
  handlers.role,
);
router.post(
  '/workspaces/:workspaceId/invites',
  auth,
  workspace,
  admin,
  validate(
    z.object({
      role: z.enum(['Member', 'Viewer']),
      email: z
        .string()
        .trim()
        .email()
        .max(254)
        .transform((value) => value.toLowerCase())
        .optional(),
    }),
  ),
  handlers.invite,
);
router.post(
  '/workspaces/invites/accept',
  auth,
  validate(z.object({ token: z.string().regex(/^[0-9a-f]{64}$/) })),
  handlers.accept,
);
router.get('/users/me', auth, handlers.profile);
router.patch(
  '/users/me',
  auth,
  validate(
    z.object({
      name: z.string().trim().min(1).max(80),
      notifications: z.boolean(),
    }),
  ),
  handlers.updateProfile,
);
router.get('/users/me/notifications', auth, handlers.notifications);
router.patch(
  '/users/me/notifications/:notificationId',
  auth,
  parameter('notificationId'),
  handlers.read,
);
router.get('/analytics/:projectId', auth, project, handlers.analytics);
module.exports = router;
