const mongoose = require('mongoose');

// ========================
// USER COINS SCHEMA
// Tracks each user's coin balance and activity
// ========================
const UserCoinsSchema = new mongoose.Schema({
    visitorId: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    // Optional linked user account
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    },
    nickname: {
        type: String,
        default: 'Treasure Hunter'
    },
    email: {
        type: String,
        default: ''
    },
    totalCoins: {
        type: Number,
        default: 0
    },
    lifetimeCoins: {
        type: Number,
        default: 0
    },
    currentStreak: {
        type: Number,
        default: 0
    },
    longestStreak: {
        type: Number,
        default: 0
    },
    lastDailyReward: {
        type: Date,
        default: null
    },
    lastVisit: {
        type: Date,
        default: Date.now
    },
    totalVisits: {
        type: Number,
        default: 1
    },
    treasuresFound: {
        type: Number,
        default: 0
    },
    gamesPlayed: {
        type: Number,
        default: 0
    },
    weeklyDrawEntries: {
        type: Number,
        default: 0
    },
    hasEnteredCurrentDraw: {
        type: Boolean,
        default: false
    },
    wins: [{
        drawId: mongoose.Schema.Types.ObjectId,
        prizeAmount: Number,
        wonAt: Date,
        claimed: { type: Boolean, default: false }
    }],
    isBlocked: {
        type: Boolean,
        default: false
    }
}, {
    timestamps: true
});

// ========================
// DAILY REWARD LOG SCHEMA
// Tracks daily check-ins and rewards
// ========================
const DailyRewardSchema = new mongoose.Schema({
    visitorId: {
        type: String,
        required: true,
        index: true
    },
    date: {
        type: String, // YYYY-MM-DD format
        required: true
    },
    coinsEarned: {
        type: Number,
        required: true
    },
    streakDay: {
        type: Number,
        default: 1
    },
    bonusCoins: {
        type: Number,
        default: 0
    },
    source: {
        type: String,
        enum: ['daily_checkin', 'hidden_treasure', 'spin_bonus', 'referral', 'admin_bonus'],
        default: 'daily_checkin'
    }
}, {
    timestamps: true
});

// Compound index for unique daily rewards
DailyRewardSchema.index({ visitorId: 1, date: 1, source: 1 }, { unique: true });

// ========================
// WEEKLY DRAW SCHEMA
// Manages weekly prize draws
// ========================
const WeeklyDrawSchema = new mongoose.Schema({
    weekNumber: {
        type: Number,
        required: true
    },
    year: {
        type: Number,
        required: true
    },
    weekStartDate: {
        type: Date,
        required: true
    },
    weekEndDate: {
        type: Date,
        required: true
    },
    drawDate: {
        type: Date,
        required: true
    },
    prizeAmount: {
        type: Number,
        required: true,
        default: 0
    },
    prizeCurrency: {
        type: String,
        default: 'EUR'
    },
    minCoinsToEnter: {
        type: Number,
        default: 100
    },
    status: {
        type: String,
        enum: ['upcoming', 'active', 'drawing', 'completed', 'cancelled'],
        default: 'upcoming'
    },
    participants: [{
        visitorId: String,
        nickname: String,
        email: String,
        coinsSpent: Number,
        entries: Number, // More coins = more entries
        enteredAt: Date
    }],
    top10Leaderboard: [{
        visitorId: String,
        nickname: String,
        totalCoins: Number,
        rank: Number
    }],
    winner: {
        visitorId: String,
        nickname: String,
        email: String,
        prizeAmount: Number,
        spinResult: Number, // The spin wheel result
        announcedAt: Date,
        claimed: { type: Boolean, default: false },
        claimedAt: Date,
        paymentMethod: String,
        paymentDetails: String
    },
    totalParticipants: {
        type: Number,
        default: 0
    },
    totalEntriesPool: {
        type: Number,
        default: 0
    }
}, {
    timestamps: true
});

// Compound index for unique weeks
WeeklyDrawSchema.index({ weekNumber: 1, year: 1 }, { unique: true });

// ========================
// GAME SETTINGS SCHEMA
// Admin-controlled game settings
// ========================
const GameSettingsSchema = new mongoose.Schema({
    settingKey: {
        type: String,
        required: true,
        unique: true
    },
    value: {
        type: mongoose.Schema.Types.Mixed,
        required: true
    },
    description: {
        type: String,
        default: ''
    },
    updatedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }
}, {
    timestamps: true
});

// ========================
// HIDDEN TREASURE SCHEMA
// Tracks hidden treasures on the site
// ========================
const HiddenTreasureSchema = new mongoose.Schema({
    treasureId: {
        type: String,
        required: true,
        unique: true
    },
    location: {
        type: String, // Page or section identifier
        required: true
    },
    coinValue: {
        type: Number,
        required: true,
        default: 10
    },
    isActive: {
        type: Boolean,
        default: true
    },
    expiresAt: {
        type: Date,
        default: null
    },
    foundBy: [{
        visitorId: String,
        foundAt: Date
    }],
    maxFinds: {
        type: Number,
        default: 0 // 0 = unlimited
    }
}, {
    timestamps: true
});

// ========================
// SPIN HISTORY SCHEMA
// Tracks spin wheel attempts
// ========================
const SpinHistorySchema = new mongoose.Schema({
    visitorId: {
        type: String,
        required: true,
        index: true
    },
    drawId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'WeeklyDraw',
        required: true
    },
    spinResult: {
        type: Number, // Angle or segment number
        required: true
    },
    isWinner: {
        type: Boolean,
        default: false
    },
    prizeWon: {
        type: Number,
        default: 0
    }
}, {
    timestamps: true
});

// Create models
const UserCoins = mongoose.model('UserCoins', UserCoinsSchema);
const DailyReward = mongoose.model('DailyReward', DailyRewardSchema);
const WeeklyDraw = mongoose.model('WeeklyDraw', WeeklyDrawSchema);
const GameSettings = mongoose.model('GameSettings', GameSettingsSchema);
const HiddenTreasure = mongoose.model('HiddenTreasure', HiddenTreasureSchema);
const SpinHistory = mongoose.model('SpinHistory', SpinHistorySchema);

// Helper function to get or create default settings
async function initializeGameSettings() {
    const defaultSettings = [
        { settingKey: 'daily_base_coins', value: 10, description: 'Base coins for daily check-in' },
        { settingKey: 'streak_bonus_multiplier', value: 1.5, description: 'Multiplier for streak bonus' },
        { settingKey: 'max_streak_bonus', value: 50, description: 'Maximum streak bonus coins' },
        { settingKey: 'min_coins_to_enter_draw', value: 100, description: 'Minimum coins needed to enter weekly draw' },
        { settingKey: 'coins_per_entry', value: 50, description: 'Coins needed for one draw entry' },
        { settingKey: 'current_week_prize', value: 50, description: 'Current week prize amount (EUR)' },
        { settingKey: 'game_enabled', value: true, description: 'Is the treasure game enabled' },
        { settingKey: 'draw_day', value: 0, description: 'Day of week for draw (0=Sunday)' },
        { settingKey: 'hidden_treasure_enabled', value: true, description: 'Are hidden treasures active' },
        { settingKey: 'treasure_respawn_hours', value: 24, description: 'Hours before treasure respawns' }
    ];

    for (const setting of defaultSettings) {
        await GameSettings.findOneAndUpdate(
            { settingKey: setting.settingKey },
            { $setOnInsert: setting },
            { upsert: true, new: true }
        );
    }
}

module.exports = {
    UserCoins,
    DailyReward,
    WeeklyDraw,
    GameSettings,
    HiddenTreasure,
    SpinHistory,
    initializeGameSettings
};
