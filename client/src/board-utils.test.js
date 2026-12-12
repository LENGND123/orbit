import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { groupTasksByDate, sortDateGroups } from './board-utils.js';

describe('calendar grouping', () => {
  test('groups tasks by UTC due date and keeps undated work', () => {
    const groups = groupTasksByDate([
      { title: 'A', dueDate: '2027-01-03T00:00:00.000Z' },
      { title: 'B', dueDate: null },
      { title: 'C', dueDate: '2027-01-03T12:00:00.000Z' },
    ]);
    assert.equal(groups['2027-01-03'].length, 2);
    assert.equal(groups['No due date'][0].title, 'B');
  });

  test('sorts undated tasks after dated groups', () => {
    assert.deepEqual(
      sortDateGroups({ 'No due date': [], '2027-02-01': [], '2027-01-01': [] }).map(([key]) => key),
      ['2027-01-01', '2027-02-01', 'No due date'],
    );
  });
});
