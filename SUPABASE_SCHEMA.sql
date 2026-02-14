-- ArcadeX Elite Supabase Schema (PostgreSQL)
-- Run this in your Supabase SQL Editor

-- 1. Guilds
CREATE TABLE IF NOT EXISTS "Guild" (
    "guildId" TEXT PRIMARY KEY,
    "premiumTier" TEXT DEFAULT 'free',
    "premiumExpiresAt" TIMESTAMPTZ,
    "welcome" JSONB DEFAULT '{"enabled": false, "channelId": null, "welcomeText": "Welcome to the server!"}'::JSONB,
    "automod" JSONB DEFAULT '{"enabled": false, "words": [], "caps": 80, "links": true, "mentions": 3}'::JSONB,
    "captcha" JSONB DEFAULT '{"enabled": false, "roleId": null}'::JSONB,
    "economy" JSONB DEFAULT '{"treasury": 0, "taxRate": 0.05, "difficulty": "competitive", "currencySymbol": "🪙", "currencyName": "Coins"}'::JSONB,
    "theme" JSONB DEFAULT '{"primaryColor": "#5865F2", "premiumColor": "#9B59B6"}'::JSONB,
    "guardian" JSONB DEFAULT '{"lastInsight": null, "lastScan": null}'::JSONB,
    "invites" JSONB DEFAULT '{"enabled": false, "rewards": [], "leaderboard": [], "memberTracking": []}'::JSONB,
    "antiRaid" JSONB DEFAULT '{"enabled": false, "action": "lockdown", "joinThreshold": 5}'::JSONB,
    "tickets" JSONB DEFAULT '{"enabled": false, "maxOpenPerUser": 1}'::JSONB,
    "updatedAt" TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Users
-- Profiles Table (Replaces User to avoid reserved keyword conflicts)
CREATE TABLE IF NOT EXISTS "profiles" (
    "id" SERIAL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "wallet" BIGINT DEFAULT 0,
    "bank" BIGINT DEFAULT 0,
    "level" INTEGER DEFAULT 1,
    "xp" INTEGER DEFAULT 0,
    "prestige" INTEGER DEFAULT 0,
    "lastDaily" BIGINT DEFAULT 0,
    "dailyStreak" INTEGER DEFAULT 0,
    "incomeBoost" FLOAT DEFAULT 0,
    "inventory" JSONB DEFAULT '[]'::JSONB,
    "businesses" JSONB DEFAULT '[]'::JSONB,
    "premiumTier" TEXT DEFAULT 'free',
    "premiumExpiresAt" TIMESTAMPTZ,
    UNIQUE("userId", "guildId")
);

-- 3. Giveaways
CREATE TABLE IF NOT EXISTS "Giveaway" (
    "id" SERIAL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL UNIQUE,
    "prize" TEXT NOT NULL,
    "winnersCount" INTEGER DEFAULT 1,
    "endsAt" TIMESTAMPTZ NOT NULL,
    "participants" JSONB DEFAULT '[]'::JSONB,
    "ended" BOOLEAN DEFAULT FALSE,
    "customTheme" TEXT,
    "bonusEntries" JSONB DEFAULT '[]'::JSONB
);

-- 4. Tickets
CREATE TABLE IF NOT EXISTS "Ticket" (
    "id" SERIAL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "type" TEXT DEFAULT 'Support',
    "claimedBy" TEXT,
    "createdAt" TIMESTAMPTZ DEFAULT NOW(),
    "closed" BOOLEAN DEFAULT FALSE
);

-- 5. Captcha Tracking
CREATE TABLE IF NOT EXISTS "Captcha" (
    "id" SERIAL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "attempts" INTEGER DEFAULT 0,
    "createdAt" TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE("userId", "guildId")
);

-- 6. Automod Logs
CREATE TABLE IF NOT EXISTS "AutomodLog" (
    "id" SERIAL PRIMARY KEY,
    "guildId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "content" TEXT,
    "channelId" TEXT,
    "createdAt" TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Analytics
CREATE TABLE IF NOT EXISTS "GuardianAnalytics" (
    "guildId" TEXT PRIMARY KEY,
    "currentStats" JSONB DEFAULT '{"dailyMessages": 0, "dailyJoins": 0, "dailyLeaves": 0}'::JSONB,
    "history" JSONB DEFAULT '[]'::JSONB,
    "guardian" JSONB DEFAULT '{"lastInsight": null, "lastScan": null}'::JSONB
);

-- 8. Packs (NQN)
CREATE TABLE IF NOT EXISTS "Pack" (
    "id" SERIAL PRIMARY KEY,
    "packId" TEXT UNIQUE NOT NULL,
    "packName" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "guildId" TEXT NOT NULL,
    "emojis" JSONB DEFAULT '[]'::JSONB,
    "isPublic" BOOLEAN DEFAULT TRUE,
    "downloads" INTEGER DEFAULT 0
);
