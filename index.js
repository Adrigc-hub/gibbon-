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
  SlashCommandBuilder,
  PermissionFlagsBits
} = require('discord.js');
const { AudioCatalogError, createCatalogAudio } = require('./audio-catalog');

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
  autoReplies: {
    beta_how: 'Beta applications open periodically. Keep an eye on this server’s announcements for application dates and instructions. When applications are open, follow the instructions in the announcement. Please don’t ask staff for a Beta role—thanks for understanding!',
    staff_how: 'Staff applications open periodically. Keep an eye on this server’s announcements for application dates and instructions. When applications are open, follow the instructions in the announcement.',
    release: 'There isn’t an official release date yet. Please check the announcements channel for the latest news.',
    beg_role: 'Please don’t ask for Beta or Staff roles. Applications open from time to time—watch the announcements channel and follow the instructions when they do.'
  },
  users: {}
};

const LEGACY_AUTO_REPLIES = {
  beta_how: '🎮 want to join beta team? 🎮\nCheck if apps are open and if they are apply with "/apply" now',
  staff_how: '🛡️ want to join the staff team?\nCheck if apps are open and if they are apply with "/apply" now',
  release: "the game doesn't have a specific date for the release, check announcements for more information",
  beg_role: 'pls dont beg for beta or staff, apply with "/apply" if apps are open but don\'t beg or ask for roles like beta or staff'
};

function loadDB() {
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2));
    return structuredClone(DEFAULT_DB);
  }
  const raw = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  const autoReplies = { ...DEFAULT_DB.autoReplies, ...(raw.autoReplies || {}) };
  for (const [key, oldReply] of Object.entries(LEGACY_AUTO_REPLIES)) {
    if (raw.autoReplies?.[key] === oldReply) autoReplies[key] = DEFAULT_DB.autoReplies[key];
  }
  return {
    ...structuredClone(DEFAULT_DB),
    ...raw,
    autoReplies,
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

function matchAutoReply(content) {
  const t = content.toLowerCase().replace(/[^\w\s?]/g, ' ').replace(/\s+/g, ' ').trim();
  if (
    /\b(how|where|what)\b.*\b(beta|beta tester|tester)\b/.test(t) ||
    /\b(beta|beta tester|tester)\b.*\b(how|join|get|become|apply|applications?)\b/.test(t) ||
    /\b(can i|could i|i want to|i wanna)\b.*\b(join|get|become|apply for|be a)\b.*\b(beta|beta tester|tester)\b/.test(t)
  ) {
    return 'beta_how';
  }
  if (/\bhow\b.*\b(get|join|become)\b.*\b(mod|staff|helper|admin)\b/.test(t)) {
    return 'staff_how';
  }
  if (/\b(can i|could i|pls|please|give me)\b.*\b(beta|mod|staff|tester|helper)\b/.test(t) || /\b(beta|mod|staff)\s*\?$/.test(t)) {
    return 'beg_role';
  }
  if (/\b(when|release|date|launch|come out|drop)\b/.test(t) && (t.includes('release') || t.includes('when does') || t.includes('game'))) {
    return 'release';
  }
  return null;
}

const NON_ADMIN_COMMANDS = new Set([
  'slots', 'transfer', 'loan', 'repay', 'balance',
  'message', 'ping', 'coinflip', '8ball', 'userinfo', 'serverinfo', 'create'
]);

const AUTO_REPLY_TITLES = {
  beta_how: '🎮 How to Join the Beta',
  staff_how: '🛡️ How to Join the Staff',
  release: '📅 Release Date Update',
  beg_role: '💬 About Role Requests'
};

const commands = [
  new SlashCommandBuilder()
    .setName('auto-reply-edit')
    .setDescription('Edit Gibbon auto-replies')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((o) => o.setName('key').setDescription('Reply key').setRequired(true)
      .addChoices(
        { name: 'beta_how', value: 'beta_how' },
        { name: 'staff_how', value: 'staff_how' },
        { name: 'release', value: 'release' },
        { name: 'beg_role', value: 'beg_role' }
      ))
    .addStringOption((o) => o.setName('text').setDescription('New reply text').setRequired(true).setMaxLength(4000)),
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
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent]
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
});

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

  const replyKey = matchAutoReply(message.content);
  if (replyKey) {
    const embed = createEmbed(AUTO_REPLY_TITLES[replyKey], db.autoReplies[replyKey]);
    await message.reply({ embeds: [embed], allowedMentions: { repliedUser: false } }).catch(() => {});
  }
});

client.on('interactionCreate', async (interaction) => {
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
    db.autoReplies[interaction.options.getString('key', true)] = interaction.options.getString('text', true);
    saveDB();
    return replyEmbed(interaction, '✅ Auto-Reply Updated', 'The selected automatic reply has been saved.', {
      color: EMBED_COLORS.success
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
