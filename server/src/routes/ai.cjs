const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const { auth, reply, validate } = require('../middleware/http.cjs');
const { project, writer } = require('../middleware/board.cjs');
const { Task } = require('../models/board.cjs');
const { generate } = require('../services/gemini.cjs');

const router = Router();
const limit = rateLimit({
  windowMs: 60000,
  limit: 8,
  keyGenerator: (req) => req.userId,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: { message: 'Too many Gemini requests. Try again in a minute.' } },
});
router.post(
  '/:projectId/subtasks',
  auth,
  project,
  writer,
  limit,
  validate(
    z.object({
      title: z.string().trim().min(1).max(180),
      description: z.string().trim().min(5).max(20000),
    }),
  ),
  async (req, res) => reply(res, await generate('subtasks', req.input)),
);
router.post('/:projectId/summary', auth, project, writer, limit, async (req, res) => {
  const tasks = await Task.find({ projectId: req.project.id })
    .sort({ updatedAt: -1 })
    .limit(100)
    .select('title status priority dueDate -_id')
    .lean();
  return reply(res, await generate('summary', { name: req.project.name, tasks }));
});
module.exports = router;
