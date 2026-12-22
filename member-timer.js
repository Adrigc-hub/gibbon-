function memberTimerProgress(currentCount) {
  return `members until announcement: ${currentCount}`;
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
