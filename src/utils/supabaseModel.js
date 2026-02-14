const { supabase } = require('./supabase');

/**
 * ArcadeX Supabase Model Wrapper
 * Mimics Mongoose for easy migration without refactoring every module.
 */

class SupabaseModel {
    constructor(tableName, data = {}, isNew = true) {
        this._tableName = tableName;
        this._isNew = isNew;
        Object.assign(this, data);
    }

    async save() {
        const clone = { ...this };
        delete clone._tableName;
        delete clone._isNew;
        delete clone.save;
        delete clone.deleteOne;

        // Serialize Date objects to ISO strings
        for (const key in clone) {
            if (clone[key] instanceof Date) {
                clone[key] = clone[key].toISOString();
            }
        }

        // Determine onConflict columns for tables where primary key != logical key
        let options = {};
        if (this._tableName === 'profiles' || this._tableName === 'Captcha') {
            options.onConflict = 'userId,guildId';
        } else if (this._tableName === 'Pack') {
            options.onConflict = 'packId';
        } else if (this._tableName === 'Giveaway') {
            options.onConflict = 'messageId';
        }

        const { data, error } = await supabase.from(this._tableName).upsert(clone, options);
        if (error) console.error(`[SUPABASE SAVE ERROR] ${this._tableName}:`, error);
        return data;
    }

    async deleteOne() {
        let match = {};
        if (this.messageId) match = { messageId: this.messageId };
        else if (this.channelId) match = { channelId: this.channelId };
        else if (this.id) match = { id: this.id };
        else if (this.guildId && this.userId) match = { guildId: this.guildId, userId: this.userId };

        const { error } = await supabase.from(this._tableName).delete().match(match);
        return { error };
    }

    static async findOne(tableName, query) {
        // Use chaining: .select().match().single()
        const { data } = await supabase.from(tableName)
            .select('*')
            .match(query) // Note: This might need similar upgrade if complex queries are used in findOne
            .limit(1);

        const list = Array.isArray(data) ? data : (data ? [data] : []);

        if (list?.[0]) return new SupabaseModel(tableName, list[0], false);
        return null; // Don't return empty object
    }

    static find(tableName, query = {}) {
        const queryObj = {
            tableName,
            sorting: null,
            limitVal: null,

            sort(options) {
                this.sorting = options;
                return this;
            },

            limit(val) {
                this.limitVal = val;
                return this;
            },

            async then(resolve, reject) {
                try {
                    let builder = supabase.from(this.tableName).select('*');

                    // 1. Handle MongoDB-style Operators ($lt, $lte, $gt, $gte, $in)
                    // Separate simple match keys (equality) from operator keys
                    const strictMatch = {};

                    for (const [key, value] of Object.entries(query)) {
                        if (typeof value === 'object' && value !== null && !(value instanceof Date)) {
                            // It's likely an operator object like { $lte: new Date() }
                            for (const [op, opValue] of Object.entries(value)) {
                                const val = (opValue instanceof Date) ? opValue.toISOString() : opValue;

                                switch (op) {
                                    case '$eq': builder = builder.eq(key, val); break;
                                    case '$lt': builder = builder.lt(key, val); break;
                                    case '$lte': builder = builder.lte(key, val); break;
                                    case '$gt': builder = builder.gt(key, val); break;
                                    case '$gte': builder = builder.gte(key, val); break;
                                    case '$in': builder = builder.in(key, val); break; // usage: { status: { $in: ['active', 'pending'] } }
                                    case '$ne': builder = builder.neq(key, val); break;
                                    default:
                                        // Fallback for unknown operators, treat as equality check (risky but safe default)
                                        // console.warn(`[SupabaseModel] Unknown operator ${op} for key ${key}`);
                                        break;
                                }
                            }
                        } else {
                            // Simple equality
                            strictMatch[key] = value;
                        }
                    }

                    // Apply simple equality matches
                    if (Object.keys(strictMatch).length > 0) {
                        builder = builder.match(strictMatch);
                    }

                    if (this.sorting) {
                        const key = Object.keys(this.sorting)[0];
                        const dir = this.sorting[key] === -1 ? false : true;
                        builder = builder.order(key, { ascending: dir });
                    }

                    if (this.limitVal) {
                        builder = builder.limit(this.limitVal);
                    }

                    const { data, error } = await builder;
                    if (error) throw new Error(JSON.stringify(error));

                    const results = data || [];
                    resolve(results.map(d => new SupabaseModel(this.tableName, d, false)));
                } catch (err) {
                    reject(err);
                }
            }
        };
        return queryObj;
    }

    static async countDocuments(tableName, query) {
        const results = await this.find(tableName, query);
        return results.length;
    }
}

function createModel(tableName) {
    const Model = function (data) {
        return new SupabaseModel(tableName, data, true);
    };
    Model.findOne = (query) => SupabaseModel.findOne(tableName, query);
    Model.find = (query) => SupabaseModel.find(tableName, query);
    Model.countDocuments = (query) => SupabaseModel.countDocuments(tableName, query);
    return Model;
}

module.exports = { createModel };
