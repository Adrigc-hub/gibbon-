const AFK_BUTTON_PREFIX = 'afk-message';
const MAX_PENDING_MESSAGES = 25;

function createAfkNickname(displayName) {
  const name = String(displayName || 'Member').replace(/^\[afk\]\s*/i, '').trim() || 'Member';
  return `[AFK] ${name}`.slice(0, 32);
}

function afkKey(guildId, userId) {
  return `${guildId}:${userId}`;
}

function formatAfkNotice(userId, reason) {
  return `<@${userId}> is AFK right now because: ${reason}. They’ll be notified when they come back.`;
}

function formatAfkReturn(userId, pendingMessages, missedMessages = 0) {
  const authors = [...new Set(pendingMessages.map(({ authorId }) => authorId))];
  const people = authors.map((authorId) => `<@${authorId}>`).join(', ');
  const welcome = authors.length
    ? `Welcome back, <@${userId}>! ${people} texted you while you were AFK.`
    : `Welcome back, <@${userId}>!`;
  return missedMessages
    ? `${welcome}\nI’m showing the 25 most recent messages; ${missedMessages} older message(s) aren’t listed.`
    : welcome;
}

function addPendingAfkMessage(afk, message) {
  const pendingMessages = afk.pendingMessages || [];
  if (pendingMessages.some(({ messageId }) => messageId === message.messageId)) return pendingMessages;
  const updated = [...pendingMessages, message];
  if (updated.length > MAX_PENDING_MESSAGES) {
    afk.missedMessages = (afk.missedMessages || 0) + updated.length - MAX_PENDING_MESSAGES;
  }
  afk.pendingMessages = updated.slice(-MAX_PENDING_MESSAGES);
  return afk.pendingMessages;
}

function createAfkButtonId(userId, channelId, messageId) {
  return `${AFK_BUTTON_PREFIX}:${userId}:${channelId}:${messageId}`;
}

function parseAfkButtonId(customId) {
  const [prefix, userId, channelId, messageId, ...extra] = customId.split(':');
  if (prefix !== AFK_BUTTON_PREFIX || !userId || !channelId || !messageId || extra.length) return null;
  if (![userId, channelId, messageId].every((id) => /^\d{1,20}$/.test(id))) return null;
  return { userId, channelId, messageId };
}

module.exports = {
  addPendingAfkMessage,
  afkKey,
  createAfkButtonId,
  createAfkNickname,
  formatAfkNotice,
  formatAfkReturn,
  parseAfkButtonId
};
