const { Events, PermissionFlagsBits } = require('discord.js');
const { ensureGuild } = require('../utils/database');
const { createEmbed, createProgressBar } = require('../utils/embedFactory');

const inviteCache = new Map();

/**
 * Fetch and cache all invites for a guild
 */
async function cacheInvites(guild) {
    try {
        if (!guild.members.me.permissions.has(PermissionFlagsBits.ManageGuild)) return;
        const invites = await guild.invites.fetch();
        const cache = new Map();
        invites.forEach(inv => {
            cache.set(inv.code, inv.uses);
        });
        inviteCache.set(guild.id, cache);
    } catch (err) {
        // Silently skip if no permission
    }
}

/**
 * Initialize cache for all guilds
 */
async function initializeInviteCache(client) {
    for (const guild of client.guilds.cache.values()) {
        await cacheInvites(guild);
    }
}

/**
 * Handle new member joining
 */
async function handleInviteJoin(member) {
    const guild = member.guild;
    const guildData = await ensureGuild(guild.id);
    if (!guildData.invites.enabled) return;

    if (!guild.members.me.permissions.has(PermissionFlagsBits.ManageGuild)) return;

    const oldInvites = inviteCache.get(guild.id);
    const newInvites = await guild.invites.fetch();

    // Update cache
    const newCache = new Map();
    newInvites.forEach(inv => newCache.set(inv.code, inv.uses));
    inviteCache.set(guild.id, newCache);

    if (!oldInvites) return;

    // Find used invite
    const usedInvite = newInvites.find(inv => {
        const prevUses = oldInvites.get(inv.code) || 0;
        return inv.uses > prevUses;
    });

    if (usedInvite && usedInvite.inviter) {
        const inviter = usedInvite.inviter;
        if (inviter.id === member.id) return;

        // Update Leaderboard
        let entry = guildData.invites.leaderboard.find(e => e.userId === inviter.id);
        if (!entry) {
            entry = { userId: inviter.id, total: 0, real: 0, fake: 0, left: 0 };
            guildData.invites.leaderboard.push(entry);
        }

        entry.total++;
        entry.real++;

        // Track Member-Inviter mapping
        guildData.invites.memberTracking.push({
            userId: member.id,
            inviterId: inviter.id,
            joinedAt: new Date()
        });

        await guildData.save();

        const isPremium = guildData.premiumTier === 'premium';

        // Announcement
        if (guildData.invites.announceChannel) {
            const channel = guild.channels.cache.get(guildData.invites.announceChannel);
            if (channel) {
                const embed = createEmbed(guild.id, {
                    title: "New Member Joined",
                    description: `🎉 **New Member:** ${member}\n` +
                        `📨 **Invited By:** ${inviter}\n` +
                        `📈 **Inviter Total:** ${entry.real} Invites\n` +
                        `━━━━━━━━━━━━━━━━━━━\n` +
                        `Growing stronger together.`,
                    type: "info",
                    isPremium
                });
                channel.send({ embeds: [embed] }).catch(() => { });
            }
        }

        // Check Rewards & Milestones
        const userInvites = entry.real;
        const reward = guildData.invites.rewards.find(r => r.count === userInvites);

        if (reward) {
            const role = guild.roles.cache.get(reward.roleId);
            const inviterMember = await guild.members.fetch(inviter.id).catch(() => null);

            if (role && inviterMember) {
                await inviterMember.roles.add(role).catch(() => { });

                const announceChannel = guild.channels.cache.get(guildData.invites.announceChannel) || guild.systemChannel;
                if (announceChannel) {
                    const milestoneEmbed = createEmbed(guild.id, {
                        title: "Milestone Achieved!",
                        description: `👤 ${inviter} has reached\n` +
                            `🔥 **${userInvites} INVITES** 🔥\n\n` +
                            `🎁 **Reward Granted:** ${role}\n` +
                            `━━━━━━━━━━━━━━━━━━━\n` +
                            `Elite Growth Achieved.`,
                        type: "success",
                        isPremium
                    });
                    announceChannel.send({ content: isPremium ? "🎊✨🎊" : "", embeds: [milestoneEmbed] }).catch(() => { });
                }
            }
        }
    }
}

/**
 * Handle member leaving
 */
async function handleInviteLeave(member) {
    const guildData = await ensureGuild(member.guild.id);
    if (!guildData.invites.enabled) return;

    const trackIndex = guildData.invites.memberTracking.findIndex(t => t.userId === member.id);
    if (trackIndex !== -1) {
        const joinData = guildData.invites.memberTracking[trackIndex];
        const { inviterId, joinedAt } = joinData;
        const entry = guildData.invites.leaderboard.find(e => e.userId === inviterId);

        if (entry) {
            const isPremium = guildData.premiumTier === 'premium';
            const leaveTime = new Date() - new Date(joinedAt);
            const isFake = isPremium && leaveTime < 3600000; // 1 hour threshold for premium fake detection

            if (isFake) {
                entry.fake++;
            } else {
                entry.left++;
            }
            entry.real = Math.max(0, entry.real - 1);
        }

        guildData.invites.memberTracking.splice(trackIndex, 1);
        await guildData.save();
    }
}

/**
 * Slash Command Handler
 */
async function handleInvitesCommand(interaction) {
    const { options, guildId, guild, user, member } = interaction;
    const sub = options.getSubcommand();
    const group = options.getSubcommandGroup(false);

    const { getUserEconomy, checkPremium } = require('../utils/database');
    const guildData = await ensureGuild(guildId);
    const userEco = await getUserEconomy(guildId, user.id);
    const isPremium = checkPremium(guildData) || checkPremium(userEco);

    if (sub === 'setup') {
        if (!member.permissions.has(PermissionFlagsBits.Administrator)) {
            return interaction.reply({ content: "❌ Admins only.", ephemeral: true });
        }
        const channel = options.getChannel('channel');
        const enabled = options.getBoolean('enabled');

        guildData.invites.enabled = enabled;
        guildData.invites.announceChannel = channel.id;
        await guildData.save();

        const embed = createEmbed(guildId, {
            title: "Invite System Activated",
            description: `📢 **Announcements Channel:** ${channel}\n` +
                `📊 **Tracking Mode:** Real-Time\n` +
                `━━━━━━━━━━━━━━━━━━━\n` +
                `ArcadeX Invite Engine is now live.`,
            type: "success",
            isPremium
        });
        return interaction.reply({ embeds: [embed] });
    }

    if (sub === 'leaderboard') {
        const sorted = [...guildData.invites.leaderboard].sort((a, b) => b.real - a.real).slice(0, 10);
        let desc = sorted.length > 0 ? "" : "No invites tracked yet.";

        sorted.forEach((entry, i) => {
            desc += `**${i + 1}.** <@${entry.userId}> — **${entry.real}** Real (${entry.total} Total)\n`;
        });

        const embed = createEmbed(guildId, {
            title: "Invite Leaderboard",
            description: desc,
            isPremium
        });
        return interaction.reply({ embeds: [embed] });
    }

    if (group === 'reward') {
        if (!member.permissions.has(PermissionFlagsBits.Administrator)) {
            return interaction.reply({ content: "❌ Admins only.", ephemeral: true });
        }

        if (sub === 'add') {
            const count = options.getInteger('count');
            const role = options.getRole('role');

            const limit = isPremium ? 100 : 3;
            if (guildData.invites.rewards.length >= limit) {
                return interaction.reply({
                    embeds: [createEmbed(guildId, {
                        title: "Limit Reached",
                        description: `Free servers are limited to ${limit} reward tiers. /premium to unlock more!`,
                        type: "error"
                    })],
                    ephemeral: true
                });
            }

            guildData.invites.rewards.push({ count, roleId: role.id });
            await guildData.save();

            return interaction.reply({
                embeds: [createEmbed(guildId, {
                    title: "Reward Tier Added",
                    description: `🏆 **${count} Invites** → ${role}\n` +
                        `━━━━━━━━━━━━━━━━━━━\n` +
                        `Members will automatically receive this reward.`,
                    type: "success",
                    isPremium
                })]
            });
        }

        if (sub === 'remove') {
            const roleId = options.getRole('role').id;
            const initialLen = guildData.invites.rewards.length;
            guildData.invites.rewards = guildData.invites.rewards.filter(r => r.roleId !== roleId);

            if (guildData.invites.rewards.length === initialLen) {
                return interaction.reply({ content: "❌ No reward found for that role.", ephemeral: true });
            }

            await guildData.save();
            return interaction.reply({
                embeds: [createEmbed(guildId, {
                    title: "Reward Removed",
                    description: "Successfully removed the invite reward tier.",
                    type: "success",
                    isPremium
                })]
            });
        }
    }

    if (sub === 'reset') {
        if (!member.permissions.has(PermissionFlagsBits.Administrator)) {
            return interaction.reply({ content: "❌ Admins only.", ephemeral: true });
        }

        const targetUser = options.getUser('user');
        if (targetUser) {
            guildData.invites.leaderboard = guildData.invites.leaderboard.filter(e => e.userId !== targetUser.id);
            guildData.invites.memberTracking = guildData.invites.memberTracking.filter(t => t.inviterId !== targetUser.id);
        } else {
            guildData.invites.leaderboard = [];
            guildData.invites.memberTracking = [];
        }

        await guildData.save();
        return interaction.reply({
            embeds: [createEmbed(guildId, {
                title: "Invites Reset",
                description: targetUser ? `Reset invites for ${targetUser}.` : "Reset all invites for this server.",
                type: "success",
                isPremium
            })]
        });
    }

    // Default: Stats
    const entry = guildData.invites.leaderboard.find(e => e.userId === user.id) || { total: 0, real: 0, left: 0, fake: 0 };
    const sortedAll = [...guildData.invites.leaderboard].sort((a, b) => b.real - a.real);
    const rank = sortedAll.findIndex(e => e.userId === user.id) + 1;

    let rewardInfo = "";
    if (isPremium) {
        const nextReward = guildData.invites.rewards
            .filter(r => r.count > entry.real)
            .sort((a, b) => a.count - b.count)[0];

        if (nextReward) {
            const progress = entry.real / nextReward.count;
            rewardInfo = `\n**Next Reward:** <@&${nextReward.roleId}> (${entry.real}/${nextReward.count})\n${createProgressBar(entry.real, nextReward.count)}\n`;
        }
    }

    const embed = createEmbed(guildId, {
        title: "Invite Profile",
        description: `👤 **User:** ${user}\n` +
            `━━━━━━━━━━━━━━━━━━━\n` +
            `📊 **Total:** ${entry.total}\n` +
            `✅ **Active:** ${entry.real}\n` +
            `🚪 **Left:** ${entry.left}\n` +
            `${entry.fake > 0 ? `🚫 **Fake:** ${entry.fake}\n` : ''}` +
            `🏅 **Rank:** #${rank || 'N/A'}\n` +
            rewardInfo +
            `━━━━━━━━━━━━━━━━━━━\n` +
            `Keep building the community.`,
        isPremium
    });
    return interaction.reply({ embeds: [embed] });
}

module.exports = {
    initializeInviteCache,
    cacheInvites,
    handleInviteJoin,
    handleInviteLeave,
    handleInvitesCommand
};
