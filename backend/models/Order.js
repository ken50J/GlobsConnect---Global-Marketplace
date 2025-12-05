const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
    orderNumber: {
        type: String,
        unique: true,
        required: true
    },
    customer: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    items: [{
        product: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Product',
            required: true
        },
        vendor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true
        },
        name: String,
        image: String,
        price: Number,
        quantity: {
            type: Number,
            required: true,
            min: 1
        },
        variant: String,
        subtotal: Number
    }],
    shippingAddress: {
        fullName: String,
        street: String,
        city: String,
        state: String,
        country: String,
        zipCode: String,
        phone: String
    },
    billingAddress: {
        fullName: String,
        street: String,
        city: String,
        state: String,
        country: String,
        zipCode: String,
        phone: String
    },
    paymentMethod: {
        type: String,
        enum: ['card', 'paypal', 'bank_transfer', 'cash_on_delivery'],
        required: true
    },
    paymentStatus: {
        type: String,
        enum: ['pending', 'paid', 'failed', 'refunded'],
        default: 'pending'
    },
    paymentDetails: {
        transactionId: String,
        paymentDate: Date,
        paymentGateway: String
    },
    subtotal: {
        type: Number,
        required: true
    },
    shippingCost: {
        type: Number,
        default: 0
    },
    tax: {
        type: Number,
        default: 0
    },
    discount: {
        type: Number,
        default: 0
    },
    total: {
        type: Number,
        required: true
    },
    couponCode: String,
    status: {
        type: String,
        enum: ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'],
        default: 'pending'
    },
    statusHistory: [{
        status: String,
        date: { type: Date, default: Date.now },
        note: String,
        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
        }
    }],
    trackingNumber: String,
    shippingCarrier: String,
    estimatedDelivery: Date,
    deliveredAt: Date,
    notes: String,
    vendorPayouts: [{
        vendor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
        },
        amount: Number,
        commission: Number,
        status: {
            type: String,
            enum: ['pending', 'paid'],
            default: 'pending'
        },
        paidAt: Date
    }]
}, {
    timestamps: true
});

// Generate order number before saving
orderSchema.pre('save', async function(next) {
    if (!this.orderNumber) {
        const count = await this.constructor.countDocuments();
        this.orderNumber = 'GC-' + Date.now().toString().slice(-6) + '-' + (count + 1).toString().padStart(4, '0');
    }
    next();
});

module.exports = mongoose.model('Order', orderSchema);
