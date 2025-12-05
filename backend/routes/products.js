const express = require('express');
const router = express.Router();
const Product = require('../models/Product');
const { protect, vendor, approvedVendor, admin } = require('../middleware/auth');

// @route   GET /api/products
// @desc    Get all products (with filters)
// @access  Public
router.get('/', async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 12;
        const skip = (page - 1) * limit;

        // Build filter
        const filter = { isActive: true, isApproved: true };

        if (req.query.category) filter.category = req.query.category;
        if (req.query.subcategory) filter.subcategory = req.query.subcategory;
        if (req.query.vendor) filter.vendor = req.query.vendor;
        if (req.query.featured) filter.isFeatured = req.query.featured === 'true';
        
        if (req.query.minPrice || req.query.maxPrice) {
            filter.price = {};
            if (req.query.minPrice) filter.price.$gte = parseFloat(req.query.minPrice);
            if (req.query.maxPrice) filter.price.$lte = parseFloat(req.query.maxPrice);
        }

        if (req.query.search) {
            filter.$text = { $search: req.query.search };
        }

        // Build sort
        let sort = { createdAt: -1 };
        if (req.query.sort === 'price_asc') sort = { price: 1 };
        if (req.query.sort === 'price_desc') sort = { price: -1 };
        if (req.query.sort === 'rating') sort = { 'rating.average': -1 };
        if (req.query.sort === 'newest') sort = { createdAt: -1 };
        if (req.query.sort === 'popular') sort = { sold: -1 };

        const products = await Product.find(filter)
            .populate('vendor', 'firstName lastName vendorInfo.businessName vendorInfo.rating')
            .skip(skip)
            .limit(limit)
            .sort(sort);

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

// @route   GET /api/products/:id
// @desc    Get single product
// @access  Public
router.get('/:id', async (req, res) => {
    try {
        const product = await Product.findById(req.params.id)
            .populate('vendor', 'firstName lastName vendorInfo email')
            .populate('reviews.user', 'firstName lastName avatar');

        if (!product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        // Increment views
        product.views += 1;
        await product.save();

        res.json({
            success: true,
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

// @route   POST /api/products
// @desc    Create a product (Vendor only)
// @access  Private/Vendor
router.post('/', protect, approvedVendor, async (req, res) => {
    try {
        const productData = {
            ...req.body,
            vendor: req.user._id,
            isApproved: req.user.role === 'admin' // Auto-approve admin products
        };

        const product = await Product.create(productData);

        res.status(201).json({
            success: true,
            message: req.user.role === 'admin' 
                ? 'Product created successfully' 
                : 'Product created and pending approval',
            data: product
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

// @route   PUT /api/products/:id
// @desc    Update a product
// @access  Private/Vendor (owner) or Admin
router.put('/:id', protect, vendor, async (req, res) => {
    try {
        let product = await Product.findById(req.params.id);

        if (!product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        // Check ownership (unless admin)
        if (req.user.role !== 'admin' && product.vendor.toString() !== req.user._id.toString()) {
            return res.status(403).json({
                success: false,
                message: 'Not authorized to update this product'
            });
        }

        product = await Product.findByIdAndUpdate(
            req.params.id,
            req.body,
            { new: true, runValidators: true }
        );

        res.json({
            success: true,
            message: 'Product updated successfully',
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

// @route   DELETE /api/products/:id
// @desc    Delete a product
// @access  Private/Vendor (owner) or Admin
router.delete('/:id', protect, vendor, async (req, res) => {
    try {
        const product = await Product.findById(req.params.id);

        if (!product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        // Check ownership (unless admin)
        if (req.user.role !== 'admin' && product.vendor.toString() !== req.user._id.toString()) {
            return res.status(403).json({
                success: false,
                message: 'Not authorized to delete this product'
            });
        }

        await product.deleteOne();

        res.json({
            success: true,
            message: 'Product deleted successfully'
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: 'Server error'
        });
    }
});

// @route   POST /api/products/:id/review
// @desc    Add a review
// @access  Private
router.post('/:id/review', protect, async (req, res) => {
    try {
        const { rating, comment } = req.body;

        const product = await Product.findById(req.params.id);

        if (!product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        // Check if user already reviewed
        const alreadyReviewed = product.reviews.find(
            r => r.user.toString() === req.user._id.toString()
        );

        if (alreadyReviewed) {
            return res.status(400).json({
                success: false,
                message: 'You have already reviewed this product'
            });
        }

        // Add review
        product.reviews.push({
            user: req.user._id,
            rating,
            comment
        });

        // Update rating
        product.rating.count = product.reviews.length;
        product.rating.average = product.reviews.reduce((acc, r) => acc + r.rating, 0) / product.reviews.length;

        await product.save();

        res.status(201).json({
            success: true,
            message: 'Review added successfully',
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

// @route   GET /api/products/vendor/my-products
// @desc    Get vendor's own products
// @access  Private/Vendor
router.get('/vendor/my-products', protect, vendor, async (req, res) => {
    try {
        const products = await Product.find({ vendor: req.user._id })
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            data: products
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
