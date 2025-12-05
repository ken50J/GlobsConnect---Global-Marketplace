# ConnectWorld Marketplace - Editing Guide

## 📁 File Structure Overview

```
connectworld-marketplace/
├── index.html              # Homepage
├── css/
│   └── styles.css          # Custom styles and animations
├── js/
│   └── main.js             # JavaScript functionality
├── images/                 # Your local images folder
└── pages/
    ├── fashion.html        # Fashion category page
    ├── beauty.html         # Beauty category (create similar to fashion)
    ├── crafts.html         # Crafts category
    ├── tours.html          # Tours category
    ├── education.html      # Education category
    ├── skills.html         # Skills category
    ├── creative.html       # Creative design category
    ├── login.html          # Login page
    ├── register.html       # Registration page
    ├── pricing.html        # Pricing plans
    └── vendor-dashboard.html  # Vendor management
```

---

## 🖼️ How to Change Images

### Method 1: Using Online Images (Unsplash)
Current images use Unsplash URLs. To change them:

```html
<!-- Current format -->
<img src="https://images.unsplash.com/photo-XXXXXXX?w=400&h=300&fit=crop" alt="Description">

<!-- Change the photo ID (the number after 'photo-') -->
<!-- Visit unsplash.com, find an image, and copy its ID -->
```

### Method 2: Using Your Own Images
1. Save your images in the `images/` folder
2. Update the src attribute:

```html
<!-- Online image -->
<img src="https://images.unsplash.com/photo-1445205170230-053b83016050?w=400&h=300&fit=crop">

<!-- Change to local image -->
<img src="images/your-image-name.jpg">
```

### Image Locations in Files:

| Section | File | Line to Edit |
|---------|------|--------------|
| Hero Slider | `index.html` | Lines 134-200 |
| Category Cards | `index.html` | Lines 250-380 |
| Featured Products | `index.html` | Lines 400-510 |
| Fashion Products | `pages/fashion.html` | Lines 200-370 |

---

## ✏️ Common Edits

### 1. Change Website Name/Brand
Find and replace "ConnectWorld" in all files:

```html
<!-- In navigation -->
<span class="text-2xl font-bold...">ConnectWorld</span>

<!-- Change to your brand name -->
<span class="text-2xl font-bold...">YourBrandName</span>
```

### 2. Change Contact Information
In `index.html`, find the top bar (around line 30):

```html
<span><i class="fas fa-phone mr-2"></i>+1 234 567 890</span>
<span><i class="fas fa-envelope mr-2"></i>hello@connectworld.com</span>
```

### 3. Change Colors
Colors are defined in the Tailwind config in each HTML file:

```javascript
tailwind.config = {
    theme: {
        extend: {
            colors: {
                primary: '#6366f1',    // Main purple color
                secondary: '#8b5cf6',  // Secondary purple
                accent: '#f59e0b',     // Orange/yellow accent
                dark: '#1e1b4b',       // Dark text color
            }
        }
    }
}
```

### 4. Edit Social Media Links
In `index.html` (around line 36):

```html
<a href="#" class="hover:text-accent"><i class="fab fa-facebook"></i></a>
<a href="#" class="hover:text-accent"><i class="fab fa-instagram"></i></a>
<!-- Change # to your social media URL -->
<a href="https://facebook.com/yourpage" class="hover:text-accent">...
```

### 5. Change Product Information
Each product card follows this structure:

```html
<div class="bg-white rounded-2xl shadow-lg overflow-hidden group hover:shadow-xl transition">
    <div class="relative h-64 overflow-hidden">
        <!-- PRODUCT IMAGE -->
        <img src="YOUR_IMAGE_URL" alt="Product Name" class="w-full h-full object-cover">
        <!-- BADGE (optional) -->
        <span class="absolute top-4 left-4 bg-red-500 text-white px-3 py-1 rounded-full text-xs font-semibold">-30%</span>
    </div>
    <div class="p-6">
        <!-- CATEGORY -->
        <span class="text-xs text-gray-500 uppercase">Women's Clothing</span>
        <!-- PRODUCT NAME -->
        <h3 class="font-semibold text-dark mb-2">Summer Floral Maxi Dress</h3>
        <!-- VENDOR NAME -->
        <p class="text-sm text-gray-500 mb-3">By StyleBoutique</p>
        <!-- PRICE -->
        <span class="text-xl font-bold text-primary">$69.99</span>
        <!-- OLD PRICE (strikethrough) -->
        <span class="text-sm text-gray-400 line-through ml-2">$99.99</span>
    </div>
</div>
```

### 6. Edit Pricing Plans
In `pages/pricing.html`, find the pricing cards:

```html
<!-- Price -->
<div class="text-4xl font-bold text-dark mb-2">$29<span class="text-lg font-normal text-gray-500">/month</span></div>

<!-- Commission rate -->
<p class="text-gray-500 text-sm">7% commission on sales</p>

<!-- Features list -->
<ul class="space-y-4 mb-8">
    <li class="flex items-center">
        <i class="fas fa-check text-green-500 mr-3"></i>
        <span>Feature description here</span>
    </li>
</ul>
```

---

## 📝 Adding New Products

Copy this template and paste it in the products grid:

```html
<div class="bg-white rounded-2xl shadow-lg overflow-hidden group hover:shadow-xl transition">
    <div class="relative h-64 overflow-hidden">
        <img src="https://images.unsplash.com/photo-XXXXXXXX?w=400&h=400&fit=crop" 
             alt="Product Name" 
             class="w-full h-full object-cover group-hover:scale-110 transition duration-500">
        <!-- Optional: Add a badge -->
        <span class="absolute top-4 left-4 bg-green-500 text-white px-3 py-1 rounded-full text-xs font-semibold">NEW</span>
        <button class="absolute top-4 right-4 w-10 h-10 bg-white rounded-full flex items-center justify-center shadow-lg hover:bg-primary hover:text-white transition">
            <i class="far fa-heart"></i>
        </button>
    </div>
    <div class="p-6">
        <div class="flex items-center justify-between mb-2">
            <span class="text-xs text-gray-500 uppercase">CATEGORY</span>
            <div class="flex items-center">
                <i class="fas fa-star text-yellow-400 text-xs"></i>
                <span class="text-sm text-gray-600 ml-1">4.8</span>
            </div>
        </div>
        <h3 class="font-semibold text-dark mb-2">Product Name</h3>
        <p class="text-sm text-gray-500 mb-3">By Vendor Name</p>
        <div class="flex items-center justify-between">
            <span class="text-xl font-bold text-primary">$XX.XX</span>
            <button class="bg-primary text-white px-4 py-2 rounded-full text-sm font-medium hover:bg-secondary transition">
                Add to Cart
            </button>
        </div>
    </div>
</div>
```

---

## 🎨 Adding New Category Pages

1. Copy `pages/fashion.html`
2. Rename to your category (e.g., `beauty.html`)
3. Change:
   - Page title: `<title>Beauty & Wellness - ConnectWorld</title>`
   - Hero section colors: Change `from-pink-500 to-rose-500` to your color
   - Hero image URL
   - Category name and description
   - Products (images, names, prices)

---

## 🔧 Advanced Edits

### Change Fonts
In the `<head>` section:

```html
<!-- Current font -->
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">

<!-- Change to another Google Font -->
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">
```

Then update in Tailwind config:
```javascript
fontFamily: {
    poppins: ['Inter', 'sans-serif'],  // Change 'Poppins' to your font
}
```

### Add New Slider Slides
In `index.html`, find the slider section and copy a slide block:

```html
<!-- Slide 5 (New) -->
<div class="slide absolute inset-0 transition-opacity duration-1000 opacity-0" data-slide="4">
    <img src="YOUR_BACKGROUND_IMAGE" alt="Slide Title" class="absolute inset-0 w-full h-full object-cover">
    <div class="absolute inset-0 bg-gradient-to-r from-YOUR-COLOR/90 to-YOUR-COLOR/80"></div>
    <!-- Content here -->
</div>
```

Don't forget to add a new dot:
```html
<button class="slider-dot w-3 h-3 rounded-full bg-white/50 hover:bg-white transition" data-slide="4"></button>
```

---

## 📱 Mobile Responsiveness

The website uses Tailwind CSS responsive classes:
- `sm:` - Small screens (640px+)
- `md:` - Medium screens (768px+)
- `lg:` - Large screens (1024px+)
- `xl:` - Extra large screens (1280px+)

Example:
```html
<!-- 1 column on mobile, 2 on small, 3 on large screens -->
<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
```

---

## 💡 Tips

1. **Always backup before editing** - Copy the file before making changes
2. **Use a code editor** - VS Code, Sublime Text, or similar
3. **Test on multiple browsers** - Chrome, Firefox, Safari
4. **Check mobile view** - Press F12 in Chrome, click the mobile icon
5. **Validate HTML** - Use https://validator.w3.org/

---

## 🆘 Need Help?

If you break something:
1. Undo your last change (Ctrl+Z / Cmd+Z)
2. Check for missing closing tags (`</div>`, `</section>`)
3. Make sure quotes are properly closed (`"..."`)
4. Check the browser console (F12 → Console) for errors

---

## 📸 Recommended Image Sizes

| Location | Recommended Size |
|----------|------------------|
| Hero Slider | 1920 x 800 px |
| Category Cards | 400 x 300 px |
| Product Images | 400 x 400 px |
| Vendor Logos | 200 x 200 px |
| Testimonial Photos | 80 x 80 px |

---

Happy editing! 🎉
