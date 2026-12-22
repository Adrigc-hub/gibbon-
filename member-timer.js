function memberTimerProgress(targetCount, currentCount) {
  const remaining = Math.max(0, targetCount - currentCount);
  return `members until announcement: ${remaining}`;
}

function memberTimerReached(targetCount, currentCount) {
  return currentCount >= targetCount;
}

function memberTimerAnnouncement(message) {
  return message;
}

module.exports = {
  memberTimerAnnouncement,
  memberTimerProgress,
  memberTimerReached
};
