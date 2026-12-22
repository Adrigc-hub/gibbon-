const assert = require('node:assert/strict');
const test = require('node:test');
const {
  AUTO_REPLY_DEFINITIONS,
  DEFAULT_AUTO_REPLIES,
  loadAutoReplies,
  matchAutoReply
} = require('./auto-replies');

test('keeps only the four requested editable auto-replies', () => {
  assert.equal(AUTO_REPLY_DEFINITIONS.length, 4);
  for (const key of ['beta_how', 'staff_how', 'staff_apply_where', 'applications_when']) {
    assert.ok(Object.hasOwn(DEFAULT_AUTO_REPLIES, key));
  }
  assert.equal(new Set(AUTO_REPLY_DEFINITIONS.map(({ key }) => key)).size, 4);
  for (const { key } of AUTO_REPLY_DEFINITIONS) {
    assert.ok(DEFAULT_AUTO_REPLIES[key]);
  }
});

test('recognizes specific beta, mod, staff application, and application timing questions', () => {
  assert.equal(matchAutoReply('Where do I apply for mod?'), 'staff_apply_where');
  assert.equal(matchAutoReply('where do u apply for staff'), 'staff_apply_where');
  assert.equal(matchAutoReply('when do apps come'), 'applications_when');
  assert.equal(matchAutoReply('When are beta apps open?'), 'applications_when');
  assert.equal(matchAutoReply('how to get mod'), 'staff_how');
  assert.equal(matchAutoReply('how to get beta'), 'beta_how');
});

test('does not reply to a bare topic word, thanks, or unrelated messages', () => {
  assert.equal(matchAutoReply('beta'), null);
  assert.equal(matchAutoReply('this beta was fun'), null);
  assert.equal(matchAutoReply('thank you'), null);
  assert.equal(matchAutoReply('I like this game'), null);
});

test('drops removed replies from saved configuration but preserves edits to retained replies', () => {
  const savedReplies = loadAutoReplies({
    beta_how: 'Custom Beta instructions',
    thank_you: 'Removed reply',
    release: 'Removed reply'
  });
  assert.equal(savedReplies.beta_how, 'Custom Beta instructions');
  assert.equal(Object.keys(savedReplies).length, 4);
  assert.equal(Object.hasOwn(savedReplies, 'thank_you'), false);
  assert.equal(Object.hasOwn(savedReplies, 'release'), false);
  assert.equal(Object.keys(loadAutoReplies(null)).length, 4);
  assert.equal(Object.keys(loadAutoReplies([])).length, 4);
});
