const mongoose = require('mongoose');

const loginLocationSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    ip: {
        type: String,
        required: true
    },
    // Location data from IP geolocation
    location: {
        country: String,
        countryCode: String,
        region: String,
        city: String,
        latitude: Number,
        longitude: Number,
        timezone: String,
        isp: String,
        org: String
    },
    // VPN/Proxy detection
    security: {
        isVpn: { type: Boolean, default: false },
        isProxy: { type: Boolean, default: false },
        isTor: { type: Boolean, default: false },
        isDatacenter: { type: Boolean, default: false },
        threatLevel: { type: String, enum: ['low', 'medium', 'high'], default: 'low' },
        blocked: { type: Boolean, default: false },
        blockReason: String
    },
    // Device info
    device: {
        userAgent: String,
        browser: String,
        os: String,
        device: String,
        isMobile: Boolean
    },
    // Login status
    status: {
        type: String,
        enum: ['success', 'failed', 'blocked'],
        default: 'success'
    },
    failReason: String,
    // Session info
    sessionId: String,
    loginAt: {
        type: Date,
        default: Date.now
    },
    logoutAt: Date,
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

// Indexes for efficient querying
loginLocationSchema.index({ user: 1, loginAt: -1 });
loginLocationSchema.index({ ip: 1 });
loginLocationSchema.index({ 'location.country': 1 });
loginLocationSchema.index({ 'security.isVpn': 1 });
loginLocationSchema.index({ status: 1 });

// Static method to get user's login history
loginLocationSchema.statics.getUserLoginHistory = async function(userId, limit = 20) {
    return this.find({ user: userId })
        .sort({ loginAt: -1 })
        .limit(limit);
};

// Static method to get suspicious logins
loginLocationSchema.statics.getSuspiciousLogins = async function() {
    return this.find({
        $or: [
            { 'security.isVpn': true },
            { 'security.isProxy': true },
            { 'security.isTor': true },
            { 'security.threatLevel': { $in: ['medium', 'high'] } }
        ]
    })
    .populate('user', 'name email role')
    .sort({ loginAt: -1 })
    .limit(100);
};

// Static method to get active sessions
loginLocationSchema.statics.getActiveSessions = async function() {
    return this.find({ isActive: true, status: 'success' })
        .populate('user', 'name email role')
        .sort({ loginAt: -1 });
};

// Static method to get login stats by country
loginLocationSchema.statics.getLoginsByCountry = async function() {
    return this.aggregate([
        { $match: { status: 'success' } },
        {
            $group: {
                _id: '$location.countryCode',
                country: { $first: '$location.country' },
                count: { $sum: 1 },
                lastLogin: { $max: '$loginAt' }
            }
        },
        { $sort: { count: -1 } }
    ]);
};

// Static method to check if IP is blocked
loginLocationSchema.statics.isIpBlocked = async function(ip) {
    const blockedLogin = await this.findOne({
        ip: ip,
        'security.blocked': true
    }).sort({ loginAt: -1 });
    
    return blockedLogin ? { blocked: true, reason: blockedLogin.security.blockReason } : { blocked: false };
};

module.exports = mongoose.model('LoginLocation', loginLocationSchema);
