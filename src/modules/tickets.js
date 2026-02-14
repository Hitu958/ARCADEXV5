const {
    PermissionFlagsBits,
    ChannelType,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    StringSelectMenuBuilder,
    EmbedBuilder
} = require('discord.js');
const { ensureGuild, getUserEconomy, checkPremium } = require('../utils/database');
const { createEmbed } = require('../utils/embedFactory');
const { from } = require('../utils/supabase');

async function handleTicketCommand(interaction) {
    const { options, guildId, guild, member, channel, user } = interaction;
    if (!member.permissions.has(PermissionFlagsBits.Administrator)) {
        return interaction.reply({ content: "❌ Admins only.", ephemeral: true });
    }

    const sub = options.getSubcommand();
    const guildData = await ensureGuild(guildId);
    const userEco = await getUserEconomy(guildId, user.id);
    const isPremium = checkPremium(guildData) || checkPremium(userEco);

    if (sub === 'setup') {
        const category = options.getChannel('category');
        const role = options.getRole('support_role');
        const log = options.getChannel('log_channel');

        guildData.tickets.enabled = true;
        guildData.tickets.categoryId = category.id;
        guildData.tickets.supportRoleId = role.id;
        if (log) guildData.tickets.logChannelId = log.id;

        await guildData.save();

        return interaction.reply({
            embeds: [createEmbed(guildId, {
                title: "Ticket System Activated",
                description: `🧩 **Category:** ${category}\n` +
                    `🛡️ **Support Role:** ${role}\n` +
                    `📜 **Log Channel:** ${log || 'None'}\n` +
                    `━━━━━━━━━━━━━━━━━━━\n` +
                    `ArcadeX Support Engine is now ready.`,
                type: "success",
                isPremium
            })]
        });
    }

    if (sub === 'panel') {
        const embed = createEmbed(guildId, {
            title: "Support Center",
            description: "Need help?\nClick the button below to open a private ticket.\n\n" +
                "━━━━━━━━━━━━━━━━━━━\n" +
                "🛡️ **Secure**\n" +
                "⚡ **Fast Response**\n" +
                "🎯 **Dedicated Support**\n" +
                "━━━━━━━━━━━━━━━━━━━",
            isPremium
        });

        const row = new ActionRowBuilder();

        if (isPremium) {
            const select = new StringSelectMenuBuilder()
                .setCustomId('ticket_create_select')
                .setPlaceholder('Select ticket type...')
                .addOptions([
                    { label: 'Support', description: 'General server support', value: 'Support', emoji: '🎟️' },
                    { label: 'Bug Report', description: 'Report a technical issue', value: 'Bug', emoji: '🐛' },
                    { label: 'Partnership', description: 'Inquire about partnerships', value: 'Partnership', emoji: '🤝' }
                ]);
            row.addComponents(select);
        } else {
            const btn = new ButtonBuilder()
                .setCustomId('ticket_create_btn')
                .setLabel('Create Ticket')
                .setEmoji('🎟️')
                .setStyle(ButtonStyle.Primary);
            row.addComponents(btn);
        }

        await channel.send({ embeds: [embed], components: [row] });
        return interaction.reply({ content: "✅ Panel sent.", ephemeral: true });
    }
}

async function handleTicketInteraction(interaction) {
    const { customId, guildId, guild, user, member, channel } = interaction;
    const guildData = await ensureGuild(guildId);
    const userEco = await getUserEconomy(guildId, user.id);
    const isPremium = checkPremium(guildData) || checkPremium(userEco);

    if (customId === 'ticket_create_btn' || customId === 'ticket_create_select') {
        if (!guildData.tickets.enabled) return interaction.reply({ content: "❌ Ticket system is disabled.", ephemeral: true });

        const ticketRes = await from('Ticket').select('*');
        if (ticketRes.error) {
            return interaction.reply({ content: "⚠️ **Database Error**: Could not access tickets table.", ephemeral: true });
        }

        const openTicketsList = ticketRes.data?.filter(d => d.guildId === guildId && d.userId === user.id && !d.closed);
        const openTickets = openTicketsList?.length || 0;
        if (openTickets >= (guildData.tickets.maxOpenPerUser || 1)) {
            return interaction.reply({ content: `❌ You already have ${openTickets} open ticket(s).`, ephemeral: true });
        }

        const type = interaction.isStringSelectMenu() ? interaction.values[0] : 'Support';

        // Create Channel
        const ticketChannel = await guild.channels.create({
            name: `ticket-${user.username}`,
            type: ChannelType.GuildText,
            parent: guildData.tickets.categoryId,
            permissionOverwrites: [
                { id: guild.roles.everyone, deny: [PermissionFlagsBits.ViewChannel] },
                { id: user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.ReadMessageHistory] },
                { id: guildData.tickets.supportRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] }
            ]
        });

        // Save to DB
        await from('Ticket').insert({
            guildId,
            userId: user.id,
            channelId: ticketChannel.id,
            type,
            createdAt: new Date().toISOString()
        });

        const welcomeEmbed = createEmbed(guildId, {
            title: "Ticket Created",
            description: `Hello ${user},\n\nA support member will assist you shortly.\n\n` +
                `━━━━━━━━━━━━━━━━━━━\n` +
                `🔒 **Type:** ${type}\n` +
                `📅 **Created:** <t:${Math.floor(Date.now() / 1000)}:F>\n` +
                `━━━━━━━━━━━━━━━━━━━`,
            isPremium
        });

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setCustomId('ticket_close_ask')
                .setLabel('Close Ticket')
                .setEmoji('🔒')
                .setStyle(ButtonStyle.Danger)
        );

        if (isPremium) {
            row.addComponents(
                new ButtonBuilder()
                    .setCustomId('ticket_claim')
                    .setLabel('Claim Ticket')
                    .setEmoji('📁')
                    .setStyle(ButtonStyle.Success)
            );
        }

        await ticketChannel.send({ content: `${user} | <@&${guildData.tickets.supportRoleId}>`, embeds: [welcomeEmbed], components: [row] });

        return interaction.reply({ content: `✅ Ticket created: ${ticketChannel}`, ephemeral: true });
    }

    if (customId === 'ticket_close_ask') {
        const embed = createEmbed(guildId, {
            title: "Close Ticket",
            description: "⚠️ **Are you sure you want to close this ticket?**",
            type: "warning",
            isPremium
        });

        const row = new ActionRowBuilder().addComponents(
            new ButtonBuilder().setCustomId('ticket_close_confirm').setLabel('Confirm Close').setStyle(ButtonStyle.Danger),
            new ButtonBuilder().setCustomId('ticket_close_cancel').setLabel('Cancel').setStyle(ButtonStyle.Secondary)
        );

        return interaction.reply({ embeds: [embed], components: [row] });
    }

    if (customId === 'ticket_close_cancel') {
        return interaction.message.delete().catch(() => { });
    }

    if (customId === 'ticket_close_confirm') {
        const { data: tickets } = await from('Ticket').select('*').then(r => ({ data: r.data?.filter(d => d.channelId === channel.id) }));
        const ticket = tickets?.[0];
        if (!ticket) return interaction.reply({ content: "❌ Error: Ticket not found in database.", ephemeral: true });

        await interaction.reply({
            embeds: [createEmbed(guildId, { title: "Ticket Closing", description: "🟢 **Ticket Closed.**\nChannel will be deleted in 10 seconds...", type: "success", isPremium })]
        });

        // Log
        if (guildData.tickets.logChannelId) {
            const logChannel = guild.channels.cache.get(guildData.tickets.logChannelId);
            if (logChannel) {
                const duration = Math.floor((Date.now() - ticket.createdAt) / 60000);
                const logEmbed = createEmbed(guildId, {
                    title: "📁 Ticket Log",
                    description: `👤 **User:** <@${ticket.userId}>\n` +
                        `🕒 **Opened:** <t:${Math.floor(ticket.createdAt / 1000)}:R>\n` +
                        `🕒 **Closed:** <t:${Math.floor(Date.now() / 1000)}:R>\n` +
                        `⏳ **Duration:** ${duration} mins\n` +
                        `🎯 **Type:** ${ticket.type}\n` +
                        `👮 **Handled By:** ${ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'None'}`,
                    isPremium
                });
                logChannel.send({ embeds: [logEmbed] }).catch(() => { });
            }
        }

        await from('Ticket').delete({ channelId: channel.id });
        setTimeout(() => channel.delete().catch(() => { }), 10000);
    }

    if (customId === 'ticket_claim') {
        if (!member.roles.cache.has(guildData.tickets.supportRoleId) && !member.permissions.has(PermissionFlagsBits.Administrator)) {
            return interaction.reply({ content: "❌ Only support members can claim tickets.", ephemeral: true });
        }

        const { data: tickets } = await from('Ticket').select('*').then(r => ({ data: r.data?.filter(d => d.channelId === channel.id) }));
        const ticket = tickets?.[0];
        if (ticket.claimedBy) return interaction.reply({ content: `❌ This ticket is already claimed by <@${ticket.claimedBy}>.`, ephemeral: true });

        await from('Ticket').update({ channelId: channel.id }, { claimedBy: user.id });
        ticket.claimedBy = user.id;

        const claimEmbed = createEmbed(guildId, {
            title: "Ticket Claimed",
            description: `👮 **${user.username}** has claimed this ticket and will be assisting you.`,
            type: "success",
            isPremium
        });

        // Update interaction components to remove claim button
        const row = ActionRowBuilder.from(interaction.message.components[0]);
        row.components = row.components.filter(c => c.customId !== 'ticket_claim');

        await interaction.message.edit({ components: [row] });
        return interaction.reply({ embeds: [claimEmbed] });
    }
}

async function autoCleanTickets(client) {
    try {
        const { data: tickets } = await from('Ticket').select('*');
        if (!tickets) return;

        // Filter manually if API support for match is limited in polyfill
        const openTickets = tickets.filter(t => !t.closed);

        for (const ticket of openTickets) {
            const guild = client.guilds.cache.get(ticket.guildId);
            if (!guild) {
                await from('Ticket').delete().match({ channelId: ticket.channelId });
                continue;
            }
            const channel = guild.channels.cache.get(ticket.channelId);
            if (!channel) {
                await from('Ticket').delete().match({ channelId: ticket.channelId });
            }
        }
    } catch (e) {
        // Silent fail on auto-clean
    }
}

module.exports = {
    handleTicketCommand,
    handleTicketInteraction,
    autoCleanTickets
};
