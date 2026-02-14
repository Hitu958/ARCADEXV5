const { createEmbed, createCardEmbed } = require('../utils/embedFactory');
const { getDatabase, getGuildAnalytics, updateGuardianInsight, getUserEconomy, checkPremium } = require('../utils/database');
const { calculateHealthScore, calculateRetention, calculateMessageTrend, getHealthTier } = require('../utils/healthScore');
const { generateGuardianInsight } = require('../services/guardianService');
const { EmbedBuilder } = require('discord.js');

async function handleGuardianCommand(interaction) {
    const { guildId, guild, user } = interaction;
    const userEco = await getUserEconomy(guildId, user.id);
    const guildData = await getDatabase(guildId);
    const isPremium = checkPremium(guildData) || checkPremium(userEco);

    // Premium check
    if (!isPremium) {
        return interaction.reply({
            embeds: [createCardEmbed(guildId, {
                title: "🔒 Premium Feature",
                description: `**Guardian AI** is a Premium-only feature.\n\n✨ Unlock AI-powered server insights with:\n• Deep analytics and trends\n• Personalized growth strategies\n• Real-time health monitoring\n\n**Upgrade to Premium** to access Guardian AI!`,
                type: "error"
            })],
            ephemeral: true
        });
    }

    // Show thinking embed immediately
    const thinkingEmbed = new EmbedBuilder()
        .setTitle("🧠 Guardian AI")
        .setDescription("**Analyzing your server...**\n\nPlease wait while I process your analytics and generate insights.")
        .setColor(0x9b5cff)
        .setTimestamp();

    await interaction.reply({ embeds: [thinkingEmbed] });

    try {
        // Fetch analytics data
        const analytics = await getGuildAnalytics(guildId);

        if (!analytics || !analytics.currentStats) {
            return interaction.editReply({
                embeds: [createEmbed(guildId, {
                    title: "Database Error",
                    description: "Guardian AI cannot access server history. Please ensure the database is initialized.",
                    type: "error"
                })]
            });
        }

        // Get current stats
        const { currentStats, history } = analytics;
        const memberCount = guild.memberCount;

        // Calculate metrics
        const last7Days = history.slice(-7);
        const totalMessages = last7Days.reduce((sum, h) => sum + (h.messages || 0), 0);
        const totalJoins = currentStats.dailyJoins || 0;
        const totalLeaves = currentStats.dailyLeaves || 0;

        const retention = calculateRetention({
            members: memberCount,
            leaves: totalLeaves
        });

        const messageTrend = calculateMessageTrend(history);

        const healthScore = calculateHealthScore(
            {
                members: memberCount,
                joins: totalJoins,
                leaves: totalLeaves
            },
            history,
            isPremium
        );

        const healthTier = getHealthTier(healthScore);

        // Prepare stats for AI
        const stats = {
            retention: Math.round(retention),
            trend: `${messageTrend.trend} ${messageTrend.percentage > 0 ? '+' : ''}${messageTrend.percentage}%`,
            joins: totalJoins,
            leaves: totalLeaves,
            healthScore: healthScore,
            activeMembers: memberCount
        };

        // Generate AI insight
        const aiResponse = await generateGuardianInsight(stats);

        // Save insight to database
        analytics.guardian.lastInsight = aiResponse;
        analytics.guardian.lastScan = new Date();
        await analytics.save();

        // Create premium embed
        const guardianEmbed = new EmbedBuilder()
            .setTitle("🧠 Guardian AI Analysis")
            .setDescription(`${healthTier.emoji} **Server Health: ${healthScore}/100** (${healthTier.label})\n\n━━━━━━━━━━━━━━━━━━\n\n${aiResponse}\n\n━━━━━━━━━━━━━━━━━━\n\n📊 **Quick Stats:**\n• Retention: **${stats.retention}%**\n• Message Trend: **${stats.trend}**\n• Growth: **${totalJoins - totalLeaves}** net members\n• Active Members: **${memberCount}**`)
            .setColor(healthTier.color)
            .setFooter({ text: "ArcadeX Guardian • Premium Intelligence" })
            .setTimestamp();

        // Edit the thinking embed with final result
        await interaction.editReply({ embeds: [guardianEmbed] });

    } catch (error) {
        console.error('Guardian Command Error:', error);

        const errorEmbed = createEmbed(guildId, {
            title: "Error",
            description: "Guardian AI encountered an error. Please try again later.",
            type: "error"
        });

        await interaction.editReply({ embeds: [errorEmbed] });
    }
}

module.exports = { handleGuardianCommand };
