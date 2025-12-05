const mongoose = require('mongoose');
const dotenv = require('dotenv');
const User = require('./models/User');
const Category = require('./models/Category');

dotenv.config();

const seedDatabase = async () => {
    try {
        // Connect to MongoDB
        await mongoose.connect(process.env.MONGODB_URI);
        console.log('✅ Connected to MongoDB');

        // Create Admin User
        const adminExists = await User.findOne({ email: process.env.ADMIN_EMAIL || 'admin@globsconnect.com' });
        
        if (!adminExists) {
            const admin = await User.create({
                firstName: 'Admin',
                lastName: 'GlobsConnect',
                email: process.env.ADMIN_EMAIL || 'admin@globsconnect.com',
                password: process.env.ADMIN_PASSWORD || 'Admin@123456',
                role: 'admin',
                isVerified: true,
                isActive: true
            });
            console.log('✅ Admin user created');
            console.log(`   Email: ${admin.email}`);
            console.log(`   Password: ${process.env.ADMIN_PASSWORD || 'Admin@123456'}`);
        } else {
            console.log('ℹ️  Admin user already exists');
        }

        // Create Categories
        const categories = [
            {
                name: 'Fashion & Style',
                slug: 'fashion',
                description: 'Trendy clothing, accessories, and fashion items from top designers.',
                icon: 'fa-tshirt',
                color: '#ec4899',
                subcategories: [
                    { name: "Women's Clothing", slug: 'womens-clothing' },
                    { name: "Men's Clothing", slug: 'mens-clothing' },
                    { name: 'Kids & Baby', slug: 'kids-baby' },
                    { name: 'Shoes', slug: 'shoes' },
                    { name: 'Accessories', slug: 'accessories' },
                    { name: 'Bags & Purses', slug: 'bags-purses' }
                ]
            },
            {
                name: 'Beauty & Wellness',
                slug: 'beauty',
                description: 'Premium skincare, cosmetics, and wellness products.',
                icon: 'fa-spa',
                color: '#8b5cf6',
                subcategories: [
                    { name: 'Skincare', slug: 'skincare' },
                    { name: 'Makeup', slug: 'makeup' },
                    { name: 'Hair Care', slug: 'hair-care' },
                    { name: 'Fragrances', slug: 'fragrances' },
                    { name: 'Wellness', slug: 'wellness' }
                ]
            },
            {
                name: 'Handmade Crafts',
                slug: 'crafts',
                description: 'Unique artisan creations, handcrafted with love and creativity.',
                icon: 'fa-paint-brush',
                color: '#f59e0b',
                subcategories: [
                    { name: 'Home Decor', slug: 'home-decor' },
                    { name: 'Jewelry', slug: 'jewelry' },
                    { name: 'Art & Prints', slug: 'art-prints' },
                    { name: 'Textiles', slug: 'textiles' },
                    { name: 'Pottery', slug: 'pottery' }
                ]
            },
            {
                name: 'Tour Guides',
                slug: 'tours',
                description: 'Expert local guides for unforgettable travel experiences.',
                icon: 'fa-map-marked-alt',
                color: '#10b981',
                subcategories: [
                    { name: 'City Tours', slug: 'city-tours' },
                    { name: 'Adventure Tours', slug: 'adventure-tours' },
                    { name: 'Cultural Tours', slug: 'cultural-tours' },
                    { name: 'Food Tours', slug: 'food-tours' },
                    { name: 'Private Tours', slug: 'private-tours' }
                ]
            },
            {
                name: 'Education',
                slug: 'education',
                description: 'Quality tutoring, courses, and educational resources.',
                icon: 'fa-graduation-cap',
                color: '#3b82f6',
                subcategories: [
                    { name: 'Language Learning', slug: 'language-learning' },
                    { name: 'Academic Tutoring', slug: 'academic-tutoring' },
                    { name: 'Test Preparation', slug: 'test-prep' },
                    { name: 'Professional Courses', slug: 'professional-courses' }
                ]
            },
            {
                name: 'Skills Learning',
                slug: 'skills',
                description: 'Master new skills with expert-led workshops and courses.',
                icon: 'fa-tools',
                color: '#ef4444',
                subcategories: [
                    { name: 'Technology', slug: 'technology' },
                    { name: 'Business', slug: 'business' },
                    { name: 'Creative Arts', slug: 'creative-arts' },
                    { name: 'Lifestyle', slug: 'lifestyle' },
                    { name: 'Personal Development', slug: 'personal-development' }
                ]
            },
            {
                name: 'Creative Design',
                slug: 'creative',
                description: 'Professional design services for your brand and business.',
                icon: 'fa-lightbulb',
                color: '#f97316',
                subcategories: [
                    { name: 'Graphic Design', slug: 'graphic-design' },
                    { name: 'Web Design', slug: 'web-design' },
                    { name: 'Logo Design', slug: 'logo-design' },
                    { name: 'UI/UX Design', slug: 'ui-ux-design' },
                    { name: 'Video & Animation', slug: 'video-animation' }
                ]
            },
            {
                name: 'Weekly Creative',
                slug: 'weekly-creative',
                description: 'Featured in-house designs and creative inspirations.',
                icon: 'fa-star',
                color: '#14b8a6',
                subcategories: [
                    { name: 'Featured Designs', slug: 'featured-designs' },
                    { name: 'Trending Items', slug: 'trending-items' }
                ]
            }
        ];

        for (const cat of categories) {
            const exists = await Category.findOne({ slug: cat.slug });
            if (!exists) {
                await Category.create(cat);
                console.log(`✅ Category created: ${cat.name}`);
            }
        }

        console.log('\n🎉 Database seeded successfully!');
        console.log('\n📌 Admin Login Credentials:');
        console.log(`   Email: ${process.env.ADMIN_EMAIL || 'admin@globsconnect.com'}`);
        console.log(`   Password: ${process.env.ADMIN_PASSWORD || 'Admin@123456'}`);
        console.log('\n⚠️  Remember to change the admin password in production!');

        process.exit(0);
    } catch (error) {
        console.error('❌ Error seeding database:', error);
        process.exit(1);
    }
};

seedDatabase();
