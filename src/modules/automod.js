const { PermissionsBitField } = require('discord.js');
const Guild = require('../models/Guild');
const AutomodLog = require('../models/AutomodLog');
const { createEmbed, createCardEmbed } = require('../utils/embedFactory');
const { ensureGuild } = require('../utils/database');

/**
 * ArcadeX Elite Automod System
 * Features: Caps Filter, Memory Caching, Production Hardening
 */

async function handleAutoModCommand(interaction) {
    const { guildId, member, options, user } = interaction;

    try {
        const guildData = await ensureGuild(guildId);
        if (!guildData || !guildData.automod) {
            return interaction.reply({ content: "⚠️ **Database Error**: AutoMod settings could not be retrieved.", ephemeral: true });
        }

        const { getUserEconomy, checkPremium } = require('../utils/database');
        const userEco = await getUserEconomy(guildId, user.id);
        const isPremium = checkPremium(guildData) || checkPremium(userEco);

        const automod = guildData.automod;
        const subcommand = options.getSubcommand();

        if (!member.permissions.has(PermissionsBitField.Flags.ManageGuild)) {
            return interaction.reply({
                embeds: [createEmbed(guildId, { title: "Error", description: "Manage Server required.", type: "error", isPremium })],
                ephemeral: true
            });
        }

        switch (subcommand) {
            case 'enable':
                automod.enabled = true;
                await guildData.save();
                return interaction.reply({ embeds: [createEmbed(guildId, { title: "AutoMod", description: "✅ Protection shield **ACTIVATED**.", type: "success", isPremium })] });

            case 'disable':
                automod.enabled = false;
                await guildData.save();
                return interaction.reply({ embeds: [createEmbed(guildId, { title: "AutoMod", description: "⚠️ Protection shield **DISABLED**.", type: "warning", isPremium })] });

            case 'addword':
                const word = options.getString('word').toLowerCase();
                if (!Array.isArray(automod.words)) automod.words = [];
                if (!automod.words.includes(word)) {
                    automod.words.push(word);
                    await guildData.save();
                }
                return interaction.reply({
                    embeds: [createEmbed(guildId, { title: "Filtered Entry", description: `✅ Blocked word added: \`${word}\``, type: "success", isPremium })],
                    ephemeral: true
                });

            case 'setcaps':
                const capsLimit = options.getInteger('limit');
                automod.caps = capsLimit;
                await guildData.save();
                return interaction.reply({
                    embeds: [createEmbed(guildId, { title: "Threshold Updated", description: `✅ Caps spam limit established at **${capsLimit}%**.`, type: "success", isPremium })],
                    ephemeral: true
                });

            case 'setlog':
                const logChannel = options.getChannel('channel');
                automod.logChannel = logChannel.id;
                await guildData.save();
                return interaction.reply({
                    embeds: [createEmbed(guildId, { title: "Log Routing", description: `✅ Alerts will now be routed to ${logChannel}.`, type: "success", isPremium })],
                    ephemeral: true
                });

            case 'status': {
                const description = `
🛡️ **Shield Status:** ${automod.enabled ? '✅ Active' : '❌ Inactive'}

━━━━━━━━━━━━━━━━━━
🔤 Filters      • **${automod.words?.length || 0}** Words
📢 Caps         • **${automod.caps}%** Limit
🔗 Links        • **${automod.links ? 'Blocked' : 'Allowed'}**
👥 Mentions     • **${automod.mentions}** Max
━━━━━━━━━━━━━━━━━━
📜 Logs         • ${automod.logChannel ? `<#${automod.logChannel}>` : '❌ Not Set'}
🛡️ AI Filter    • ${isPremium ? '✅ Enabled' : '❌ Plan: Standard'}
━━━━━━━━━━━━━━━━━━
`;
                return interaction.reply({
                    embeds: [createCardEmbed(guildId, { title: "AutoMod Configuration", description, isPremium })],
                    ephemeral: true
                });
            }
        }
    } catch (err) {
        console.error('[AUTOMOD CMD ERROR]:', err);
        return interaction.reply({
            embeds: [createEmbed(guildId, { title: "Shield Failure", description: "❌ Internal security module encountered a fatal error.", type: "error", isPremium: false })],
            ephemeral: true
        });
    }
}

async function handleAutoModMessage(message) {
    if (message.author.bot || !message.guild) return;

    try {
        const guildData = await ensureGuild(message.guild.id);
        if (!guildData || !guildData.automod?.enabled) return;
        if (message.member?.permissions.has(PermissionsBitField.Flags.ManageMessages)) return;

        const { getUserEconomy, checkPremium } = require('../utils/database');
        const userEco = await getUserEconomy(message.guild.id, message.author.id);
        const automod = guildData.automod;
        const isPremium = checkPremium(guildData) || checkPremium(userEco);
        const content = message.content;
        let violation = null;

        // 1. Word Filter
        const words = Array.isArray(automod.words) ? automod.words : [];
        for (const word of words) {
            if (content.toLowerCase().includes(word)) {
                violation = "Blocked Content";
                break;
            }
        }

        // 2. Caps Filter
        if (!violation && automod.caps > 0 && content.length > 5) {
            const letters = content.replace(/[^a-zA-Z]/g, '');
            if (letters.length > 0) {
                const capsRatio = (content.replace(/[^A-Z]/g, '').length / letters.length) * 100;
                if (capsRatio > automod.caps) violation = "Excessive Caps";
            }
        }

        // 3. Link Filter
        if (!violation && automod.links && /https?:\/\//i.test(content)) {
            violation = "Unauthorised Link";
        }

        // 4. Mention Filter
        if (!violation) {
            const mentions = message.mentions.users.size + message.mentions.roles.size;
            if (mentions > automod.mentions) violation = "Mention Spam";
        }

        if (violation) {
            await message.delete().catch(() => { });

            const log = new AutomodLog({
                guildId: message.guild.id,
                userId: message.author.id,
                reason: violation,
                content: content.substring(0, 200)
            });
            await log.save();

            const warn = await message.channel.send({
                content: `${message.author}`,
                embeds: [createEmbed(message.guild.id, {
                    title: "Security Shield Triggered",
                    description: `⚠️ Your message was removed for **${violation}**.`,
                    type: "error",
                    isPremium
                })]
            }).catch(() => { });

            if (warn) setTimeout(() => warn.delete().catch(() => { }), 5000);

            if (automod.logChannel) {
                const logChan = await message.guild.channels.fetch(automod.logChannel).catch(() => null);
                if (logChan) {
                    const logEmbed = createCardEmbed(message.guild.id, {
                        title: "AutoMod Event",
                        description: `
👤 **User:** ${message.author} (${message.author.id})
📢 **Channel:** ${message.channel}
🚨 **Violation:** ${violation}
📝 **Preview:** \`${content.substring(0, 100)}\`
`,
                        isPremium,
                        type: "error"
                    });
                    await logChan.send({ embeds: [logEmbed] }).catch(() => { });
                }
            }
        }
    } catch (err) {
        console.error('[AUTOMOD MSG ERROR]:', err);
    }
}

module.exports = { handleAutoModCommand, handleAutoModMessage };
