const mongoose = require('mongoose');

const FacialSecuritySchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        unique: true
    },
    facialData: {
        type: String,  // Base64 encoded image
        required: true
    },
    facialHash: {
        type: String,  // Hash of the facial data for quick comparison
        required: true
    },
    verificationStatus: {
        type: String,
        enum: ['pending', 'verified', 'rejected', 'suspended'],
        default: 'verified'
    },
    verifiedAt: {
        type: Date,
        default: Date.now
    },
    lastUsed: {
        type: Date,
        default: null
    },
    failedAttempts: {
        type: Number,
        default: 0
    },
    isActive: {
        type: Boolean,
        default: true
    },
    metadata: {
        capturedAt: {
            type: Date,
            default: Date.now
        },
        ipAddress: String,
        userAgent: String,
        deviceInfo: {
            browser: String,
            os: String,
            device: String
        }
    },
    securityFlags: {
        isHighRisk: {
            type: Boolean,
            default: false
        },
        requiresManualReview: {
            type: Boolean,
            default: false
        },
        notes: String
    }
}, {
    timestamps: true
});

// Index for faster queries (removed duplicate userId index since it's already unique)
FacialSecuritySchema.index({ verificationStatus: 1 });
FacialSecuritySchema.index({ 'metadata.ipAddress': 1 });

// Method to update last used
FacialSecuritySchema.methods.recordUsage = async function() {
    this.lastUsed = new Date();
    await this.save();
};

// Method to record failed attempt
FacialSecuritySchema.methods.recordFailedAttempt = async function() {
    this.failedAttempts += 1;
    
    // Suspend after 5 failed attempts
    if (this.failedAttempts >= 5) {
        this.verificationStatus = 'suspended';
        this.securityFlags.isHighRisk = true;
        this.securityFlags.requiresManualReview = true;
        this.securityFlags.notes = `Suspended after ${this.failedAttempts} failed verification attempts`;
    }
    
    await this.save();
};

// Method to reset failed attempts
FacialSecuritySchema.methods.resetFailedAttempts = async function() {
    this.failedAttempts = 0;
    await this.save();
};

// Static method to create hash from facial data
FacialSecuritySchema.statics.createFacialHash = function(facialData) {
    const crypto = require('crypto');
    return crypto.createHash('sha256').update(facialData).digest('hex');
};

module.exports = mongoose.model('FacialSecurity', FacialSecuritySchema);
