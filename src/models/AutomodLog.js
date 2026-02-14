const { createModel } = require('../utils/supabaseModel');
// TTL Index for auto-cleanup (will be managed dynamically based on premium)
// We'll use a manual cleanup process or a broad TTL and filter in queries.
// For simplicity in this spec, we'll keep it basic and filter by date.
module.exports = createModel('AutomodLog');
