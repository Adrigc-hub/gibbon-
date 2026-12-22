const assert = require('node:assert/strict');
const test = require('node:test');
const {
  AUTO_REPLY_DEFINITIONS,
  DEFAULT_AUTO_REPLIES,
  matchAutoReply
} = require('./auto-replies');

test('adds 75 editable replies and retains the original four keys', () => {
  assert.equal(AUTO_REPLY_DEFINITIONS.length, 79);
  for (const key of ['beta_how', 'staff_how', 'release', 'beg_role']) {
    assert.ok(Object.hasOwn(DEFAULT_AUTO_REPLIES, key));
  }
  assert.equal(new Set(AUTO_REPLY_DEFINITIONS.map(({ key }) => key)).size, 79);
  for (const { key } of AUTO_REPLY_DEFINITIONS) {
    assert.ok(DEFAULT_AUTO_REPLIES[key]);
  }
});

test('recognizes staff application and application timing questions', () => {
  assert.equal(matchAutoReply('Where do I apply for mod?'), 'staff_apply_where');
  assert.equal(matchAutoReply('where do u apply for staff'), 'staff_apply_where');
  assert.equal(matchAutoReply('when do apps come'), 'applications_when');
  assert.equal(matchAutoReply('When are beta apps open?'), 'beta_apps_when');
  assert.equal(matchAutoReply('how to get mod'), 'staff_how');
  assert.equal(matchAutoReply('how to get beta'), 'beta_how');
});

test('keeps auto-replies quiet for unrelated messages', () => {
  assert.equal(matchAutoReply('I like this game'), null);
});
