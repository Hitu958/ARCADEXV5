const { createEmbed, createCardEmbed, createProgressBar } = require('../utils/embedFactory');
const { getUserEconomy, updateEconomy, ensureGuild, checkPremium } = require('../utils/database');
const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType } = require('discord.js');
const Guild = require('../models/Guild');
const User = require('../models/User');

/**
 * ArcadeX Elite Economy Module
 * Supabase Integrated & Premium Standards
 */

function formatDuration(ms) {
    const seconds = Math.floor((ms / 1000) % 60);
    const minutes = Math.floor((ms / (1000 * 60)) % 60);
    const hours = Math.floor((ms / (1000 * 60 * 60)) % 24);
    let parts = [];
    if (hours > 0) parts.push(`${hours}h`);
    if (minutes > 0) parts.push(`${minutes}m`);
    if (seconds > 0 && hours === 0) parts.push(`${seconds}s`);
    return parts.join(' ') || "0s";
}

function getRankTitle(level) {
    if (level >= 50) return "👑 Empire Tycoon";
    if (level >= 30) return "💼 Mogul";
    if (level >= 20) return "📈 Investor";
    if (level >= 10) return "💰 Hustler";
    return "🌱 Rookie";
}

function getEventMultiplier(guildData) {
    const now = new Date();
    const event = guildData.activeEvent;

    if (event && event.expiresAt && now > event.expiresAt) {
        return 1;
    }

    if (event && event.type === 'boost' && now < event.expiresAt) {
        return event.multiplier || 2.0;
    }
    return 1;
}

async function handleEconomyCommand(interaction) {
    const { commandName, guildId, user, options, client } = interaction;
    const guildData = await ensureGuild(guildId);
    const userEco = await getUserEconomy(guildId, user.id);
    const isPremium = checkPremium(guildData) || checkPremium(userEco);
    const currency = guildData.currencySymbol || "🪙";
    const difficulty = guildData.difficulty || 'competitive';
    const eventMult = getEventMultiplier(guildData);

    switch (commandName) {
        case 'balance': {
            const eco = await getUserEconomy(guildId, user.id);
            // Defensive Check: If DB is down/empty, eco might be broken or default
            if (!eco || typeof eco.wallet === 'undefined') {
                return interaction.reply({
                    content: "⚠️ **Database Error**: Your profile could not be loaded. Please contact an admin to verify database tables.",
                    ephemeral: true
                });
            }

            const netWorth = eco.wallet + eco.bank;
            const rank = getRankTitle(eco.level);

            let xpNeeded = eco.level * 100;
            if (difficulty === "hardcore") xpNeeded = eco.level * 150;
            if (difficulty === "casual") xpNeeded = eco.level * 80;

            const progress = createProgressBar(eco.xp, xpNeeded);

            const description = `
👤 Account • **${user.username}**
🏆 Rank • **${rank}**

━━━━━━━━━━━━━━━━━━

💼 Wallet      •  ${currency} **${eco.wallet.toLocaleString()}**
🏦 Bank        •  ${currency} **${eco.bank.toLocaleString()}**
📊 Net Worth   •  ${currency} **${netWorth.toLocaleString()}**

━━━━━━━━━━━━━━━━━━

⭐ **LEVEL ${eco.level}** ${eco.prestige > 0 ? `[Prestige ${eco.prestige} ⭐]` : ""}
${progress}
⚡ XP: **${eco.xp} / ${xpNeeded}**
`;
            return interaction.reply({
                embeds: [createCardEmbed(guildId, { title: "Finance Overview", description, isPremium })]
            });
        }

        case 'daily': {
            const now = Date.now();
            const cooldown = 24 * 60 * 60 * 1000;
            const userEco = await getUserEconomy(guildId, user.id);

            if (!userEco || typeof userEco.lastDaily === 'undefined') {
                return interaction.reply({ content: "⚠️ **Database Error**: Could not load daily status.", ephemeral: true });
            }

            if (now - userEco.lastDaily < cooldown) {
                const remaining = formatDuration(userEco.lastDaily + cooldown - now);
                return interaction.reply({ embeds: [createEmbed(guildId, { title: "Daily", description: `⏳ **${remaining}** remaining before your next daily reward.`, type: "warning", isPremium })], ephemeral: true });
            }

            let streak = userEco.dailyStreak || 0;
            if (now - userEco.lastDaily < cooldown * 2) streak++; else streak = 1;

            let diffMult = 1.0;
            if (difficulty === 'casual') diffMult = 1.5;
            if (difficulty === 'hardcore') diffMult = 0.75;

            const base = isPremium ? Math.floor(Math.random() * 401) + 300 : Math.floor(Math.random() * 301) + 200;
            const reward = Math.floor((base + (streak * 10)) * diffMult * eventMult * (1 + userEco.incomeBoost));

            let lvMsg = "";
            await updateEconomy(guildId, user.id, async (u, g) => {
                const tax = Math.floor(reward * (g.taxRate || 0.05));
                g.treasury += tax;
                u.wallet += (reward - tax);
                u.lastDaily = now;
                u.dailyStreak = streak;
                u.xp += difficulty === 'hardcore' ? 40 : 20;

                let xpReq = u.level * 100;
                if (u.xp >= xpReq) {
                    u.level++;
                    u.xp -= xpReq;
                    lvMsg = `\n🔥 **LEVEL UP!** You are now Level **${u.level}**!`;
                }
            });

            const description = `
💰 Reward Collected • **${reward.toLocaleString()} ${currency}**
🔥 Daily Streak • **${streak} days**
${eventMult > 1 ? `🎊 **EVENT BONUS ACTIVE (${eventMult}x)**` : ""}

━━━━━━━━━━━━━━━━━━
${lvMsg}
⚡ +${difficulty === 'hardcore' ? 40 : 20} XP Earned
`;
            return interaction.reply({
                embeds: [createCardEmbed(guildId, { title: "Daily Reward", description, type: "success", isPremium })]
            });
        }

        case 'leaderboard': {
            const topUsers = await User.find({ guildId }).sort({ wallet: -1, bank: -1 }).limit(10);
            if (!topUsers || topUsers.length === 0) {
                return interaction.reply({
                    embeds: [createCardEmbed(guildId, { title: "Global Leaderboard", description: "No data available yet.", isPremium })]
                });
            }

            let desc = "━━━━━━━━━━━━━━━━━━\n\n";
            for (let i = 0; i < topUsers.length; i++) {
                const u = topUsers[i];
                if (!u) continue;
                const discordUser = await client.users.fetch(u.userId).catch(() => null);
                let medal = `**#${i + 1}**`;
                if (i === 0) medal = "🥇";
                else if (i === 1) medal = "🥈";
                else if (i === 2) medal = "🥉";

                const rank = getRankTitle(u.level);
                const total = u.wallet + u.bank;

                desc += `${medal} • ${discordUser ? discordUser.username : "???"} [${rank}]\n╰ **${total.toLocaleString()} ${currency}**\n\n`;
            }
            desc += "━━━━━━━━━━━━━━━━━━";
            return interaction.reply({
                embeds: [createCardEmbed(guildId, { title: "Global Leaderboard", description: desc || "No data available.", isPremium })]
            });
        }
    }
}

module.exports = { handleEconomyCommand };
