const fs = require('fs');
const path = require('path');
const {
  Client,
  ChannelType,
  GatewayIntentBits,
  REST,
  Routes,
  EmbedBuilder,
  AttachmentBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  SlashCommandBuilder,
  PermissionFlagsBits
} = require('discord.js');
const { AudioCatalogError, createCatalogAudio } = require('./audio-catalog');
const {
  AUTO_REPLY_DEFINITIONS,
  DEFAULT_AUTO_REPLIES,
  loadAutoReplies,
  matchAutoReply
} = require('./auto-replies');
const {
  addPendingAfkMessage,
  afkKey,
  createAfkButtonId,
  createAfkNickname,
  formatAfkNotice,
  formatAfkReturn,
  parseAfkButtonId
} = require('./afk-utils');
const {
  memberTimerAnnouncement,
  memberTimerProgress,
  memberTimerReached
} = require('./member-timer');
const { addGuildWarning } = require('./moderation-warnings');

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
if (!TOKEN || !CLIENT_ID) {
  console.error('Missing DISCORD_TOKEN or CLIENT_ID');
  process.exit(1);
}

const DB_PATH = path.join(process.env.DATA_DIR || __dirname, 'gibbon-db.json');
const DEFAULT_DB = {
  warnsChannelId: null,
  songCreationChannels: {},
  autoReplies: DEFAULT_AUTO_REPLIES,
  afk: {},
  memberTimers: {},
  warnings: {},
  users: {}
};

function loadDB() {
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2));
    return structuredClone(DEFAULT_DB);
  }
  const raw = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  const autoReplies = loadAutoReplies(raw.autoReplies);
  return {
    ...structuredClone(DEFAULT_DB),
    ...raw,
    autoReplies,
    afk: raw.afk || {},
    memberTimers: raw.memberTimers || {},
    warnings: raw.warnings || {},
    songCreationChannels: raw.songCreationChannels || {},
    users: raw.users || {}
  };
}

const db = loadDB();
const saveDB = () => fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));

const EMBED_COLORS = {
  primary: 0x5865f2,
  success: 0x57f287,
  warning: 0xfee75c,
  error: 0xed4245
};

function createEmbed(title, description, color = EMBED_COLORS.primary) {
  const text = String(description);
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(text.length > 4096 ? `${text.slice(0, 4093)}...` : text)
    .setFooter({ text: 'Gibbon • Community Bot' })
    .setTimestamp();
}

function replyEmbed(interaction, title, description, options = {}) {
  const { color = EMBED_COLORS.primary, ephemeral = false, fields = [], thumbnail } = options;
  const embed = createEmbed(title, description, color);
  if (fields.length) embed.addFields(fields);
  if (thumbnail) embed.setThumbnail(thumbnail);
  return interaction.reply({ embeds: [embed], ephemeral });
}

function getUser(id) {
  if (!db.users[id]) db.users[id] = { balance: 500, bankrupt: false, loan: null, warns: 0 };
  return db.users[id];
}

const BAD_WORDS = [
  'fuck', 'fucker', 'fuck you', 'motherfucker', 'shit',
  'bitch', 'asshole', 'dick', 'bastard', 'frick', 'freaking'
];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function detectDirectedProfanity(message) {
  const raw = message.content.toLowerCase();
  const matched = BAD_WORDS.filter((w) => new RegExp(`\\b${esc(w)}\\b`, 'i').test(raw));
  if (!matched.length) return null;
  const directed =
    message.mentions.users.size > 0 ||
    Boolean(message.reference?.messageId) ||
    /\b(u|you|ur|your)\b/.test(raw) ||
    matched.includes('fuck you') ||
    matched.includes('fucker');
  return directed ? matched : null;
}

const NON_ADMIN_COMMANDS = new Set([
  'slots', 'transfer', 'loan', 'repay', 'balance',
  'message', 'ping', 'coinflip', '8ball', 'userinfo', 'serverinfo', 'create', 'afk'
]);

const commands = [
  new SlashCommandBuilder()
    .setName('member')
    .setDescription('Create a member milestone timer')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommandGroup((group) =>
      group.setName('timer').setDescription('Member milestone timer')
        .addSubcommand((sub) =>
          sub.setName('announcement').setDescription('Announce a message when the server reaches a member count')
            .addIntegerOption((option) =>
              option.setName('target').setDescription('Target member count').setRequired(true).setMinValue(1).setMaxValue(1000000))
            .addStringOption((option) =>
              option.setName('message').setDescription('Message to show when the target is reached').setRequired(true).setMaxLength(2000))
            .addChannelOption((option) =>
              option.setName('channel').setDescription('Channel for the announcement').setRequired(false)
                .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
        )
    ),
  new SlashCommandBuilder()
    .setName('auto-reply-edit')
    .setDescription('Edit Gibbon auto-replies')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((o) => o.setName('key').setDescription('Reply key').setRequired(true)
      .setAutocomplete(true))
    .addStringOption((o) => o.setName('text').setDescription('New reply text').setRequired(true).setMaxLength(4000)),
  new SlashCommandBuilder()
    .setName('afk')
    .setDescription('Mark yourself as away')
    .addStringOption((o) => o.setName('reason').setDescription('Why you are away').setRequired(true).setMaxLength(500)),
  new SlashCommandBuilder()
    .setName('warns-channel')
    .setDescription('Set the moderation reports channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((o) => o.setName('channel').setDescription('Channel').setRequired(true)),
  new SlashCommandBuilder()
    .setName('selectsongcreationchannel')
    .setDescription('Choose where audio remixes are posted')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((o) => o.setName('channel').setDescription('Audio remix channel').setRequired(true)
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),
  new SlashCommandBuilder()
    .setName('create')
    .setDescription('Find and remix CC0 or public-domain audio clips')
    .addSubcommand((s) => s.setName('songs').setDescription('Find and remix open-licensed music clips')
      .addStringOption((o) => o.setName('prompt').setDescription('Describe the mood, style, and instruments').setRequired(true).setMaxLength(500))
      .addIntegerOption((o) => o.setName('seconds').setDescription('Length in seconds (10-30)').setMinValue(10).setMaxValue(30)))
    .addSubcommand((s) => s.setName('sounds').setDescription('Find and remix open-licensed sound clips')
      .addStringOption((o) => o.setName('prompt').setDescription('Describe the sound effect').setRequired(true).setMaxLength(500))
      .addIntegerOption((o) => o.setName('seconds').setDescription('Length in seconds (1-8)').setMinValue(1).setMaxValue(8))),
  new SlashCommandBuilder().setName('slots').setDescription('Play the slot machine')
    .addIntegerOption((o) => o.setName('bet').setDescription('Bet').setRequired(true).setMinValue(10)),
  new SlashCommandBuilder().setName('transfer').setDescription('Transfer coins')
    .addUserOption((o) => o.setName('user').setDescription('User').setRequired(true))
    .addIntegerOption((o) => o.setName('amount').setDescription('Amount').setRequired(true).setMinValue(1)),
  new SlashCommandBuilder().setName('loan').setDescription('Take out a loan (due in 1 hour)')
    .addIntegerOption((o) => o.setName('amount').setDescription('Amount').setRequired(true).setMinValue(50).setMaxValue(5000)),
  new SlashCommandBuilder().setName('repay').setDescription('Repay your loan'),
  new SlashCommandBuilder().setName('balance').setDescription('View a balance')
    .addUserOption((o) => o.setName('user').setDescription('User')),
  new SlashCommandBuilder().setName('warn').setDescription('Record a server warning for a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption((o) => o.setName('user').setDescription('Member to warn').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Why they are being warned').setRequired(true).setMaxLength(1000)),
  new SlashCommandBuilder().setName('kick').setDescription('Kick a member').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption((o) => o.setName('user').setDescription('User').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason').setMaxLength(1000)),
  new SlashCommandBuilder().setName('ban').setDescription('Ban a user').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption((o) => o.setName('user').setDescription('User').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason').setMaxLength(1000)),
  new SlashCommandBuilder().setName('timeout').setDescription('Timeout a member (minutes)').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption((o) => o.setName('user').setDescription('User').setRequired(true))
    .addIntegerOption((o) => o.setName('minutes').setDescription('Minutes').setRequired(true).setMinValue(1))
    .addStringOption((o) => o.setName('reason').setDescription('Reason').setMaxLength(1000)),
  new SlashCommandBuilder().setName('clear').setDescription('Delete messages').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addIntegerOption((o) => o.setName('amount').setDescription('1-100').setRequired(true).setMinValue(1).setMaxValue(100)),
  new SlashCommandBuilder().setName('message').setDescription('Send a message as Gibbon')
    .addStringOption((o) => o.setName('text').setDescription('Message').setRequired(true).setMaxLength(4000)),
  new SlashCommandBuilder().setName('ping').setDescription('Show bot latency'),
  new SlashCommandBuilder().setName('coinflip').setDescription('Flip a coin'),
  new SlashCommandBuilder().setName('8ball').setDescription('Ask the magic 8-ball')
    .addStringOption((o) => o.setName('question').setDescription('Question').setRequired(true).setMaxLength(1000)),
  new SlashCommandBuilder().setName('userinfo').setDescription('View user info')
    .addUserOption((o) => o.setName('user').setDescription('User')),
  new SlashCommandBuilder().setName('serverinfo').setDescription('View server info')
].map((c) => c.toJSON());

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

const AUDIO_CREATION_COOLDOWN_MS = 30_000;
const audioCreationCooldowns = new Map();

setInterval(() => {
  const now = Date.now();
  let changed = false;
  for (const u of Object.values(db.users)) {
    if (u.loan && !u.bankrupt && now >= u.loan.dueAt) {
      u.bankrupt = true;
      changed = true;
    }
  }
  if (changed) saveDB();
}, 30_000);

client.once('ready', async () => {
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
  console.log(`Gibbon is ready: ${client.user.tag}`);
  await restoreMemberTimers();
});

async function updateMemberTimer(guild, timer) {
  const currentCount = guild.memberCount || 0;
  const reached = memberTimerReached(timer.targetCount, currentCount);
  try {
    const channel = await guild.channels.fetch(timer.channelId);
    if (!channel?.isTextBased() || typeof channel.messages?.fetch !== 'function') {
      delete db.memberTimers[guild.id];
      saveDB();
      return;
    }
    const sentMessage = await channel.messages.fetch(timer.messageId);
    await sentMessage.edit({
      content: reached
        ? memberTimerAnnouncement(timer.message)
        : memberTimerProgress(timer.targetCount, currentCount),
      embeds: [],
      allowedMentions: reached
        ? { parse: ['everyone', 'users', 'roles'] }
        : { parse: [] }
    });
    if (reached) {
      delete db.memberTimers[guild.id];
      saveDB();
    }
  } catch (error) {
    console.error('Could not update member milestone timer:', error);
  }
}

async function restoreMemberTimers() {
  for (const [guildId, timer] of Object.entries(db.memberTimers)) {
    try {
      const guild = await client.guilds.fetch(guildId);
      await updateMemberTimer(guild, timer);
    } catch (error) {
      console.error(`Could not restore member timer for guild ${guildId}:`, error);
    }
  }
}

client.on('guildMemberAdd', (member) => {
  const timer = db.memberTimers[member.guild.id];
  if (timer) void updateMemberTimer(member.guild, timer);
});

client.on('guildMemberRemove', (member) => {
  const timer = db.memberTimers[member.guild.id];
  if (timer) void updateMemberTimer(member.guild, timer);
});

async function clearAfkOnReturn(message) {
  const key = afkKey(message.guild.id, message.author.id);
  const afk = db.afk[key];
  if (!afk) return;

  delete db.afk[key];
  saveDB();
  try {
    const member = message.member || await message.guild.members.fetch(message.author.id);
    if (member.nickname?.startsWith('[AFK]')) {
      await member.setNickname(afk.originalNickname ?? null, 'AFK status cleared after member returned');
    }
  } catch (error) {
    console.error('Could not restore a member nickname after AFK:', error);
  }

  const pendingMessages = afk.pendingMessages || [];
  const userIds = [...new Set([message.author.id, ...pendingMessages.map(({ authorId }) => authorId)])];
  const buttons = pendingMessages.map(({ channelId, messageId }) =>
    new ButtonBuilder()
      .setCustomId(createAfkButtonId(message.author.id, channelId, messageId))
      .setLabel('Go to the message?')
      .setEmoji('🚀')
      .setStyle(ButtonStyle.Primary)
  );
  const rows = [];
  for (let index = 0; index < buttons.length; index += 5) {
    rows.push(new ActionRowBuilder().addComponents(buttons.slice(index, index + 5)));
  }

  try {
    await message.channel.send({
      content: formatAfkReturn(message.author.id, pendingMessages, afk.missedMessages),
      components: rows,
      allowedMentions: { parse: [], users: userIds }
    });
  } catch (error) {
    console.error('Could not send an AFK return message:', error);
  }
}

async function notifyAfkMention(message) {
  const targetIds = new Set(message.mentions.users.keys());
  if (message.reference?.messageId) {
    try {
      const referenced = await message.fetchReference();
      if (db.afk[afkKey(message.guild.id, referenced.author.id)]) targetIds.add(referenced.author.id);
    } catch (error) {
      console.warn('Could not inspect the message replied to for AFK status:', error.message);
    }
  }

  for (const userId of targetIds) {
    const afk = db.afk[afkKey(message.guild.id, userId)];
    if (!afk) continue;

    addPendingAfkMessage(afk, {
      authorId: message.author.id,
      channelId: message.channel.id,
      messageId: message.id
    });
    saveDB();
    try {
      await message.reply({
        content: formatAfkNotice(userId, afk.reason),
        allowedMentions: { parse: [], users: [userId] }
      });
    } catch (error) {
      console.error('Could not send an AFK notice:', error);
    }
  }
}

client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild) return;

  const bad = detectDirectedProfanity(message);
  if (bad) {
    await message.delete().catch(() => {});
    const p = getUser(message.author.id);
    p.warns += 1;
    saveDB();
    if (db.warnsChannelId) {
      const ch = message.guild.channels.cache.get(db.warnsChannelId);
      if (ch) {
        const embed = createEmbed('🚨 Moderation Alert', 'A message was removed by the directed-profanity filter.', EMBED_COLORS.error)
          .addFields(
            { name: 'User', value: `${message.author}`, inline: true },
            { name: 'Warning count', value: `${p.warns}`, inline: true },
            { name: 'Matched words', value: bad.join(', ') },
            { name: 'Removed message', value: message.content.slice(0, 1000) || '[empty]' }
          );
        await ch.send({ embeds: [embed] }).catch(() => {});
      }
    }
    return;
  }

  await clearAfkOnReturn(message);
  await notifyAfkMention(message);

  const replyKey = matchAutoReply(message.content);
  if (replyKey) {
    const definition = AUTO_REPLY_DEFINITIONS.find(({ key }) => key === replyKey);
    const embed = createEmbed(definition.title, db.autoReplies[replyKey]);
    await message.reply({ embeds: [embed], allowedMentions: { repliedUser: false } }).catch(() => {});
  }
});

client.on('interactionCreate', async (interaction) => {
  if (interaction.isButton()) {
    const target = parseAfkButtonId(interaction.customId);
    if (!target) return;
    if (interaction.user.id !== target.userId) {
      return interaction.reply({ content: 'Only the returning member can open this message link.', ephemeral: true });
    }
    const messageUrl = `https://discord.com/channels/${interaction.guildId}/${target.channelId}/${target.messageId}`;
    return interaction.reply({ content: `🚀 [Jump to the message](${messageUrl})`, ephemeral: true });
  }
  if (interaction.isAutocomplete()) {
    if (interaction.commandName !== 'auto-reply-edit') return;
    const query = interaction.options.getFocused().toLowerCase();
    const choices = AUTO_REPLY_DEFINITIONS
      .filter(({ key, title }) => key.includes(query) || title.toLowerCase().includes(query))
      .slice(0, 25)
      .map(({ key, title }) => ({ name: `${key} — ${title}`.slice(0, 100), value: key }));
    return interaction.respond(choices);
  }
  if (!interaction.isChatInputCommand()) return;
  const { commandName } = interaction;
  if (!interaction.inGuild()) {
    return replyEmbed(interaction, '🏠 Server Only', 'This command can only be used in a server.', {
      color: EMBED_COLORS.warning,
      ephemeral: true
    });
  }
  const isAdmin = interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ?? false;
  if (!isAdmin && !NON_ADMIN_COMMANDS.has(commandName)) {
    return replyEmbed(interaction, '🔒 Administrator Only', 'Only server administrators can use this command.', {
      color: EMBED_COLORS.error,
      ephemeral: true
    });
  }

  const u = getUser(interaction.user.id);
  if (u.loan && !u.bankrupt && Date.now() >= u.loan.dueAt) {
    u.bankrupt = true;
    saveDB();
  }

  if (commandName === 'auto-reply-edit') {
    const key = interaction.options.getString('key', true);
    if (!Object.hasOwn(DEFAULT_AUTO_REPLIES, key)) {
      return replyEmbed(interaction, '❌ Unknown Auto-Reply', 'Choose an auto-reply from the suggestions and try again.', {
        color: EMBED_COLORS.warning,
        ephemeral: true
      });
    }
    db.autoReplies[key] = interaction.options.getString('text', true);
    saveDB();
    return replyEmbed(interaction, '✅ Auto-Reply Updated', 'The selected automatic reply has been saved.', {
      color: EMBED_COLORS.success
    });
  }
  if (commandName === 'member') {
    const subcommandGroup = interaction.options.getSubcommandGroup(false);
    const subcommand = interaction.options.getSubcommand(false);
    if (subcommandGroup !== 'timer' || subcommand !== 'announcement') {
      return replyEmbed(interaction, '❌ Unknown Member Timer', 'Use `/member timer announcement`.', {
        color: EMBED_COLORS.warning,
        ephemeral: true
      });
    }

    const targetCount = interaction.options.getInteger('target', true);
    const message = interaction.options.getString('message', true).trim();
    const channel = interaction.options.getChannel('channel') || interaction.channel;
    if (db.memberTimers[interaction.guildId]) {
      return replyEmbed(interaction, '⏳ A Member Timer Is Already Running',
        'Wait for the current member announcement to finish before starting another timer.',
        { color: EMBED_COLORS.warning, ephemeral: true });
    }
    if (!channel?.isTextBased() || typeof channel.send !== 'function') {
      return replyEmbed(interaction, '❌ Invalid Channel', 'Choose a text or announcement channel for the member timer.', {
        color: EMBED_COLORS.warning,
        ephemeral: true
      });
    }

    const currentCount = interaction.guild.memberCount || 0;
    const reached = memberTimerReached(targetCount, currentCount);
    if (reached) {
      return replyEmbed(interaction, '❌ Choose a Future Member Count',
        `Your server already has **${currentCount} members**. Choose a target higher than the current count; the announcement will stay private until that target is reached.`,
        { color: EMBED_COLORS.warning, ephemeral: true });
    }

    let sentMessage;
    try {
      sentMessage = await channel.send({
        content: memberTimerProgress(targetCount, currentCount),
        allowedMentions: { parse: [] }
      });
    } catch (error) {
      console.error('Could not create member milestone timer:', error);
      return replyEmbed(interaction, '❌ Could Not Create Timer', 'Check that the bot can send embeds in the selected channel, then try again.', {
        color: EMBED_COLORS.error,
        ephemeral: true
      });
    }

    db.memberTimers[interaction.guildId] = {
      channelId: channel.id,
      messageId: sentMessage.id,
      targetCount,
      message
    };
    saveDB();
    return replyEmbed(interaction, '✅ Member Timer Started',
      `The public post will only show the current member count. Your announcement will stay hidden until the server reaches **${targetCount} members**.`,
      { color: EMBED_COLORS.primary, ephemeral: true });
  }
  if (commandName === 'afk') {
    const reason = interaction.options.getString('reason', true).trim();
    if (!reason) {
      return replyEmbed(interaction, '❌ Add a Reason', 'Please enter a short reason for your AFK status.', {
        color: EMBED_COLORS.warning,
        ephemeral: true
      });
    }
    const key = afkKey(interaction.guildId, interaction.user.id);
    const existing = db.afk[key];
    let member;
    try {
      member = await interaction.guild.members.fetch(interaction.user.id);
      if (!existing) {
        await member.setNickname(createAfkNickname(member.displayName), 'Member set AFK status');
      }
    } catch (error) {
      console.error('Could not set a member AFK nickname:', error);
      return replyEmbed(interaction, '❌ Could Not Set AFK', 'I could not update your server nickname. Please check that I have permission to manage nicknames and that my role is high enough.', {
        color: EMBED_COLORS.error,
        ephemeral: true
      });
    }
    db.afk[key] = {
      reason,
      originalNickname: existing
        ? existing.originalNickname
        : member.nickname?.replace(/^\[afk\]\s*/i, '') || null,
      pendingMessages: existing?.pendingMessages || [],
      missedMessages: existing?.missedMessages || 0
    };
    saveDB();
    return replyEmbed(interaction, '💤 AFK Enabled', `Your nickname now starts with **[AFK]**. Reason: ${reason}`, {
      color: EMBED_COLORS.success,
      ephemeral: true
    });
  }
  if (commandName === 'warns-channel') {
    db.warnsChannelId = interaction.options.getChannel('channel', true).id;
    saveDB();
    return replyEmbed(interaction, '✅ Reports Channel Saved', 'Moderation alerts will be sent to the selected channel.', {
      color: EMBED_COLORS.success
    });
  }
  if (commandName === 'selectsongcreationchannel') {
    const channel = interaction.options.getChannel('channel', true);
    if (!channel.isTextBased() || typeof channel.send !== 'function') {
      return replyEmbed(interaction, '❌ Invalid Channel', 'Choose a text or announcement channel for generated audio.', {
        color: EMBED_COLORS.warning,
        ephemeral: true
      });
    }
    db.songCreationChannels[interaction.guildId] = channel.id;
    saveDB();
    return replyEmbed(interaction, '✅ Audio Channel Saved', `Generated songs and sounds will be posted in ${channel}.`, {
      color: EMBED_COLORS.success,
      ephemeral: true
    });
  }
  if (commandName === 'create') {
    const channelId = db.songCreationChannels[interaction.guildId];
    if (!channelId) {
      return replyEmbed(interaction, '🎵 Choose an Audio Channel First', 'An administrator must run `/selectsongcreationchannel` before audio can be created.', {
        color: EMBED_COLORS.warning,
        ephemeral: true
      });
    }

    const now = Date.now();
    const cooldownKey = `${interaction.guildId}:${interaction.user.id}`;
    const cooldownEndsAt = audioCreationCooldowns.get(cooldownKey) || 0;
    if (now < cooldownEndsAt) {
      const secondsLeft = Math.ceil((cooldownEndsAt - now) / 1000);
      return replyEmbed(interaction, '⏳ Take a Short Break', `You can create another audio clip in **${secondsLeft} seconds**.`, {
        color: EMBED_COLORS.warning,
        ephemeral: true
      });
    }

    for (const [key, expiry] of audioCreationCooldowns) {
      if (expiry <= now) audioCreationCooldowns.delete(key);
    }
    audioCreationCooldowns.set(cooldownKey, now + AUDIO_CREATION_COOLDOWN_MS);
    await interaction.deferReply({ ephemeral: true });

    let channel;
    try {
      channel = await interaction.guild.channels.fetch(channelId);
    } catch (error) {
      console.error('Could not fetch the configured audio channel:', error);
      return interaction.editReply({
        embeds: [createEmbed('❌ Audio Channel Unavailable', 'Check the channel configuration and bot permissions, then try again.', EMBED_COLORS.error)]
      });
    }
    if (!channel?.isTextBased() || typeof channel.send !== 'function') {
      return interaction.editReply({
        embeds: [createEmbed('❌ Audio Channel Unavailable', 'Ask an administrator to choose a new audio remix channel with `/selectsongcreationchannel`.', EMBED_COLORS.error)]
      });
    }

    const kind = interaction.options.getSubcommand();
    const prompt = interaction.options.getString('prompt', true);
    const seconds = interaction.options.getInteger('seconds') || (kind === 'songs' ? 15 : 4);
    const seed = (Date.now() ^ Math.floor(Math.random() * 0x1_0000_0000)) >>> 0;
    const isSong = kind === 'songs';
    let remix;
    try {
      remix = await createCatalogAudio(prompt, isSong ? 'music' : 'sound_effect', seconds, seed);
    } catch (error) {
      console.error('Audio catalog search or remix failed:', error);
      const message = error instanceof AudioCatalogError
        ? error.userMessage
        : 'The audio catalog could not be reached. Please try again later.';
      return interaction.editReply({
        embeds: [createEmbed('❌ Audio Remix Failed', message, EMBED_COLORS.error)]
      });
    }

    const attachment = new AttachmentBuilder(remix.audio, {
      name: `gibbon-${isSong ? 'song' : 'sound'}-remix.wav`,
      description: `CC0/public-domain ${isSong ? 'music' : 'sound'} remix: ${prompt}`
    });
    const title = isSong ? '🎼 Open-Licensed Music Remix' : '🔊 Open-Licensed Sound Remix';
    const audioEmbed = createEmbed(title, `**Prompt:** ${prompt}`)
      .addFields(
        { name: 'Length', value: `${seconds} seconds`, inline: true },
        {
          name: 'Source and license',
          value: `${remix.source.title.slice(0, 140)} — ${remix.source.creator || 'Unknown creator'}\nLicense: ${String(remix.source.license).toUpperCase()}${remix.source.license_url ? ` (${remix.source.license_url})` : ''}\nSource: ${remix.source.foreign_landing_url}`.slice(0, 1024)
        }
      );

    try {
      await channel.send({
        embeds: [audioEmbed],
        files: [attachment],
        allowedMentions: { parse: [] }
      });
    } catch (error) {
      console.error('Could not post generated audio:', error);
      return interaction.editReply({
        embeds: [createEmbed('❌ Could Not Post Audio', 'The bot could not send the audio file. Check that it can attach files and send embeds in the selected channel.', EMBED_COLORS.error)]
      });
    }

    return interaction.editReply({
      embeds: [createEmbed('✅ Audio Remix Ready', `Your remix is ready in ${channel}.`, EMBED_COLORS.success)]
    });
  }
  if (commandName === 'balance') {
    const t = interaction.options.getUser('user') || interaction.user;
    const p = getUser(t.id);
    return replyEmbed(interaction, '💰 Wallet Overview', `Here’s the current account status for **${t.username}**.`, {
      fields: [
        { name: 'Balance', value: `🪙 ${p.balance}`, inline: true },
        { name: 'Bankrupt', value: p.bankrupt ? '⚠️ Yes' : '✅ No', inline: true },
        { name: 'Active loan', value: p.loan ? `🏦 ${p.loan.amount}` : 'None', inline: true }
      ]
    });
  }
  if (commandName === 'slots') {
    if (u.bankrupt) {
      return replyEmbed(interaction, '💀 Account Frozen', 'You are bankrupt. You need a `/transfer` before you can play.', {
        color: EMBED_COLORS.error
      });
    }
    const bet = interaction.options.getInteger('bet', true);
    if (u.balance < bet) {
      return replyEmbed(interaction, '❌ Not Enough Coins', 'Your balance is too low for that bet.', {
        color: EMBED_COLORS.warning,
        fields: [
          { name: 'Your balance', value: `🪙 ${u.balance}`, inline: true },
          { name: 'Your bet', value: `🪙 ${bet}`, inline: true }
        ]
      });
    }
    const sym = ['🍒', '🍋', '🔔', '💎', '7️⃣'];
    const r = [0, 1, 2].map(() => sym[Math.floor(Math.random() * sym.length)]);
    const pay = r[0] === r[1] && r[1] === r[2] ? bet * 4 : (r[0] === r[1] || r[1] === r[2] || r[0] === r[2] ? Math.floor(bet * 1.5) : 0);
    u.balance = u.balance - bet + pay;
    saveDB();
    const jackpot = r[0] === r[1] && r[1] === r[2];
    const won = pay > 0;
    return replyEmbed(interaction, jackpot ? '🎰 Jackpot!' : won ? '🎰 Nice Match!' : '🎰 Better Luck Next Time', `**${r.join('  |  ')}**`, {
      color: won ? EMBED_COLORS.success : EMBED_COLORS.primary,
      fields: [
        { name: 'Bet', value: `🪙 ${bet}`, inline: true },
        { name: 'Payout', value: `🪙 ${pay}`, inline: true },
        { name: 'New balance', value: `🪙 ${u.balance}`, inline: true }
      ]
    });
  }
  if (commandName === 'transfer') {
    if (u.bankrupt) {
      return replyEmbed(interaction, '💀 Transfer Unavailable', 'You are bankrupt and cannot send coins right now.', {
        color: EMBED_COLORS.error
      });
    }
    const t = interaction.options.getUser('user', true);
    const amt = interaction.options.getInteger('amount', true);
    if (t.id === interaction.user.id || u.balance < amt) {
      return replyEmbed(interaction, '❌ Transfer Unavailable', 'Choose another member and make sure you have enough coins.', {
        color: EMBED_COLORS.warning
      });
    }
    const p = getUser(t.id);
    u.balance -= amt;
    p.balance += amt;
    p.bankrupt = false;
    saveDB();
    return replyEmbed(interaction, '💸 Transfer Complete', `**${amt}** coins were sent to ${t}.`, {
      color: EMBED_COLORS.success,
      fields: [{ name: 'Your new balance', value: `🪙 ${u.balance}` }]
    });
  }
  if (commandName === 'loan') {
    if (u.bankrupt) {
      return replyEmbed(interaction, '💀 Loan Unavailable', 'You are bankrupt and cannot take out a loan.', {
        color: EMBED_COLORS.error
      });
    }
    if (u.loan) {
      return replyEmbed(interaction, '🏦 Loan Already Active', 'Repay your current loan before taking out another one.', {
        color: EMBED_COLORS.warning
      });
    }
    const amt = interaction.options.getInteger('amount', true);
    u.balance += amt;
    u.loan = { amount: amt, dueAt: Date.now() + 3600_000 };
    saveDB();
    return replyEmbed(interaction, '🏦 Loan Approved', `**${amt}** coins have been added to your wallet.`, {
      color: EMBED_COLORS.success,
      fields: [
        { name: 'Due', value: 'In 1 hour', inline: true },
        { name: 'Repay with', value: '`/repay`', inline: true }
      ]
    });
  }
  if (commandName === 'repay') {
    if (!u.loan) {
      return replyEmbed(interaction, '🏦 No Active Loan', 'You do not have a loan to repay.', {
        color: EMBED_COLORS.warning
      });
    }
    if (u.balance < u.loan.amount) {
      return replyEmbed(interaction, '❌ Payment Unavailable', 'You do not have enough coins to repay your loan.', {
        color: EMBED_COLORS.warning,
        fields: [
          { name: 'Loan amount', value: `🪙 ${u.loan.amount}`, inline: true },
          { name: 'Your balance', value: `🪙 ${u.balance}`, inline: true }
        ]
      });
    }
    u.balance -= u.loan.amount;
    u.loan = null;
    u.bankrupt = false;
    saveDB();
    return replyEmbed(interaction, '✅ Loan Repaid', 'Your loan has been paid in full.', {
      color: EMBED_COLORS.success,
      fields: [{ name: 'Remaining balance', value: `🪙 ${u.balance}` }]
    });
  }
  if (commandName === 'warn') {
    const target = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason', true).trim();
    if (!target || target.user.bot || target.id === interaction.user.id) {
      return replyEmbed(interaction, '❌ Invalid Member', 'Choose another human member of this server to warn.', {
        color: EMBED_COLORS.warning,
        ephemeral: true
      });
    }
    if (!reason) {
      return replyEmbed(interaction, '❌ Add a Reason', 'Enter a short reason so the warning can be recorded clearly.', {
        color: EMBED_COLORS.warning,
        ephemeral: true
      });
    }

    await interaction.deferReply({ ephemeral: true });
    const { count } = addGuildWarning(db.warnings, interaction.guildId, target.id, {
      reason,
      moderatorId: interaction.user.id,
      createdAt: new Date().toISOString()
    });
    saveDB();

    let dmSent = true;
    try {
      await target.user.send({
        embeds: [createEmbed('⚠️ Server Warning', `You received a warning in **${interaction.guild.name}**.`, EMBED_COLORS.warning)
          .addFields(
            { name: 'Reason', value: reason.slice(0, 1000) },
            { name: 'Moderator', value: interaction.user.tag }
          )],
        allowedMentions: { parse: [] }
      });
    } catch (error) {
      dmSent = false;
      console.warn(`Could not DM warning to ${target.user.tag}:`, error.message);
    }

    const warningEmbed = createEmbed('⚠️ Member Warned', `${target} received a warning.`, EMBED_COLORS.warning)
      .addFields(
        { name: 'Warning number', value: `${count}`, inline: true },
        { name: 'Moderator', value: interaction.user.tag, inline: true },
        { name: 'Reason', value: reason.slice(0, 1000) }
      );
    let logSent = !db.warnsChannelId;
    if (db.warnsChannelId) {
      try {
        const logChannel = await interaction.guild.channels.fetch(db.warnsChannelId);
        if (logChannel?.isTextBased() && typeof logChannel.send === 'function') {
          await logChannel.send({ embeds: [warningEmbed], allowedMentions: { parse: [] } });
          logSent = true;
        } else {
          console.error('Configured moderation reports channel is not a writable text channel.');
        }
      } catch (error) {
        console.error('Could not send the warning to the reports channel:', error);
      }
    }
    const status = [
      dmSent ? null : 'I could not DM the member.',
      logSent ? null : 'I could not post in the configured reports channel.'
    ].filter(Boolean);
    return interaction.editReply({
      embeds: [warningEmbed],
      allowedMentions: { parse: [] },
      content: status.length ? `Warning saved. ${status.join(' ')}` : 'Warning saved and sent to the member by DM.'
    });
  }
  if (commandName === 'kick') {
    const m = interaction.options.getMember('user');
    if (!m) {
      return replyEmbed(interaction, '❌ Member Not Found', 'Choose a server member and try again.', {
        color: EMBED_COLORS.warning,
        ephemeral: true
      });
    }
    const reason = interaction.options.getString('reason') || 'No reason provided';
    await m.kick(reason);
    return replyEmbed(interaction, '👢 Member Kicked', `**${m.user.tag}** was removed from the server.`, {
      color: EMBED_COLORS.success,
      fields: [{ name: 'Reason', value: reason }]
    });
  }
  if (commandName === 'ban') {
    const user = interaction.options.getUser('user', true);
    const reason = interaction.options.getString('reason') || 'No reason provided';
    await interaction.guild.members.ban(user.id, { reason });
    return replyEmbed(interaction, '🔨 Member Banned', `**${user.tag}** was banned from the server.`, {
      color: EMBED_COLORS.success,
      fields: [{ name: 'Reason', value: reason }]
    });
  }
  if (commandName === 'timeout') {
    const m = interaction.options.getMember('user');
    if (!m) {
      return replyEmbed(interaction, '❌ Member Not Found', 'Choose a server member and try again.', {
        color: EMBED_COLORS.warning,
        ephemeral: true
      });
    }
    const minutes = interaction.options.getInteger('minutes', true);
    const reason = interaction.options.getString('reason') || 'No reason provided';
    await m.timeout(minutes * 60_000, reason);
    return replyEmbed(interaction, '⏱️ Member Timed Out', `**${m.user.tag}** can rejoin the conversation after the timeout.`, {
      color: EMBED_COLORS.success,
      fields: [
        { name: 'Duration', value: `${minutes} minute${minutes === 1 ? '' : 's'}`, inline: true },
        { name: 'Reason', value: reason, inline: true }
      ]
    });
  }
  if (commandName === 'clear') {
    const amount = interaction.options.getInteger('amount', true);
    const deleted = await interaction.channel.bulkDelete(amount, true);
    return replyEmbed(interaction, '🧹 Messages Cleared', `Deleted **${deleted.size}** recent messages.`, {
      color: EMBED_COLORS.success,
      ephemeral: true
    });
  }
  if (commandName === 'message') {
    const text = interaction.options.getString('text', true);
    await interaction.channel.send({ embeds: [createEmbed('📣 Community Announcement', text)] });
    return replyEmbed(interaction, '✅ Announcement Posted', 'Your message has been shared in this channel.', {
      color: EMBED_COLORS.success,
      ephemeral: true
    });
  }
  if (commandName === 'ping') {
    return replyEmbed(interaction, '🏓 Pong!', `Round-trip latency: **${Math.round(client.ws.ping)} ms**.`);
  }
  if (commandName === 'coinflip') {
    const result = Math.random() < 0.5 ? 'Heads' : 'Tails';
    return replyEmbed(interaction, `🪙 ${result}!`, 'The coin has landed.');
  }
  if (commandName === '8ball') {
    const a = ['Yes.', 'No.', 'Maybe.', 'Ask again later.', 'Definitely.'];
    const question = interaction.options.getString('question', true);
    return replyEmbed(interaction, '🎱 The Magic 8-Ball', `**${question}**\n\n${a[Math.floor(Math.random() * a.length)]}`);
  }
  if (commandName === 'userinfo') {
    const t = interaction.options.getUser('user') || interaction.user;
    return replyEmbed(interaction, '👤 Member Profile', `A quick look at **${t.username}**.`, {
      fields: [
        { name: 'Username', value: t.tag, inline: true },
        { name: 'User ID', value: `\`${t.id}\``, inline: true }
      ],
      thumbnail: t.displayAvatarURL()
    });
  }
  if (commandName === 'serverinfo') {
    return replyEmbed(interaction, '🏠 Server Overview', `Welcome to **${interaction.guild.name}**.`, {
      fields: [{ name: 'Members', value: `👥 ${interaction.guild.memberCount}`, inline: true }]
    });
  }
});

client.login(TOKEN);
