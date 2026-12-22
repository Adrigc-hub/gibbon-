const AUTO_REPLY_DEFINITIONS = [
  {
    key: 'beta_how',
    title: '🎮 How to Get Beta Access',
    text: 'Beta access is available through an official application when one is open. Watch this server’s announcements and follow the instructions there.',
    matchers: [
      /\bhow to (get|join|apply for|become) (the )?(beta|beta tester|tester)\b/,
      /\bhow (can|do) i (get|join|apply for|become) (the )?(beta|beta tester|tester)\b/,
      /\bwhere (can|do) i apply for (the )?(beta|beta tester|tester)\b/
    ]
  },
  {
    key: 'staff_how',
    title: '🛡️ How to Join the Staff',
    text: 'Moderator and Staff applications open when the team is recruiting. Check this server’s announcements for the official application and instructions.',
    matchers: [
      /\bhow to (get|join|become|apply for) (the )?(mod|moderator|staff|helper)\b/,
      /\bhow (can|do) i (get|join|become|apply for) (the )?(mod|moderator|staff|helper)\b/
    ]
  },
  {
    key: 'staff_apply_where',
    title: '📝 Where to Apply for Staff',
    text: 'The official Moderator and Staff applications are shared in this server’s announcements when recruitment is open. Use the instructions there.',
    matchers: [
      /\bwhere do [iu] apply for (the )?(mod|moderator|staff)\b/,
      /\bwhere can i apply for (the )?(mod|moderator|staff)\b/,
      /\bwhere is the (mod|moderator|staff) application\b/,
      /\bwhere can i find the (mod|moderator|staff) application\b/
    ]
  },
  {
    key: 'applications_when',
    title: '⏰ When Applications Open',
    text: 'Applications open when the team is recruiting; there is no fixed schedule. Watch this server’s announcements for the next Beta, Moderator, or Staff application.',
    matchers: [
      /\bwhen do (the )?(apps?|applications?) (come|open|start|begin)\b/,
      /\bwhen (are|is) (the )?(apps?|applications?) (open|coming|opening|available)\b/,
      /\bwhen do (the )?(beta|staff|mod|moderator) (apps?|applications?) (come|open|start|begin)\b/,
      /\bwhen (are|is) (the )?(beta|staff|mod|moderator) (apps?|applications?) (open|coming|opening|available)\b/
    ]
  }
];

const DEFAULT_AUTO_REPLIES = Object.fromEntries(
  AUTO_REPLY_DEFINITIONS.map(({ key, text }) => [key, text])
);

function loadAutoReplies(savedReplies = {}) {
  if (!savedReplies || typeof savedReplies !== 'object' || Array.isArray(savedReplies)) {
    savedReplies = {};
  }
  return Object.fromEntries(
    AUTO_REPLY_DEFINITIONS.map(({ key }) => [
      key,
      savedReplies[key] ?? DEFAULT_AUTO_REPLIES[key]
    ])
  );
}

function matchAutoReply(content) {
  const normalized = content.toLowerCase().replace(/[^\w\s?]/g, ' ').replace(/\s+/g, ' ').trim();
  return AUTO_REPLY_DEFINITIONS.find(({ matchers }) =>
    matchers.some((matcher) => matcher.test(normalized))
  )?.key || null;
}

module.exports = {
  AUTO_REPLY_DEFINITIONS,
  DEFAULT_AUTO_REPLIES,
  loadAutoReplies,
  matchAutoReply
};
