export const dayKey = (value) => (value ? value.slice(0, 10) : 'No due date');

export function groupTasksByDate(tasks) {
  return tasks.reduce((groups, task) => {
    const key = dayKey(task.dueDate);
    (groups[key] ||= []).push(task);
    return groups;
  }, {});
}

export function sortDateGroups(groups) {
  return Object.entries(groups).sort(([left], [right]) => {
    if (left === 'No due date') return 1;
    if (right === 'No due date') return -1;
    return left.localeCompare(right);
  });
}
