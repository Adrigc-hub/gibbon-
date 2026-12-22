function addGuildWarning(warnings, guildId, userId, warning) {
  const key = `${guildId}:${userId}`;
  const userWarnings = Array.isArray(warnings[key]) ? warnings[key] : [];
  const record = {
    ...warning,
    id: userWarnings.length + 1
  };
  warnings[key] = [...userWarnings, record];
  return { warning: record, count: warnings[key].length };
}

module.exports = {
  addGuildWarning
};
