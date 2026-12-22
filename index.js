const fs = require('fs');
const path = require('path');
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  EmbedBuilder,
  SlashCommandBuilder,
  PermissionFlagsBits
} = require('discord.js');

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
if (!TOKEN || !CLIENT_ID) {
  console.error('Missing DISCORD_TOKEN or CLIENT_ID');
  process.exit(1);
}

const DB_PATH = path.join(process.env.DATA_DIR || __dirname, 'gibbon-db.json');
const DEFAULT_DB = {
  warnsChannelId: null,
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
    users: raw.users || {}
  };
}

const db = loadDB();
const saveDB = () => fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));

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
  if (/\b(can i|could i|pls|please|give me)\b.*\b(beta|mod|staff|tester|helper)\b/.test(t) || /\b(beta|mod|staff)\s*\?$/.test(t)) {
    return 'beg_role';
  }
  if (/\bhow\b.*\b(get|join|become)\b.*\b(mod|staff|helper|admin)\b/.test(t)) {
    return 'staff_how';
  }
  if (/\b(when|release|date|launch|come out|drop)\b/.test(t) && (t.includes('release') || t.includes('when does') || t.includes('game'))) {
    return 'release';
  }
  return null;
}

const NON_ADMIN_COMMANDS = new Set([
  'slots', 'transfer', 'loan', 'repay', 'balance',
  'message', 'ping', 'coinflip', '8ball', 'userinfo', 'serverinfo'
]);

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
    .addStringOption((o) => o.setName('text').setDescription('New reply text').setRequired(true)),
  new SlashCommandBuilder()
    .setName('warns-channel')
    .setDescription('Set the moderation reports channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption((o) => o.setName('channel').setDescription('Channel').setRequired(true)),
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
    .addStringOption((o) => o.setName('reason').setDescription('Reason')),
  new SlashCommandBuilder().setName('ban').setDescription('Ban a user').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption((o) => o.setName('user').setDescription('User').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason')),
  new SlashCommandBuilder().setName('timeout').setDescription('Timeout a member (minutes)').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addUserOption((o) => o.setName('user').setDescription('User').setRequired(true))
    .addIntegerOption((o) => o.setName('minutes').setDescription('Minutes').setRequired(true).setMinValue(1))
    .addStringOption((o) => o.setName('reason').setDescription('Reason')),
  new SlashCommandBuilder().setName('clear').setDescription('Delete messages').setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addIntegerOption((o) => o.setName('amount').setDescription('1-100').setRequired(true).setMinValue(1).setMaxValue(100)),
  new SlashCommandBuilder().setName('message').setDescription('Send a message as Gibbon')
    .addStringOption((o) => o.setName('text').setDescription('Message').setRequired(true)),
  new SlashCommandBuilder().setName('ping').setDescription('Show bot latency'),
  new SlashCommandBuilder().setName('coinflip').setDescription('Flip a coin'),
  new SlashCommandBuilder().setName('8ball').setDescription('Ask the magic 8-ball')
    .addStringOption((o) => o.setName('question').setDescription('Question').setRequired(true)),
  new SlashCommandBuilder().setName('userinfo').setDescription('View user info')
    .addUserOption((o) => o.setName('user').setDescription('User')),
  new SlashCommandBuilder().setName('serverinfo').setDescription('View server info')
].map((c) => c.toJSON());

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent]
});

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
        const embed = new EmbedBuilder()
          .setTitle('🚨 Gibbon Moderation')
          .setColor(0xed4245)
          .addFields(
            { name: 'User', value: `${message.author}`, inline: true },
            { name: 'Warns', value: `${p.warns}`, inline: true },
            { name: 'Words', value: bad.join(', ') },
            { name: 'Message', value: message.content.slice(0, 1000) || '[empty]' }
          );
        await ch.send({ embeds: [embed] }).catch(() => {});
      }
    }
    return;
  }

  const replyKey = matchAutoReply(message.content);
  if (replyKey === 'beta_how') {
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('🎮 How to Join the Beta')
      .setDescription(db.autoReplies.beta_how)
      .setFooter({ text: 'Gibbon • Beta Program' });
    await message.reply({ embeds: [embed], allowedMentions: { repliedUser: false } }).catch(() => {});
  } else if (replyKey) {
    await message.reply({ content: db.autoReplies[replyKey], allowedMentions: { repliedUser: false } }).catch(() => {});
  }
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const { commandName } = interaction;
  if (!interaction.inGuild()) {
    return interaction.reply({ content: 'This command can only be used in a server.', ephemeral: true });
  }
  const isAdmin = interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ?? false;
  if (!isAdmin && !NON_ADMIN_COMMANDS.has(commandName)) {
    return interaction.reply({ content: 'Only server administrators can use this command.', ephemeral: true });
  }

  const u = getUser(interaction.user.id);
  if (u.loan && !u.bankrupt && Date.now() >= u.loan.dueAt) {
    u.bankrupt = true;
    saveDB();
  }

  if (commandName === 'auto-reply-edit') {
    db.autoReplies[interaction.options.getString('key', true)] = interaction.options.getString('text', true);
    saveDB();
    return interaction.reply('✅ Auto-reply updated.');
  }
  if (commandName === 'warns-channel') {
    db.warnsChannelId = interaction.options.getChannel('channel', true).id;
    saveDB();
    return interaction.reply('✅ Moderation reports channel saved.');
  }
  if (commandName === 'balance') {
    const t = interaction.options.getUser('user') || interaction.user;
    const p = getUser(t.id);
    return interaction.reply(`💰 **${t.username}**: ${p.balance} | Bankrupt: **${p.bankrupt ? 'Yes' : 'No'}** | Loan: **${p.loan ? p.loan.amount : 0}**`);
  }
  if (commandName === 'slots') {
    if (u.bankrupt) return interaction.reply('💀 You are bankrupt. You need a `/transfer`.');
    const bet = interaction.options.getInteger('bet', true);
    if (u.balance < bet) return interaction.reply('❌ You do not have enough coins.');
    const sym = ['🍒', '🍋', '🔔', '💎', '7️⃣'];
    const r = [0, 1, 2].map(() => sym[Math.floor(Math.random() * sym.length)]);
    const pay = r[0] === r[1] && r[1] === r[2] ? bet * 4 : (r[0] === r[1] || r[1] === r[2] || r[0] === r[2] ? Math.floor(bet * 1.5) : 0);
    u.balance = u.balance - bet + pay;
    saveDB();
    return interaction.reply(`🎰 [ ${r.join(' | ')} ] Balance: **${u.balance}**`);
  }
  if (commandName === 'transfer') {
    if (u.bankrupt) return interaction.reply('💀 You are bankrupt.');
    const t = interaction.options.getUser('user', true);
    const amt = interaction.options.getInteger('amount', true);
    if (t.id === interaction.user.id || u.balance < amt) return interaction.reply('❌ Invalid transfer.');
    const p = getUser(t.id);
    u.balance -= amt;
    p.balance += amt;
    p.bankrupt = false;
    saveDB();
    return interaction.reply(`💸 Sent **${amt}** to ${t}.`);
  }
  if (commandName === 'loan') {
    if (u.bankrupt) return interaction.reply('💀 You are bankrupt.');
    if (u.loan) return interaction.reply('❌ You already have an active loan.');
    const amt = interaction.options.getInteger('amount', true);
    u.balance += amt;
    u.loan = { amount: amt, dueAt: Date.now() + 3600_000 };
    saveDB();
    return interaction.reply(`🏦 You borrowed **${amt}** for 1 hour. Repay it with \`/repay\`.`);
  }
  if (commandName === 'repay') {
    if (!u.loan) return interaction.reply('You do not have a loan.');
    if (u.balance < u.loan.amount) return interaction.reply('❌ You do not have enough coins.');
    u.balance -= u.loan.amount;
    u.loan = null;
    u.bankrupt = false;
    saveDB();
    return interaction.reply('✅ Loan repaid.');
  }
  if (commandName === 'kick') {
    const m = interaction.options.getMember('user');
    if (!m) return interaction.reply({ content: 'Member not found.', ephemeral: true });
    await m.kick(interaction.options.getString('reason') || 'No reason provided');
    return interaction.reply(`👢 Kicked ${m.user.tag}`);
  }
  if (commandName === 'ban') {
    const user = interaction.options.getUser('user', true);
    await interaction.guild.members.ban(user.id, { reason: interaction.options.getString('reason') || 'No reason provided' });
    return interaction.reply(`🔨 Banned ${user.tag}`);
  }
  if (commandName === 'timeout') {
    const m = interaction.options.getMember('user');
    if (!m) return interaction.reply({ content: 'Member not found.', ephemeral: true });
    await m.timeout(interaction.options.getInteger('minutes', true) * 60_000, interaction.options.getString('reason') || 'No reason provided');
    return interaction.reply(`⏱️ Timed out ${m.user.tag}`);
  }
  if (commandName === 'clear') {
    const d = await interaction.channel.bulkDelete(interaction.options.getInteger('amount', true), true);
    return interaction.reply({ content: `🧹 Deleted ${d.size} messages.`, ephemeral: true });
  }
  if (commandName === 'message') {
    await interaction.channel.send(interaction.options.getString('text', true));
    return interaction.reply({ content: '✅ Message sent.', ephemeral: true });
  }
  if (commandName === 'ping') return interaction.reply(`🏓 ${Math.round(client.ws.ping)}ms`);
  if (commandName === 'coinflip') return interaction.reply(Math.random() < 0.5 ? '🪙 Heads' : '🪙 Tails');
  if (commandName === '8ball') {
    const a = ['Yes.', 'No.', 'Maybe.', 'Ask again later.', 'Definitely.'];
    return interaction.reply(`🎱 ${a[Math.floor(Math.random() * a.length)]}`);
  }
  if (commandName === 'userinfo') {
    const t = interaction.options.getUser('user') || interaction.user;
    return interaction.reply(`👤 ${t.tag} (\`${t.id}\`)`);
  }
  if (commandName === 'serverinfo') {
    return interaction.reply(`🏠 ${interaction.guild.name} (${interaction.guild.memberCount} members)`);
  }
});

client.login(TOKEN);
