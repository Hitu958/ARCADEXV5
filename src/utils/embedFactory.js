const { EmbedBuilder } = require('discord.js');

/**
 * ArcadeX Embed Factory
 * Visual Elite Standardization
 */

function createEmbed(guildId, { title, description, type = "info", isPremium = false }) {
    let color = isPremium ? 0x9B59B6 : 0x5865F2; // Deep Purple vs Blurple

    if (type === "success") color = 0x2ECC71;
    else if (type === "error") color = 0xE74C3C;
    else if (type === "warning") color = 0xF1C40F;

    const prefix = isPremium ? "✨" : "⚡";
    const headerPrefix = isPremium ? "ARCADEX ELITE • " : "ARCADEX • ";
    const footerText = isPremium ? "✨ ArcadeX Premium • Elite SaaS Suite" : "ArcadeX • /premium to upgrade";

    return new EmbedBuilder()
        .setTitle(`${prefix} ${headerPrefix}${title.toUpperCase()}`)
        .setDescription(description)
        .setColor(color)
        .setTimestamp()
        .setFooter({ text: footerText });
}

function createCardEmbed(guildId, { title, description, color, type, isPremium = false }) {
    let baseColor = isPremium ? 0x8E44AD : 0x5865F2;

    if (type === "success") baseColor = 0x2ECC71;
    else if (type === "error") baseColor = 0xE74C3C;
    else if (type === "warning") baseColor = 0xF1C40F;

    const prefix = isPremium ? "✨" : "⚡";
    const headerPrefix = isPremium ? "ARCADEX ELITE • " : "ARCADEX • ";
    const footerText = isPremium
        ? "✨ ArcadeX Premium • Enterprise Security & Insights"
        : "ArcadeX • Powering your Discord Ecosystem";

    return new EmbedBuilder()
        .setTitle(`${prefix} ${headerPrefix}${title.toUpperCase()}`)
        .setDescription(description)
        .setColor(color || baseColor)
        .setTimestamp()
        .setFooter({ text: footerText });
}

function createProgressBar(current, max, size = 16) {
    const progress = Math.min(current / max, 1);
    const filled = Math.round(progress * size);
    const empty = size - filled;
    return `\`${"█".repeat(filled)}${"░".repeat(empty)}\``;
}

module.exports = { createEmbed, createCardEmbed, createProgressBar };

