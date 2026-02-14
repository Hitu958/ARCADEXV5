const { PermissionsBitField } = require('discord.js');
const { createEmbed, createCardEmbed, createProgressBar } = require('../utils/embedFactory');
const { ensureGuild, getUserEconomy, checkPremium } = require('../utils/database');

/**
 * ArcadeX Elite Treasury System
 * Features: Supabase Integration, Server-wide Upgrades, Standardized Embeds
 */

async function handleTreasuryCommand(interaction) {
    const { commandName, guildId, member, options, user } = interaction;

    try {
        const guildData = await ensureGuild(guildId);
        const userEco = await getUserEconomy(guildId, user.id);
        const isPremium = checkPremium(guildData) || checkPremium(userEco);
        const eco = guildData.economy || {};
        const currency = eco.currencySymbol || "🪙";

        if (commandName === 'treasury') {
            const ecoBoostLevel = eco.upgrades?.ecoBoost || 0;
            const nextUpgradeCost = 50000 * (ecoBoostLevel + 1);
            const treasuryBalance = eco.treasury || 0;

            const bar = createProgressBar(treasuryBalance, nextUpgradeCost);

            const description = `
🏦 Treasury Balance • **${currency} ${treasuryBalance.toLocaleString()}**

━━━━━━━━━━━━━━━━━━

🎯 **Next Upgrade Goal**
${bar}
**${treasuryBalance.toLocaleString()} / ${nextUpgradeCost.toLocaleString()}**
*Unlocks Eco Boost Level ${ecoBoostLevel + 1}*

━━━━━━━━━━━━━━━━━━

📊 Current Tax Rate • **${((eco.taxRate || 0.05) * 100).toFixed(1)}%**
⚡ Active Boosts    • **+${ecoBoostLevel * 10}% Economy**

━━━━━━━━━━━━━━━━━━

*Community funds are used for server-wide upgrades.*
`;
            return interaction.reply({
                embeds: [createCardEmbed(guildId, { title: "Server Treasury", description, isPremium })]
            });
        }

        if (commandName === 'upgrade') {
            if (!member.permissions.has(PermissionsBitField.Flags.ManageGuild)) {
                return interaction.reply({
                    embeds: [createEmbed(guildId, { title: "Clearance Error", description: "❌ Manage Server permission required to fund upgrades.", type: "error", isPremium })],
                    ephemeral: true
                });
            }

            const perk = options.getString('perk');
            const ecoBoostLevel = eco.upgrades?.ecoBoost || 0;
            const extraSlotsLevel = eco.upgrades?.extraSlots || 0;

            let cost = 0;
            if (perk === 'ecoBoost') cost = 50000 * (ecoBoostLevel + 1);
            else if (perk === 'extraSlots') cost = 100000 * (extraSlotsLevel + 1);

            if ((eco.treasury || 0) < cost) {
                return interaction.reply({
                    embeds: [createEmbed(guildId, {
                        title: "Funding Shortfall",
                        description: `❌ Insufficient treasury funds. Need **${cost.toLocaleString()} ${currency}**.\n\n📊 Strategy: Encourage more economic activity to increase tax revenue.`,
                        type: "error",
                        isPremium
                    })],
                    ephemeral: true
                });
            }

            // Perform upgrade
            eco.treasury -= cost;
            if (!eco.upgrades) eco.upgrades = { ecoBoost: 0, extraSlots: 0 };
            eco.upgrades[perk]++;

            await guildData.save();

            const description = `
✨ **UPGRADE UNLOCKED**

The server treasury has successfully funded a new infrastructure node.

**Node:** ${perk === 'ecoBoost' ? `Economy Boost Level ${eco.upgrades[perk]}` : `Extra Slots Level ${eco.upgrades[perk]}`}

━━━━━━━━━━━━━━━━━━
💰 Cost: **${cost.toLocaleString()} ${currency}**
⚡ Remaining Treasury: **${eco.treasury.toLocaleString()} ${currency}**
`;
            return interaction.reply({
                embeds: [createCardEmbed(guildId, { title: "Engineering Update", description, type: "success", isPremium })]
            });
        }
    } catch (err) {
        console.error('[TREASURY ERROR]:', err);
        return interaction.reply({ content: "❌ Internal treasury management error.", ephemeral: true });
    }
}

module.exports = { handleTreasuryCommand };
