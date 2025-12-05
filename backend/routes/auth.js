const express = require('express');
const router = express.Router();
const User = require('../models/User');
const FacialSecurity = require('../models/FacialSecurity');
const { generateToken, protect } = require('../middleware/auth');
const { vpnDetection, blockVpn, logLoginAttempt } = require('../middleware/vpnDetection');
const LoginLocation = require('../models/LoginLocation');
const { body, validationResult } = require('express-validator');

// Apply VPN detection to all auth routes
router.use(vpnDetection);

// @route   POST /api/auth/register
// @desc    Register a new user with Facial Security Pass
// @access  Public
router.post('/register', [
    body('firstName').trim().notEmpty().withMessage('First name is required'),
    body('lastName').trim().notEmpty().withMessage('Last name is required'),
    body('email').isEmail().withMessage('Please enter a valid email'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
    body('facialData').notEmpty().withMessage('Facial Security Pass is required')
], async (req, res) => {
    try {
        // Check for validation errors
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                errors: errors.array()
            });
        }

        const { firstName, lastName, email, password, phone, role, vendorInfo, facialData } = req.body;

        // Check if user exists
        const userExists = await User.findOne({ email });
        if (userExists) {
            return res.status(400).json({
                success: false,
                message: 'User already exists with this email'
            });
        }

        // Validate facial data is present
        if (!facialData || facialData === '') {
            return res.status(400).json({
                success: false,
                message: 'Facial Security Pass verification is required for registration'
            });
        }

        // Create user
        const userData = {
            firstName,
            lastName,
            email,
            password,
            phone,
            role: role === 'vendor' ? 'vendor' : 'customer',
            hasFacialPass: true
        };

        // Add vendor info if registering as vendor
        if (role === 'vendor' && vendorInfo) {
            userData.vendorInfo = {
                businessName: vendorInfo.businessName,
                businessCategory: vendorInfo.businessCategory,
                businessDescription: vendorInfo.businessDescription || '',
                isApproved: false
            };
        }

        const user = await User.create(userData);

        // Create Facial Security Pass record
        const facialHash = FacialSecurity.createFacialHash(facialData);
        
        // Parse user agent for device info
        const userAgent = req.headers['user-agent'] || '';
        const deviceInfo = {
            browser: userAgent.includes('Chrome') ? 'Chrome' : 
                     userAgent.includes('Firefox') ? 'Firefox' : 
                     userAgent.includes('Safari') ? 'Safari' : 'Other',
            os: userAgent.includes('Windows') ? 'Windows' : 
                userAgent.includes('Mac') ? 'macOS' : 
                userAgent.includes('Linux') ? 'Linux' : 
                userAgent.includes('iPhone') ? 'iOS' : 
                userAgent.includes('Android') ? 'Android' : 'Other',
            device: userAgent.includes('Mobile') ? 'Mobile' : 'Desktop'
        };

        await FacialSecurity.create({
            userId: user._id,
            facialData: facialData,
            facialHash: facialHash,
            verificationStatus: 'verified',
            metadata: {
                capturedAt: new Date(),
                ipAddress: req.locationData?.ip || req.ip,
                userAgent: userAgent,
                deviceInfo: deviceInfo
            }
        });

        // Generate token
        const token = generateToken(user._id);

        res.status(201).json({
            success: true,
            message: role === 'vendor' 
                ? 'Vendor registration successful with Facial Security Pass! Your account is pending approval.' 
                : 'Registration successful with Facial Security Pass!',
            data: {
                _id: user._id,
                firstName: user.firstName,
                lastName: user.lastName,
                email: user.email,
                role: user.role,
                hasFacialPass: true,
                token
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server error',
            error: error.message
        });
    }
});

// @route   POST /api/auth/login
// @desc    Login user
// @access  Public
router.post('/login', [
    // Block VPN/Proxy for vendors (optional: set to true to enable)
    blockVpn({ 
        blockVpn: process.env.BLOCK_VPN === 'true', 
        blockProxy: process.env.BLOCK_PROXY === 'true', 
        blockTor: true,  // Always block Tor
        blockDatacenter: false 
    }),
    body('email').isEmail().withMessage('Please enter a valid email'),
    body('password').notEmpty().withMessage('Password is required')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                errors: errors.array()
            });
        }

        const { email, password } = req.body;
        const ipInfo = req.ipInfo;

        // Find user and include password for comparison
        const user = await User.findOne({ email }).select('+password');

        if (!user) {
            // Log failed attempt (unknown user)
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        // Check if account is active
        if (!user.isActive) {
            // Log blocked attempt
            await logLoginAttempt(user._id, ipInfo, 'blocked', 'Account deactivated');
            return res.status(401).json({
                success: false,
                message: 'Your account has been deactivated. Please contact support.'
            });
        }

        // Check password
        const isMatch = await user.matchPassword(password);
        if (!isMatch) {
            // Log failed attempt
            await logLoginAttempt(user._id, ipInfo, 'failed', 'Invalid password');
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        // Check if VPN is detected for vendors (warning mode)
        let vpnWarning = null;
        if (user.role === 'vendor' && (ipInfo.security.isVpn || ipInfo.security.isProxy)) {
            vpnWarning = 'Warning: VPN/Proxy detected. For security reasons, please use your regular internet connection.';
        }

        // Log successful login
        const loginLog = await logLoginAttempt(user._id, ipInfo, 'success');

        // Generate token
        const token = generateToken(user._id);

        res.json({
            success: true,
            message: 'Login successful',
            vpnWarning,
            data: {
                _id: user._id,
                firstName: user.firstName,
                lastName: user.lastName,
                email: user.email,
                role: user.role,
                avatar: user.avatar,
                vendorInfo: user.role === 'vendor' ? user.vendorInfo : undefined,
                token,
                loginLocation: {
                    city: ipInfo.location.city,
                    country: ipInfo.location.country,
                    countryCode: ipInfo.location.countryCode
                },
                sessionId: loginLog?.sessionId
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server error',
            error: error.message
        });
    }
});

// @route   GET /api/auth/me
// @desc    Get current logged in user
// @access  Private
router.get('/me', protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id)
            .populate('wishlist', 'name price images')
            .populate('cart.product', 'name price images stock');

        res.json({
            success: true,
            data: user
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   PUT /api/auth/update-profile
// @desc    Update user profile
// @access  Private
router.put('/update-profile', protect, async (req, res) => {
    try {
        const { firstName, lastName, phone, avatar } = req.body;

        const user = await User.findByIdAndUpdate(
            req.user._id,
            { firstName, lastName, phone, avatar },
            { new: true, runValidators: true }
        );

        res.json({
            success: true,
            message: 'Profile updated successfully',
            data: user
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   PUT /api/auth/change-password
// @desc    Change password
// @access  Private
router.put('/change-password', protect, [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    body('newPassword').isLength({ min: 6 }).withMessage('New password must be at least 6 characters')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                errors: errors.array()
            });
        }

        const { currentPassword, newPassword } = req.body;

        const user = await User.findById(req.user._id).select('+password');

        // Check current password
        const isMatch = await user.matchPassword(currentPassword);
        if (!isMatch) {
            return res.status(400).json({
                success: false,
                message: 'Current password is incorrect'
            });
        }

        // Update password
        user.password = newPassword;
        await user.save();

        res.json({
            success: true,
            message: 'Password changed successfully'
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

module.exports = router;
