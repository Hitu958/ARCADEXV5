const axios = require('axios');

/**
 * ArcadeX Supabase Client (REST Wrapper) - v2 Compatible Polyfill
 * Mimics @supabase/supabase-js using Axios since npm is unavailable.
 */

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

const client = axios.create({
    baseURL: `${SUPABASE_URL}/rest/v1`,
    headers: {
        'apikey': SUPABASE_KEY,
        'Authorization': `Bearer ${SUPABASE_KEY}`,
        'Content-Type': 'application/json',
        'Prefer': 'return=representation'
    }
});

class SupabaseQueryBuilder {
    constructor(table) {
        this.table = table;
        this.method = 'GET';
        this.queryParams = new URLSearchParams();
        this.body = null;
        this.headers = {};
        this.isSingle = false;
        this.url = `/${table}`;
    }

    select(columns = '*') {
        this.method = 'GET';
        this.queryParams.append('select', columns);
        return this;
    }

    insert(data) {
        this.method = 'POST';
        this.body = data;
        return this;
    }

    update(data) {
        this.method = 'PATCH';
        this.body = data;
        return this;
    }

    upsert(data, options = {}) {
        this.method = 'POST';
        this.body = data;
        this.headers['Prefer'] = 'resolution=merge-duplicates,return=representation';
        if (options.onConflict) {
            this.queryParams.append('on_conflict', options.onConflict);
        }
        return this;
    }

    delete() {
        this.method = 'DELETE';
        return this;
    }

    eq(column, value) {
        this.queryParams.append(column, `eq.${value}`);
        return this;
    }

    neq(column, value) {
        this.queryParams.append(column, `neq.${value}`);
        return this;
    }

    gt(column, value) {
        this.queryParams.append(column, `gt.${value}`);
        return this;
    }

    gte(column, value) {
        this.queryParams.append(column, `gte.${value}`);
        return this;
    }

    lt(column, value) {
        this.queryParams.append(column, `lt.${value}`);
        return this;
    }

    lte(column, value) {
        this.queryParams.append(column, `lte.${value}`);
        return this;
    }

    in(column, values) {
        // values should be an array
        const valString = Array.isArray(values) ? values.join(',') : values;
        this.queryParams.append(column, `in.(${valString})`);
        return this;
    }

    match(query) {
        for (const [key, value] of Object.entries(query)) {
            this.eq(key, value);
        }
        return this;
    }

    order(column, { ascending = true } = {}) {
        this.queryParams.append('order', `${column}.${ascending ? 'asc' : 'desc'}`);
        return this;
    }

    limit(count) {
        this.headers['Range-Unit'] = 'items';
        this.headers['Range'] = `0-${count - 1}`;
        // Standard supabase uses limit param also, but range header is safer for rest
        this.queryParams.append('limit', count);
        return this;
    }

    single() {
        this.isSingle = true;
        this.headers['Accept'] = 'application/vnd.pgrst.object+json';
        return this;
    }

    async then(resolve, reject) {
        try {
            const config = {
                method: this.method,
                url: this.url,
                params: this.queryParams,
                headers: { ...client.defaults.headers, ...this.headers }
            };

            if (this.body) config.data = this.body;

            const response = await client(config);
            resolve({ data: response.data, error: null });
        } catch (err) {
            console.error(`[Supabase Error] ${this.method} ${this.table}:`, err.response?.data || err.message);
            resolve({ data: null, error: err.response?.data || err.message });
        }
    }
}

const supabase = {
    from: (table) => new SupabaseQueryBuilder(table),
    // Helper specifically for legacy support if needed, but we should use .from()
    getGuild: async (guildId) => {
        // Re-implement getGuild using the new builder internally
        // This keeps the API compatible with existing calls
        const { data, error } = await supabase.from('Guild')
            .select('*')
            .eq('guildId', guildId)
            .single();

        if (data) return data;

        // Create default if not exists
        const defaultGuild = {
            guildId,
            premiumTier: 'free',
            settings: {}
        };
        // This part was more complex in original, will let the main Model handle defaults 
        // OR we just return null and let ensureGuild handle it.
        // Original code had extensive default creation. 
        // To be safe, let's keep it simple: return null if not found, let caller handle creation.
        // The original ensureGuild in database.js handles creation if not found.
        return null;
    }
};

/**
 * Helper to ensure a guild exists and return a "Mongoose-like" object
 * This was in the original file, we must preserve it or refactor callers.
 * database.js calls ensureGuild but it imports Guild model.
 * guardian.js imports getDatabase which calls ensureGuild.
 * 
 * Wait, the original supabase.js exported `getGuild`.
 * Let's rewrite `getGuild` fully to be safe.
 */
async function getGuild(guildId) {
    const { data } = await supabase.from('Guild').select('*').eq('guildId', guildId).single();
    if (data) return data;

    // Default Guild Object Creation on fly
    const newGuild = {
        guildId,
        premiumTier: 'free',
        welcome: { enabled: false, channelId: null, welcomeText: "Welcome!" },
        automod: { enabled: false, words: [], caps: 80, links: true, mentions: 3 },
        captcha: { enabled: false, roleId: null },
        economy: { treasury: 0, taxRate: 0.05, difficulty: 'competitive', currencySymbol: "🪙", currencyName: "Coins" },
        invites: { enabled: false, rewards: [], leaderboard: [], memberTracking: [] },
        antiRaid: { enabled: false, action: "lockdown" },
        tickets: { enabled: false, maxOpenPerUser: 1 }
    };

    const { data: created } = await supabase.from('Guild').insert(newGuild).single();
    return created || newGuild;
}

module.exports = {
    createClient: () => supabase, // Fake createClient for v2 compatibility
    from: supabase.from,          // Direct export for ease
    getGuild,
    supabase                      // Default export
};
