const { PermissionsBitField } = require('discord.js');
const { ensureGuild, getUserEconomy, checkPremium } = require('../utils/database');
const { createEmbed, createCardEmbed } = require('../utils/embedFactory');

/**
 * ArcadeX Role Icon & Name Management
 * Features: Double Bracket Prevention, Label Stripping, Permission Safety
 */

async function handleRoleIconCommand(interaction) {
    const { guildId, member, options, user } = interaction;

    try {
        const guildData = await ensureGuild(guildId);
        const userEco = await getUserEconomy(guildId, user.id);
        const isPremium = checkPremium(guildData) || checkPremium(userEco);

        if (!member.permissions.has(PermissionsBitField.Flags.ManageRoles)) {
            return interaction.reply({
                embeds: [createEmbed(guildId, { title: "Error", description: "Manage Roles permission required.", type: "error", isPremium })],
                ephemeral: true
            });
        }

        const role = options.getRole('role');
        const emoji = options.getString('emoji');

        // Logic: Strip previous labels [any] before updating
        const baseName = role.name.replace(/\s\[.*\]$/, '').trim();
        const newName = `${baseName} [${emoji}]`;

        if (newName.length > 32) {
            return interaction.reply({ content: "❌ Resulting role name exceeds 32 characters.", ephemeral: true });
        }

        await role.setName(newName).catch(err => {
            throw new Error(`Discord API Error: ${err.message}`);
        });

        const description = `
🎨 **ROLE STYLIZED**

**Target:** ${role}
**New Signature:** \`${newName}\`

━━━━━━━━━━━━━━━━━━
✨ Status: **Elite Branding Applied**
`;

        return interaction.reply({
            embeds: [createCardEmbed(guildId, { title: "Identity Modification", description, isPremium, type: "success" })]
        });

    } catch (err) {
        console.error('[ROLE ICON ERROR]:', err);
        return interaction.reply({ content: `❌ Failed to update role: ${err.message}`, ephemeral: true });
    }
}

module.exports = { handleRoleIconCommand };
