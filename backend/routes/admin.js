const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Category = require('../models/Category');
const LoginLocation = require('../models/LoginLocation');
const FacialSecurity = require('../models/FacialSecurity');
const { protect, admin } = require('../middleware/auth');

// All routes require admin authentication
router.use(protect, admin);

// @route   GET /api/admin/dashboard
// @desc    Get dashboard statistics
// @access  Private/Admin
router.get('/dashboard', async (req, res) => {
    try {
        // Get counts
        const totalUsers = await User.countDocuments();
        const totalCustomers = await User.countDocuments({ role: 'customer' });
        const totalVendors = await User.countDocuments({ role: 'vendor' });
        const pendingVendors = await User.countDocuments({ role: 'vendor', 'vendorInfo.isApproved': false });
        const totalProducts = await Product.countDocuments();
        const pendingProducts = await Product.countDocuments({ isApproved: false });
        const totalOrders = await Order.countDocuments();

        // Get revenue
        const revenueData = await Order.aggregate([
            { $match: { paymentStatus: 'paid' } },
            { $group: { _id: null, total: { $sum: '$total' } } }
        ]);
        const totalRevenue = revenueData[0]?.total || 0;

        // Get recent orders
        const recentOrders = await Order.find()
            .populate('customer', 'firstName lastName email')
            .sort({ createdAt: -1 })
            .limit(10);

        // Get orders by status
        const ordersByStatus = await Order.aggregate([
            { $group: { _id: '$status', count: { $sum: 1 } } }
        ]);

        // Get monthly revenue (last 6 months)
        const sixMonthsAgo = new Date();
        sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

        const monthlyRevenue = await Order.aggregate([
            { $match: { createdAt: { $gte: sixMonthsAgo }, paymentStatus: 'paid' } },
            {
                $group: {
                    _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
                    revenue: { $sum: '$total' },
                    orders: { $sum: 1 }
                }
            },
            { $sort: { _id: 1 } }
        ]);

        // Get top products
        const topProducts = await Product.find()
            .sort({ sold: -1 })
            .limit(5)
            .select('name price sold images');

        // Get top vendors
        const topVendors = await User.find({ role: 'vendor', 'vendorInfo.isApproved': true })
            .sort({ 'vendorInfo.totalSales': -1 })
            .limit(5)
            .select('firstName lastName vendorInfo');

        res.json({
            success: true,
            data: {
                stats: {
                    totalUsers,
                    totalCustomers,
                    totalVendors,
                    pendingVendors,
                    totalProducts,
                    pendingProducts,
                    totalOrders,
                    totalRevenue
                },
                recentOrders,
                ordersByStatus,
                monthlyRevenue,
                topProducts,
                topVendors
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   GET /api/admin/vendors
// @desc    Get all vendors
// @access  Private/Admin
router.get('/vendors', async (req, res) => {
    try {
        const { status, search } = req.query;
        
        const filter = { role: 'vendor' };
        
        if (status === 'pending') filter['vendorInfo.isApproved'] = false;
        if (status === 'approved') filter['vendorInfo.isApproved'] = true;
        
        if (search) {
            filter.$or = [
                { firstName: { $regex: search, $options: 'i' } },
                { lastName: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } },
                { 'vendorInfo.businessName': { $regex: search, $options: 'i' } }
            ];
        }

        const vendors = await User.find(filter)
            .select('-password')
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            data: vendors
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   PUT /api/admin/vendors/:id/approve
// @desc    Approve vendor
// @access  Private/Admin
router.put('/vendors/:id/approve', async (req, res) => {
    try {
        const vendor = await User.findById(req.params.id);

        if (!vendor || vendor.role !== 'vendor') {
            return res.status(404).json({
                success: false,
                message: 'Vendor not found'
            });
        }

        vendor.vendorInfo.isApproved = true;
        await vendor.save();

        res.json({
            success: true,
            message: 'Vendor approved successfully',
            data: vendor
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   PUT /api/admin/vendors/:id/reject
// @desc    Reject/Suspend vendor
// @access  Private/Admin
router.put('/vendors/:id/reject', async (req, res) => {
    try {
        const vendor = await User.findById(req.params.id);

        if (!vendor || vendor.role !== 'vendor') {
            return res.status(404).json({
                success: false,
                message: 'Vendor not found'
            });
        }

        vendor.vendorInfo.isApproved = false;
        vendor.isActive = false;
        await vendor.save();

        res.json({
            success: true,
            message: 'Vendor rejected/suspended',
            data: vendor
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   GET /api/admin/products
// @desc    Get all products (including unapproved)
// @access  Private/Admin
router.get('/products', async (req, res) => {
    try {
        const { status, category, search } = req.query;
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const skip = (page - 1) * limit;

        const filter = {};
        
        if (status === 'pending') filter.isApproved = false;
        if (status === 'approved') filter.isApproved = true;
        if (category) filter.category = category;
        
        if (search) {
            filter.$or = [
                { name: { $regex: search, $options: 'i' } },
                { description: { $regex: search, $options: 'i' } }
            ];
        }

        const products = await Product.find(filter)
            .populate('vendor', 'firstName lastName vendorInfo.businessName')
            .skip(skip)
            .limit(limit)
            .sort({ createdAt: -1 });

        const total = await Product.countDocuments(filter);

        res.json({
            success: true,
            data: products,
            pagination: {
                page,
                limit,
                total,
                pages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   PUT /api/admin/products/:id/approve
// @desc    Approve product
// @access  Private/Admin
router.put('/products/:id/approve', async (req, res) => {
    try {
        const product = await Product.findByIdAndUpdate(
            req.params.id,
            { isApproved: true },
            { new: true }
        );

        if (!product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        res.json({
            success: true,
            message: 'Product approved successfully',
            data: product
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   PUT /api/admin/products/:id/feature
// @desc    Toggle featured status
// @access  Private/Admin
router.put('/products/:id/feature', async (req, res) => {
    try {
        const product = await Product.findById(req.params.id);

        if (!product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        product.isFeatured = !product.isFeatured;
        await product.save();

        res.json({
            success: true,
            message: product.isFeatured ? 'Product featured' : 'Product unfeatured',
            data: product
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   GET /api/admin/orders
// @desc    Get all orders
// @access  Private/Admin
router.get('/orders', async (req, res) => {
    try {
        const { status, search } = req.query;
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const skip = (page - 1) * limit;

        const filter = {};
        if (status) filter.status = status;
        if (search) filter.orderNumber = { $regex: search, $options: 'i' };

        const orders = await Order.find(filter)
            .populate('customer', 'firstName lastName email')
            .populate('items.vendor', 'vendorInfo.businessName')
            .skip(skip)
            .limit(limit)
            .sort({ createdAt: -1 });

        const total = await Order.countDocuments(filter);

        res.json({
            success: true,
            data: orders,
            pagination: {
                page,
                limit,
                total,
                pages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   PUT /api/admin/orders/:id/status
// @desc    Update order status
// @access  Private/Admin
router.put('/orders/:id/status', async (req, res) => {
    try {
        const { status, note, paymentStatus } = req.body;

        const order = await Order.findById(req.params.id);

        if (!order) {
            return res.status(404).json({
                success: false,
                message: 'Order not found'
            });
        }

        if (status) {
            order.status = status;
            order.statusHistory.push({
                status,
                note,
                updatedBy: req.user._id
            });
        }

        if (paymentStatus) {
            order.paymentStatus = paymentStatus;
            if (paymentStatus === 'paid') {
                order.paymentDetails.paymentDate = new Date();
            }
        }

        await order.save();

        res.json({
            success: true,
            message: 'Order updated successfully',
            data: order
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// ============================================
// LOGIN LOCATION & VPN TRACKING ROUTES
// ============================================

// @route   GET /api/admin/login-locations
// @desc    Get all login locations with filters
// @access  Private/Admin
router.get('/login-locations', async (req, res) => {
    try {
        const { 
            page = 1, 
            limit = 50, 
            status, 
            country, 
            isVpn,
            userId,
            startDate,
            endDate 
        } = req.query;

        const query = {};

        if (status) query.status = status;
        if (country) query['location.countryCode'] = country;
        if (isVpn === 'true') query['security.isVpn'] = true;
        if (isVpn === 'false') query['security.isVpn'] = false;
        if (userId) query.user = userId;
        
        if (startDate || endDate) {
            query.loginAt = {};
            if (startDate) query.loginAt.$gte = new Date(startDate);
            if (endDate) query.loginAt.$lte = new Date(endDate);
        }

        const total = await LoginLocation.countDocuments(query);
        const logins = await LoginLocation.find(query)
            .populate('user', 'firstName lastName email role avatar vendorInfo')
            .sort({ loginAt: -1 })
            .skip((page - 1) * limit)
            .limit(parseInt(limit));

        res.json({
            success: true,
            data: logins,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                pages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/admin/login-locations/suspicious
// @desc    Get suspicious login attempts (VPN, Proxy, Tor)
// @access  Private/Admin
router.get('/login-locations/suspicious', async (req, res) => {
    try {
        const suspicious = await LoginLocation.getSuspiciousLogins();
        
        res.json({
            success: true,
            count: suspicious.length,
            data: suspicious
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/admin/login-locations/active-sessions
// @desc    Get all active sessions
// @access  Private/Admin
router.get('/login-locations/active-sessions', async (req, res) => {
    try {
        const sessions = await LoginLocation.getActiveSessions();
        
        res.json({
            success: true,
            count: sessions.length,
            data: sessions
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/admin/login-locations/by-country
// @desc    Get login statistics by country
// @access  Private/Admin
router.get('/login-locations/by-country', async (req, res) => {
    try {
        const stats = await LoginLocation.getLoginsByCountry();
        
        res.json({
            success: true,
            data: stats
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/admin/login-locations/user/:userId
// @desc    Get login history for a specific user
// @access  Private/Admin
router.get('/login-locations/user/:userId', async (req, res) => {
    try {
        const logins = await LoginLocation.getUserLoginHistory(req.params.userId, 50);
        const user = await User.findById(req.params.userId).select('firstName lastName email role');
        
        res.json({
            success: true,
            user,
            data: logins
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   POST /api/admin/login-locations/block-ip
// @desc    Block an IP address
// @access  Private/Admin
router.post('/login-locations/block-ip', async (req, res) => {
    try {
        const { ip, reason } = req.body;

        if (!ip) {
            return res.status(400).json({ success: false, message: 'IP address is required' });
        }

        // Update all records with this IP to blocked
        await LoginLocation.updateMany(
            { ip: ip },
            { 
                'security.blocked': true, 
                'security.blockReason': reason || 'Blocked by admin' 
            }
        );

        res.json({
            success: true,
            message: `IP ${ip} has been blocked`
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   POST /api/admin/login-locations/unblock-ip
// @desc    Unblock an IP address
// @access  Private/Admin
router.post('/login-locations/unblock-ip', async (req, res) => {
    try {
        const { ip } = req.body;

        if (!ip) {
            return res.status(400).json({ success: false, message: 'IP address is required' });
        }

        await LoginLocation.updateMany(
            { ip: ip },
            { 
                'security.blocked': false, 
                'security.blockReason': null 
            }
        );

        res.json({
            success: true,
            message: `IP ${ip} has been unblocked`
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   DELETE /api/admin/login-locations/end-session/:sessionId
// @desc    Force end a user session
// @access  Private/Admin
router.delete('/login-locations/end-session/:sessionId', async (req, res) => {
    try {
        const result = await LoginLocation.updateOne(
            { sessionId: req.params.sessionId },
            { isActive: false, logoutAt: new Date() }
        );

        if (result.modifiedCount === 0) {
            return res.status(404).json({ success: false, message: 'Session not found' });
        }

        res.json({
            success: true,
            message: 'Session ended successfully'
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/admin/login-locations/live-map-data
// @desc    Get data for the live map (active vendors/customers with locations)
// @access  Private/Admin
router.get('/login-locations/live-map-data', async (req, res) => {
    try {
        // Get recent active sessions with location data
        const recentLogins = await LoginLocation.find({
            status: 'success',
            'location.latitude': { $exists: true, $ne: 0 }
        })
        .populate('user', 'firstName lastName role vendorInfo.businessName')
        .sort({ loginAt: -1 })
        .limit(100);

        // Format for map display
        const mapData = recentLogins.map(login => ({
            id: login._id,
            type: login.user?.role || 'customer',
            name: login.user?.role === 'vendor' 
                ? login.user?.vendorInfo?.businessName || `${login.user?.firstName} ${login.user?.lastName}`
                : `${login.user?.firstName || 'User'} ${login.user?.lastName?.[0] || ''}.`,
            location: {
                city: login.location.city,
                country: login.location.country,
                countryCode: login.location.countryCode,
                lat: login.location.latitude,
                lng: login.location.longitude
            },
            isVpn: login.security.isVpn,
            isActive: login.isActive,
            loginAt: login.loginAt
        }));

        // Get country statistics
        const countryStats = await LoginLocation.aggregate([
            { $match: { status: 'success' } },
            {
                $group: {
                    _id: '$location.countryCode',
                    country: { $first: '$location.country' },
                    count: { $sum: 1 },
                    vendors: {
                        $sum: { $cond: [{ $eq: ['$user.role', 'vendor'] }, 1, 0] }
                    }
                }
            },
            { $sort: { count: -1 } },
            { $limit: 20 }
        ]);

        res.json({
            success: true,
            data: {
                locations: mapData,
                countries: countryStats,
                stats: {
                    totalLogins: await LoginLocation.countDocuments({ status: 'success' }),
                    activeNow: await LoginLocation.countDocuments({ isActive: true }),
                    vpnDetected: await LoginLocation.countDocuments({ 'security.isVpn': true }),
                    uniqueCountries: (await LoginLocation.distinct('location.countryCode')).length
                }
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// =============================================
// FACIAL SECURITY PASS MANAGEMENT
// =============================================

// @route   GET /api/admin/facial-security
// @desc    Get all facial security passes with filters
// @access  Private/Admin
router.get('/facial-security', async (req, res) => {
    try {
        const { status, search, page = 1, limit = 20 } = req.query;
        
        let query = {};
        
        if (status) {
            query.verificationStatus = status;
        }

        const facialPasses = await FacialSecurity.find(query)
            .populate('userId', 'firstName lastName email role')
            .sort({ createdAt: -1 })
            .skip((page - 1) * limit)
            .limit(parseInt(limit));

        // Remove actual facial data from response for security
        const sanitizedPasses = facialPasses.map(pass => ({
            _id: pass._id,
            userId: pass.userId,
            verificationStatus: pass.verificationStatus,
            verifiedAt: pass.verifiedAt,
            lastUsed: pass.lastUsed,
            failedAttempts: pass.failedAttempts,
            isActive: pass.isActive,
            metadata: {
                capturedAt: pass.metadata.capturedAt,
                ipAddress: pass.metadata.ipAddress,
                deviceInfo: pass.metadata.deviceInfo
            },
            securityFlags: pass.securityFlags,
            createdAt: pass.createdAt
        }));

        const total = await FacialSecurity.countDocuments(query);

        res.json({
            success: true,
            data: {
                passes: sanitizedPasses,
                pagination: {
                    total,
                    page: parseInt(page),
                    pages: Math.ceil(total / limit)
                }
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/admin/facial-security/stats
// @desc    Get facial security statistics
// @access  Private/Admin
router.get('/facial-security/stats', async (req, res) => {
    try {
        const stats = {
            total: await FacialSecurity.countDocuments(),
            verified: await FacialSecurity.countDocuments({ verificationStatus: 'verified' }),
            pending: await FacialSecurity.countDocuments({ verificationStatus: 'pending' }),
            suspended: await FacialSecurity.countDocuments({ verificationStatus: 'suspended' }),
            rejected: await FacialSecurity.countDocuments({ verificationStatus: 'rejected' }),
            highRisk: await FacialSecurity.countDocuments({ 'securityFlags.isHighRisk': true }),
            requiresReview: await FacialSecurity.countDocuments({ 'securityFlags.requiresManualReview': true })
        };

        // Get recent registrations with facial pass (last 7 days)
        const weekAgo = new Date();
        weekAgo.setDate(weekAgo.getDate() - 7);
        stats.recentRegistrations = await FacialSecurity.countDocuments({
            createdAt: { $gte: weekAgo }
        });

        res.json({ success: true, data: stats });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/admin/facial-security/:id
// @desc    Get single facial security pass details
// @access  Private/Admin
router.get('/facial-security/:id', async (req, res) => {
    try {
        const pass = await FacialSecurity.findById(req.params.id)
            .populate('userId', 'firstName lastName email role phone createdAt');

        if (!pass) {
            return res.status(404).json({
                success: false,
                message: 'Facial security pass not found'
            });
        }

        res.json({
            success: true,
            data: {
                _id: pass._id,
                userId: pass.userId,
                hasFacialImage: !!pass.facialData,
                verificationStatus: pass.verificationStatus,
                verifiedAt: pass.verifiedAt,
                lastUsed: pass.lastUsed,
                failedAttempts: pass.failedAttempts,
                isActive: pass.isActive,
                metadata: pass.metadata,
                securityFlags: pass.securityFlags,
                createdAt: pass.createdAt,
                updatedAt: pass.updatedAt
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/admin/facial-security/:id/image
// @desc    Get facial image for verification (Admin only)
// @access  Private/Admin
router.get('/facial-security/:id/image', async (req, res) => {
    try {
        const pass = await FacialSecurity.findById(req.params.id);

        if (!pass || !pass.facialData) {
            return res.status(404).json({
                success: false,
                message: 'Facial image not found'
            });
        }

        // Log this access for security audit
        console.log(`[AUDIT] Admin ${req.user.email} accessed facial image for pass ${req.params.id}`);

        res.json({
            success: true,
            data: {
                facialImage: pass.facialData
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   PUT /api/admin/facial-security/:id/status
// @desc    Update facial security pass status
// @access  Private/Admin
router.put('/facial-security/:id/status', async (req, res) => {
    try {
        const { status, notes } = req.body;
        
        const validStatuses = ['pending', 'verified', 'rejected', 'suspended'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid status'
            });
        }

        const pass = await FacialSecurity.findById(req.params.id);

        if (!pass) {
            return res.status(404).json({
                success: false,
                message: 'Facial security pass not found'
            });
        }

        pass.verificationStatus = status;
        
        if (status === 'verified') {
            pass.verifiedAt = new Date();
            pass.failedAttempts = 0;
            pass.securityFlags.isHighRisk = false;
            pass.securityFlags.requiresManualReview = false;
        }
        
        if (notes) {
            pass.securityFlags.notes = notes;
        }

        await pass.save();

        // Log action
        console.log(`[AUDIT] Admin ${req.user.email} changed facial pass ${req.params.id} status to ${status}`);

        res.json({
            success: true,
            message: `Facial security pass status updated to ${status}`,
            data: pass
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   PUT /api/admin/facial-security/:id/flag
// @desc    Flag a facial security pass for review
// @access  Private/Admin
router.put('/facial-security/:id/flag', async (req, res) => {
    try {
        const { isHighRisk, requiresManualReview, notes } = req.body;

        const pass = await FacialSecurity.findById(req.params.id);

        if (!pass) {
            return res.status(404).json({
                success: false,
                message: 'Facial security pass not found'
            });
        }

        if (typeof isHighRisk === 'boolean') {
            pass.securityFlags.isHighRisk = isHighRisk;
        }
        
        if (typeof requiresManualReview === 'boolean') {
            pass.securityFlags.requiresManualReview = requiresManualReview;
        }
        
        if (notes) {
            pass.securityFlags.notes = notes;
        }

        await pass.save();

        res.json({
            success: true,
            message: 'Security flags updated',
            data: pass
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   DELETE /api/admin/facial-security/:id
// @desc    Delete a facial security pass
// @access  Private/Admin
router.delete('/facial-security/:id', async (req, res) => {
    try {
        const pass = await FacialSecurity.findById(req.params.id);

        if (!pass) {
            return res.status(404).json({
                success: false,
                message: 'Facial security pass not found'
            });
        }

        // Update user to remove facial pass flag
        await User.findByIdAndUpdate(pass.userId, { hasFacialPass: false });

        await pass.deleteOne();

        // Log action
        console.log(`[AUDIT] Admin ${req.user.email} deleted facial pass ${req.params.id}`);

        res.json({
            success: true,
            message: 'Facial security pass deleted'
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/admin/facial-security/flagged
// @desc    Get all flagged facial security passes
// @access  Private/Admin
router.get('/facial-security-flagged', async (req, res) => {
    try {
        const flaggedPasses = await FacialSecurity.find({
            $or: [
                { 'securityFlags.isHighRisk': true },
                { 'securityFlags.requiresManualReview': true },
                { verificationStatus: 'suspended' }
            ]
        })
        .populate('userId', 'firstName lastName email role')
        .sort({ updatedAt: -1 });

        res.json({
            success: true,
            data: flaggedPasses.map(pass => ({
                _id: pass._id,
                userId: pass.userId,
                verificationStatus: pass.verificationStatus,
                failedAttempts: pass.failedAttempts,
                securityFlags: pass.securityFlags,
                metadata: {
                    capturedAt: pass.metadata.capturedAt,
                    ipAddress: pass.metadata.ipAddress
                },
                updatedAt: pass.updatedAt
            }))
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// ========================
// TREASURE GAME ADMIN ROUTES
// ========================
const { UserCoins, DailyReward, WeeklyDraw, GameSettings, HiddenTreasure, SpinHistory } = require('../models/TreasureGame');

// @route   GET /api/admin/game/stats
// @desc    Get game statistics
// @access  Private/Admin
router.get('/game/stats', async (req, res) => {
    try {
        const totalPlayers = await UserCoins.countDocuments();
        const activePlayers = await UserCoins.countDocuments({
            lastVisit: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }
        });
        const totalCoinsInCirculation = await UserCoins.aggregate([
            { $group: { _id: null, total: { $sum: '$totalCoins' } } }
        ]);
        const totalCoinsEverEarned = await UserCoins.aggregate([
            { $group: { _id: null, total: { $sum: '$lifetimeCoins' } } }
        ]);
        
        // Get current week's draw
        const now = new Date();
        const startOfYear = new Date(now.getFullYear(), 0, 1);
        const days = Math.floor((now - startOfYear) / (24 * 60 * 60 * 1000));
        const weekNumber = Math.ceil((days + startOfYear.getDay() + 1) / 7);
        
        const currentDraw = await WeeklyDraw.findOne({
            weekNumber,
            year: now.getFullYear()
        });
        
        const totalDrawWinners = await WeeklyDraw.aggregate([
            { $match: { status: 'completed' } },
            { $group: { _id: null, count: { $sum: 1 } } }
        ]);
        
        res.json({
            success: true,
            data: {
                totalPlayers,
                activePlayers,
                totalCoinsInCirculation: totalCoinsInCirculation[0]?.total || 0,
                totalCoinsEverEarned: totalCoinsEverEarned[0]?.total || 0,
                currentDrawParticipants: currentDraw?.participants.length || 0,
                currentDrawPrize: currentDraw?.prizeAmount || 0,
                totalDrawsCompleted: totalDrawWinners[0]?.count || 0
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/admin/game/players
// @desc    Get all game players
// @access  Private/Admin
router.get('/game/players', async (req, res) => {
    try {
        const players = await UserCoins.find()
            .sort({ totalCoins: -1 })
            .limit(100);
        
        res.json({ success: true, data: players });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   PUT /api/admin/game/settings
// @desc    Update game settings
// @access  Private/Admin
router.put('/game/settings', async (req, res) => {
    try {
        const { settings } = req.body;
        
        for (const [key, value] of Object.entries(settings)) {
            await GameSettings.findOneAndUpdate(
                { settingKey: key },
                { value, updatedBy: req.user._id, updatedAt: new Date() },
                { upsert: true, new: true }
            );
        }
        
        res.json({ success: true, message: 'Settings updated successfully' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/admin/game/settings
// @desc    Get all game settings
// @access  Private/Admin
router.get('/game/settings', async (req, res) => {
    try {
        const settings = await GameSettings.find({});
        const settingsObj = {};
        settings.forEach(s => {
            settingsObj[s.settingKey] = s.value;
        });
        
        res.json({ success: true, data: settingsObj });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   POST /api/admin/game/create-treasure
// @desc    Create a hidden treasure
// @access  Private/Admin
router.post('/game/create-treasure', async (req, res) => {
    try {
        const { location, coinValue, maxFinds, expiresAt, position } = req.body;
        
        const treasure = await HiddenTreasure.create({
            treasureId: 'treasure_' + Date.now().toString(36),
            location,
            coinValue: coinValue || 25,
            maxFinds: maxFinds || 10,
            expiresAt: expiresAt || new Date(Date.now() + 24 * 60 * 60 * 1000),
            position,
            createdBy: req.user._id
        });
        
        res.json({ success: true, data: treasure });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/admin/game/treasures
// @desc    Get all treasures
// @access  Private/Admin
router.get('/game/treasures', async (req, res) => {
    try {
        const treasures = await HiddenTreasure.find().sort({ createdAt: -1 });
        res.json({ success: true, data: treasures });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   DELETE /api/admin/game/treasures/:id
// @desc    Delete a treasure
// @access  Private/Admin
router.delete('/game/treasures/:id', async (req, res) => {
    try {
        await HiddenTreasure.findByIdAndDelete(req.params.id);
        res.json({ success: true, message: 'Treasure deleted' });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   GET /api/admin/game/draws
// @desc    Get all weekly draws
// @access  Private/Admin
router.get('/game/draws', async (req, res) => {
    try {
        const draws = await WeeklyDraw.find().sort({ weekNumber: -1 });
        res.json({ success: true, data: draws });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   PUT /api/admin/game/draws/:id/prize
// @desc    Update draw prize amount
// @access  Private/Admin
router.put('/game/draws/:id/prize', async (req, res) => {
    try {
        const { prizeAmount, prizeCurrency } = req.body;
        
        const draw = await WeeklyDraw.findByIdAndUpdate(
            req.params.id,
            { 
                prizeAmount, 
                prizeCurrency: prizeCurrency || 'EUR',
                lastUpdatedBy: req.user._id 
            },
            { new: true }
        );
        
        if (!draw) {
            return res.status(404).json({ success: false, message: 'Draw not found' });
        }
        
        res.json({ success: true, data: draw });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   POST /api/admin/game/draws/:id/select-winner
// @desc    Select winner for a draw
// @access  Private/Admin
router.post('/game/draws/:id/select-winner', async (req, res) => {
    try {
        const draw = await WeeklyDraw.findById(req.params.id);
        
        if (!draw) {
            return res.status(404).json({ success: false, message: 'Draw not found' });
        }
        
        if (draw.status !== 'active') {
            return res.status(400).json({ success: false, message: 'Draw is not active' });
        }
        
        if (draw.participants.length === 0) {
            return res.status(400).json({ success: false, message: 'No participants in this draw' });
        }
        
        // Weighted random selection based on entries
        const totalEntries = draw.totalEntriesPool;
        let randomEntry = Math.floor(Math.random() * totalEntries);
        let winner = null;
        
        for (const participant of draw.participants) {
            randomEntry -= participant.entries;
            if (randomEntry < 0) {
                winner = participant;
                break;
            }
        }
        
        if (!winner) {
            winner = draw.participants[0];
        }
        
        // Update draw with winner
        draw.winner = {
            visitorId: winner.visitorId,
            nickname: winner.nickname,
            email: winner.email,
            prizeAmount: draw.prizeAmount,
            prizeCurrency: draw.prizeCurrency,
            wonAt: new Date()
        };
        draw.status = 'completed';
        await draw.save();
        
        // Record win for the user
        await UserCoins.findOneAndUpdate(
            { visitorId: winner.visitorId },
            {
                $push: {
                    wins: {
                        drawId: draw._id,
                        prizeAmount: draw.prizeAmount,
                        wonAt: new Date()
                    }
                }
            }
        );
        
        // Record spin history
        await SpinHistory.create({
            visitorId: winner.visitorId,
            weeklyDrawId: draw._id,
            prizeWon: draw.prizeAmount,
            prizeCurrency: draw.prizeCurrency
        });
        
        res.json({
            success: true,
            message: `Winner selected: ${winner.nickname}`,
            data: {
                winner: draw.winner,
                totalParticipants: draw.participants.length,
                totalEntries: totalEntries
            }
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   PUT /api/admin/game/players/:visitorId/block
// @desc    Block/unblock a player
// @access  Private/Admin
router.put('/game/players/:visitorId/block', async (req, res) => {
    try {
        const { isBlocked } = req.body;
        
        const player = await UserCoins.findOneAndUpdate(
            { visitorId: req.params.visitorId },
            { isBlocked },
            { new: true }
        );
        
        if (!player) {
            return res.status(404).json({ success: false, message: 'Player not found' });
        }
        
        res.json({ success: true, data: player });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

// @route   POST /api/admin/game/create-draw
// @desc    Create a new weekly draw
// @access  Private/Admin
router.post('/game/create-draw', async (req, res) => {
    try {
        const { prizeAmount, minCoinsToEnter, prizeCurrency } = req.body;
        
        const now = new Date();
        const startOfYear = new Date(now.getFullYear(), 0, 1);
        const days = Math.floor((now - startOfYear) / (24 * 60 * 60 * 1000));
        const weekNumber = Math.ceil((days + startOfYear.getDay() + 1) / 7);
        
        // Get week start/end
        const dayOfWeek = now.getDay();
        const weekStart = new Date(now);
        weekStart.setDate(now.getDate() - dayOfWeek);
        weekStart.setHours(0, 0, 0, 0);
        
        const weekEnd = new Date(weekStart);
        weekEnd.setDate(weekStart.getDate() + 6);
        weekEnd.setHours(23, 59, 59, 999);
        
        const drawDate = new Date(weekEnd);
        drawDate.setDate(drawDate.getDate() + 1);
        drawDate.setHours(20, 0, 0, 0);
        
        // Check if draw already exists
        let draw = await WeeklyDraw.findOne({ weekNumber, year: now.getFullYear() });
        
        if (draw) {
            // Update existing draw
            draw.prizeAmount = prizeAmount || draw.prizeAmount;
            draw.minCoinsToEnter = minCoinsToEnter || draw.minCoinsToEnter;
            draw.prizeCurrency = prizeCurrency || draw.prizeCurrency;
            await draw.save();
        } else {
            // Create new draw
            draw = await WeeklyDraw.create({
                weekNumber,
                year: now.getFullYear(),
                weekStartDate: weekStart,
                weekEndDate: weekEnd,
                drawDate,
                prizeAmount: prizeAmount || 50,
                prizeCurrency: prizeCurrency || 'EUR',
                minCoinsToEnter: minCoinsToEnter || 100,
                status: 'active'
            });
        }
        
        res.json({ success: true, data: draw });
    } catch (error) {
        console.error(error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
});

module.exports = router;
