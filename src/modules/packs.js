const { WebhookClient, ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder, ComponentType } = require('discord.js');
const Pack = require('../models/Pack');
const { ensureGuild } = require('../utils/database');
const { createCardEmbed, createEmbed } = require('../utils/embedFactory');

/**
 * ArcadeX Master NQN System (Elite Edition)
 * Features: Interactive Button Browser, Webhook Recycling, Embed Standardization
 */

const packCache = new Map();
const webhookCache = new Map();
const OWNER_ID = '761192871483015178';

async function handlePackCommand(interaction) {
    const { commandName, guildId, user, options, client } = interaction;

    try {
        const { getUserEconomy, checkPremium } = require('../utils/database');
        const guildData = await ensureGuild(guildId);
        const userEco = await getUserEconomy(guildId, user.id);
        const isPremium = checkPremium(guildData) || checkPremium(userEco) || user.id === OWNER_ID;
        const packLimit = isPremium ? 2 : 1;
        const emojiLimit = isPremium ? 10 : 5;

        const subcommand = options.getSubcommand();

        if (subcommand === 'browse') {
            const packs = await Pack.find({ guildId });
            if (packs.length === 0) {
                return interaction.reply({
                    embeds: [createEmbed(guildId, {
                        title: "Library Empty",
                        description: "❌ No emoji packs have been registered in this sector.",
                        type: "error",
                        isPremium
                    })],
                    ephemeral: true
                });
            }

            let currentIndex = 0;
            let viewingEmojis = false;

            const generateEmbed = (index, showEmojis = false) => {
                const pack = packs[index];
                const author = client.users.cache.get(pack.authorId) || { username: "Unknown Author" };
                const packColor = isPremium ? 0x9B59B6 : 0x5865F2;

                if (showEmojis) {
                    const emojiList = pack.emojis.map(e => `<:${e.name}:${e.emojiId}>`).join(' ') || "*This pack is empty.*";
                    return new EmbedBuilder()
                        .setTitle(`🎭 ${pack.packName.toUpperCase()} — EMOJI LIBRARY`)
                        .setDescription(`━━━━━━━━━━━━━━━━━━\n\n${emojiList}\n\n━━━━━━━━━━━━━━━━━━`)
                        .setColor(packColor)
                        .setFooter({ text: `Owned by @${author.username} • ArcadeX NQN` });
                }

                return new EmbedBuilder()
                    .setTitle(`📦 EMOJI PACK — ${pack.packName.toUpperCase()}`)
                    .setDescription(`
👤 **Author**      • <@${pack.authorId}>
🧩 **Emoji Count** • **${pack.emojis.length}**

━━━━━━━━━━━━━━━━━━
Use the buttons below to browse the library.
`)
                    .setColor(packColor)
                    .setFooter({
                        text: `Pack ${index + 1} of ${packs.length}${isPremium ? " • ✨ Premium Pack Viewer" : ""} • ArcadeX NQN System`
                    })
                    .setTimestamp();
            };

            const generateButtons = (index, showEmojis = false) => {
                return new ActionRowBuilder().addComponents(
                    new ButtonBuilder()
                        .setCustomId('pack_prev')
                        .setLabel('Previous')
                        .setStyle(ButtonStyle.Secondary)
                        .setEmoji('◀')
                        .setDisabled(index === 0),
                    new ButtonBuilder()
                        .setCustomId('pack_next')
                        .setLabel('Next')
                        .setStyle(ButtonStyle.Secondary)
                        .setEmoji('▶')
                        .setDisabled(index === packs.length - 1),
                    new ButtonBuilder()
                        .setCustomId('pack_view')
                        .setLabel(showEmojis ? 'View Info' : 'View Emojis')
                        .setStyle(ButtonStyle.Primary)
                        .setEmoji(showEmojis ? 'ℹ️' : '📦'),
                    new ButtonBuilder()
                        .setCustomId('pack_close')
                        .setLabel('Close')
                        .setStyle(ButtonStyle.Danger)
                        .setEmoji('❌')
                );
            };

            const reply = await interaction.reply({
                embeds: [generateEmbed(currentIndex)],
                components: [generateButtons(currentIndex)],
                fetchReply: true
            });

            const collector = reply.createMessageComponentCollector({
                componentType: ComponentType.Button,
                time: 60000
            });

            collector.on('collect', async (i) => {
                if (i.user.id !== user.id) {
                    return i.reply({
                        embeds: [createEmbed(guildId, { title: "Clearance Error", description: "❌ You cannot control someone else's pack viewer.", type: "error" })],
                        ephemeral: true
                    });
                }

                if (i.customId === 'pack_close') {
                    await i.update({
                        embeds: [createEmbed(guildId, { title: "Session Closed", description: "✅ Pack browser terminated.", type: "info", isPremium })],
                        components: []
                    });
                    return collector.stop();
                }

                if (i.customId === 'pack_prev') currentIndex--;
                if (i.customId === 'pack_next') currentIndex++;
                if (i.customId === 'pack_view') viewingEmojis = !viewingEmojis;

                await i.update({
                    embeds: [generateEmbed(currentIndex, viewingEmojis)],
                    components: [generateButtons(currentIndex, viewingEmojis)]
                });
            });

            collector.on('end', async () => {
                try {
                    const disabledRow = new ActionRowBuilder().addComponents(
                        new ButtonBuilder().setCustomId('expire').setLabel('Session Expired').setStyle(ButtonStyle.Secondary).setDisabled(true)
                    );
                    await interaction.editReply({ components: [disabledRow] }).catch(() => { });
                } catch (err) { }
            });

            return;
        }

        if (subcommand === 'create') {
            const name = options.getString('name');
            const userPacks = await Pack.find({ authorId: user.id, guildId });

            if (userPacks.length >= packLimit) {
                return interaction.reply({
                    embeds: [createEmbed(guildId, {
                        title: "Tier Limit",
                        description: `❌ Account Clearance indicates **${packLimit}** pack(s) max.\n\n✨ Upgrade to **Premium** for infinite standard-shattering growth!`,
                        type: "error",
                        isPremium
                    })],
                    ephemeral: true
                });
            }

            const newPack = new Pack({
                packId: Math.random().toString(36).substr(2, 9).toUpperCase(),
                authorId: user.id,
                guildId,
                packName: name,
                emojis: []
            });

            await newPack.save();
            return interaction.reply({
                embeds: [createCardEmbed(guildId, {
                    title: "Pack Registered",
                    description: `✅ New database node established.\n\n📦 Name: **${name}**\n🆔 ID: \`${newPack.packId}\``,
                    type: "success",
                    isPremium
                })],
                ephemeral: true
            });
        }

        if (subcommand === 'addemoji') {
            const packId = options.getString('packid');
            const emojiInput = options.getString('emoji');

            const pack = await Pack.findOne({ packId: packId.toUpperCase(), authorId: user.id });
            if (!pack) {
                return interaction.reply({
                    embeds: [createEmbed(guildId, { title: "Access Error", description: "❌ Pack not found or ownership missing.", type: "error", isPremium })],
                    ephemeral: true
                });
            }

            if (pack.emojis.length >= emojiLimit) {
                return interaction.reply({
                    embeds: [createEmbed(guildId, { title: "Capacity Overflow", description: `❌ This pack is at its maximum limit of **${emojiLimit}** emojis.`, type: "error", isPremium })],
                    ephemeral: true
                });
            }

            let name, id;
            const fullMatch = emojiInput.match(/<:([a-zA-Z0-9_]+):([0-9]+)>/);
            const pairMatch = emojiInput.match(/^([a-zA-Z0-9_]+):([0-9]+)$/);
            const idOnly = emojiInput.match(/^[0-9]+$/);

            if (fullMatch) [_, name, id] = fullMatch;
            else if (pairMatch) [_, name, id] = pairMatch;
            else if (idOnly) {
                id = idOnly[0];
                const gEmoji = interaction.guild.emojis.cache.get(id);
                if (gEmoji) name = gEmoji.name;
                else return interaction.reply({
                    embeds: [createEmbed(guildId, { title: "Metadata Error", description: "❌ Emoji ID not found. Use `name:id` for external emojis.", type: "error", isPremium })],
                    ephemeral: true
                });
            } else {
                return interaction.reply({
                    embeds: [createEmbed(guildId, { title: "Protocol Error", description: "❌ Format required: `<:name:id>`, `name:id`, or `ID`.", type: "error", isPremium })],
                    ephemeral: true
                });
            }

            if (pack.emojis.some(e => e.emojiId === id)) return interaction.reply({ content: "❌ Node duplicate detected.", ephemeral: true });

            pack.emojis.push({ name, emojiId: id });
            await pack.save();
            packCache.delete(`${user.id}-${guildId}`);

            return interaction.reply({
                embeds: [createEmbed(guildId, {
                    title: "Node Integrated",
                    description: `✅ Added **:${name}:** to pack **${pack.packName}**.`,
                    type: "success",
                    isPremium
                })],
                ephemeral: true
            });
        }

        if (subcommand === 'delete') {
            const packId = options.getString('packid');
            const pack = await Pack.findOne({ packId: packId.toUpperCase(), authorId: user.id });

            if (!pack) return interaction.reply({
                embeds: [createEmbed(guildId, { title: "De-registration Error", description: "❌ Pack not found or ownership missing.", type: "error", isPremium })],
                ephemeral: true
            });

            await pack.deleteOne();
            packCache.delete(`${user.id}-${guildId}`);

            return interaction.reply({
                embeds: [createEmbed(guildId, { title: "Pack Purged", description: `✅ Pack \`${packId}\` removed from the central core.`, type: "success", isPremium })],
                ephemeral: true
            });
        }

        if (subcommand === 'editname') {
            const packId = options.getString('packid');
            const newName = options.getString('name');
            const pack = await Pack.findOne({ packId: packId.toUpperCase(), authorId: user.id });

            if (!pack) return interaction.reply({
                embeds: [createEmbed(guildId, { title: "Update Error", description: "❌ Pack not found or ownership missing.", type: "error", isPremium })],
                ephemeral: true
            });

            pack.packName = newName;
            await pack.save();

            return interaction.reply({
                embeds: [createEmbed(guildId, { title: "Node Renamed", description: `✅ Pack updated to **${newName}**.`, type: "success", isPremium })],
                ephemeral: true
            });
        }

    } catch (err) {
        console.error('[PACK ERROR]:', err);
        return interaction.reply({ embeds: [createEmbed(guildId, { title: "Module Error", description: "❌ Internal NQN system error.", type: "error" })], ephemeral: true });
    }
}

async function handleNQNMessage(message) {
    if (message.author.bot || !message.guild || message.webhookId) return;

    const emojiRegex = /:([a-zA-Z0-9_]+):/g;
    const matches = [...message.content.matchAll(emojiRegex)];
    if (matches.length === 0) return;

    try {
        const cacheKey = `${message.author.id}-${message.guild.id}`;
        let packs = packCache.get(cacheKey);
        if (!packs) {
            packs = await Pack.find({ authorId: message.author.id, guildId: message.guild.id });
            packCache.set(cacheKey, packs);
        }
        if (packs.length === 0) return;

        let hasReplacement = false;
        let newContent = message.content;
        const emojiMap = new Map();
        packs.forEach(p => p.emojis.forEach(e => { if (!emojiMap.has(e.name)) emojiMap.set(e.name, e.emojiId); }));

        for (const match of matches) {
            const emojiName = match[1];
            if (emojiMap.has(emojiName)) {
                newContent = newContent.replaceAll(`:${emojiName}:`, `<:${emojiName}:${emojiMap.get(emojiName)}>`);
                hasReplacement = true;
            }
        }

        if (hasReplacement) {
            const channelId = message.channel.id;
            let webhook = webhookCache.get(channelId);
            if (!webhook) {
                const webhooks = await message.channel.fetchWebhooks().catch(() => null);
                if (webhooks) {
                    webhook = webhooks.find(wh => wh.name === 'ArcadeX NQN');
                    if (!webhook && webhooks.size < 10) {
                        webhook = await message.channel.createWebhook({
                            name: 'ArcadeX NQN',
                            avatar: message.client.user.displayAvatarURL()
                        }).catch(() => null);
                    }
                }
                if (webhook) webhookCache.set(channelId, webhook);
            }

            if (webhook) {
                await message.delete().catch(() => { });
                const whClient = new WebhookClient({ url: webhook.url });
                await whClient.send({
                    content: newContent,
                    username: message.member.displayName,
                    avatarURL: message.author.displayAvatarURL()
                }).catch(() => { });
            }
        }
    } catch (err) {
        console.error('[NQN ENGINE ERROR]:', err);
    }
}

setInterval(() => { packCache.clear(); webhookCache.clear(); }, 600000);

module.exports = { handlePackCommand, handleNQNMessage };
