const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType } = require('discord.js');
const Captcha = require('../models/Captcha');
const { ensureGuild, getUserEconomy, checkPremium } = require('../utils/database');
const { createCardEmbed, createEmbed } = require('../utils/embedFactory');

/**
 * ArcadeX Captcha Verification System
 * Features: Automatic Expiry, Persistent Attempt Tracking, Permission Safety
 */

async function handleMemberJoin(member) {
    try {
        const guildData = await ensureGuild(member.guild.id);
        if (!guildData || !guildData.captcha?.enabled) return;

        const userEco = await getUserEconomy(member.guild.id, member.id);
        const isPremium = checkPremium(guildData) || checkPremium(userEco);
        const code = Math.floor(1000 + Math.random() * 9000).toString();
        const timeout = guildData.captcha.timeout || 300000;
        const expiresAt = new Date(Date.now() + timeout);

        const verification = new Captcha({
            guildId: member.guild.id,
            userId: member.id,
            code,
            attempts: 0,
            expiresAt
        });
        await verification.save();

        const description = `
🛡️ **SECURITY VERIFICATION REQUIRED**

Welcome to **${member.guild.name}**.
To ensure community integrity, please verify your identity.

**Your Passcode:** \`${code}\`

━━━━━━━━━━━━━━━━━━
⌛ Verification Window: **<t:${Math.floor(expiresAt.getTime() / 1000)}:R>**
⚠️ Failure after **3 attempts** results in an automatic kick.
`;
        const embed = createCardEmbed(member.guild.id, {
            title: "Security Shield",
            description,
            isPremium
        });

        if (guildData.captcha.background) embed.setImage(guildData.captcha.background);

        await member.send({ embeds: [embed] }).catch(() => {
            console.warn(`[CAPTCHA] Could not DM user ${member.user.tag}`);
        });

        // Set auto-kick timeout if not verified
        setTimeout(async () => {
            const stillNeedsVerify = await Captcha.findOne({ userId: member.id, guildId: member.guild.id });
            if (stillNeedsVerify) {
                await member.kick("Captcha verification timeout.").catch(() => { });
                await stillNeedsVerify.deleteOne().catch(() => { });
            }
        }, timeout + 5000);

    } catch (err) {
        console.error('[CAPTCHA JOIN ERROR]:', err);
    }
}

async function handleVerifyCommand(interaction) {
    const { guildId, user, options, guild } = interaction;
    const code = options.getString('code');

    try {
        const guildData = await ensureGuild(guildId);
        const userEco = await getUserEconomy(guildId, user.id);
        const isPremium = checkPremium(guildData) || checkPremium(userEco);
        const verification = await Captcha.findOne({ guildId, userId: user.id });

        if (!verification) {
            return interaction.reply({
                embeds: [createEmbed(guildId, { title: "Verification", description: "❌ No pending verification found in the security logs.", type: "error", isPremium })],
                ephemeral: true
            });
        }

        // Expiry check
        if (new Date() > verification.expiresAt) {
            await verification.deleteOne();
            await guild.members.kick(user.id, "Verification expired.").catch(() => { });
            return interaction.reply({
                embeds: [createEmbed(guildId, { title: "Session Expired", description: "❌ Your verification window has closed. Access denied.", type: "error", isPremium })],
                ephemeral: true
            });
        }

        if (verification.code === code) {
            const member = await guild.members.fetch(user.id).catch(() => null);
            if (member && guildData.captcha.roleId) {
                await member.roles.add(guildData.captcha.roleId).catch(err => {
                    console.error('[CAPTCHA ROLE ERROR]:', err);
                });
            }

            await verification.deleteOne();

            return interaction.reply({
                embeds: [createCardEmbed(guildId, {
                    title: "Access Granted",
                    description: "✅ Identity confirmed. Welcome to the elite ecosystem.",
                    type: "success",
                    isPremium
                })],
                ephemeral: true
            });
        } else {
            verification.attempts += 1;
            if (verification.attempts >= 3) {
                await guild.members.kick(user.id, "Failed Captcha 3 times.").catch(() => { });
                await verification.deleteOne();
                return interaction.reply({
                    embeds: [createEmbed(guildId, { title: "Critical Failure", description: "❌ Security breach: Too many attempts. Connection terminated.", type: "error", isPremium })],
                    ephemeral: true
                });
            }
            await verification.save();
            return interaction.reply({
                embeds: [createEmbed(guildId, { title: "Passcode Error", description: `❌ Incorrect passcode. Remaining attempts: **${3 - verification.attempts}**`, type: "error", isPremium })],
                ephemeral: true
            });
        }
    } catch (err) {
        console.error('[CAPTCHA VERIFY ERROR]:', err);
        return interaction.reply({
            embeds: [createEmbed(guildId, { title: "System Error", description: "❌ Internal verification offline.", type: "error", isPremium: false })],
            ephemeral: true
        });
    }
}

module.exports = { handleMemberJoin, handleVerifyCommand };
