const assert = require('node:assert/strict');
const test = require('node:test');
const {
  memberTimerEmbedText,
  memberTimerReached
} = require('./member-timer');

test('member timer counts joins and leaves until the target is reached', () => {
  assert.equal(memberTimerReached(100, 99), false);
  assert.equal(memberTimerReached(100, 100), true);
  assert.equal(memberTimerReached(100, 101), true);
  assert.match(memberTimerEmbedText(100, 68, 'We hit the milestone!'), /68\/100 members/);
  assert.match(memberTimerEmbedText(100, 100, 'We hit the milestone!'), /Milestone reached/);
});
