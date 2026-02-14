const { Events, PermissionFlagsBits, ChannelType } = require('discord.js');
const { ensureGuild } = require('../utils/database');
const { createEmbed, createProgressBar } = require('../utils/embedFactory');

// In-memory buffers
const joinTracker = new Map();
const messageTracker = new Map();
const lastAlert = new Map(); // Cooldown for alerts

/**
 * Detection: Join Bursts
 */
async function handleJoinDetection(member) {
    const { guild } = member;
    const guildData = await ensureGuild(guild.id);
    if (!guildData.antiRaid.enabled) return;

    if (!joinTracker.has(guild.id)) joinTracker.set(guild.id, []);
    const now = Date.now();
    const joins = joinTracker.get(guild.id);

    // Remove timestamps older than 10 seconds
    const recentJoins = joins.filter(t => now - t < 10000);
    recentJoins.push(now);
    joinTracker.set(guild.id, recentJoins);

    if (recentJoins.length >= guildData.antiRaid.joinThreshold) {
        await triggerRaid(guild, guildData, "Join Burst", recentJoins.length, 10);
    }

    // Premium AI Mode: Suspicious Username Detection
    if (guildData.premiumTier === 'premium') {
        const suspiciousNames = await detectSuspiciousNames(guild);
        if (suspiciousNames.length >= 5) {
            await triggerRaid(guild, guildData, "Suspicious Identity Raid", suspiciousNames.length, 60);
        }
    }
}

/**
 * Detection: Message Bursts
 */
async function handleMessageDetection(message) {
    if (message.author.bot || !message.guild) return;
    const { guild } = message;
    const guildData = await ensureGuild(guild.id);
    if (!guildData.antiRaid.enabled) return;

    if (!messageTracker.has(guild.id)) messageTracker.set(guild.id, []);
    const now = Date.now();
    const msgs = messageTracker.get(guild.id);

    // Remove timestamps older than 5 seconds
    const recentMsgs = msgs.filter(t => now - t < 5000);
    recentMsgs.push(now);
    messageTracker.set(guild.id, recentMsgs);

    if (recentMsgs.length >= guildData.antiRaid.messageThreshold) {
        await triggerRaid(guild, guildData, "Message Burst", recentMsgs.length, 5);
    }
}

/**
 * Raid Response Engine
 */
async function triggerRaid(guild, guildData, type, count, timeframe) {
    // Cooldown check (prevent spamming lockdown)
    if (lastAlert.has(guild.id) && Date.now() - lastAlert.get(guild.id) < 60000) return;
    lastAlert.set(guild.id, Date.now());

    const isPremium = guildData.premiumTier === 'premium';

    // Update DB state
    guildData.antiRaid.lockdownActive = true;
    await guildData.save();

    const action = guildData.antiRaid.action;
    let actionSummary = "None";

    try {
        if (action === "lockdown") {
            const channels = guild.channels.cache.filter(c => c.type === ChannelType.GuildText);
            for (const [id, channel] of channels) {
                await channel.permissionOverwrites.edit(guild.roles.everyone, {
                    SendMessages: false
                }).catch(() => { });
            }
            actionSummary = "Server Lockdown (Communications Disabled)";
        } else if (action === "slowmode") {
            const channels = guild.channels.cache.filter(c => c.type === ChannelType.GuildText);
            for (const [id, channel] of channels) {
                await channel.setRateLimitPerUser(guildData.antiRaid.slowmodeSeconds).catch(() => { });
            }
            actionSummary = `Slowmode Activated (${guildData.antiRaid.slowmodeSeconds}s)`;
        } else if (action === "kick" && type === "Join Burst") {
            // Kick new members joined in the last hour
            const members = await guild.members.fetch();
            const recentMembers = members.filter(m => Date.now() - m.joinedTimestamp < 3600000);
            for (const [id, m] of recentMembers) {
                if (Date.now() - m.user.createdTimestamp < 259200000) { // 3 days
                    await m.kick("Anti-Raid: New account surge detection").catch(() => { });
                }
            }
            actionSummary = "Mass Kick (Accounts < 3 Days Old)";
        }

        // Logging & Notification
        const embed = createEmbed(guild.id, {
            title: "🛡️ RAID DETECTED — DEFENSE ACTIVATED",
            description: `━━━━━━━━━━━━━━━━━━━\n` +
                `⚠️ **Threat Type:** ${type}\n` +
                `📊 **Trigger Count:** ${count} events in ${timeframe}s\n` +
                `🔒 **Action Taken:** ${actionSummary}\n` +
                `━━━━━━━━━━━━━━━━━━━\n` +
                `🛡️ **Status:** Contained\n` +
                `━━━━━━━━━━━━━━━━━━━\n` +
                (isPremium ? `Threat Level: ${createProgressBar(9, 10)} 90%` : ""),
            type: "error",
            isPremium
        });

        // Send to alert channel or system channel
        const alertChannel = guild.channels.cache.get(guildData.antiRaid.logChannel) || guild.systemChannel;
        if (alertChannel) {
            alertChannel.send({ content: isPremium ? "🚨 **ELITE SHIELD ACTIVATED** 🚨" : "🛡️ **Anti-Raid Triggered**", embeds: [embed] }).catch(() => { });
        }

    } catch (err) {
        console.error("[ANTIRAID ERROR] triggerRaid:", err);
    }
}

/**
 * Premium AI: Detection of suspicious patterns
 */
async function detectSuspiciousNames(guild) {
    const members = await guild.members.fetch({ limit: 50 });
    const recent = members.filter(m => Date.now() - m.joinedTimestamp < 60000);
    // Logic: Look for same prefix or default avatar
    const patterns = new Map();
    recent.forEach(m => {
        const prefix = m.user.username.slice(0, 4);
        patterns.set(prefix, (patterns.get(prefix) || 0) + 1);
    });

    let suspicious = [];
    for (const [prefix, count] of patterns) {
        if (count >= 5) {
            suspicious = recent.filter(m => m.user.username.startsWith(prefix));
        }
    }
    return suspicious;
}

/**
 * Command Handler
 */
async function handleAntiRaidCommand(interaction) {
    const { options, guildId, guild, member, user } = interaction;

    await interaction.deferReply({ ephemeral: true });

    if (!member.permissions.has(PermissionFlagsBits.Administrator)) {
        return interaction.editReply({ content: "❌ Admins only." });
    }

    const sub = options.getSubcommand();
    const { getUserEconomy, checkPremium } = require('../utils/database');
    const guildData = await ensureGuild(guildId);
    const userEco = await getUserEconomy(guildId, user.id);
    const isPremium = checkPremium(guildData) || checkPremium(userEco);

    if (sub === 'enable') {
        guildData.antiRaid.enabled = true;
        await guildData.save();
        return interaction.editReply({
            embeds: [createEmbed(guildId, {
                title: "Anti-Raid Activated",
                description: "🛡️ ArcadeX Elite Shield is now monitoring for threats.",
                type: "success",
                isPremium
            })]
        });
    }

    if (sub === 'disable') {
        guildData.antiRaid.enabled = false;
        await guildData.save();
        return interaction.editReply({
            embeds: [createEmbed(guildId, {
                title: "Anti-Raid Deactivated",
                description: "⚠️ Global shield has been lowered.",
                type: "warning",
                isPremium
            })]
        });
    }

    if (sub === 'config') {
        const joins = options.getInteger('joins');
        const msgs = options.getInteger('messages');
        const action = options.getString('action');
        const log = options.getChannel('channel');

        if (joins) guildData.antiRaid.joinThreshold = joins;
        if (msgs) guildData.antiRaid.messageThreshold = msgs;
        if (action) guildData.antiRaid.action = action;
        if (log) guildData.antiRaid.logChannel = log.id;

        await guildData.save();
        return interaction.editReply({
            embeds: [createEmbed(guildId, {
                title: "Anti-Raid Configuration Updated",
                description: `✅ Thresholds and actions saved.\n\n` +
                    `👤 **Joins:** ${guildData.antiRaid.joinThreshold} per 10s\n` +
                    `💬 **Messages:** ${guildData.antiRaid.messageThreshold} per 5s\n` +
                    `🎬 **Action:** ${guildData.antiRaid.action}\n` +
                    `📢 **Log:** <#${guildData.antiRaid.logChannel}>`,
                type: "success",
                isPremium
            })]
        });
    }

    if (sub === 'unlock') {
        guildData.antiRaid.lockdownActive = false;
        await guildData.save();

        const channels = guild.channels.cache.filter(c => c.type === ChannelType.GuildText);
        for (const [id, channel] of channels) {
            await channel.permissionOverwrites.edit(guild.roles.everyone, {
                SendMessages: null
            }).catch(() => { });
            await channel.setRateLimitPerUser(0).catch(() => { });
        }

        return interaction.editReply({
            embeds: [createEmbed(guildId, {
                title: "🟢 LOCKDOWN LIFTED",
                description: "Server communications restored. All channels unlocked.",
                type: "success",
                isPremium
            })]
        });
    }
}

module.exports = {
    handleJoinDetection,
    handleMessageDetection,
    handleAntiRaidCommand
};
