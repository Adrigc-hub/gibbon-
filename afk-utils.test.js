const assert = require('node:assert/strict');
const test = require('node:test');
const {
  addPendingAfkMessage,
  createAfkButtonId,
  createAfkNickname,
  formatAfkNotice,
  formatAfkReturn,
  parseAfkButtonId
} = require('./afk-utils');

test('AFK nickname is prefixed once and fits Discord nickname limit', () => {
  assert.equal(createAfkNickname('Member'), '[AFK] Member');
  assert.equal(createAfkNickname('[AFK] Member'), '[AFK] Member');
  assert.equal(createAfkNickname('A very long display name that is over the limit').length, 32);
});

test('AFK messages and return summaries mention the member and senders', () => {
  assert.match(formatAfkNotice('123', 'taking a break'), /<@123> is AFK right now because: taking a break/);
  assert.equal(formatAfkReturn('123', []), 'Welcome back, <@123>!');
  assert.match(formatAfkReturn('123', [{ authorId: '456' }]), /<@456> texted you while you were AFK/);
  assert.match(formatAfkReturn('123', [{ authorId: '456' }, { authorId: '789' }]), /<@456>, <@789> texted you/);
  assert.match(formatAfkReturn('123', [], 2), /2 older message/);
});

test('AFK notifications are deduplicated and message buttons are limited to valid Discord IDs', () => {
  const afk = {};
  const pending = { authorId: '1', channelId: '2', messageId: '3' };
  addPendingAfkMessage(afk, pending);
  addPendingAfkMessage(afk, pending);
  assert.equal(afk.pendingMessages.length, 1);
  for (let index = 0; index < 26; index += 1) {
    addPendingAfkMessage(afk, { authorId: '1', channelId: '2', messageId: `${index + 10}` });
  }
  assert.equal(afk.pendingMessages.length, 25);
  assert.equal(afk.missedMessages, 2);
  const customId = createAfkButtonId('1', '2', '3');
  assert.deepEqual(parseAfkButtonId(customId), { userId: '1', channelId: '2', messageId: '3' });
  assert.equal(parseAfkButtonId('afk-message:bad:id'), null);
});
