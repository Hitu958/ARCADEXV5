# ArcadeX Testing Checklist ✅

## 🎯 PRE-LAUNCH CHECKLIST

### Environment Setup
- [ ] `.env` file configured with all tokens
- [ ] Discord bot intents enabled:
  - [ ] Server Members Intent
  - [ ] Message Content Intent
  - [ ] Message Reactions Intent (NEW!)
- [ ] Bot permissions configured:
  - [ ] Send Messages
  - [ ] Embed Links
  - [ ] Add Reactions
  - [ ] Manage Messages
  - [ ] Connect & Speak
  - [ ] Read Message History
- [ ] Dependencies installed (`npm install`)

---

## 🎁 GIVEAWAY SYSTEM TESTS

### Basic Functionality
- [ ] Create giveaway with `/giveaway create`
- [ ] Verify embed appears with 🎉 reaction
- [ ] React to giveaway as different users
- [ ] Wait for auto-end (or use `/giveaway end`)
- [ ] Verify winner announcement
- [ ] Test `/giveaway reroll`

### Premium vs Free
- [ ] Free server: Try creating 2nd giveaway (should fail)
- [ ] Premium server: Create multiple concurrent giveaways
- [ ] Verify premium embed colors

### Edge Cases
- [ ] Giveaway with 0 participants (should show "No entries")
- [ ] Giveaway with fewer participants than winners
- [ ] End already-ended giveaway (should error)
- [ ] Reroll non-ended giveaway (should error)
- [ ] Invalid giveaway ID (should error)

### API Tests
- [ ] `GET /api/giveaway/list` returns all giveaways
- [ ] `POST /api/giveaway/create` creates from dashboard
- [ ] Verify dashboard-created giveaways work
- [ ] Test API permission checks

---

## 🛡️ AUTOMOD SYSTEM TESTS

### Configuration
- [ ] Enable AutoMod with `/automod enable`
- [ ] Add blocked word with `/automod addword`
- [ ] Set caps limit with `/automod setcaps`
- [ ] Enable link blocking with `/automod setlinks`
- [ ] Set mention limit with `/automod setmentions`
- [ ] Configure log channel with `/automod setlog`
- [ ] View status with `/automod status`

### Filter Testing
- [ ] Send message with blocked word (should delete)
- [ ] Send message with excessive caps (should delete)
- [ ] Send message with link (should delete if enabled)
- [ ] Send message with too many mentions (should delete)
- [ ] Verify warning message appears
- [ ] Verify warning auto-deletes after 5 seconds
- [ ] Check log channel for entries

### Admin Bypass
- [ ] Admin sends filtered message (should NOT delete)
- [ ] Non-admin sends filtered message (should delete)

### Edge Cases
- [ ] Disable AutoMod, send filtered message (should pass)
- [ ] Remove blocked word, send it (should pass)
- [ ] Set caps limit to 0 (should allow all caps)
- [ ] Set caps limit to 100 (should block nothing)

---

## 💰 ECONOMY SYSTEM TESTS

### Event Indicator
- [ ] Use `/balance` with no active event
- [ ] Trigger event with `/eventboost`
- [ ] Verify event shows in `/balance`
- [ ] Verify time countdown updates
- [ ] Wait for event to expire
- [ ] Verify event auto-removes from balance

### Dynamic Events
- [ ] Wait for automatic event rotation (4 hours)
- [ ] Verify event multipliers apply to:
  - [ ] `/daily` rewards
  - [ ] `/work` rewards
  - [ ] VC passive income
  - [ ] Chat income
  - [ ] Business income

### Music Synergy
- [ ] Join VC without music (baseline rewards)
- [ ] Play music with `/play`
- [ ] Verify VC rewards increase by 10%
- [ ] Stop music, verify rewards return to normal

### Faction System
- [ ] Join faction with `/faction join`
- [ ] Earn money (daily, work, VC)
- [ ] Verify faction treasury increases
- [ ] Check `/faction leaderboard`
- [ ] View `/faction info`
- [ ] Try joining 2nd faction (should fail)

### Marketplace
- [ ] List item with `/market sell`
- [ ] View listings with `/market list`
- [ ] Buy item from another user
- [ ] Verify tax deduction
- [ ] Remove listing with `/market remove`
- [ ] Try buying own listing (should fail)

### Trading
- [ ] Send trade offer with `/trade`
- [ ] Accept with `/tradeaccept`
- [ ] Verify balances update
- [ ] Send trade, decline with `/tradedecline`
- [ ] Try trading more than wallet (should fail)

### PvP Duels
- [ ] Challenge user with `/duel`
- [ ] Test reaction speed game
- [ ] Verify winner gets 2x bet
- [ ] Test timeout (refund)
- [ ] Test early click (anti-cheat)

---

## 🎵 MUSIC SYSTEM TESTS

### Basic Playback
- [ ] Play song with `/play`
- [ ] Skip with `/skip`
- [ ] Pause/Resume
- [ ] Stop playback
- [ ] View queue

### Advanced Features
- [ ] Loop queue with `/loop`
- [ ] Adjust volume with `/volume`
- [ ] Enable autoplay
- [ ] Enable 24/7 mode
- [ ] Remove song from queue
- [ ] Shuffle queue
- [ ] Seek to timestamp

### Premium Features
- [ ] Test higher quality on premium server
- [ ] Test longer queue limit

---

## 🏦 TREASURY & IDENTITY TESTS

### Treasury
- [ ] View treasury with `/treasury`
- [ ] Earn money to increase treasury
- [ ] Purchase upgrade with `/upgrade`
- [ ] Verify upgrade effects apply

### Server Settings
- [ ] Change currency with `/settings currency`
- [ ] Change theme with `/settings theme`
- [ ] Change difficulty with `/settings difficulty`
- [ ] Trigger event boost with `/eventboost`
- [ ] View stats with `/serverstats`

---

## 🔒 SECURITY TESTS

### Authentication
- [ ] Access `/auth/login` (should redirect to Discord)
- [ ] Complete OAuth flow
- [ ] Verify session created
- [ ] Access protected API without auth (should 401)
- [ ] Access API with auth (should work)

### Permissions
- [ ] Try admin command as non-admin (should fail)
- [ ] Try guild-specific API without guild access (should 403)
- [ ] Try modifying other server's data (should 403)

---

## 🚀 PERFORMANCE TESTS

### Intervals
- [ ] Verify passive income runs every 5 minutes
- [ ] Verify giveaway check runs every 15 seconds
- [ ] Check for memory leaks over time
- [ ] Monitor CPU usage

### Database
- [ ] Verify database saves correctly
- [ ] Test with large user base (100+ users)
- [ ] Test with multiple guilds
- [ ] Verify data persistence after restart

---

## 📊 EDGE CASES & ERROR HANDLING

### General
- [ ] Bot offline, then online (should reconnect)
- [ ] Invalid command options (should error gracefully)
- [ ] Missing permissions (should notify user)
- [ ] Rate limiting (should queue or notify)

### Database
- [ ] Database Connection Failure (handled by Supabase wrapper)
- [ ] Missing guild data (should initialize)
- [ ] Missing user data (should initialize)

### Discord API
- [ ] Deleted channel (should handle gracefully)
- [ ] Deleted message (should handle gracefully)
- [ ] User left server (should handle)
- [ ] Bot kicked from server (should cleanup)

---

## ✅ FINAL VERIFICATION

- [ ] All commands registered successfully
- [ ] No console errors on startup
- [ ] All modules load correctly
- [ ] Database initializes properly
- [ ] Web server starts on correct port
- [ ] OAuth flow completes
- [ ] All API endpoints respond
- [ ] Premium features work
- [ ] Free tier limitations work
- [ ] Embeds look good (colors, formatting)
- [ ] All emojis display correctly
- [ ] Timestamps show correctly
- [ ] Progress bars render properly

---

## 🐛 KNOWN ISSUES TO WATCH FOR

- [ ] Reaction events require partial structures (check if needed)
- [ ] Giveaway messages older than 14 days can't be fetched
- [ ] AutoMod might trigger on bot messages (add bot check)
- [ ] Music might disconnect on network issues
- [ ] Database might need migration for old data

---

## 📝 TESTING NOTES

**Date:** _______________
**Tester:** _______________
**Version:** 1.0.0

**Issues Found:**
1. _______________________________________________
2. _______________________________________________
3. _______________________________________________

**Performance Notes:**
- Startup time: _______________
- Memory usage: _______________
- Response time: _______________

**Overall Status:** ⭐⭐⭐⭐⭐

---

**Once all tests pass, ArcadeX is ready for production! 🚀**
