/**
 * Health Score Calculation Utilities
 * Calculates server health metrics (0-100 scale)
 */

/**
 * Calculate member retention rate
 * @param {Object} stats - { members, leaves }
 * @returns {number} Retention percentage
 */
function calculateRetention(stats) {
    if (!stats.members || stats.members === 0) return 0;
    const retention = ((stats.members - stats.leaves) / stats.members) * 100;
    return Math.max(0, Math.min(100, retention)); // Clamp 0-100
}

/**
 * Calculate message trend from history
 * @param {Array} history - Array of history objects with { date, messages }
 * @returns {Object} { trend: 'up'|'down'|'stable', percentage: number }
 */
function calculateMessageTrend(history) {
    if (!history || history.length < 2) {
        return { trend: 'stable', percentage: 0 };
    }

    // Get last 3 weeks (or available data)
    const recent = history.slice(-3);

    if (recent.length < 2) {
        return { trend: 'stable', percentage: 0 };
    }

    const oldest = recent[0].messages || 0;
    const newest = recent[recent.length - 1].messages || 0;

    if (oldest === 0) {
        return { trend: newest > 0 ? 'up' : 'stable', percentage: 0 };
    }

    const change = ((newest - oldest) / oldest) * 100;

    let trend = 'stable';
    if (change > 10) trend = 'up';
    else if (change < -10) trend = 'down';

    return { trend, percentage: Math.round(change) };
}

/**
 * Calculate join/leave growth ratio
 * @param {number} joins - Number of joins
 * @param {number} leaves - Number of leaves
 * @returns {number} Growth score (0-100)
 */
function calculateJoinLeaveRatio(joins, leaves) {
    if (joins === 0 && leaves === 0) return 50; // Neutral

    const netGrowth = joins - leaves;
    const total = joins + leaves;

    if (total === 0) return 50;

    // Convert to 0-100 scale
    // Net growth of 100% of total = score 100
    // Net growth of -100% of total = score 0
    const ratio = (netGrowth / total) * 100;
    const score = 50 + (ratio / 2); // Scale to 0-100

    return Math.max(0, Math.min(100, score));
}

/**
 * Calculate composite health score
 * @param {Object} stats - Current stats
 * @param {Array} history - Historical data
 * @param {boolean} isPremium - Premium status
 * @returns {number} Health score (0-100)
 */
function calculateHealthScore(stats, history, isPremium = false) {
    const retention = calculateRetention(stats);
    const messageTrend = calculateMessageTrend(history);
    const growthRatio = calculateJoinLeaveRatio(stats.joins || 0, stats.leaves || 0);

    // Calculate message growth score (0-100)
    let messageScore = 50; // Neutral
    if (messageTrend.trend === 'up') {
        messageScore = 50 + Math.min(50, messageTrend.percentage);
    } else if (messageTrend.trend === 'down') {
        messageScore = 50 + Math.max(-50, messageTrend.percentage);
    }

    // Apply decay penalty if activity drops >20% over 3 weeks
    let decayPenalty = 0;
    if (messageTrend.trend === 'down' && Math.abs(messageTrend.percentage) > 20) {
        decayPenalty = 10;
    }

    // Weighted composite score
    const score = (
        (retention * 0.4) +
        (messageScore * 0.3) +
        (growthRatio * 0.2) +
        (isPremium ? 10 : 0) // Premium bonus
    ) - decayPenalty;

    return Math.round(Math.max(0, Math.min(100, score)));
}

/**
 * Get health score tier/label
 * @param {number} score - Health score
 * @returns {Object} { tier, label, color, emoji }
 */
function getHealthTier(score) {
    if (score >= 85) return { tier: 'excellent', label: 'Excellent', color: 0x2ECC71, emoji: '🌟' };
    if (score >= 70) return { tier: 'good', label: 'Good', color: 0x3498DB, emoji: '✅' };
    if (score >= 50) return { tier: 'average', label: 'Average', color: 0xF39C12, emoji: '📊' };
    if (score >= 30) return { tier: 'poor', label: 'Needs Attention', color: 0xE67E22, emoji: '⚠️' };
    return { tier: 'critical', label: 'Critical', color: 0xE74C3C, emoji: '🚨' };
}

module.exports = {
    calculateRetention,
    calculateMessageTrend,
    calculateJoinLeaveRatio,
    calculateHealthScore,
    getHealthTier
};
