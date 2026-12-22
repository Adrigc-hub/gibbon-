const assert = require('node:assert/strict');
const test = require('node:test');
const {
  memberTimerAnnouncement,
  memberTimerProgress,
  memberTimerReached
} = require('./member-timer');

test('member timer counts joins and leaves until the target is reached', () => {
  assert.equal(memberTimerReached(100, 99), false);
  assert.equal(memberTimerReached(100, 100), true);
  assert.equal(memberTimerReached(100, 101), true);
  assert.equal(memberTimerProgress(68), 'members until announcement: 68');
  assert.equal(memberTimerAnnouncement('@everyone We hit the milestone!'), '@everyone We hit the milestone!');
});
