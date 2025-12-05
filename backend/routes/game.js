const express = require('express');
const router = express.Router();
const {
    UserCoins,
    DailyReward,
    WeeklyDraw,
    GameSettings,
    HiddenTreasure,
    SpinHistory,
    initializeGameSettings
} = require('../models/TreasureGame');

// Initialize settings on startup
initializeGameSettings();

// Helper: Get current week info
function getCurrentWeekInfo() {
    const now = new Date();
    const startOfYear = new Date(now.getFullYear(), 0, 1);
    const days = Math.floor((now - startOfYear) / (24 * 60 * 60 * 1000));
    const weekNumber = Math.ceil((days + startOfYear.getDay() + 1) / 7);
    
    // Get start and end of current week (Sunday to Saturday)
    const dayOfWeek = now.getDay();
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - dayOfWeek);
    weekStart.setHours(0, 0, 0, 0);
    
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);
    
    // Draw is on Sunday at 8 PM
    const drawDate = new Date(weekEnd);
    drawDate.setDate(drawDate.getDate() + 1); // Next Sunday
    drawDate.setHours(20, 0, 0, 0);
    
    return {
        weekNumber,
        year: now.getFullYear(),
        weekStart,
        weekEnd,
        drawDate
    };
}

// Helper: Get today's date string
function getTodayString() {
    return new Date().toISOString().split('T')[0];
}

// Helper: Generate visitor ID
function generateVisitorId() {
    return 'visitor_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

// ========================
// PUBLIC GAME ROUTES
// ========================

// @route   POST /api/game/register-visitor
// @desc    Register or get visitor for the game
// @access  Public
router.post('/register-visitor', async (req, res) => {
    try {
        let { visitorId, nickname, email } = req.body;
        
        // Create new visitor if no ID provided
        if (!visitorId) {
            visitorId = generateVisitorId();
        }
        
        let visitor = await UserCoins.findOne({ visitorId });
        
        if (!visitor) {
            visitor = await UserCoins.create({
                visitorId,
                nickname: nickname || 'Treasure Hunter',
                email: email || '',
                totalCoins: 5, // Welcome bonus
                lifetimeCoins: 5
            });
        } else {
            // Update visit count
            visitor.totalVisits += 1;
            visitor.lastVisit = new Date();
            if (nickname) visitor.nickname = nickname;
            if (email) visitor.email = email;
            await visitor.save();
        }
        
        res.json({
            success: true,
            data: {
                visitorId: visitor.visitorId,
                nickname: visitor.nickname,
                totalCoins: visitor.totalCoins,
                currentStreak: visitor.currentStreak,
                treasuresFound: visitor.treasuresFound,
                isNewVisitor: visitor.totalVisits === 1
            }
        });
    } catch (error) {
        console.error('Error registering visitor:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   POST /api/game/daily-checkin
// @desc    Claim daily check-in reward
// @access  Public
router.post('/daily-checkin', async (req, res) => {
    try {
        const { visitorId } = req.body;
        
        if (!visitorId) {
            return res.status(400).json({ success: false, message: 'Visitor ID required' });
        }
        
        const visitor = await UserCoins.findOne({ visitorId });
        if (!visitor) {
            return res.status(404).json({ success: false, message: 'Visitor not found' });
        }
        
        if (visitor.isBlocked) {
            return res.status(403).json({ success: false, message: 'Account blocked' });
        }
        
        const today = getTodayString();
        
        // Check if already claimed today
        const existingReward = await DailyReward.findOne({
            visitorId,
            date: today,
            source: 'daily_checkin'
        });
        
        if (existingReward) {
            return res.status(400).json({
                success: false,
                message: 'Daily reward already claimed today!',
                nextRewardIn: getTimeUntilMidnight()
            });
        }
        
        // Get settings
        const baseCoinsSettings = await GameSettings.findOne({ settingKey: 'daily_base_coins' });
        const streakMultiplierSettings = await GameSettings.findOne({ settingKey: 'streak_bonus_multiplier' });
        const maxStreakBonusSettings = await GameSettings.findOne({ settingKey: 'max_streak_bonus' });
        
        const baseCoins = baseCoinsSettings?.value || 10;
        const streakMultiplier = streakMultiplierSettings?.value || 1.5;
        const maxStreakBonus = maxStreakBonusSettings?.value || 50;
        
        // Calculate streak
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayString = yesterday.toISOString().split('T')[0];
        
        const yesterdayReward = await DailyReward.findOne({
            visitorId,
            date: yesterdayString,
            source: 'daily_checkin'
        });
        
        let newStreak = 1;
        if (yesterdayReward) {
            newStreak = visitor.currentStreak + 1;
        }
        
        // Calculate coins with streak bonus
        const streakBonus = Math.min(Math.floor((newStreak - 1) * streakMultiplier), maxStreakBonus);
        const totalCoinsEarned = baseCoins + streakBonus;
        
        // Create reward record
        await DailyReward.create({
            visitorId,
            date: today,
            coinsEarned: totalCoinsEarned,
            streakDay: newStreak,
            bonusCoins: streakBonus,
            source: 'daily_checkin'
        });
        
        // Update visitor
        visitor.totalCoins += totalCoinsEarned;
        visitor.lifetimeCoins += totalCoinsEarned;
        visitor.currentStreak = newStreak;
        visitor.longestStreak = Math.max(visitor.longestStreak, newStreak);
        visitor.lastDailyReward = new Date();
        await visitor.save();
        
        res.json({
            success: true,
            message: `🎉 You earned ${totalCoinsEarned} coins!`,
            data: {
                coinsEarned: totalCoinsEarned,
                baseCoins,
                streakBonus,
                currentStreak: newStreak,
                totalCoins: visitor.totalCoins,
                nextRewardIn: getTimeUntilMidnight()
            }
        });
    } catch (error) {
        console.error('Error claiming daily reward:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// Helper: Time until midnight
function getTimeUntilMidnight() {
    const now = new Date();
    const midnight = new Date(now);
    midnight.setDate(midnight.getDate() + 1);
    midnight.setHours(0, 0, 0, 0);
    const diff = midnight - now;
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}h ${minutes}m`;
}

// @route   POST /api/game/find-treasure
// @desc    Claim a hidden treasure
// @access  Public
router.post('/find-treasure', async (req, res) => {
    try {
        const { visitorId, treasureId } = req.body;
        
        if (!visitorId || !treasureId) {
            return res.status(400).json({ success: false, message: 'Missing required fields' });
        }
        
        const visitor = await UserCoins.findOne({ visitorId });
        if (!visitor || visitor.isBlocked) {
            return res.status(404).json({ success: false, message: 'Visitor not found or blocked' });
        }
        
        const treasure = await HiddenTreasure.findOne({ treasureId, isActive: true });
        if (!treasure) {
            return res.status(404).json({ success: false, message: 'Treasure not found or inactive' });
        }
        
        // Check if already found by this visitor today
        const today = getTodayString();
        const alreadyFound = treasure.foundBy.some(f => 
            f.visitorId === visitorId && 
            f.foundAt.toISOString().split('T')[0] === today
        );
        
        if (alreadyFound) {
            return res.status(400).json({
                success: false,
                message: 'You already found this treasure today! Come back tomorrow.'
            });
        }
        
        // Check max finds
        if (treasure.maxFinds > 0 && treasure.foundBy.length >= treasure.maxFinds) {
            return res.status(400).json({
                success: false,
                message: 'This treasure has been claimed by too many hunters!'
            });
        }
        
        // Award treasure
        treasure.foundBy.push({ visitorId, foundAt: new Date() });
        await treasure.save();
        
        visitor.totalCoins += treasure.coinValue;
        visitor.lifetimeCoins += treasure.coinValue;
        visitor.treasuresFound += 1;
        await visitor.save();
        
        // Log the reward
        await DailyReward.create({
            visitorId,
            date: today,
            coinsEarned: treasure.coinValue,
            source: 'hidden_treasure'
        });
        
        res.json({
            success: true,
            message: `🏆 Treasure Found! +${treasure.coinValue} coins!`,
            data: {
                coinsEarned: treasure.coinValue,
                totalCoins: visitor.totalCoins,
                treasuresFound: visitor.treasuresFound
            }
        });
    } catch (error) {
        console.error('Error finding treasure:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/game/leaderboard
// @desc    Get top 10 players
// @access  Public
router.get('/leaderboard', async (req, res) => {
    try {
        const topPlayers = await UserCoins.find({ isBlocked: false })
            .sort({ totalCoins: -1 })
            .limit(10)
            .select('visitorId nickname totalCoins currentStreak treasuresFound');
        
        const leaderboard = topPlayers.map((player, index) => ({
            rank: index + 1,
            nickname: player.nickname,
            totalCoins: player.totalCoins,
            streak: player.currentStreak,
            treasures: player.treasuresFound
        }));
        
        res.json({ success: true, data: leaderboard });
    } catch (error) {
        console.error('Error getting leaderboard:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/game/current-draw
// @desc    Get current weekly draw info
// @access  Public
router.get('/current-draw', async (req, res) => {
    try {
        const weekInfo = getCurrentWeekInfo();
        
        // Find or create current week's draw
        let draw = await WeeklyDraw.findOne({
            weekNumber: weekInfo.weekNumber,
            year: weekInfo.year
        });
        
        if (!draw) {
            const prizeSettings = await GameSettings.findOne({ settingKey: 'current_week_prize' });
            const minCoinsSettings = await GameSettings.findOne({ settingKey: 'min_coins_to_enter_draw' });
            
            draw = await WeeklyDraw.create({
                weekNumber: weekInfo.weekNumber,
                year: weekInfo.year,
                weekStartDate: weekInfo.weekStart,
                weekEndDate: weekInfo.weekEnd,
                drawDate: weekInfo.drawDate,
                prizeAmount: prizeSettings?.value || 50,
                minCoinsToEnter: minCoinsSettings?.value || 100,
                status: 'active'
            });
        }
        
        // Calculate time until draw
        const now = new Date();
        const timeUntilDraw = draw.drawDate - now;
        const days = Math.floor(timeUntilDraw / (1000 * 60 * 60 * 24));
        const hours = Math.floor((timeUntilDraw % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((timeUntilDraw % (1000 * 60 * 60)) / (1000 * 60));
        
        res.json({
            success: true,
            data: {
                drawId: draw._id,
                weekNumber: draw.weekNumber,
                prizeAmount: draw.prizeAmount,
                prizeCurrency: draw.prizeCurrency,
                minCoinsToEnter: draw.minCoinsToEnter,
                totalParticipants: draw.participants.length,
                totalEntriesPool: draw.totalEntriesPool,
                status: draw.status,
                drawDate: draw.drawDate,
                timeUntilDraw: timeUntilDraw > 0 ? `${days}d ${hours}h ${minutes}m` : 'Draw in progress!',
                winner: draw.status === 'completed' ? draw.winner : null
            }
        });
    } catch (error) {
        console.error('Error getting current draw:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   POST /api/game/enter-draw
// @desc    Enter the weekly draw
// @access  Public
router.post('/enter-draw', async (req, res) => {
    try {
        const { visitorId, coinsToSpend } = req.body;
        
        if (!visitorId) {
            return res.status(400).json({ success: false, message: 'Visitor ID required' });
        }
        
        const visitor = await UserCoins.findOne({ visitorId });
        if (!visitor || visitor.isBlocked) {
            return res.status(404).json({ success: false, message: 'Visitor not found or blocked' });
        }
        
        const weekInfo = getCurrentWeekInfo();
        const draw = await WeeklyDraw.findOne({
            weekNumber: weekInfo.weekNumber,
            year: weekInfo.year,
            status: 'active'
        });
        
        if (!draw) {
            return res.status(404).json({ success: false, message: 'No active draw found' });
        }
        
        // Check if visitor is in top 10
        const topPlayers = await UserCoins.find({ isBlocked: false })
            .sort({ totalCoins: -1 })
            .limit(10)
            .select('visitorId');
        
        const isTop10 = topPlayers.some(p => p.visitorId === visitorId);
        
        if (!isTop10) {
            return res.status(400).json({
                success: false,
                message: 'Only top 10 players can enter the weekly draw! Keep collecting coins.'
            });
        }
        
        // Check minimum coins
        if (visitor.totalCoins < draw.minCoinsToEnter) {
            return res.status(400).json({
                success: false,
                message: `You need at least ${draw.minCoinsToEnter} coins to enter. You have ${visitor.totalCoins}.`
            });
        }
        
        // Get coins per entry setting
        const coinsPerEntrySettings = await GameSettings.findOne({ settingKey: 'coins_per_entry' });
        const coinsPerEntry = coinsPerEntrySettings?.value || 50;
        
        // Calculate entries based on coins spent
        const coinsSpending = coinsToSpend || draw.minCoinsToEnter;
        const maxCoinsCanSpend = Math.min(coinsSpending, visitor.totalCoins);
        const entries = Math.floor(maxCoinsCanSpend / coinsPerEntry);
        
        if (entries < 1) {
            return res.status(400).json({
                success: false,
                message: `You need at least ${coinsPerEntry} coins for one entry.`
            });
        }
        
        const actualCoinsSpent = entries * coinsPerEntry;
        
        // Check if already entered
        const existingEntry = draw.participants.find(p => p.visitorId === visitorId);
        
        if (existingEntry) {
            // Add more entries
            existingEntry.coinsSpent += actualCoinsSpent;
            existingEntry.entries += entries;
        } else {
            // New entry
            draw.participants.push({
                visitorId,
                nickname: visitor.nickname,
                email: visitor.email,
                coinsSpent: actualCoinsSpent,
                entries,
                enteredAt: new Date()
            });
        }
        
        draw.totalParticipants = draw.participants.length;
        draw.totalEntriesPool += entries;
        await draw.save();
        
        // Deduct coins from visitor
        visitor.totalCoins -= actualCoinsSpent;
        visitor.weeklyDrawEntries += entries;
        visitor.hasEnteredCurrentDraw = true;
        await visitor.save();
        
        res.json({
            success: true,
            message: `🎟️ You entered the draw with ${entries} entries!`,
            data: {
                entriesEarned: entries,
                totalEntries: existingEntry ? existingEntry.entries + entries : entries,
                coinsSpent: actualCoinsSpent,
                remainingCoins: visitor.totalCoins,
                totalParticipants: draw.totalParticipants,
                prizeAmount: draw.prizeAmount
            }
        });
    } catch (error) {
        console.error('Error entering draw:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/game/my-stats
// @desc    Get visitor's game stats
// @access  Public
router.get('/my-stats/:visitorId', async (req, res) => {
    try {
        const { visitorId } = req.params;
        
        const visitor = await UserCoins.findOne({ visitorId });
        if (!visitor) {
            return res.status(404).json({ success: false, message: 'Visitor not found' });
        }
        
        // Get rank
        const higherRanked = await UserCoins.countDocuments({
            totalCoins: { $gt: visitor.totalCoins },
            isBlocked: false
        });
        const rank = higherRanked + 1;
        
        // Check if in top 10
        const isTop10 = rank <= 10;
        
        // Check today's daily reward
        const today = getTodayString();
        const todayReward = await DailyReward.findOne({
            visitorId,
            date: today,
            source: 'daily_checkin'
        });
        
        // Get current draw participation
        const weekInfo = getCurrentWeekInfo();
        const draw = await WeeklyDraw.findOne({
            weekNumber: weekInfo.weekNumber,
            year: weekInfo.year
        });
        
        const drawEntry = draw?.participants.find(p => p.visitorId === visitorId);
        
        res.json({
            success: true,
            data: {
                nickname: visitor.nickname,
                totalCoins: visitor.totalCoins,
                lifetimeCoins: visitor.lifetimeCoins,
                currentStreak: visitor.currentStreak,
                longestStreak: visitor.longestStreak,
                treasuresFound: visitor.treasuresFound,
                totalVisits: visitor.totalVisits,
                rank,
                isTop10,
                canEnterDraw: isTop10 && visitor.totalCoins >= (draw?.minCoinsToEnter || 100),
                dailyRewardClaimed: !!todayReward,
                nextDailyReward: todayReward ? getTimeUntilMidnight() : 'Available now!',
                currentDrawEntries: drawEntry?.entries || 0,
                wins: visitor.wins
            }
        });
    } catch (error) {
        console.error('Error getting stats:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/game/settings
// @desc    Get public game settings
// @access  Public
router.get('/settings', async (req, res) => {
    try {
        const settings = await GameSettings.find({});
        const settingsObj = {};
        settings.forEach(s => {
            settingsObj[s.settingKey] = s.value;
        });
        
        res.json({ success: true, data: settingsObj });
    } catch (error) {
        console.error('Error getting settings:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/game/active-treasures
// @desc    Get hints for active treasures (not exact locations)
// @access  Public
router.get('/active-treasures', async (req, res) => {
    try {
        const treasures = await HiddenTreasure.find({ isActive: true })
            .select('treasureId location coinValue');
        
        // Return hints, not exact positions
        const hints = treasures.map(t => ({
            hint: `A treasure worth ${t.coinValue} coins is hidden in the ${t.location} section!`,
            value: t.coinValue
        }));
        
        res.json({ success: true, data: hints });
    } catch (error) {
        console.error('Error getting treasures:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

module.exports = router;
