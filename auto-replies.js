const AUTO_REPLY_DEFINITIONS = [
  {
    key: 'beta_how',
    title: '🎮 How to Join the Beta',
    text: 'Beta applications open periodically. Keep an eye on this server’s announcements for application dates and instructions. When applications are open, follow the instructions in the announcement. Please don’t ask staff for a Beta role—thanks for understanding!',
    matchers: [
      /\b(how|where|what)\b.*\b(beta|beta tester|tester)\b/,
      /\b(beta|beta tester|tester)\b.*\b(how|join|get|become|apply|applications?)\b/,
      /\b(can i|could i|i want to|i wanna)\b.*\b(join|get|become|apply for|be a)\b.*\b(beta|beta tester|tester)\b/
    ]
  },
  {
    key: 'staff_how',
    title: '🛡️ How to Join the Staff',
    text: 'Staff applications open periodically. Keep an eye on this server’s announcements for application dates and instructions. When applications are open, follow the instructions in the announcement.',
    matchers: [/\bhow\b.*\b(get|join|become)\b.*\b(mod|moderator|staff|helper|admin)\b/]
  },
  {
    key: 'release',
    title: '📅 Release Date Update',
    text: 'There isn’t an official release date yet. Please check the announcements channel for the latest news.',
    matchers: [/\b(when|release|date|launch|come out|drop)\b.*\b(game|release|launch|out)\b/]
  },
  {
    key: 'beg_role',
    title: '💬 About Role Requests',
    text: 'Please don’t ask for Beta or Staff roles. Applications open from time to time—watch the announcements channel and follow the instructions when they do.',
    matchers: [
      /\b(can i|could i|pls|please|give me)\b.*\b(beta|mod|moderator|staff|tester|helper)\b/,
      /^(beta|mod|moderator|staff)\s*\?$/
    ]
  },
  {
    key: 'staff_apply_where',
    title: '📝 Where to Apply for Staff',
    text: 'Moderator and Staff applications are announced in this server. Check the announcements channel for the official application link and instructions; please avoid unofficial links.',
    matchers: [
      /\bwhere\b.*\b(apply|application|sign up)\b.*\b(mod|moderator|staff)\b/,
      /\bwhere\b.*\b(mod|moderator|staff)\b.*\b(apply|application|join)\b/,
      /\b(apply|application)\b.*\b(mod|moderator|staff)\b/
    ]
  },
  {
    key: 'applications_when',
    title: '⏰ When Applications Open',
    text: 'Applications open when the team is recruiting. There is no fixed schedule, so watch the announcements channel for updates.',
    matchers: [
      /\bwhen\b.*\b(apps?|applications?)\b/,
      /\b(apps?|applications?)\b.*\b(when|open|come|start|available)\b/
    ]
  },
  {
    key: 'staff_apps_open',
    title: '🛡️ Staff Applications',
    text: 'Staff applications may not always be open. Check the announcements channel for the current status and official instructions.',
    matchers: [/\b(staff|mod|moderator)\b.*\b(apps?|applications?)\b.*\b(open|closed|available)\b/]
  },
  {
    key: 'beta_apps_when',
    title: '🎮 Beta Applications',
    text: 'Beta applications open from time to time. Watch the announcements channel for the next application window.',
    matchers: [/\b(beta|tester)\b.*\b(apps?|applications?)\b.*\b(when|open|come|start|available)\b/]
  },
  {
    key: 'apply_link',
    title: '🔗 Official Application Link',
    text: 'The official application link is shared in the announcements channel when applications are open. Use only links posted by the server team.',
    matchers: [/\b(application|apply|apps?)\b.*\b(link|url)\b/, /\b(link|url)\b.*\b(apply|application|staff|mod)\b/]
  },
  {
    key: 'apps_closed',
    title: '🚪 Applications Are Closed',
    text: 'If there is no current application announcement, applications are closed for now. Please wait for the next official update.',
    matchers: [/\b(apps?|applications?)\b.*\b(closed|not open|unavailable)\b/]
  },
  {
    key: 'app_requirements',
    title: '📋 Application Requirements',
    text: 'Requirements are listed in each official application announcement. Please read them carefully before applying.',
    matchers: [/\b(apply|application)\b.*\b(requirements?|qualifications?)\b/, /\b(requirements?|qualifications?)\b.*\b(apply|application|staff)\b/]
  },
  {
    key: 'staff_age',
    title: '🔞 Staff Age Requirements',
    text: 'Any age requirement will be stated in the official application. Please check that announcement rather than guessing.',
    matchers: [/\b(how old|age|minimum age)\b.*\b(staff|mod|moderator|apply|application)\b/]
  },
  {
    key: 'staff_experience',
    title: '🧰 Staff Experience',
    text: 'Prior moderation experience may be helpful, but the official application explains what the team currently needs.',
    matchers: [/\b(experience|experienced)\b.*\b(staff|mod|moderator|apply)\b/]
  },
  {
    key: 'staff_duties',
    title: '🛡️ Staff Responsibilities',
    text: 'Staff help keep the community welcoming, answer questions, and enforce server rules. Exact duties depend on the role.',
    matchers: [/\b(what do|what does|duties|responsibilities)\b.*\b(staff|mods?|moderators?|helpers?)\b/]
  },
  {
    key: 'staff_decision_time',
    title: '⌛ Application Review Time',
    text: 'Application reviews can take time. Please be patient and wait for a response through the official channel listed in the application.',
    matchers: [/\b(how long|when)\b.*\b(hear back|response|reply|decision)\b.*\b(app|application|staff|mod)\b/]
  },
  {
    key: 'application_status',
    title: '📨 Application Status',
    text: 'Please use the contact method listed in the application announcement to ask about your submission. Avoid sending repeated messages to individual staff.',
    matchers: [/\b(check|know|see|ask about)\b.*\b(my|the)\b.*\b(app|application)\b.*\b(status|review|submitted)\b/]
  },
  {
    key: 'application_rejected',
    title: '💌 Application Update',
    text: 'Thanks for applying. If you weren’t selected, please respect the decision and watch for future recruitment announcements.',
    matchers: [/\b(rejected|denied|declined|didn't get|did not get)\b.*\b(app|application|staff|mod)\b/]
  },
  {
    key: 'reapply',
    title: '🔄 Applying Again',
    text: 'You can apply again when a new application window opens, as long as you meet the requirements in that announcement.',
    matchers: [/\b(reapply|apply again|another application)\b/]
  },
  {
    key: 'staff_interview',
    title: '🎙️ Staff Interviews',
    text: 'If interviews are part of recruitment, the team will explain that in the application instructions or contact you through the official method.',
    matchers: [/\b(interview|voice interview)\b.*\b(staff|mod|moderator|application)\b/]
  },
  {
    key: 'staff_training',
    title: '📚 Staff Training',
    text: 'Any training for new team members is explained after selection. Please check the application announcement for role details.',
    matchers: [/\b(training|train)\b.*\b(staff|mod|moderator|helper)\b/]
  },
  {
    key: 'staff_contact',
    title: '📬 Contacting Staff',
    text: 'Please use the appropriate support channel or ticket system. Don’t repeatedly ping or DM staff for application updates.',
    matchers: [/\b(dm|message|contact|ping)\b.*\b(staff|mods?|moderators?)\b/]
  },
  {
    key: 'report_staff',
    title: '🚩 Reporting a Concern',
    text: 'If you have a concern about a staff member, contact the server owner or use the designated private report channel. Share facts respectfully.',
    matchers: [/\b(report|complaint|problem)\b.*\b(staff|mod|moderator)\b/]
  },
  {
    key: 'helper_role',
    title: '🤝 Helper Role',
    text: 'Helper roles are assigned by the team when needed. Watch announcements for any official opening and its requirements.',
    matchers: [/\b(how|where|can i)\b.*\b(helper|support team)\b/]
  },
  {
    key: 'beta_access',
    title: '🔑 Beta Access',
    text: 'Beta access is provided only through official announcements and the current application process. A role or key is not guaranteed.',
    matchers: [/\b(beta|tester)\b.*\b(access|key|invite|code)\b/]
  },
  {
    key: 'beta_requirements',
    title: '🧪 Beta Tester Requirements',
    text: 'The current Beta application lists the requirements. Please wait for an official announcement before applying.',
    matchers: [/\b(beta|tester)\b.*\b(requirements?|qualifications?)\b/]
  },
  {
    key: 'beta_open',
    title: '🚦 Is the Beta Open?',
    text: 'Check the announcements channel to see whether Beta applications are open right now.',
    matchers: [/\b(is|are)\b.*\b(beta|applications?)\b.*\b(open|available)\b/, /\b(beta|apps?)\b.*\b(open right now|open rn)\b/]
  },
  {
    key: 'beta_key',
    title: '🗝️ Beta Key Help',
    text: 'Beta keys or access details are shared only through official server announcements. Don’t trust keys offered by strangers.',
    matchers: [/\b(beta key|beta code|access code)\b/]
  },
  {
    key: 'beta_feedback',
    title: '📝 Beta Feedback',
    text: 'Please share Beta feedback in the designated feedback channel and include clear steps or examples when possible.',
    matchers: [/\b(beta|test)\b.*\b(feedback|suggestion|opinion)\b/]
  },
  {
    key: 'bug_report',
    title: '🐛 Reporting a Bug',
    text: 'Post bugs in the designated bug-report channel. Include what happened, what you expected, and steps to reproduce it.',
    matchers: [/\b(report|found|see)\b.*\b(bug|glitch|issue)\b/]
  },
  {
    key: 'crash_help',
    title: '💥 Crash Help',
    text: 'If the game crashes, note your device and what you were doing, then report it in the support or bug-report channel.',
    matchers: [/\b(game|beta|app)\b.*\b(crash|crashing|crashed)\b/]
  },
  {
    key: 'suggestions',
    title: '💡 Suggestions',
    text: 'Share suggestions in the designated suggestions channel so the team can find and review them.',
    matchers: [/\b(where|how)\b.*\b(suggestion|suggest|idea|feature request)\b/]
  },
  {
    key: 'platforms',
    title: '📱 Supported Platforms',
    text: 'Supported platforms and device requirements are shared in official game announcements. Check those for the latest information.',
    matchers: [/\b(what|which)\b.*\b(platform|device|console|phone)\b/, /\b(available|work)\b.*\b(android|ios|iphone|pc|computer|console)\b/]
  },
  {
    key: 'server_rules',
    title: '📜 Server Rules',
    text: 'Please read the rules channel before chatting. If anything is unclear, ask politely in the appropriate help channel.',
    matchers: [/\b(where|what)\b.*\brules?\b/]
  },
  {
    key: 'server_invite',
    title: '🔗 Server Invite',
    text: 'Use the official invite shared by the server team. Be careful with links sent by people you don’t know.',
    matchers: [/\b(server|discord)\b.*\b(invite|link)\b/]
  },
  {
    key: 'support',
    title: '🆘 Getting Support',
    text: 'Please ask in the support channel or open a ticket if one is available. Include enough detail for members to help.',
    matchers: [/\b(where|how)\b.*\b(get|ask for|find)\b.*\b(help|support)\b/]
  },
  {
    key: 'account_security',
    title: '🔒 Account Safety',
    text: 'Never share your password, verification codes, or account tokens. Staff will not need your password to help you.',
    matchers: [/\b(account|discord)\b.*\b(hacked|stolen|security|password)\b/]
  },
  {
    key: 'scam_warning',
    title: '⚠️ Scam Warning',
    text: 'Be cautious of free-role, free-key, or payment offers from strangers. Use official links and report suspicious messages to staff.',
    matchers: [/\b(scams?|scammed|suspicious link|free nitro|free beta)\b/]
  },
  {
    key: 'role_request',
    title: '🏷️ Server Roles',
    text: 'Some roles may be self-assignable in the roles channel. Staff-only roles are granted by the team; please don’t request them.',
    matchers: [/\b(get|choose|select|change)\b.*\b(server )?roles?\b/]
  },
  {
    key: 'nickname',
    title: '✏️ Changing Your Name',
    text: 'You can change your server nickname from the member menu if the server allows it. Keep it respectful and follow the rules.',
    matchers: [/\b(change|edit|set)\b.*\b(nickname|server name|display name)\b/]
  },
  {
    key: 'ping_staff',
    title: '🔔 Please Don’t Spam-Ping',
    text: 'Please don’t repeatedly ping staff. Ask once in the right channel and give the team time to respond.',
    matchers: [/\b(ping|tag|mention)\b.*\b(staff|mod|moderator|admin)\b.*\b(reply|answer|help)\b/]
  },
  {
    key: 'update_news',
    title: '📰 Game Updates',
    text: 'Game updates are posted in the announcements channel. Turn on notifications there if you don’t want to miss them.',
    matchers: [/\b(when|where)\b.*\b(update|patch|news)\b/]
  },
  {
    key: 'game_cost',
    title: '💵 Game Price',
    text: 'Please check official announcements for confirmed pricing. Don’t rely on rumors or unofficial payment links.',
    matchers: [/\b(game|it)\b.*\b(free|cost|price|paid)\b/]
  },
  {
    key: 'download_link',
    title: '⬇️ Download Link',
    text: 'Download links will be posted in official announcements when available. Avoid unofficial files and links.',
    matchers: [/\b(download|install)\b.*\b(link|game|beta)\b/]
  },
  {
    key: 'game_progress',
    title: '🛠️ Development Progress',
    text: 'The team shares progress when there is news ready. Please check announcements and be patient between updates.',
    matchers: [/\b(progress|development|dev update)\b.*\b(game|release|update)?\b/]
  },
  {
    key: 'events',
    title: '🎉 Community Events',
    text: 'Community events are announced in the announcements channel. Keep an eye out for dates and participation details.',
    matchers: [/\b(when|where)\b.*\b(events?|tournaments?)\b/]
  },
  {
    key: 'giveaways',
    title: '🎁 Giveaways',
    text: 'Official giveaways are announced by the server team. Never pay or share account details to claim a prize.',
    matchers: [/\b(giveaway|giveaways|prize|winner)\b/]
  },
  {
    key: 'bot_commands',
    title: '🤖 Bot Commands',
    text: 'Check the pinned bot guide for available commands. If you need help with a bot feature, ask in the support channel.',
    matchers: [/\b(bot|gibbon)\b.*\b(commands?|what can you do)\b/]
  },
  {
    key: 'appeal',
    title: '⚖️ Moderation Appeal',
    text: 'If you want to appeal a moderation action, contact the server owner or follow the appeal instructions in the rules.',
    matchers: [/\b(appeal|appealing)\b.*\b(ban|timeout|warn|mute|moderation)\b/]
  },
  {
    key: 'timeout_help',
    title: '⏳ Timeout Help',
    text: 'If you think a timeout was a mistake, wait for it to end and contact the moderators calmly through the proper channel.',
    matchers: [/\b(timeout|muted)\b.*\b(why|appeal|remove|help)\b/]
  },
  {
    key: 'ticket',
    title: '🎫 Support Tickets',
    text: 'Open a support ticket if the server has a ticket system. Please make one ticket per issue and be patient for a reply.',
    matchers: [/\b(open|make|create)\b.*\b(ticket)\b/]
  },
  {
    key: 'voice_chat',
    title: '🎙️ Voice Chat',
    text: 'Please follow the voice-channel rules and be respectful of everyone speaking. Use text chat if you need help.',
    matchers: [/\b(voice chat|voice channel|mic|microphone)\b/]
  },
  {
    key: 'spoilers',
    title: '🤫 Spoiler Reminder',
    text: 'Please use spoiler formatting and the correct channel for story or gameplay spoilers.',
    matchers: [/\b(spoiler|spoilers)\b/]
  },
  {
    key: 'thank_you',
    title: '💚 You’re Welcome',
    text: 'You’re welcome! Glad we could help.',
    matchers: [/\b(thanks|thank you|thx|ty)\b.*\b(help|answer|info)?\b/]
  },
  {
    key: 'apps_announcement',
    title: '📢 Application Announcements',
    text: 'Application openings are announced here. Check the pinned messages and announcements channel for details.',
    matchers: [/\b(where|how)\b.*\b(see|find|get)\b.*\b(apps?|applications?)\b/]
  },
  {
    key: 'how_get_mod',
    title: '🛡️ How to Become a Moderator',
    text: 'Moderator openings are announced through the official application process. Check the announcements channel and wait for a Staff or Moderator application to open.',
    matchers: [/\bhow\b.*\b(get|become|join|be)\b.*\b(mod|moderator|staff)\b/, /\bcan i\b.*\bbecome\b.*\b(mod|moderator|staff)\b/]
  },
  {
    key: 'how_get_beta',
    title: '🎮 How to Get Beta Access',
    text: 'Beta access is available through an official application when one is open. Watch announcements and follow only the server’s posted instructions.',
    matchers: [/\bhow\b.*\b(get|join|become|be)\b.*\b(beta|tester)\b/, /\bcan i\b.*\b(beta|tester)\b/]
  },
  {
    key: 'trial_mod',
    title: '🧭 Trial Moderator Roles',
    text: 'Any trial or temporary Moderator role is assigned by the server team. It cannot be purchased or requested.',
    matchers: [/\b(trial|temporary|trainee)\b.*\b(mod|moderator|staff)\b/]
  },
  {
    key: 'staff_volunteer',
    title: '🤝 Volunteering for Staff',
    text: 'The team accepts staff applications only during official recruitment periods. Volunteer interest can wait until an announcement opens.',
    matchers: [/\b(volunteer|help out)\b.*\b(staff|mod|moderator)\b/]
  },
  {
    key: 'moderation_application',
    title: '⚖️ Moderation Application',
    text: 'For a moderation application, read the official announcement and answer honestly. There is no special shortcut or private form.',
    matchers: [/\b(moderation|moderator|mod)\b.*\b(application|apply|apply for)\b/]
  },
  {
    key: 'staff_response',
    title: '📬 Waiting for a Staff Answer',
    text: 'Staff responses take time. Please avoid repeated pings or DMs and wait for the contact method listed in the application.',
    matchers: [/\b(staff|mod|moderator)\b.*\b(reply|respond|answer)\b/]
  },
  {
    key: 'partner_application',
    title: '🤝 Partner Applications',
    text: 'Partner requirements are separate from staff applications. Check the partnership or server announcement channel for current details.',
    matchers: [/\b(partner|partnership)\b.*\b(apply|application|link|open)\b/]
  },
  {
    key: 'creator_application',
    title: '🎨 Creator Applications',
    text: 'Creator and media-team openings will be announced by the server. Only use the official application linked in that announcement.',
    matchers: [/\b(creator|content creator|media team)\b.*\b(apply|application|join)\b/]
  },
  {
    key: 'beta_invite',
    title: '📩 Beta Invitations',
    text: 'Beta invitations are sent through the official process. Do not share account details or trust unsolicited invite links.',
    matchers: [/\b(beta|tester)\b.*\b(invite|invited|dm|direct message)\b/]
  },
  {
    key: 'betatester_requirements',
    title: '🧪 Beta Testing Requirements',
    text: 'Beta testers may need specific devices, activity, or feedback habits. Read the current Beta announcement for exact requirements.',
    matchers: [/\b(beta|tester)\b.*\b(need|require|how much|devices?)\b/]
  },
  {
    key: 'beta_feedback_channel',
    title: '📝 Beta Feedback',
    text: 'Post Beta feedback in the designated testing or feedback channel and include clear details about the issue.',
    matchers: [/\bwhere\b.*\b(send|post|give)\b.*\b(beta|test)\b.*\b(feedback|bug|report)\b/]
  },
  {
    key: 'app_status',
    title: '📊 Application Status',
    text: 'Application decisions are usually shared only through the method stated in the official announcement. Please avoid asking staff repeatedly.',
    matchers: [/\b(my|the)\b.*\b(app|application)\b.*\b(status|accepted|selected|approved|denied)\b/]
  },
  {
    key: 'after_rejection',
    title: '💛 After an Application',
    text: 'If your application was unsuccessful, reflect on the feedback if one is provided and apply again only when a future application opens.',
    matchers: [/\bafter\b.*\b(rejected|denied|declined|not selected)\b/]
  },
  {
    key: 'staff_application_age',
    title: '🔞 Staff Application Age',
    text: 'The minimum age for staff roles is listed in the official application if it applies. Do not assume the age requirement.',
    matchers: [/\b(age|old)\b.*\b(staff|mod|moderator|application)\b/, /\b(staff|mod|moderator)\b.*\b(age|minimum)\b/]
  },
  {
    key: 'staff_timezone',
    title: '🌍 Staff Time Zones',
    text: 'Staff availability is reviewed across time zones, but you should mention your genuine schedule in the official application.',
    matchers: [/\b(timezone|time zone|country|location)\b.*\b(staff|mod|moderator)\b/]
  },
  {
    key: 'staff_communication',
    title: '🎙️ Staff Communication',
    text: 'Clear, respectful communication is important for staff work. Your application and later interview explain the expectations.',
    matchers: [/\b(communication|speak|talking)\b.*\b(staff|mod|moderator)\b/]
  },
  {
    key: 'application_format',
    title: '🧾 Application Format',
    text: 'Use the format from the official application announcement. Do not paste a blank template or answer in the wrong channel.',
    matchers: [/\b(app|application)\b.*\b(format|template|questions)\b/]
  },
  {
    key: 'application_edit',
    title: '✏️ Editing an Application',
    text: 'If an application allows editing, use the link or form instructions. If not, contact the listed team instead of submitting duplicates.',
    matchers: [/\b(edit|change|update)\b.*\b(app|application|submission)\b/]
  },
  {
    key: 'staff_rules',
    title: '📚 Staff Rules',
    text: 'Staff members are expected to follow both server rules and private team guidance. Team responsibilities are explained after selection.',
    matchers: [/\b(rules|code)\b.*\b(staff|mod|moderator)\b/]
  },
  {
    key: 'role_conflict',
    title: '⚔️ Role Conflicts',
    text: 'You can mention any role-conflict concern privately in the official staff process. Do not ask individual staff in public.',
    matchers: [/\b(conflict|bias|friends|friend)\b.*\b(staff|mod|moderator)\b/]
  },
  {
    key: 'staff_payout',
    title: '💵 Staff Compensation',
    text: 'Compensation is only confirmed in an official staff or Moderator announcement. Be cautious of anyone promising payment privately.',
    matchers: [/\b(staff|mod|moderator)\b.*\b(paid|payment|salary|money|pay)\b/]
  },
  {
    key: 'staff_appeal',
    title: '🛡️ Staff Appeals',
    text: 'Use the server’s official appeal or report process for staff concerns. Keep evidence and communicate respectfully.',
    matchers: [/\b(appeal|report)\b.*\b(staff|mod|moderator)\b/]
  },
  {
    key: 'beta_device',
    title: '📱 Beta Devices',
    text: 'Supported Beta devices are listed in the official testing announcement. Using an unsupported device may not give access.',
    matchers: [/\b(beta|test)\b.*\b(device|phone|pc|android|ios)\b/]
  },
  {
    key: 'beta_patch',
    title: '🔄 Beta Updates',
    text: 'Beta patches and testing updates are posted in the official Beta channels or announcements.',
    matchers: [/\b(beta|test)\b.*\b(patch|update|build|version)\b/]
  },
  {
    key: 'community_help',
    title: '🆘 Community Help',
    text: 'Describe your issue clearly in the help channel and include screenshots or steps if they are relevant.',
    matchers: [/\b(where|how)\b.*\b(get|ask|find)\b.*\b(community help|community support|help)\b/]
  }
];

const DEFAULT_AUTO_REPLIES = Object.fromEntries(
  AUTO_REPLY_DEFINITIONS.map(({ key, text }) => [key, text])
);

function matchAutoReply(content) {
  const normalized = content.toLowerCase().replace(/[^\w\s?]/g, ' ').replace(/\s+/g, ' ').trim();
  const priorityKeys = ['staff_apply_where', 'staff_apps_open', 'beta_apps_when', 'applications_when'];
  const priority = priorityKeys
    .map((key) => AUTO_REPLY_DEFINITIONS.find((definition) => definition.key === key))
    .filter(Boolean);
  const definition = [...priority, ...AUTO_REPLY_DEFINITIONS]
    .find(({ matchers }) => matchers.some((matcher) => matcher.test(normalized)));
  return definition?.key || null;
}

module.exports = {
  AUTO_REPLY_DEFINITIONS,
  DEFAULT_AUTO_REPLIES,
  matchAutoReply
};
