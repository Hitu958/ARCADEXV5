# ArcadeX Quick Command Reference

## 🎁 GIVEAWAY COMMANDS

### Create a Giveaway
```
/giveaway create
  prize: "Discord Nitro"
  winners: 1
  duration: 60
  channel: #giveaways
```

### End a Giveaway Early
```
/giveaway end
  id: abc123xyz
```

### Reroll Winners
```
/giveaway reroll
  id: abc123xyz
```

**Notes:**
- Free servers: 1 active giveaway max
- Premium servers: Unlimited concurrent giveaways
- Users enter by reacting with 🎉
- Winners selected automatically when time expires

---

## 🛡️ AUTOMOD COMMANDS

### Enable/Disable
```
/automod enable
/automod disable
```

### Block Words
```
/automod addword word: "badword"
/automod removeword word: "badword"
```

### Configure Filters
```
/automod setcaps limit: 70
  (Messages with >70% caps will be deleted)

/automod setlinks enabled: true
  (Block all HTTP/HTTPS links)

/automod setmentions limit: 5
  (Delete messages with >5 mentions)
```

### Set Log Channel
```
/automod setlog channel: #mod-logs
```

### View Configuration
```
/automod status
```

**Features:**
- ✅ Blocked words filter
- ✅ Caps spam detection
- ✅ Link blocking
- ✅ Mention spam protection
- ✅ Auto-delete warnings (5 seconds)
- ✅ Detailed logging
- ✅ Admin bypass

---

## 💰 ECONOMY COMMANDS (Updated)

### View Balance (Now with Event Indicator!)
```
/balance
```
**Shows:**
- Wallet & Bank balance
- Level & XP progress bar
- Faction (if joined)
- **🔥 Active Event** (NEW!)
  - Event name & multiplier
  - Time remaining

### Join a Faction
```
/faction join name: dragons
  (Options: dragons, titans, shadows)

/faction leaderboard
  (View faction standings)

/faction info
  (Your faction status)
```

### Marketplace
```
/market list
  (View server shop + player listings)

/market sell item: "Rare Item" price: 1000
  (List item for sale)

/market buy id: listing:abc123
  (Buy from player market)

/market remove id: listing:abc123
  (Remove your listing)
```

### Trading
```
/trade user: @someone amount: 500
/tradeaccept
/tradedecline
```

### PvP Duels
```
/duel opponent: @someone amount: 100
  (Reaction-speed duel)
```

---

## 🎵 MUSIC COMMANDS

```
/play query: "song name"
/skip
/stop
/pause
/resume
/queue
/loop mode: queue
/volume level: 50
/autoplay
/247
/remove position: 3
/shuffle
/seek time: 1:30
```

**Music x Economy Synergy:**
- When bot is playing music in VC
- VC rewards get +10% boost! 🎶💰

---

## 🏦 TREASURY & IDENTITY

### Server Treasury
```
/treasury
  (View server balance & upgrades)

/upgrade type: tax_reduction
  (Spend treasury on upgrades)
```

### Server Settings (Admin)
```
/settings currency name: "Gold" symbol: "🪙"
/settings theme color: "#9B59B6"
/settings difficulty mode: competitive

/eventboost duration: 60 multiplier: 2.0
  (Trigger server-wide income boost)
```

### Server Stats
```
/serverstats
  (View server economy overview)
```

---

## 🌟 PREMIUM FEATURES

Premium servers get:
- ✨ Unlimited concurrent giveaways
- 🎨 Custom embed colors
- 📊 Enhanced logging
- 💰 Higher income rates
- 🎵 Better music quality
- 🏆 More market listings
- 🔥 Event voting (coming soon)

---

## 📊 DYNAMIC EVENTS

Events rotate automatically every 4 hours:

- **📈 Economic Boom** (1.5x income)
- **📉 Market Recession** (0.75x income)
- **💸 Speculative Frenzy** (2.0x income, 2 hours)
- **Normal Market** (1.0x income)

Check `/balance` to see active event!

---

## 🎯 TIPS & TRICKS

1. **Daily Streak** - Use `/daily` every day for bonus rewards
2. **Faction Wars** - Join a faction to compete for server dominance
3. **Business Income** - Buy businesses for passive income
4. **VC Rewards** - Hang out in voice chat for automatic income
5. **Music Boost** - Play music while in VC for +10% rewards
6. **Market Flipping** - Buy low, sell high on player market
7. **Prestige** - Reset for permanent income boost
8. **AutoMod** - Set it up once, forget about spam forever

---

## 🚀 API ENDPOINTS (For Dashboard)

### Giveaways
- `GET /api/giveaway/list?guildId=xxx`
- `POST /api/giveaway/create`
- `POST /api/giveaway/end`
- `POST /api/giveaway/reroll`

### Music
- `POST /api/music/play`

### Welcome
- `POST /api/welcome/save`

All endpoints require OAuth2 authentication and guild access permissions.

---

**Need help? Join our support server or check the documentation!**
