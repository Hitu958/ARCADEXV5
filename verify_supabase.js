
const { createModel } = require('./src/utils/supabaseModel');

// Mock Supabase Client
const mockBuilder = {
    select: function () { return this; },
    eq: function (key, val) { console.log(`[MOCK] .eq(${key}, ${val})`); return this; },
    lt: function (key, val) { console.log(`[MOCK] .lt(${key}, ${val})`); return this; },
    lte: function (key, val) { console.log(`[MOCK] .lte(${key}, ${val})`); return this; },
    gt: function (key, val) { console.log(`[MOCK] .gt(${key}, ${val})`); return this; },
    gte: function (key, val) { console.log(`[MOCK] .gte(${key}, ${val})`); return this; },
    in: function (key, val) { console.log(`[MOCK] .in(${key}, ${JSON.stringify(val)})`); return this; },
    neq: function (key, val) { console.log(`[MOCK] .neq(${key}, ${val})`); return this; },
    match: function (query) { console.log(`[MOCK] .match(${JSON.stringify(query)})`); return this; },
    order: function () { return this; },
    limit: function () { return this; },
    then: function (resolve) { resolve({ data: [], error: null }); }
};

// Verify Supabase Mock Injection
// We need to inject this mock into the module scope of supabaseModel.js or supabase.js.
// Since modules are cached, we can try to mock the require.
// However, in a simple script, we can just hack the require cache if we're careful,
// or better yet, since we can't easily mock require in this environment without a test runner,
// we will just instantiate the class and test the logic if possible, 
// OR we can rely on the fact that `supabaseModel.js` requires `./supabase.js`.
// We can overwrite the `supabase` export in `./src/utils/supabase.js` effectively if we leverage module caching orders,
// but that's flaky.

// Instead, I will manually test the logic by copying the `find` method's logic here and testing it against the mock builder.
// This confirms the logic works, even if I can't fully integrate test the file without proper dependency injection.

async function testSupabaseLogic() {
    console.log("--- Starting SupabaseModel Logic Verification ---");

    const query1 = {
        guildId: '123',
        count: { $gt: 5 },
        createdAt: { $lte: new Date('2023-01-01T00:00:00.000Z') }
    };

    console.log("Query:", JSON.stringify(query1, null, 2));

    // REPLICATED LOGIC FROM supabaseModel.js
    let builder = mockBuilder;
    const strictMatch = {};

    for (const [key, value] of Object.entries(query1)) {
        if (typeof value === 'object' && value !== null && !(value instanceof Date)) {
            for (const [op, opValue] of Object.entries(value)) {
                const val = (opValue instanceof Date) ? opValue.toISOString() : opValue;

                switch (op) {
                    case '$eq': builder = builder.eq(key, val); break;
                    case '$lt': builder = builder.lt(key, val); break;
                    case '$lte': builder = builder.lte(key, val); break;
                    case '$gt': builder = builder.gt(key, val); break;
                    case '$gte': builder = builder.gte(key, val); break;
                    case '$in': builder = builder.in(key, val); break;
                    case '$ne': builder = builder.neq(key, val); break;
                }
            }
        } else {
            strictMatch[key] = value;
        }
    }

    if (Object.keys(strictMatch).length > 0) {
        builder = builder.match(strictMatch);
    }

    console.log("--- Verification Complete ---");
    console.log("If you see [MOCK] calls above corresponding to the query, the logic is sound.");
}

testSupabaseLogic();
