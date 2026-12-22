const assert = require('node:assert/strict');
const test = require('node:test');
const { addGuildWarning } = require('./moderation-warnings');

test('warnings are numbered and isolated by guild and member', () => {
  const warnings = {};
  const first = addGuildWarning(warnings, 'guild-a', 'user-a', {
    reason: 'Spam',
    moderatorId: 'mod-a',
    createdAt: '2026-01-01T00:00:00.000Z'
  });
  const second = addGuildWarning(warnings, 'guild-a', 'user-a', {
    reason: 'Flooding',
    moderatorId: 'mod-b',
    createdAt: '2026-01-02T00:00:00.000Z'
  });
  addGuildWarning(warnings, 'guild-b', 'user-a', { reason: 'Different server' });

  assert.equal(first.warning.id, 1);
  assert.equal(second.warning.id, 2);
  assert.equal(second.count, 2);
  assert.equal(warnings['guild-a:user-a'].length, 2);
  assert.equal(warnings['guild-b:user-a'].length, 1);
  assert.equal(warnings['guild-a:unknown'], undefined);
});
