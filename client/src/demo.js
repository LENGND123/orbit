const people = [
  { _id: 'maya', name: 'Maya Chen' },
  { _id: 'noah', name: 'Noah Williams' },
  { _id: 'leila', name: 'Leila Haddad' },
];
const columns = ['Backlog', 'In progress', 'In review', 'Done'].map((name, index) => ({
  name,
  _id: 'demo-' + index,
  status: ['todo', 'active', 'active', 'done'][index],
}));
const cards = [
  [0, 'Write the launch announcement', 'Writing', 'Normal', 'maya'],
  [0, 'Plan the beta feedback sessions', 'Research', 'Low', 'leila'],
  [0, 'Outline the help center', 'Writing', 'Normal', 'noah'],
  [1, 'Build the signup flow', 'Engineering', 'High', 'noah'],
  [1, 'Design the project overview', 'Design', 'Normal', 'maya'],
  [2, 'Review onboarding copy', 'Writing', 'High', 'leila'],
  [2, 'Check keyboard navigation', 'Engineering', 'Normal', 'noah'],
  [3, 'Map the first-run experience', 'Design', 'Normal', 'maya'],
  [3, 'Interview three beta teams', 'Research', 'Normal', 'leila'],
];
export const demo = {
  project: { _id: 'demo', name: 'Studio launch' },
  workspace: {
    name: 'Fieldwork Studio',
    members: people.map((user) => ({ user, role: 'Member' })),
  },
  role: 'Admin',
  columns,
  tasks: cards.map(([column, title, label, priority, assignedTo], index) => ({
    _id: 'task-' + index,
    columnId: columns[column]._id,
    status: columns[column].status,
    title,
    labels: [label],
    priority,
    assignedTo,
    description: '',
    subtasks: [],
  })),
};
