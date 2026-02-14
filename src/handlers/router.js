const { handleMusicCommand } = require('../modules/music');
const { handleEconomyCommand } = require('../modules/economy');
const { handleTreasuryCommand } = require('../modules/treasury');
const { handleIdentityCommand } = require('../modules/identity');
const { handleGiveawayCommand } = require('../modules/giveaway');
const { handleAutoModCommand } = require('../modules/automod');
const { handleGuardianCommand } = require('../modules/guardian');
const { handlePackCommand } = require('../modules/packs');
const { handleRoleIconCommand } = require('../modules/roles');
const { handleVerifyCommand } = require('../modules/captcha');
const { handleAdminCommand } = require('../modules/admin');
const { handleInvitesCommand } = require('../modules/invites');
const { handleAntiRaidCommand } = require('../modules/antiraid');
const { handleTicketCommand, handleTicketInteraction } = require('../modules/tickets');
const { getDatabase, ensureGuild } = require('../utils/database');
const { createEmbed } = require('../utils/embedFactory');

const OWNER_ID = '761192871483015178';

async function handleInteraction(interaction) {
    const { guildId, user } = interaction;
    const guildData = await ensureGuild(guildId);

    // Owner bypass or premium status
    const isPremium = guildData.premiumTier === 'premium' || user.id === OWNER_ID;

    if (interaction.isChatInputCommand()) {
        const { commandName } = interaction;

        // Route to Modules
        const musicCommands = ['play', 'skip', 'stop', 'pause', 'resume', 'queue', 'loop', 'volume', 'autoplay', '247', 'remove', 'shuffle', 'seek'];
        const economyCommands = ['balance', 'daily', 'work', 'deposit', 'withdraw', 'buybusiness', 'leaderboard', 'prestige', 'upgradebusiness', 'market', 'buy', 'inventory', 'trade', 'tradeaccept', 'tradedecline', 'duel', 'faction'];
        const treasuryCommands = ['treasury', 'upgrade'];
        const identityCommands = ['serverstats', 'settings', 'eventboost', 'premium'];
        const giveawayCommands = ['giveaway'];
        const automodCommands = ['automod'];
        const guardianCommands = ['guardian'];
        const packCommands = ['pack'];
        const roleCommands = ['roleicon'];
        const captchaCommands = ['verify'];
        const invitesCommands = ['invites'];
        const antiraidCommands = ['antiraid'];
        const ticketCommands = ['ticket'];
        const adminCommands = ['admin'];

        try {
            if (adminCommands.includes(commandName)) return await handleAdminCommand(interaction, OWNER_ID);
            if (musicCommands.includes(commandName)) return await handleMusicCommand(interaction);
            if (economyCommands.includes(commandName)) return await handleEconomyCommand(interaction);
            if (treasuryCommands.includes(commandName)) return await handleTreasuryCommand(interaction);
            if (identityCommands.includes(commandName)) return await handleIdentityCommand(interaction);
            if (giveawayCommands.includes(commandName)) return await handleGiveawayCommand(interaction);
            if (automodCommands.includes(commandName)) return await handleAutoModCommand(interaction);
            if (guardianCommands.includes(commandName)) return await handleGuardianCommand(interaction);
            if (packCommands.includes(commandName)) return await handlePackCommand(interaction);
            if (roleCommands.includes(commandName)) return await handleRoleIconCommand(interaction);
            if (captchaCommands.includes(commandName)) return await handleVerifyCommand(interaction);
            if (invitesCommands.includes(commandName)) return await handleInvitesCommand(interaction);
            if (antiraidCommands.includes(commandName)) return await handleAntiRaidCommand(interaction);
            if (ticketCommands.includes(commandName)) return await handleTicketCommand(interaction);
        } catch (error) {
            console.error(`Error handling ${commandName}:`, error);
            const errEmbed = createEmbed(guildId, { title: "Error", description: "An internal error occurred.", type: "error" });
            if (interaction.deferred || interaction.replied) await interaction.editReply({ embeds: [errEmbed] });
            else await interaction.reply({ embeds: [errEmbed], ephemeral: true });
        }
    } else if (interaction.isButton() || interaction.isStringSelectMenu()) {
        try {
            if (interaction.customId.startsWith('ticket_')) {
                return await handleTicketInteraction(interaction);
            }
        } catch (error) {
            console.error(`Error handling interaction ${interaction.customId}:`, error);
        }
    }
}

module.exports = { handleInteraction };
