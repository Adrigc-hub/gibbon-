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
  console.error('Faltan DISCORD_TOKEN o CLIENT_ID');
  process.exit(1);
}

const DB_PATH = path.join(process.env.DATA_DIR || __dirname, 'gibbon-db.json');
const DEFAULT_DB = {
  warnsChannelId: null,
  autoReplies: {
    beta_how: '🎮 want to join beta team? 🎮\nCheck if apps are open and if they are apply with "/apply" now',
    staff_how: '🛡️ want to join the staff team?\nCheck if apps are open and if they are apply with "/apply" now',
    release: "the game doesn't have a specific date for the release, check announcements for more information",
    beg_role: 'pls dont beg for beta or staff, apply with "/apply" if apps are open but don\'t beg or ask for roles like beta or staff'
  },
  users: {}
};

function loadDB() {
  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2));
    return structuredClone(DEFAULT_DB);
  }
  const raw = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  return {
    ...structuredClone(DEFAULT_DB),
    ...raw,
    autoReplies: { ...DEFAULT_DB.autoReplies, ...(raw.autoReplies || {}) },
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
  if (/\b(can i|could i|pls|please|give me)\b.*\b(beta|mod|staff|tester|helper)\b/.test(t) || /\b(beta|mod|staff)\s*\?$/.test(t)) {
    return db.autoReplies.beg_role;
  }
  if (/\bhow\b.*\b(get|join|become)\b.*\b(beta|tester)\b/.test(t) || /\b(go|get)\s+beta\b/.test(t)) {
    return db.autoReplies.beta_how;
  }
  if (/\bhow\b.*\b(get|join|become)\b.*\b(mod|staff|helper|admin)\b/.test(t)) {
    return db.autoReplies.staff_how;
  }
  if (/\b(when|release|date|launch|come out|drop)\b/.test(t) && (t.includes('release') || t.includes('when does') || t.includes('game'))) {
    return db.autoReplies.release;
  }
  return null;
}

const commands = [
  new SlashCommandBuilder().setName('apply').setDescription('Info para postular a Beta o Staff'),
  new SlashCommandBuilder()
    .setName('auto-reply-edit')
    .setDescription('Edita auto-replies de Gibbon')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) => o.setName('clave').setDescription('Clave').setRequired(true)
      .addChoices(
        { name: 'beta_how', value: 'beta_how' },
        { name: 'staff_how', value: 'staff_how' },
        { name: 'release', value: 'release' },
        { name: 'beg_role', value: 'beg_role' }
      ))
    .addStringOption((o) => o.setName('texto').setDescription('Nuevo texto').setRequired(true)),
  new SlashCommandBuilder()
    .setName('warns-channel')
    .setDescription('Canal de reportes de Gibbon')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((o) => o.setName('canal').setDescription('Canal').setRequired(true)),
  new SlashCommandBuilder().setName('slots').setDescription('Tragamonedas')
    .addIntegerOption((o) => o.setName('apuesta').setDescription('Apuesta').setRequired(true).setMinValue(10)),
  new SlashCommandBuilder().setName('transfer').setDescription('Transferir monedas')
    .addUserOption((o) => o.setName('usuario').setDescription('Usuario').setRequired(true))
    .addIntegerOption((o) => o.setName('cantidad').setDescription('Cantidad').setRequired(true).setMinValue(1)),
  new SlashCommandBuilder().setName('loan').setDescription('Préstamo (1 hora o banca rota)')
    .addIntegerOption((o) => o.setName('cantidad').setDescription('Monto').setRequired(true).setMinValue(50).setMaxValue(5000)),
  new SlashCommandBuilder().setName('repay').setDescription('Pagar préstamo'),
  new SlashCommandBuilder().setName('balance').setDescription('Ver saldo')
    .addUserOption((o) => o.setName('usuario').setDescription('Usuario')),
  new SlashCommandBuilder().setName('kick').setDescription('Expulsar').setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption((o) => o.setName('usuario').setDescription('Usuario').setRequired(true))
    .addStringOption((o) => o.setName('razon').setDescription('Razón')),
  new SlashCommandBuilder().setName('ban').setDescription('Banear').setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((o) => o.setName('usuario').setDescription('Usuario').setRequired(true))
    .addStringOption((o) => o.setName('razon').setDescription('Razón')),
  new SlashCommandBuilder().setName('timeout').setDescription('Aislar (min)').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName('usuario').setDescription('Usuario').setRequired(true))
    .addIntegerOption((o) => o.setName('minutos').setDescription('Minutos').setRequired(true).setMinValue(1))
    .addStringOption((o) => o.setName('razon').setDescription('Razón')),
  new SlashCommandBuilder().setName('clear').setDescription('Borrar mensajes').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption((o) => o.setName('cantidad').setDescription('1-100').setRequired(true).setMinValue(1).setMaxValue(100)),
  new SlashCommandBuilder().setName('message').setDescription('Enviar mensaje como Gibbon').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption((o) => o.setName('texto').setDescription('Texto').setRequired(true)),
  new SlashCommandBuilder().setName('ping').setDescription('Latencia'),
  new SlashCommandBuilder().setName('coinflip').setDescription('Cara o cruz'),
  new SlashCommandBuilder().setName('8ball').setDescription('Bola mágica')
    .addStringOption((o) => o.setName('pregunta').setDescription('Pregunta').setRequired(true)),
  new SlashCommandBuilder().setName('userinfo').setDescription('Info usuario')
    .addUserOption((o) => o.setName('usuario').setDescription('Usuario')),
  new SlashCommandBuilder().setName('serverinfo').setDescription('Info servidor')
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
  console.log(`Gibbon listo: ${client.user.tag}`);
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
          .setTitle('🚨 Gibbon Filtro')
          .setColor(0xed4245)
          .addFields(
            { name: 'Usuario', value: `${message.author}`, inline: true },
            { name: 'Warns', value: `${p.warns}`, inline: true },
            { name: 'Palabras', value: bad.join(', ') },
            { name: 'Mensaje', value: message.content.slice(0, 1000) || '[vacío]' }
          );
        await ch.send({ embeds: [embed] }).catch(() => {});
      }
    }
    return;
  }

  const reply = matchAutoReply(message.content);
  if (reply) await message.reply({ content: reply, allowedMentions: { repliedUser: false } }).catch(() => {});
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const { commandName } = interaction;
  const u = getUser(interaction.user.id);
  if (u.loan && !u.bankrupt && Date.now() >= u.loan.dueAt) {
    u.bankrupt = true;
    saveDB();
  }

  if (commandName === 'apply') return interaction.reply('Revisa si las apps están abiertas y postula con `/apply`.');
  if (commandName === 'auto-reply-edit') {
    db.autoReplies[interaction.options.getString('clave', true)] = interaction.options.getString('texto', true);
    saveDB();
    return interaction.reply('✅ Auto-reply actualizado.');
  }
  if (commandName === 'warns-channel') {
    db.warnsChannelId = interaction.options.getChannel('canal', true).id;
    saveDB();
    return interaction.reply('✅ Canal de warns guardado.');
  }
  if (commandName === 'balance') {
    const t = interaction.options.getUser('usuario') || interaction.user;
    const p = getUser(t.id);
    return interaction.reply(`💰 **${t.username}**: ${p.balance} | Banca rota: **${p.bankrupt ? 'Sí' : 'No'}** | Préstamo: **${p.loan ? p.loan.amount : 0}**`);
  }
  if (commandName === 'slots') {
    if (u.bankrupt) return interaction.reply('💀 Estás en banca rota. Necesitas `/transfer`.');
    const bet = interaction.options.getInteger('apuesta', true);
    if (u.balance < bet) return interaction.reply('❌ Sin saldo suficiente.');
    const sym = ['🍒', '🍋', '🔔', '💎', '7️⃣'];
    const r = [0, 1, 2].map(() => sym[Math.floor(Math.random() * sym.length)]);
    const pay = r[0] === r[1] && r[1] === r[2] ? bet * 4 : (r[0] === r[1] || r[1] === r[2] || r[0] === r[2] ? Math.floor(bet * 1.5) : 0);
    u.balance = u.balance - bet + pay;
    saveDB();
    return interaction.reply(`🎰 [ ${r.join(' | ')} ] Saldo: **${u.balance}**`);
  }
  if (commandName === 'transfer') {
    if (u.bankrupt) return interaction.reply('💀 Estás en banca rota.');
    const t = interaction.options.getUser('usuario', true);
    const amt = interaction.options.getInteger('cantidad', true);
    if (t.id === interaction.user.id || u.balance < amt) return interaction.reply('❌ Transferencia inválida.');
    const p = getUser(t.id);
    u.balance -= amt;
    p.balance += amt;
    p.bankrupt = false;
    saveDB();
    return interaction.reply(`💸 Enviaste **${amt}** a ${t}.`);
  }
  if (commandName === 'loan') {
    if (u.bankrupt) return interaction.reply('💀 Estás en banca rota.');
    if (u.loan) return interaction.reply('❌ Ya tienes préstamo activo.');
    const amt = interaction.options.getInteger('cantidad', true);
    u.balance += amt;
    u.loan = { amount: amt, dueAt: Date.now() + 3600_000 };
    saveDB();
    return interaction.reply(`🏦 Préstamo de **${amt}** por 1 hora. Paga con \`/repay\`.`);
  }
  if (commandName === 'repay') {
    if (!u.loan) return interaction.reply('Sin préstamos.');
    if (u.balance < u.loan.amount) return interaction.reply('❌ No te alcanza.');
    u.balance -= u.loan.amount;
    u.loan = null;
    u.bankrupt = false;
    saveDB();
    return interaction.reply('✅ Préstamo pagado.');
  }
  if (commandName === 'kick') {
    const m = interaction.options.getMember('usuario');
    if (!m) return interaction.reply({ content: 'No encontrado.', ephemeral: true });
    await m.kick(interaction.options.getString('razon') || 'Sin razón');
    return interaction.reply(`👢 Expulsado ${m.user.tag}`);
  }
  if (commandName === 'ban') {
    const user = interaction.options.getUser('usuario', true);
    await interaction.guild.members.ban(user.id, { reason: interaction.options.getString('razon') || 'Sin razón' });
    return interaction.reply(`🔨 Baneado ${user.tag}`);
  }
  if (commandName === 'timeout') {
    const m = interaction.options.getMember('usuario');
    if (!m) return interaction.reply({ content: 'No encontrado.', ephemeral: true });
    await m.timeout(interaction.options.getInteger('minutos', true) * 60_000, interaction.options.getString('razon') || 'Sin razón');
    return interaction.reply(`⏱️ Aislado ${m.user.tag}`);
  }
  if (commandName === 'clear') {
    const d = await interaction.channel.bulkDelete(interaction.options.getInteger('cantidad', true), true);
    return interaction.reply({ content: `🧹 Borrados ${d.size}.`, ephemeral: true });
  }
  if (commandName === 'message') {
    await interaction.channel.send(interaction.options.getString('texto', true));
    return interaction.reply({ content: '✅', ephemeral: true });
  }
  if (commandName === 'ping') return interaction.reply(`🏓 ${Math.round(client.ws.ping)}ms`);
  if (commandName === 'coinflip') return interaction.reply(Math.random() < 0.5 ? '🪙 Cara' : '🪙 Cruz');
  if (commandName === '8ball') {
    const a = ['Sí.', 'No.', 'Quizás.', 'Pregunta luego.', 'Definitivamente.'];
    return interaction.reply(`🎱 ${a[Math.floor(Math.random() * a.length)]}`);
  }
  if (commandName === 'userinfo') {
    const t = interaction.options.getUser('usuario') || interaction.user;
    return interaction.reply(`👤 ${t.tag} (\`${t.id}\`)`);
  }
  if (commandName === 'serverinfo') {
    return interaction.reply(`🏠 ${interaction.guild.name} (${interaction.guild.memberCount} miembros)`);
  }
});

client.login(TOKEN);
