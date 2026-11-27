const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const { z } = require('zod');
const { User } = require('./models/auth.cjs');
const { Workspace, Project, Column, Task } = require('./models/board.cjs');
const { Activity } = require('./models/collaboration.cjs');

async function seed() {
  if (!process.env.MONGODB_URI || !process.env.SEED_PASSWORD)
    throw new Error('Set MONGODB_URI and SEED_PASSWORD.');
  const password = z
    .string()
    .min(10)
    .refine((value) => Buffer.byteLength(value) <= 72)
    .parse(process.env.SEED_PASSWORD);
  await mongoose.connect(process.env.MONGODB_URI);
  const accounts = [
    ['Maya Chen', 'maya@orbit.example'],
    ['Noah Williams', 'noah@orbit.example'],
    ['Leila Haddad', 'leila@orbit.example'],
  ];
  const users = await Promise.all(
    accounts.map(async ([name, email]) =>
      User.findOneAndUpdate(
        { email },
        {
          $setOnInsert: { email, name, password: await bcrypt.hash(password, 12) },
        },
        { upsert: true, new: true },
      ),
    ),
  );
  const workspace = await Workspace.findOneAndUpdate(
    { name: 'Fieldwork Studio', 'members.user': users[0].id },
    {
      $setOnInsert: {
        name: 'Fieldwork Studio',
        members: users.map((user, index) => ({ user: user.id, role: index ? 'Member' : 'Admin' })),
      },
    },
    { upsert: true, new: true },
  );
  const board = await Project.findOneAndUpdate(
    { name: 'Studio launch', workspaceId: workspace.id },
    {},
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  const lanes = await Promise.all(
    [
      ['Backlog', 'todo'],
      ['In progress', 'active'],
      ['In review', 'active'],
      ['Done', 'done'],
    ].map(([name, status], position) =>
      Column.findOneAndUpdate(
        { name, projectId: board.id },
        { $setOnInsert: { name, status, position, projectId: board.id } },
        { upsert: true, new: true },
      ),
    ),
  );
  const records = [
    [0, 'Write the launch announcement', 'Writing', 'Normal', 0],
    [0, 'Plan the beta feedback sessions', 'Research', 'Low', 2],
    [0, 'Outline the help center', 'Writing', 'Normal', 1],
    [1, 'Build the signup flow', 'Engineering', 'High', 1],
    [1, 'Design the project overview', 'Design', 'Normal', 0],
    [2, 'Review onboarding copy', 'Writing', 'High', 2],
    [2, 'Check keyboard navigation', 'Engineering', 'Normal', 1],
    [3, 'Map the first-run experience', 'Design', 'Normal', 0],
    [3, 'Interview three beta teams', 'Research', 'Normal', 2],
  ];
  for (const [index, [lane, title, label, priority, member]] of records.entries()) {
    const task = await Task.findOneAndUpdate(
      { projectId: board.id, title },
      {
        $setOnInsert: {
          projectId: board.id,
          title,
          columnId: lanes[lane].id,
          status: lanes[lane].status,
          position: (index + 1) * 1024,
          labels: [label],
          priority,
          assignedTo: users[member].id,
        },
      },
      { upsert: true, new: true },
    );
    await Activity.findOneAndUpdate(
      { projectId: board.id, taskId: task.id, action: 'created' },
      {
        $setOnInsert: { actor: users[member].id, title, status: task.status },
      },
      { upsert: true },
    );
  }
  console.log(
    'Seeded Fieldwork Studio. Sign in with maya@orbit.example and the initial SEED_PASSWORD.',
  );
}

seed()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
