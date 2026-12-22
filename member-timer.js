function memberTimerProgress(targetCount, currentCount, message) {
  return `${message}\n\n**Progress:** ${currentCount}/${targetCount} members`;
}

function memberTimerReached(targetCount, currentCount) {
  return currentCount >= targetCount;
}

function memberTimerEmbedText(targetCount, currentCount, message) {
  if (memberTimerReached(targetCount, currentCount)) {
    return `${message}\n\n**Milestone reached:** ${currentCount}/${targetCount} members`;
  }
  return memberTimerProgress(targetCount, currentCount, message);
}

module.exports = {
  memberTimerEmbedText,
  memberTimerProgress,
  memberTimerReached
};
