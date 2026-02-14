const Guild = require('../models/Guild');
const User = require('../models/User');
const GuardianAnalytics = require('../models/GuardianAnalytics');

/**
 * ArcadeX Database Manager (Supabase-Backend Edition)
 * Uses Supabase Models to maintain high-level compatibility.
 */

const guildCache = new Map();
const userCache = new Map();

async function ensureGuild(guildId) {
    if (guildCache.has(guildId)) return guildCache.get(guildId);

    try {
        let guild = await Guild.findOne({ guildId });
        if (!guild) {
            guild = new Guild({ guildId });
            await guild.save();
        }
        guildCache.set(guildId, guild);
        return guild;
    } catch (err) {
        console.error(`[DB ERROR] ensureGuild(${guildId}):`, err);
        return new Guild({ guildId });
    }
}

async function getUserEconomy(guildId, userId) {
    const key = `${guildId}-${userId}`;
    if (userCache.has(key)) return userCache.get(key);

    try {
        let user = await User.findOne({ userId, guildId });
        if (!user) {
            user = new User({ userId, guildId });
            await user.save();
        }
        userCache.set(key, user);
        return user;
    } catch (err) {
        console.error(`[DB ERROR] getUserEconomy(${key}):`, err);
        // RETURN NEW USER INSTANCE to maintain model functionality
        return new User({
            userId, guildId, wallet: 0, bank: 0, level: 1, xp: 0,
            prestige: 0, lastDaily: 0, dailyStreak: 0, incomeBoost: 0,
            inventory: [], businesses: []
        });
    }
}

async function updateEconomy(guildId, userId, updateFn) {
    try {
        const user = await getUserEconomy(guildId, userId);
        const guild = await ensureGuild(guildId);

        await updateFn(user, guild);

        await user.save();
        await guild.save();
        return true;
    } catch (err) {
        console.error(`[DB ERROR] updateEconomy(${guildId}, ${userId}):`, err);
        return false;
    }
}

async function getGuildAnalytics(guildId) {
    try {
        let analytics = await GuardianAnalytics.findOne({ guildId });
        if (!analytics) {
            analytics = new GuardianAnalytics({ guildId });
            await analytics.save();
        }
        return analytics;
    } catch (err) {
        console.error(`[DB ERROR] getGuildAnalytics(${guildId}):`, err);
        return new GuardianAnalytics({ guildId });
    }
}

async function updateGuildStats(guildId, stats) {
    try {
        const analytics = await getGuildAnalytics(guildId);
        analytics.currentStats.dailyMessages += stats.messages || 0;
        analytics.currentStats.dailyJoins += stats.joins || 0;
        analytics.currentStats.dailyLeaves += stats.leaves || 0;
        await analytics.save();
        return true;
    } catch (err) {
        console.error(`[DB ERROR] updateGuildStats(${guildId}):`, err);
        return false;
    }
}

setInterval(() => {
    guildCache.clear();
    userCache.clear();
}, 600000);

module.exports = {
    ensureGuild,
    getUserEconomy,
    updateEconomy,
    getGuildAnalytics,
    updateGuildStats,
    rotateAnalytics: async (client) => {
        try {
            const analyticsList = await GuardianAnalytics.find({});
            for (const analytics of analyticsList) {
                // Move current stats to history
                const snapshot = {
                    date: new Date(),
                    messages: analytics.currentStats.dailyMessages || 0,
                    joins: analytics.currentStats.dailyJoins || 0,
                    leaves: analytics.currentStats.dailyLeaves || 0
                };

                analytics.history.push(snapshot);
                // Keep only last 30 days
                if (analytics.history.length > 30) analytics.history.shift();

                // Reset current stats
                analytics.currentStats = { dailyMessages: 0, dailyJoins: 0, dailyLeaves: 0 };
                await analytics.save();
            }
            console.log('📊 Analytics Rotation Complete.');
        } catch (err) {
            console.error('[DB ERROR] rotateAnalytics:', err);
        }
    },
    getDatabase: async (guildId) => await ensureGuild(guildId),
    saveDatabase: async (data) => {
        try {
            await data.save();
        } catch (err) {
            console.error(`[DB ERROR] saveDatabase:`, err);
        }
    },
    checkPremium: (data) => {
        if (!data) return false;
        if (data.premiumTier === 'premium') {
            if (!data.premiumExpiresAt) return true;
            return new Date() < new Date(data.premiumExpiresAt);
        }
        return false;
    }
};
