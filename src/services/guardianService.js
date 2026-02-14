const axios = require('axios');

/**
 * Guardian AI Service
 * Integrates with Groq's LLM API to generate server insights
 * SERVER-SIDE ONLY - Never expose API key to frontend
 */

async function generateGuardianInsight(stats) {
    try {
        const response = await axios.post(
            'https://api.groq.com/openai/v1/chat/completions',
            {
                model: "llama3-70b-8192",
                messages: [
                    {
                        role: "system",
                        content: "You are Guardian AI, an elite Discord server growth strategist. Provide bold, actionable insights with a premium, professional tone. Use markdown formatting with **bold** and *italics* for emphasis."
                    },
                    {
                        role: "user",
                        content: `
Analyze this Discord server data:

📊 **Current Metrics:**
- Retention Rate: ${stats.retention}%
- Weekly Message Trend: ${stats.trend}
- New Joins (7 days): ${stats.joins}
- Leaves (7 days): ${stats.leaves}
- Health Score: ${stats.healthScore}/100
- Active Members: ${stats.activeMembers}

Provide:
1. **ONE bold, high-level insight** about the server's current state (2-3 sentences max)
2. **THREE tactical improvement strategies** (numbered list, each 1-2 lines)
3. **A short motivational closing** (1 sentence)

Keep the total response under 400 words. Format using **bold** and *italics* for emphasis. Be direct and actionable.
`
                    }
                ],
                temperature: 0.7,
                max_tokens: 500
            },
            {
                headers: {
                    Authorization: `Bearer ${process.env.GUARDIAN_API_KEY}`,
                    "Content-Type": "application/json"
                }
            }
        );

        return response.data.choices[0].message.content;
    } catch (error) {
        console.error('Guardian AI Error:', error.response?.data || error.message);

        // Fallback response if API fails
        return `**Guardian AI is temporarily unavailable.**\n\nYour server health score is **${stats.healthScore}/100**.\n\n**Quick Stats:**\n- Retention: ${stats.retention}%\n- Activity Trend: ${stats.trend}\n- Growth: ${stats.joins - stats.leaves} net members\n\nPlease try again later.`;
    }
}

module.exports = { generateGuardianInsight };
