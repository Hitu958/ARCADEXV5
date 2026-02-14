const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ComponentType } = require('discord.js');
const Giveaway = require('../models/Giveaway');
const { ensureGuild, getUserEconomy, checkPremium } = require('../utils/database');
const { createEmbed, createCardEmbed } = require('../utils/embedFactory');

/**
 * ArcadeX Elite Giveaway System
 * Features: Reliability Hardening, Duplicate Entry Prevention, Error Resilience
 */

async function handleGiveawayCommand(interaction) {
    const { commandName, guildId, user, options, client, member } = interaction;

    // Defer immediately to prevent interaction timeout
    await interaction.deferReply({ ephemeral: true });

    try {
        const guildData = await ensureGuild(guildId);
        if (!guildData) {
            return interaction.editReply({ content: "⚠️ **Database Error**: Guild data not found." });
        }

        const userEco = await getUserEconomy(guildId, user.id);
        const isPremium = checkPremium(guildData) || checkPremium(userEco);
        const subcommand = options.getSubcommand();

        if (subcommand === 'create') {
            const activeCount = await Giveaway.countDocuments({ guildId, ended: false });
            if (!isPremium && activeCount >= 1) {
                return interaction.editReply({
                    embeds: [createEmbed(guildId, {
                        title: "Tier Limit",
                        description: "❌ Free servers are capped at **1 active giveaway**.\n\n✨ Upgrade to **Premium** for infinite standard-shattering growth!",
                        type: "error",
                        isPremium
                    })]
                });
            }

            const prize = options.getString('prize');
            const winners = options.getInteger('winners') || 1;
            let duration = options.getInteger('duration'); // mins
            const channel = options.getChannel('channel') || interaction.channel;

            let endsAt;
            // Handle Lifetime / No Duration Logic
            if (!duration || duration <= 0) {
                // 100 Years for "Lifetime" if admin/premium, or just default to 24h if user forgot
                // Assuming "Lifetime" means indefinite, we set it far in future. 
                // Note: Users might just forget to enter it.
                // Let's assume if it's 0 or null, we check intent. 
                // If the user meant "Lifetime", we set it to 100 years.
                if (isPremium || member.permissions.has(PermissionFlagsBits.Administrator)) {
                    duration = 52560000; // 100 years in minutes
                } else {
                    return interaction.editReply({
                        embeds: [createEmbed(guildId, { title: "Error", description: "❌ You must specify a valid duration (minutes).", type: "error" })]
                    });
                }
            }

            endsAt = new Date(Date.now() + (duration * 60000));

            const embed = new EmbedBuilder()
                .setTitle(`🎉 ELITE GIVEAWAY: ${prize.toUpperCase()} 🎉`)
                .setDescription(`
**Opportunity Incoming!**
React with 🎉 to enter the draft window.

━━━━━━━━━━━━━━━━━━
💰 Reward     • **${prize}**
👥 Drafts     • **${winners} Winner(s)**
⌛ Finalizes  • <t:${Math.floor(endsAt.getTime() / 1000)}:R>
👤 Host       • ${user}
━━━━━━━━━━━━━━━━━━
`)
                .setColor(isPremium ? 0x9B59B6 : 0x5865F2)
                .setTimestamp(endsAt)
                .setFooter({ text: "ArcadeX Giveaway Engine • Stable Edition" });

            const msg = await channel.send({ embeds: [embed] }).catch(() => null);
            if (!msg) {
                return interaction.editReply({
                    embeds: [createEmbed(guildId, { title: "Permission Error", description: "❌ Failed to send giveaway message. Please check my channel permissions.", type: "error", isPremium })]
                });
            }

            await msg.react('🎉').catch(() => { });

            const giveaway = new Giveaway({
                guildId,
                channelId: channel.id,
                messageId: msg.id,
                prize,
                winnersCount: winners,
                endsAt,
                participants: []
            });

            await giveaway.save();

            return interaction.editReply({
                embeds: [createEmbed(guildId, { title: "Draft Initiated", description: `✅ Entry portal opened in ${channel}.`, type: "success", isPremium })]
            });
        }

        if (subcommand === 'end') {
            const id = options.getString('id');

            // 1. Direct ID provided
            if (id) {
                const giveaway = await Giveaway.findOne({ messageId: id, guildId });
                if (!giveaway || giveaway.ended) {
                    return interaction.editReply({
                        embeds: [createEmbed(guildId, { title: "Lookup Error", description: "❌ Giveaway not found or already concluded.", type: "error", isPremium })]
                    });
                }
                await endGiveaway(client, guildId, giveaway, isPremium);
                return interaction.editReply({
                    embeds: [createEmbed(guildId, { title: "System Override", description: "✅ Giveaway terminated manually.", type: "success", isPremium })]
                });
            }

            // 2. No ID -> Show Dropdown
            const activeGiveaways = await Giveaway.find({ guildId, ended: false });
            if (activeGiveaways.length === 0) {
                return interaction.editReply({
                    embeds: [createEmbed(guildId, { title: "Status", description: "❌ No active giveaways found to end.", type: "error", isPremium })]
                });
            }

            // Create options for dropdown
            const selectOptions = activeGiveaways.map(g => ({
                label: `Prize: ${g.prize.substring(0, 25)}`,
                description: `Ends: ${new Date(g.endsAt).toLocaleString()} | ${g.participants.length} Entries`,
                value: g.messageId
            })).slice(0, 25); // Discord limit

            const row = new ActionRowBuilder().addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId('giveaway_end_select')
                    .setPlaceholder('Select a giveaway to terminate...')
                    .addOptions(selectOptions)
            );

            const reply = await interaction.editReply({
                embeds: [createEmbed(guildId, { title: "Select Giveaway", description: "Choose which giveaway to end from the active list below.", isPremium })],
                components: [row],
                fetchReply: true
            });

            // Handle Selection
            const filter = i => i.customId === 'giveaway_end_select' && i.user.id === user.id;
            try {
                const selection = await reply.awaitMessageComponent({ filter, componentType: ComponentType.StringSelect, time: 60000 });
                const selectedId = selection.values[0];
                const selectedGiveaway = await Giveaway.findOne({ messageId: selectedId, guildId });

                if (selectedGiveaway && !selectedGiveaway.ended) {
                    await endGiveaway(client, guildId, selectedGiveaway, isPremium);
                    await selection.update({
                        embeds: [createEmbed(guildId, { title: "System Override", description: `✅ Ended giveaway for **${selectedGiveaway.prize}**.`, type: "success", isPremium })],
                        components: []
                    });
                } else {
                    await selection.update({ content: "❌ Giveaway already ended or invalid.", components: [] });
                }
            } catch (e) {
                // Timeout
                await interaction.editReply({ content: "❌ Selection timed out.", components: [] });
            }
            return;
        }

        if (subcommand === 'reroll') {
            const id = options.getString('id');
            const giveaway = await Giveaway.findOne({ messageId: id, guildId });

            if (!giveaway || !giveaway.ended) {
                return interaction.editReply({
                    embeds: [createEmbed(guildId, { title: "Status Error", description: "❌ Giveaway not found or still active.", type: "error", isPremium })]
                });
            }
            if (giveaway.participants.length === 0) {
                return interaction.editReply({
                    embeds: [createEmbed(guildId, { title: "Draft Error", description: "❌ No valid participants found for reroll.", type: "error", isPremium })]
                });
            }

            const winnerId = giveaway.participants[Math.floor(Math.random() * giveaway.participants.length)];
            const channel = await client.channels.fetch(giveaway.channelId).catch(() => null);

            if (channel) {
                await channel.send({
                    embeds: [createEmbed(guildId, { title: "Reroll Complete", description: `🎊 New winner drafted: <@${winnerId}>\n🏆 Prize: **${giveaway.prize}**`, type: "success", isPremium })]
                });
            }
            return interaction.editReply({
                embeds: [createEmbed(guildId, { title: "Draft Finalized", description: "✅ New winner has been calculated and announced.", type: "success", isPremium })]
            });
        }
    } catch (err) {
        console.error('[GIVEAWAY ERROR]:', err);
        return interaction.editReply({
            embeds: [createEmbed(guildId, { title: "System Failure", description: "❌ Internal giveaway engine error.", type: "error", isPremium: false })]
        });
    }
}

async function endGiveaway(client, guildId, giveaway, isPremium) {
    try {
        const channel = await client.channels.fetch(giveaway.channelId).catch(() => null);
        if (!channel) return;

        const message = await channel.messages.fetch(giveaway.messageId).catch(() => null);

        if (giveaway.participants.length === 0) {
            if (message) {
                const embed = EmbedBuilder.from(message.embeds[0])
                    .setDescription("❌ **Concluded: No valid entries registered.**")
                    .setColor(0xE74C3C);
                await message.edit({ embeds: [embed] }).catch(() => { });
            }
        } else {
            const winners = [];
            const pool = [...new Set(giveaway.participants)]; // Ensure uniqueness
            for (let i = 0; i < Math.min(giveaway.winnersCount, pool.length); i++) {
                const idx = Math.floor(Math.random() * pool.length);
                winners.push(pool[idx]);
                pool.splice(idx, 1);
            }

            if (message) {
                const embed = EmbedBuilder.from(message.embeds[0])
                    .setDescription(`
**Elite Draft Concluded!**
The results have been processed by the ArcadeX engine.

━━━━━━━━━━━━━━━━━━
🏆 **Winners:** ${winners.map(w => `<@${w}>`).join(', ')}
💰 **Prize:** ${giveaway.prize}
━━━━━━━━━━━━━━━━━━
`)
                    .setColor(0x2ECC71);
                await message.edit({ embeds: [embed] }).catch(() => { });
            }

            await channel.send(`🎉 **CONGRATULATIONS!** ${winners.map(w => `<@${w}>`).join(', ')} won **${giveaway.prize}**!`).catch(() => { });
        }

        giveaway.ended = true;
        await giveaway.save();
    } catch (err) {
        console.error('[END GIVEAWAY ERROR]:', err);
    }
}

async function handleGiveawayReaction(reaction, user) {
    if (user.bot) return;
    if (reaction.emoji.name !== '🎉') return;

    try {
        const giveaway = await Giveaway.findOne({ messageId: reaction.message.id, ended: false });
        if (!giveaway) return;

        if (!giveaway.participants.includes(user.id)) {
            giveaway.participants.push(user.id);
            await giveaway.save();
        }
    } catch (err) {
        console.error('[REACTION ERROR]:', err);
    }
}

async function checkGiveaways(client) {
    try {
        const active = await Giveaway.find({ ended: false, endsAt: { $lte: new Date() } });
        for (const g of active) {
            const guildData = await ensureGuild(g.guildId);
            await endGiveaway(client, g.guildId, g, guildData?.premiumTier === 'premium');
        }
    } catch (err) {
        console.error('[CHECK GIVEAWAYS ERROR]:', err);
    }
}

module.exports = { handleGiveawayCommand, handleGiveawayReaction, checkGiveaways };
