const { PermissionsBitField, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { createEmbed, createCardEmbed, createProgressBar } = require('../utils/embedFactory');
const { ensureGuild, getUserEconomy, checkPremium } = require('../utils/database');
const User = require('../models/User');

/**
 * ArcadeX Identity & Premium Module
 * Features: Elite Badge System, Premium Gating, Standardized Stats
 */

async function handleIdentityCommand(interaction) {
    const { commandName, guildId, member, options, user } = interaction;

    try {
        const guildData = await ensureGuild(guildId);
        const userEco = await getUserEconomy(guildId, user.id);
        const isPremium = checkPremium(guildData) || checkPremium(userEco);

        if (commandName === 'premium') {
            if (isPremium) {
                const expiryStr = guildData.premiumExpiresAt ? `\n📅 Service Ends: **${guildData.premiumExpiresAt.toLocaleDateString()}**` : '\n📅 Service Status: **Lifetime / Elite Unlimited**';
                const description = `
🌟 **ARCADEX ELITE ACTIVATED**

This server is operating on our highest tier of service.
All enterprise systems are currently online and optimized.
${expiryStr}

━━━━━━━━━━━━━━━━━━

✨ **Elite Privileges:**
• 🟢 **Guardian AI**: Predict growth, block decay.
• 🟢 **Role Stylist**: Elite name branding.
• 🟢 **NQN Master**: Unlimited custom emoji packs.
• 🟢 **Advanced Security**: AI moderation & Captcha shields.
• 🟢 **Visual Elite**: Purple branding & custom embeds.
`;
                return interaction.reply({
                    embeds: [createCardEmbed(guildId, { title: "Elite Service Status", description, isPremium: true })]
                });
            } else {
                const description = `
❌ **PREMIUM NOT DETECTED**

This server is currently on the **ArcadeX Standard** plan.
Standardize your ecosystem and unlock the full power of ArcadeX.

━━━━━━━━━━━━━━━━━━

🚀 **Premium Features Locked:**
• 🧠 **Guardian AI**: Deep growth analytics.
• 👑 **Master NQN**: External emojis without Nitro.
• 💎 **Elite Visuals**: Purple branding presence.
• 🛡️ **Advanced Security**: AI moderation layer.
`;
                const row = new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setLabel('Upgrade to Elite')
                        .setURL(process.env.PREMIUM_URL || 'https://arcadex.xyz/premium')
                        .setStyle(ButtonStyle.Link)
                );

                return interaction.reply({
                    embeds: [createCardEmbed(guildId, { title: "Standard Service", description, type: "error", isPremium: false })],
                    components: [row]
                });
            }
        }

        if (commandName === 'serverstats') {
            const userCount = await User.countDocuments({ guildId });
            const eco = guildData.economy || {};
            const treasury = eco.treasury || 0;
            const difficulty = eco.difficulty || 'competitive';
            const symbol = eco.currencySymbol || "🪙";
            const name = eco.currencyName || "Coins";

            const reputation = Math.min(100, Math.floor((userCount * 2) + (treasury / 10000) + (eco.upgrades?.ecoBoost || 0) * 5));
            const bar = createProgressBar(reputation, 100);

            const description = `
📊 **Reputation Score** • **${reputation}/100**
${bar}

━━━━━━━━━━━━━━━━━━

🎮 Environment  •  **${difficulty.charAt(0).toUpperCase() + difficulty.slice(1)}**
💰 Currency     •  **${name} (${symbol})**
👥 Population   •  **${userCount} Active Users**

━━━━━━━━━━━━━━━━━━

🏦 Treasury     •  **${symbol} ${treasury.toLocaleString()}**
📈 Tax Margin   •  **${((eco.taxRate || 0.05) * 100).toFixed(1)}%**

━━━━━━━━━━━━━━━━━━
`;

            return interaction.reply({
                embeds: [createCardEmbed(guildId, { title: "Ecosystem Analytics", description, isPremium })]
            });
        }

        if (commandName === 'settings') {
            if (!member.permissions.has(PermissionsBitField.Flags.ManageGuild)) {
                return interaction.reply({ embeds: [createEmbed(guildId, { title: "Error", description: "Manage Server required.", type: "error", isPremium })], ephemeral: true });
            }

            const subcommand = options.getSubcommand();
            if (subcommand === 'currency') {
                guildData.economy.currencyName = options.getString('name');
                guildData.economy.currencySymbol = options.getString('symbol');
                await guildData.save();
                return interaction.reply({
                    embeds: [createEmbed(guildId, { title: "Treasury Settings", description: `✅ Currency recalibrated to **${options.getString('name')}** (${options.getString('symbol')}).`, type: "success", isPremium })],
                    ephemeral: true
                });
            }
            if (subcommand === 'difficulty') {
                const mode = options.getString('mode');
                guildData.economy.difficulty = mode;
                if (mode === 'casual') guildData.economy.taxRate = 0.02;
                if (mode === 'competitive') guildData.economy.taxRate = 0.05;
                if (mode === 'hardcore') guildData.economy.taxRate = 0.10;
                await guildData.save();
                return interaction.reply({
                    embeds: [createEmbed(guildId, { title: "Ecosystem Strategy", description: `✅ Simulation difficulty set to **${mode.toUpperCase()}**.`, type: "success", isPremium })],
                    ephemeral: true
                });
            }
        }

        if (commandName === 'eventboost') {
            if (!member.permissions.has(PermissionsBitField.Flags.ManageGuild)) {
                return interaction.reply({
                    embeds: [createEmbed(guildId, { title: "Clearance Error", description: "❌ Management authority required for global events.", type: "error", isPremium })],
                    ephemeral: true
                });
            }

            const duration = options.getInteger('duration');
            const multiplier = options.getNumber('multiplier') || 2.0;

            if (!guildData.economy) guildData.economy = {};
            guildData.activeEvent = {
                type: 'boost',
                multiplier: multiplier,
                expiresAt: new Date(Date.now() + (duration * 60000))
            };

            await guildData.save();
            const description = `
🎉 **ELITE SERVER EVENT**
Multiplier: **${multiplier}x Income Boost**
Duration: **${duration} Minutes**

━━━━━━━━━━━━━━━━━━
🔥 All economy activities are currently boosted!
`;
            return interaction.reply({ embeds: [createCardEmbed(guildId, { title: "Global Event", description, type: "success", isPremium })] });
        }
    } catch (err) {
        console.error('[IDENTITY ERROR]:', err);
        return interaction.reply({
            embeds: [createEmbed(guildId, { title: "Identity Error", description: "❌ Internal profile module offline.", type: "error", isPremium: false })],
            ephemeral: true
        });
    }
}

module.exports = { handleIdentityCommand };
