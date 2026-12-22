const {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  REST,
  Routes,
  EmbedBuilder,
  PermissionFlagsBits,
} = require("discord.js");

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID; // opcional para registro instantáneo

const warningsStore = new Map(); // `${guildId}:${userId}` -> array
const memberGoals = new Map(); // `guildId` -> { goal, channelId, message, sent }
const customAutoReplies = new Map(); // `${guildId}:${trigger}` -> { title, body }

const EMBED_COLOR = 0x38bdf8; // azul/celeste limpio como el del video

const defaultAutoReplies = [
  {
    regex: /\b(how to )?(get|join|become|apply for) (the )?(mod|moderator|staff|helper)\b/i,
    title: "🛡️ Want to join the staff team?",
    body: "Read **#applications** for how to apply and whether applications are open right now.",
  },
  {
    regex: /\bwhere (to|do i) apply\b/i,
    title: "📄 Staff Applications",
    body: "Official application instructions are posted in the applications/announcements channel.",
  },
  {
    regex: /\b(when does|release date|when is).*(game|beta).*(release|out|drop)?\b/i,
    title: "🎮 Release Info",
    body: "No exact release date is confirmed yet. Keep an eye on announcements for updates.",
  },
];

function addWarning(guildId, userId, reason, moderatorId) {
  const key = `${guildId}:${userId}`;
  const current = warningsStore.get(key) || [];
  const record = {
    id: current.length + 1,
    reason,
    moderatorId,
    createdAt: new Date().toISOString(),
  };
  const updated = [...current, record];
  warningsStore.set(key, updated);
  return updated.length;
}

const commands = [
  new SlashCommandBuilder()
    .setName("warn")
    .setDescription("Warn a member")
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) =>
      o.setName("member").setDescription("Member to warn").setRequired(true)
    )
    .addStringOption((o) =>
      o.setName("reason").setDescription("Reason").setRequired(true).setMaxLength(500)
    ),
  new SlashCommandBuilder()
    .setName("member")
    .setDescription("Member goal announcements")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommandGroup((g) =>
      g
        .setName("announcements")
        .setDescription("Configure or check member milestone announcements")
        .addSubcommand((s) =>
          s
            .setName("set")
            .setDescription("Set member goal, channel, and announcement message")
            .addIntegerOption((o) =>
              o.setName("goal").setDescription("Target member count").setRequired(true).setMinValue(1)
            )
            .addChannelOption((o) =>
              o.setName("channel").setDescription("Announcement channel").setRequired(true)
            )
            .addStringOption((o) =>
              o.setName("message").setDescription("Message to send when reached").setRequired(true).setMaxLength(1500)
            )
        )
        .addSubcommand((s) =>
          s.setName("status").setDescription("Check members remaining until announcement")
        )
        .addSubcommand((s) =>
          s.setName("clear").setDescription("Remove the active member announcement")
        )
    ),
  new SlashCommandBuilder()
    .setName("autoreply")
    .setDescription("Add a custom auto-reply embed")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) =>
      o.setName("trigger").setDescription("Keyword or phrase").setRequired(true).setMaxLength(100)
    )
    .addStringOption((o) =>
      o.setName("title").setDescription("Embed title").setRequired(true).setMaxLength(120)
    )
    .addStringOption((o) =>
      o.setName("body").setDescription("Embed description").setRequired(true).setMaxLength(1000)
    ),
].map((c) => c.toJSON());

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
  ],
});

async function checkMemberGoal(guild) {
  if (!guild) return;
  const config = memberGoals.get(guild.id);
  if (!config || config.sent) return;

  const currentCount = guild.memberCount ?? 0;
  if (currentCount < config.goal) return;

  const channel = guild.channels.cache.get(config.channelId) || (await guild.channels.fetch(config.channelId).catch(() => null));
  if (!channel || !channel.isTextBased()) return;

  const embed = new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle(`🎉 Member Goal Reached (${config.goal})`)
    .setDescription(config.message);

  await channel.send({ embeds: [embed] });
  config.sent = true;
  memberGoals.set(guild.id, config);
}

client.once("ready", async () => {
  console.log(`Logged in as ${client.user.tag}`);

  if (TOKEN && CLIENT_ID) {
    const rest = new REST({ version: "10" }).setToken(TOKEN);
    const route = GUILD_ID
      ? Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID)
      : Routes.applicationCommands(CLIENT_ID);
    await rest.put(route, { body: commands });
    console.log("Commands synced.");
  }

  for (const [, guild] of client.guilds.cache) {
    await checkMemberGoal(guild).catch(() => {});
  }
});

client.on("guildMemberAdd", async (member) => {
  await checkMemberGoal(member.guild).catch(() => {});
});

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === "warn") {
    const target = interaction.options.getUser("member", true);
    const reason = interaction.options.getString("reason", true).trim();

    if (target.bot || target.id === interaction.user.id) {
      await interaction.reply({ content: "❌ Invalid member.", ephemeral: true });
      return;
    }

    const total = addWarning(interaction.guildId, target.id, reason, interaction.user.id);
    const embed = new EmbedBuilder()
      .setColor(0xf59e0b)
      .setTitle("⚠️ Member Warned")
      .setDescription(`**User:** <@${target.id}>\n**Reason:** ${reason}\n**Total Warnings:** ${total}`);

    await interaction.reply({ embeds: [embed] });
    return;
  }

  if (interaction.commandName === "member" && interaction.options.getSubcommandGroup() === "announcements") {
    const sub = interaction.options.getSubcommand();
    const guild = interaction.guild;
    if (!guild) return;

    if (sub === "set") {
      const goal = interaction.options.getInteger("goal", true);
      const channel = interaction.options.getChannel("channel", true);
      const message = interaction.options.getString("message", true).trim();

      if (!channel.isTextBased()) {
        await interaction.reply({ content: "❌ Pick a text channel.", ephemeral: true });
        return;
      }

      const current = guild.memberCount ?? 0;
      const alreadyReached = current >= goal;

      memberGoals.set(guild.id, {
        goal,
        channelId: channel.id,
        message,
        sent: alreadyReached,
      });

      if (alreadyReached) {
        await checkMemberGoal(guild);
        await interaction.reply({ content: `✅ Goal already reached (${current}/${goal}). Announcement sent to <#${channel.id}>.`, ephemeral: true });
        return;
      }

      const remaining = goal - current;
      await interaction.reply({
        content: `✅ Saved for <#${channel.id}>.\nmembers until announcement: ${remaining}`,
        ephemeral: true,
      });
      return;
    }

    if (sub === "status") {
      const config = memberGoals.get(guild.id);
      if (!config) {
        await interaction.reply({ content: "No member announcement set.", ephemeral: true });
        return;
      }
      const current = guild.memberCount ?? 0;
      const remaining = Math.max(0, config.goal - current);
      await interaction.reply({
        content: config.sent
          ? `✅ Announcement already sent for goal **${config.goal}** in <#${config.channelId}>.`
          : `members until announcement: ${remaining} (Goal: ${config.goal}, Channel: <#${config.channelId}>)`,
        ephemeral: true,
      });
      return;
    }

    if (sub === "clear") {
      memberGoals.delete(guild.id);
      await interaction.reply({ content: "🗑️ Member announcement cleared.", ephemeral: true });
    }
    return;
  }

  if (interaction.commandName === "autoreply") {
    const trigger = interaction.options.getString("trigger", true).trim().toLowerCase();
    const title = interaction.options.getString("title", true).trim();
    const body = interaction.options.getString("body", true).trim();
    customAutoReplies.set(`${interaction.guildId}:${trigger}`, { title, body });
    await interaction.reply({ content: `✅ Auto-reply added for \`${trigger}\`.`, ephemeral: true });
  }
});

client.on("messageCreate", async (message) => {
  if (message.author.bot || !message.guild) return;

  const lower = message.content.toLowerCase();

  for (const [key, entry] of customAutoReplies.entries()) {
    const [guildId, trigger] = key.split(":");
    if (guildId === message.guild.id && lower.includes(trigger)) {
      const embed = new EmbedBuilder()
        .setColor(EMBED_COLOR)
        .setTitle(entry.title)
        .setDescription(entry.body);
      await message.reply({ embeds: [embed], allowedMentions: { repliedUser: false } });
      return;
    }
  }

  const match = defaultAutoReplies.find((r) => r.regex.test(message.content));
  if (!match) return;

  const embed = new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle(match.title)
    .setDescription(match.body);

  await message.reply({ embeds: [embed], allowedMentions: { repliedUser: false } });
});

client.login(TOKEN);
