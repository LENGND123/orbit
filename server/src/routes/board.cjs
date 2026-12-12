const { Router } = require('express');
const { z } = require('zod');
const { auth, validate } = require('../middleware/http.cjs');
const { project, workspace, writer, validId } = require('../middleware/board.cjs');
const actions = require('../controllers/board.cjs');
const { serialize } = require('../services/project-write.cjs');

const router = Router();
const id = z.string().regex(validId);
const name = z.object({ name: z.string().trim().min(1).max(80) });
const fields = z.object({
  title: z.string().trim().min(1).max(180),
  description: z.string().max(20000).optional(),
  priority: z.enum(['Low', 'Normal', 'High', 'Urgent']).optional(),
  dueDate: z.string().datetime().nullable().optional(),
  assignedTo: id.nullable().optional(),
  labels: z.array(z.string().trim().min(1).max(30)).max(12).optional(),
  subtasks: z
    .array(z.object({ title: z.string().trim().min(1).max(180), done: z.boolean() }))
    .max(50)
    .optional(),
});
const paging = z.object({
  offset: z.coerce.number().int().min(0).max(100000).default(0),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});
const page = (req, res, next) => {
  req.page = paging.parse(req.query);
  next();
};
const boardQuery = paging.extend({
  q: z.string().trim().max(100).optional(),
  priority: z.enum(['Low', 'Normal', 'High', 'Urgent']).optional(),
  assignee: id.optional(),
  label: z.string().trim().min(1).max(30).optional(),
  due: z.enum(['overdue']).optional(),
});

router.get('/workspaces', auth, page, actions.workspaces);
router.post('/workspaces', auth, validate(name), actions.createWorkspace);
router.post(
  '/workspaces/:workspaceId/projects',
  auth,
  workspace,
  writer,
  validate(name),
  actions.createProject,
);
router.get(
  '/projects/:projectId',
  auth,
  project,
  (req, res, next) => {
    req.page = boardQuery.parse(req.query);
    next();
  },
  actions.board,
);
router.post(
  '/projects/:projectId/columns',
  auth,
  project,
  writer,
  validate(name.extend({ status: z.enum(['todo', 'active', 'done']) })),
  serialize(actions.createColumn),
);
router.put(
  '/projects/:projectId/columns/order',
  auth,
  project,
  writer,
  validate(z.object({ ids: z.array(id).min(1).max(24) })),
  serialize(actions.orderColumns),
);
router.post(
  '/projects/:projectId/tasks',
  auth,
  project,
  writer,
  validate(fields.extend({ columnId: id })),
  serialize(actions.createTask),
);
router.patch(
  '/projects/:projectId/tasks/:taskId',
  auth,
  project,
  writer,
  validate(fields.partial()),
  actions.editTask,
);
router.post(
  '/projects/:projectId/tasks/:taskId/archive',
  auth,
  project,
  writer,
  validate(z.object({ archived: z.boolean() })),
  serialize(actions.archiveTask),
);
router.post(
  '/projects/:projectId/tasks/:taskId/move',
  auth,
  project,
  writer,
  validate(z.object({ columnId: id, beforeId: id.nullable() })),
  serialize(actions.moveTask),
);
module.exports = router;
