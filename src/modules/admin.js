const { PermissionsBitField } = require('discord.js');
const { ensureGuild } = require('../utils/database');
const { createEmbed } = require('../utils/embedFactory');

async function handleAdminCommand(interaction, ownerId) {
    const { user, options, guildId } = interaction;

    if (user.id !== ownerId) {
        return interaction.reply({
            embeds: [createEmbed(guildId, {
                title: "Unauthorized",
                description: "❌ This command is reserved for the Bot Owner.",
                type: "error"
            })],
            ephemeral: true
        });
    }

    const subcommand = options.getSubcommand();

    if (subcommand === 'grantpremium') {
        const targetUserId = options.getUser('user').id;
        const tier = options.getString('tier') || 'premium';
        const durationInput = options.getString('duration');
        let days = 0;

        if (durationInput) {
            const match = durationInput.match(/^(\d+)([dmy]?)$/i);
            if (match) {
                const val = parseInt(match[1]);
                const unit = match[2].toLowerCase();
                if (unit === 'y') days = val * 365;
                else if (unit === 'm') days = val * 30;
                else days = val; // default to days
            }
        }

        const { getUserEconomy } = require('../utils/database');
        const userEco = await getUserEconomy(guildId, targetUserId);

        userEco.premiumTier = tier;

        if (days > 0) {
            userEco.premiumExpiresAt = new Date(Date.now() + (days * 24 * 60 * 60 * 1000));
        } else {
            userEco.premiumExpiresAt = null; // Lifetime
        }

        await userEco.save();

        return interaction.reply({
            embeds: [createEmbed(guildId, {
                title: "Premium Granted",
                description: `✅ User <@${targetUserId}> set to **${tier.toUpperCase()}** tier.\n📅 Expires: ${userEco.premiumExpiresAt ? new Date(userEco.premiumExpiresAt).toLocaleDateString() : 'Lifetime'}`,
                type: "success"
            })],
            ephemeral: true
        });
    }

    if (subcommand === 'revokepremium') {
        const targetUserId = options.getUser('user').id;
        const { getUserEconomy } = require('../utils/database');
        const userEco = await getUserEconomy(guildId, targetUserId);

        userEco.premiumTier = 'free';
        userEco.premiumExpiresAt = null;
        await userEco.save();

        return interaction.reply({
            embeds: [createEmbed(guildId, {
                title: "Premium Revoked",
                description: `❌ User <@${targetUserId}> reverted to **FREE** tier.`,
                type: "error"
            })],
            ephemeral: true
        });
    }
}

module.exports = { handleAdminCommand };
