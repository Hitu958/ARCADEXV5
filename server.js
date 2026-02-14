require('dotenv').config();
const express = require('express');
const session = require('express-session');
const axios = require('axios');
const bodyParser = require('body-parser');
const cors = require('cors');
const { Client, GatewayIntentBits, Events, REST, Routes, PermissionsBitField, EmbedBuilder } = require('discord.js');

// --- Modular Imports ---
const { from } = require('./src/utils/supabase');
const { ensureGuild, updateGuildStats, rotateAnalytics } = require('./src/utils/database');
const { handleInteraction } = require('./src/handlers/router');
const { handleChatIncome, handlePassiveInterval } = require('./src/modules/economy');
const { handleMemberJoin } = require('./src/modules/captcha');
const { handleNQNMessage } = require('./src/modules/packs');
const { handleAutoModMessage } = require('./src/modules/automod');
const { handleGiveawayReaction, checkGiveaways } = require('./src/modules/giveaway');
const {
    initializeInviteCache,
    handleInviteJoin,
    handleInviteLeave
} = require('./src/modules/invites');
const {
    handleJoinDetection,
    handleMessageDetection
} = require('./src/modules/antiraid');
const {
    handleTicketCommand,
    handleTicketInteraction,
    autoCleanTickets
} = require('./src/modules/tickets');


// Initialize Supabase Connection
console.log('📡 ArcadeX Elite: Supabase REST Interface Ready.');

// --- Configuration ---
const PORT = process.env.PORT || 3000;

const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use(session({
    secret: process.env.SESSION_SECRET || 'arcadex-production-secret-2024',
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, secure: false }
}));

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMessageReactions,
        GatewayIntentBits.GuildInvites
    ],
    failIfNotExists: false
});

const activityBuffer = new Map();

// --- Bot Lifecycle ---

client.once(Events.ClientReady, async (c) => {
    console.log(`🚀 ArcadeX Elite Online | Target: ${c.user.tag}`);

    const commands = [
        { name: 'premium', description: '✨ Check server premium status & rewards' },
        { name: 'guardian', description: '🧠 Elite AI Analysis (Premium)', options: [{ name: 'scan', type: 1, description: 'Analyze server growth' }] },
        { name: 'play', description: '🎵 Play music', options: [{ name: 'query', type: 3, description: 'Song/URL', required: true }] },
        { name: 'skip', description: '⏭️ Skip song' },
        { name: 'stop', description: '⏹️ Stop playback' },
        { name: 'balance', description: '💰 View your finance overview' },
        { name: 'daily', description: '📅 Claim daily reward' },
        { name: 'work', description: '🔨 Work for coins' },
        { name: 'leaderboard', description: '🏆 Global wealth rankings' },
        { name: 'serverstats', description: '📊 Server health & economy stats' },
        {
            name: 'pack',
            description: '👑 Master NQN Emoji Packs',
            options: [
                {
                    name: 'browse',
                    type: 1,
                    description: 'View available packs',
                    options: [{ name: 'page', type: 4, description: 'Page number', required: false }]
                },
                { name: 'create', type: 1, description: 'Create a new pack', options: [{ name: 'name', type: 3, description: 'Pack name', required: true }] },
                { name: 'addemoji', type: 1, description: 'Add emoji to pack', options: [{ name: 'packid', type: 3, description: 'Pack ID', required: true }, { name: 'emoji', type: 3, description: 'Emoji target', required: true }] },
                { name: 'delete', type: 1, description: 'Delete a pack', options: [{ name: 'packid', type: 3, description: 'Pack ID', required: true }] },
                { name: 'editname', type: 1, description: 'Rename a pack', options: [{ name: 'packid', type: 3, description: 'Pack ID', required: true }, { name: 'name', type: 3, description: 'New name', required: true }] }
            ]
        },
        { name: 'roleicon', description: '🎨 Stylize roles with icons (Admin)', options: [{ name: 'role', type: 8, description: 'Role to edit', required: true }, { name: 'emoji', type: 3, description: 'Emoji label', required: true }] },
        { name: 'verify', description: '🛡️ Verify Captcha code', options: [{ name: 'code', type: 3, description: 'Verification code', required: true }] },
        {
            name: 'giveaway',
            description: '🎁 Manage giveaways',
            options: [
                { name: 'create', type: 1, description: 'Host a giveaway', options: [{ name: 'prize', type: 3, description: 'Prize', required: true }, { name: 'winners', type: 4, description: 'Winner count', required: true }, { name: 'duration', type: 4, description: 'Time (mins)', required: false }] },
                { name: 'end', type: 1, description: 'End giveaway', options: [{ name: 'id', type: 3, description: 'Message ID', required: true }] },
                { name: 'reroll', type: 1, description: 'Reroll winner', options: [{ name: 'id', type: 3, description: 'Message ID', required: true }] }
            ]
        },
        {
            name: 'automod',
            description: '🛡️ Configure protection',
            options: [
                { name: 'enable', type: 1, description: 'Activate shield' },
                { name: 'status', type: 1, description: 'View settings' },
                { name: 'addword', type: 1, description: 'Block word', options: [{ name: 'word', type: 3, description: 'Target', required: true }] },
                { name: 'setcaps', type: 1, description: 'Set caps limit', options: [{ name: 'limit', type: 4, description: 'Percentage', required: true }] },
                { name: 'setlog', type: 1, description: 'Set log channel', options: [{ name: 'channel', type: 7, description: 'Log channel', required: true }] }
            ]
        },
        {
            name: 'settings',
            description: '⚙️ Server Settings',
            options: [
                { name: 'currency', type: 1, description: 'Custom currency', options: [{ name: 'name', type: 3, description: 'Name', required: true }, { name: 'symbol', type: 3, description: 'Symbol', required: true }] },
                { name: 'difficulty', type: 1, description: 'Set difficulty', options: [{ name: 'mode', type: 3, description: 'Mode', required: true, choices: [{ name: 'Casual', value: 'casual' }, { name: 'Competitive', value: 'competitive' }, { name: 'Hardcore', value: 'hardcore' }] }] }
            ]
        },
        {
            name: 'eventboost',
            description: '🎉 Trigger Event',
            options: [
                { name: 'duration', type: 4, description: 'Mins', required: true },
                { name: 'multiplier', type: 10, description: 'Multiplier', required: false }
            ]
        },
        {
            name: 'invites',
            description: '🎟️ ArcadeX Invite Tracker',
            options: [
                { name: 'stats', type: 1, description: 'View your invite statistics' },
                { name: 'leaderboard', type: 1, description: 'Top inviters ranking' },
                {
                    name: 'reward',
                    type: 2,
                    description: 'Manage invite rewards (Admin)',
                    options: [
                        {
                            name: 'add', type: 1, description: 'Add a reward tier', options: [
                                { name: 'count', type: 4, description: 'Invites needed', required: true },
                                { name: 'role', type: 8, description: 'Role to grant', required: true }
                            ]
                        },
                        {
                            name: 'remove', type: 1, description: 'Remove a reward tier', options: [
                                { name: 'role', type: 8, description: 'Role to remove from rewards', required: true }
                            ]
                        }
                    ]
                },
                {
                    name: 'setup',
                    type: 1,
                    description: 'Configure invite tracking (Admin)',
                    options: [
                        { name: 'channel', type: 7, description: 'Announcement channel', required: true },
                        { name: 'enabled', type: 5, description: 'Enable tracking', required: true }
                    ]
                },
                {
                    name: 'reset',
                    type: 1,
                    description: 'Reset status (Admin)',
                    options: [
                        { name: 'user', type: 6, description: 'Target user (empty for all)', required: false }
                    ]
                }
            ]
        },
        {
            name: 'antiraid',
            description: '🛡️ ArcadeX Elite Security',
            options: [
                { name: 'enable', type: 1, description: 'Activate global shield' },
                { name: 'disable', type: 1, description: 'Deactivate global shield' },
                { name: 'unlock', type: 1, description: 'Lift lockdown & restore channels' },
                {
                    name: 'config',
                    type: 1,
                    description: 'Set thresholds & actions',
                    options: [
                        { name: 'joins', type: 4, description: 'Joins in 10s to trigger raid', required: false },
                        { name: 'messages', type: 4, description: 'Msgs in 5s to trigger raid', required: false },
                        {
                            name: 'action', type: 3, description: 'Auto-response', choices: [
                                { name: 'Lockdown', value: 'lockdown' },
                                { name: 'Slowmode', value: 'slowmode' },
                                { name: 'Mass Kick', value: 'kick' }
                            ], required: false
                        },
                        { name: 'channel', type: 7, description: 'Alert log channel', required: false }
                    ]
                }
            ]
        },
        {
            name: 'ticket',
            description: '🎟️ ArcadeX Support Engine',
            options: [
                {
                    name: 'setup',
                    type: 1,
                    description: 'Initialize ticket system (Admin)',
                    options: [
                        { name: 'category', type: 7, description: 'Ticket category', required: true },
                        { name: 'support_role', type: 8, description: 'Role for support team', required: true },
                        { name: 'log_channel', type: 7, description: 'Transcript log channel', required: false }
                    ]
                },
                { name: 'panel', type: 1, description: 'Send public ticket panel (Admin)' }
            ]
        },
        {
            name: 'admin',
            description: '👑 Elite Admin Controls',
            options: [
                {
                    name: 'grantpremium',
                    type: 1,
                    description: 'Grant premium to a guild',
                    options: [
                        { name: 'guildid', type: 3, description: 'Guild ID (empty for current)', required: false },
                        { name: 'tier', type: 3, description: 'Tier (premium)', required: false, choices: [{ name: 'Premium', value: 'premium' }] },
                        { name: 'duration', type: 4, description: 'Duration in days (empty for lifetime)', required: false }
                    ]
                },
                {
                    name: 'revokepremium',
                    type: 1,
                    description: 'Revoke premium from a guild',
                    options: [
                        { name: 'guildid', type: 3, description: 'Guild ID (empty for current)', required: false }
                    ]
                }
            ]
        }
    ];

    const rest = new REST({ version: '10' }).setToken(process.env.BOT_TOKEN);
    try {
        await rest.put(Routes.applicationCommands(c.user.id), { body: commands });
        console.log('✅ Global commands registered.');
        await initializeInviteCache(client);
        await autoCleanTickets(client);
    } catch (e) {
        console.error('❌ Command Registration Error:', e.message);
    }
});

// --- Event Handlers ---

client.on(Events.InteractionCreate, async (interaction) => {
    try {
        await handleInteraction(interaction);
    } catch (err) {
        console.error('[INTERACTION ERROR]:', err);
    }
});

client.on(Events.MessageCreate, async (message) => {
    try {
        if (message.author.bot || message.webhookId || !message.guild) return;
        handleChatIncome(message);
        await handleAutoModMessage(message);
        await handleNQNMessage(message);
        await handleMessageDetection(message);

        const guildId = message.guild.id;
        if (!activityBuffer.has(guildId)) activityBuffer.set(guildId, { messages: 0, joins: 0, leaves: 0 });
        activityBuffer.get(guildId).messages++;
    } catch (err) {
        console.error('[MSG ERROR]:', err);
    }
});

client.on(Events.GuildMemberAdd, async member => {
    try {
        const guildId = member.guild.id;
        if (!activityBuffer.has(guildId)) activityBuffer.set(guildId, { messages: 0, joins: 0, leaves: 0 });
        activityBuffer.get(guildId).joins++;
        await handleMemberJoin(member);
        await handleInviteJoin(member);
        await handleJoinDetection(member);
    } catch (err) {
        console.error('[JOIN ERROR]:', err);
    }
});

client.on(Events.GuildMemberRemove, async member => {
    try {
        const guildId = member.guild.id;
        if (!activityBuffer.has(guildId)) activityBuffer.set(guildId, { messages: 0, joins: 0, leaves: 0 });
        activityBuffer.get(guildId).leaves++;
        await handleInviteLeave(member);
    } catch (err) {
        console.error('[LEAVE ERROR]:', err);
    }
});

client.on(Events.MessageReactionAdd, async (reaction, user) => {
    try {
        await handleGiveawayReaction(reaction, user);
    } catch (err) {
        console.error('[REACTION ERROR]:', err);
    }
});

// --- Intervals ---
setInterval(() => { if (client.isReady()) checkGiveaways(client); }, 30000);
setInterval(() => { if (client.isReady()) handlePassiveInterval(client); }, 300000);
setInterval(async () => {
    if (!client.isReady()) return;
    for (const [guildId, stats] of activityBuffer.entries()) {
        if (stats.messages > 0 || stats.joins > 0 || stats.leaves > 0) {
            await updateGuildStats(guildId, stats).catch(() => { });
            activityBuffer.set(guildId, { messages: 0, joins: 0, leaves: 0 });
        }
    }
}, 300000);
setInterval(() => { if (client.isReady()) rotateAnalytics(client); }, 86400000); // 24h Rotation

// --- API Implementation ---

app.get('/auth/login', (req, res) => {
    const url = `https://discord.com/api/oauth2/authorize?client_id=${process.env.CLIENT_ID}&redirect_uri=${encodeURIComponent(process.env.REDIRECT_URI)}&response_type=code&scope=identify%20guilds`;
    res.redirect(url);
});

app.get('/auth/callback', async (req, res) => {
    const { code } = req.query;
    try {
        const tokenRes = await axios.post('https://discord.com/api/oauth2/token', new URLSearchParams({
            client_id: process.env.CLIENT_ID, client_secret: process.env.CLIENT_SECRET,
            grant_type: 'authorization_code', code, redirect_uri: process.env.REDIRECT_URI,
        }), { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
        const token = tokenRes.data.access_token;
        const userRes = await axios.get('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${token}` } });
        const guildsRes = await axios.get('https://discord.com/api/users/@me/guilds', { headers: { Authorization: `Bearer ${token}` } });
        req.session.user = { id: userRes.data.id, username: userRes.data.username, guilds: guildsRes.data };
        res.redirect('/');
    } catch (e) { res.status(500).send('Authentication failure.'); }
});

// --- Dashboard API ---

const apiCheck = (req, res, next) => {
    if (!req.session.user) return res.status(401).json({ error: 'Unauthorized' });
    next();
};

app.get('/api/user', apiCheck, (req, res) => {
    res.json(req.session.user);
});

app.get('/api/guilds', apiCheck, (req, res) => {
    res.json(req.session.user.guilds);
});

app.get('/api/guilds/:guildId', apiCheck, async (req, res) => {
    const { guildId } = req.params;
    const guild = await ensureGuild(guildId);
    res.json(guild);
});

app.post('/api/guilds/:guildId/settings', apiCheck, async (req, res) => {
    const { guildId } = req.params;
    const settings = req.body;
    let guild = await ensureGuild(guildId);

    // Update settings logic
    if (settings.theme) guild.theme = { ...guild.theme, ...settings.theme };
    if (settings.economy) guild.economy = { ...guild.economy, ...settings.economy };
    if (settings.automod) guild.automod = { ...guild.automod, ...settings.automod };

    await guild.save();
    res.json({ success: true, data: guild });
});

app.get('/api/giveaways/:guildId', apiCheck, async (req, res) => {
    const Giveaway = require('./src/models/Giveaway');
    const giveaways = await Giveaway.find({ guildId: req.params.guildId });
    res.json(giveaways);
});

app.post('/api/giveaways/:guildId/create', apiCheck, async (req, res) => {
    const Giveaway = require('./src/models/Giveaway');
    const { prize, winners, duration, channelId } = req.body;

    const endsAt = new Date(Date.now() + (duration * 60000));
    const giveaway = new Giveaway({
        guildId: req.params.guildId,
        channelId,
        prize,
        winnersCount: winners,
        endsAt
    });

    await giveaway.save();
    res.json({ success: true, data: giveaway });
});

// --- End Dashboard API ---

process.on('unhandledRejection', error => console.error('[FATAL UNHANDLED]:', error));

client.login(process.env.BOT_TOKEN);
app.listen(PORT, () => console.log(`🌍 ArcadeX Dashboard active on port ${PORT}`));
