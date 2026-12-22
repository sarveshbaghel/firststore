import bcrypt from 'bcryptjs';
import { ORDER_STATUSES } from '@firststore/shared';
import { connectDB, disconnectDB } from '../config/db';
import { AdminUser } from '../models/AdminUser';
import { Franchise } from '../models/Franchise';
import { Store } from '../models/Store';
import { Category, Product } from '../models/Catalogue';
import { InventoryItem } from '../models/InventoryItem';
import { Rider } from '../models/Rider';
import { Customer } from '../models/Customer';
import { Order } from '../models/Order';
import { Coupon, Banner } from '../models/Promotion';
import { Refund } from '../models/Refund';
import { SupportTicket } from '../models/SupportTicket';
import { Settlement } from '../models/Settlement';
import { CitySetting, AppConfig } from '../models/PlatformSettings';
import { StaffUser } from '../models/StaffUser';
import { CodLedgerEntry, RiderEarning } from '../models/RiderOps';

function makeProductSvg(label: string, bgHex: string): string {
  const safe = label.replace(/&/g, '&amp;').replace(/</g, '&lt;').slice(0, 18);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400"><rect width="400" height="400" rx="32" fill="${bgHex}"/><circle cx="200" cy="165" r="78" fill="#FAF7F4" fill-opacity="0.88"/><text x="200" y="176" text-anchor="middle" font-family="sans-serif" font-size="34" font-weight="700" fill="#3E362E">${safe.slice(0, 2).toUpperCase()}</text><text x="200" y="315" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="600" fill="#FAF7F4">${safe}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const CATEGORIES_SPEC = [
  { name: 'Dairy, Bread & Eggs', nameHi: 'डेयरी, ब्रेड और अंडे', slug: 'dairy-bread-eggs', color: '#865D36', items: ['Toned Milk', 'Full Cream Milk', 'Curd', 'Paneer', 'Brown Bread', 'White Bread', 'Butter', 'Cheese Slices', 'Farm Eggs', 'Buttermilk', 'Ghee', 'Lassi', 'Cream', 'Khoya', 'Flavoured Milk', 'Mozzarella', 'Pav Buns', 'Kulcha', 'Croissant', 'Yogurt', 'Condensed Milk', 'Almond Milk', 'Soy Milk', 'Oat Milk', 'Sandwich Bread', 'Multigrain Bread'] },
  { name: 'Fresh Vegetables & Fruits', nameHi: 'ताज़ी सब्ज़ियाँ और फल', slug: 'fruits-vegetables', color: '#5A7247', items: ['Onion', 'Tomato', 'Potato', 'Coriander', 'Green Chilli', 'Ginger', 'Garlic', 'Spinach', 'Cauliflower', 'Cabbage', 'Carrot', 'Cucumber', 'Capsicum', 'Lady Finger', 'Brinjal', 'Banana', 'Apple', 'Orange', 'Pomegranate', 'Papaya', 'Lemon', 'Mango', 'Grapes', 'Watermelon', 'Sweet Corn', 'Peas'] },
  { name: 'Atta, Rice & Dal', nameHi: 'आटा, चावल और दाल', slug: 'atta-rice-dal', color: '#93785B', items: ['Whole Wheat Atta', 'Multigrain Atta', 'Basmati Rice', 'Sona Masoori Rice', 'Toor Dal', 'Moong Dal', 'Masoor Dal', 'Chana Dal', 'Urad Dal', 'Poha', 'Suji', 'Besan', 'Maida', 'Dalia', 'Rajma', 'Kabuli Chana', 'Kala Chana', 'Sabudana', 'Makhana', 'Quinoa', 'Millet Flour', 'Idli Rava', 'Soya Chunks', 'Peanuts', 'Brown Rice', 'Jowar Atta'] },
  { name: 'Oil, Ghee & Masala', nameHi: 'तेल, घी और मसाले', slug: 'oil-ghee-masala', color: '#865D36', items: ['Mustard Oil', 'Sunflower Oil', 'Groundnut Oil', 'Olive Oil', 'Cow Ghee', 'Turmeric Powder', 'Red Chilli Powder', 'Coriander Powder', 'Cumin Seeds', 'Garam Masala', 'Black Pepper', 'Mustard Seeds', 'Salt', 'Rock Salt', 'Sugar', 'Jaggery', 'Hing', 'Cardamom', 'Cloves', 'Cinnamon', 'Bay Leaf', 'Chaat Masala', 'Pav Bhaji Masala', 'Sambar Powder', 'Biryani Masala', 'Kasuri Methi'] },
  { name: 'Snacks & Munchies', nameHi: 'नमकीन और स्नैक्स', slug: 'snacks-munchies', color: '#AC8968', items: ['Classic Salted Chips', 'Masala Chips', 'Aloo Bhujia', 'Moong Dal Namkeen', 'Khatta Meetha', 'Popcorn', 'Nachos', 'Roasted Peanuts', 'Fox Nuts', 'Banana Chips', 'Chakli', 'Khakhra', 'Soya Sticks', 'Bhel Puri Mix', 'Sev', 'Pretzels', 'Puffcorn', 'Cheese Balls', 'Trail Mix', 'Muesli', 'Cornflakes', 'Oats', 'Granola Bar', 'Protein Bar', 'Digestive Biscuits', 'Marie Biscuits'] },
  { name: 'Beverages & Tea/Coffee', nameHi: 'चाय, कॉफ़ी और पेय', slug: 'beverages-tea-coffee', color: '#3E362E', items: ['Assam Tea', 'Green Tea', 'Masala Chai', 'Instant Coffee', 'Filter Coffee', 'Cold Coffee', 'Mango Juice', 'Apple Juice', 'Orange Juice', 'Coconut Water', 'Lemonade', 'Sparkling Water', 'Cola', 'Ginger Ale', 'Tonic Water', 'Energy Drink', 'Badam Drink', 'Rose Sharbat', 'Khus Syrup', 'Electrolyte Drink', 'Iced Tea', 'Hot Chocolate', 'Bournvita', 'Horlicks', 'Buttermilk Tetrapack', 'Sugarcane Juice'] },
  { name: 'Bakery & Biscuits', nameHi: 'बेकरी और बिस्कुट', slug: 'bakery-biscuits', color: '#865D36', items: ['Butter Cookies', 'Choco Chip Cookies', 'Cream Biscuits', 'Rusk Toast', 'Khari Puff', 'Plum Cake', 'Fruit Cake', 'Muffins', 'Brownie', 'Doughnut', 'Garlic Bread', 'Pizza Base', 'Burger Buns', 'Tortilla Wraps', 'Waffles', 'Pancake Mix', 'Gulab Jamun Mix', 'Soan Papdi', 'Besan Ladoo', 'Kaju Katli', 'Rasgulla Tin', 'Chikki', 'Mawa Cake', 'Nankhatai', 'Jeera Biscuits', 'Oat Cookies'] },
  { name: 'Instant & Frozen Food', nameHi: 'इंस्टेंट और फ्रोज़न फूड', slug: 'instant-frozen', color: '#93785B', items: ['Masala Noodles', 'Atta Noodles', 'Cup Noodles', 'Penne Pasta', 'Macaroni', 'Tomato Ketchup', 'Green Chilli Sauce', 'Soy Sauce', 'Mayonnaise', 'Peanut Butter', 'Mixed Fruit Jam', 'Honey', 'Veg Momos', 'French Fries', 'Aloo Tikki', 'Green Peas Frozen', 'Sweet Corn Frozen', 'Paneer Tikka', 'Samosa Frozen', 'Spring Rolls', 'Instant Poha', 'Instant Upma', 'Idli Batter', 'Dosa Batter', 'Soup Pack', 'Hakka Noodles'] },
  { name: 'Personal Care', nameHi: 'पर्सनल केयर', slug: 'personal-care', color: '#AC8968', items: ['Herbal Shampoo', 'Anti-Dandruff Shampoo', 'Conditioner', 'Body Wash', 'Bath Soap', 'Face Wash', 'Moisturizer', 'Sunscreen', 'Lip Balm', 'Toothpaste', 'Toothbrush', 'Mouthwash', 'Hair Oil', 'Deodorant', 'Shaving Foam', 'Razor Pack', 'Hand Sanitizer', 'Hand Wash', 'Wet Wipes', 'Cotton Buds', 'Talcum Powder', 'Face Serum', 'Sheet Mask', 'Body Lotion', 'Foot Cream', 'Comb'] },
  { name: 'Home & Cleaning', nameHi: 'घर और सफाई', slug: 'home-cleaning', color: '#3E362E', items: ['Liquid Detergent', 'Detergent Powder', 'Fabric Softener', 'Dishwash Gel', 'Dishwash Bar', 'Scrub Pad', 'Floor Cleaner', 'Toilet Cleaner', 'Glass Cleaner', 'Kitchen Cleaner', 'Disinfectant Spray', 'Garbage Bags', 'Aluminium Foil', 'Cling Wrap', 'Paper Napkins', 'Kitchen Towels', 'Broom', 'Mop Refill', 'Air Freshener', 'Camphor', 'Mosquito Liquid', 'Mosquito Coils', 'Shoe Polish', 'Drain Cleaner', 'Bleach', 'Steel Scrubber'] },
  { name: 'Baby Care', nameHi: 'बेबी केयर', slug: 'baby-care', color: '#865D36', items: ['Baby Diapers S', 'Baby Diapers M', 'Baby Diapers L', 'Baby Diapers XL', 'Baby Wipes', 'Baby Lotion', 'Baby Wash', 'Baby Shampoo', 'Baby Powder', 'Baby Massage Oil', 'Diaper Rash Cream', 'Infant Formula', 'Cerelac Wheat', 'Baby Toothbrush', 'Feeding Bottle', 'Sippy Cup', 'Bib Set', 'Baby Soap', 'Cotton Balls', 'Baby Nail Clipper', 'Teether', 'Baby Blanket', 'Detergent Liquid Baby', 'Bottle Cleaner', 'Gripe Water', 'Baby Comb'] },
  { name: 'Pet Care & Misc', nameHi: 'पेट केयर और अन्य', slug: 'pet-care-misc', color: '#93785B', items: ['Adult Dog Food', 'Puppy Food', 'Cat Food', 'Dog Biscuits', 'Pet Shampoo', 'Cat Litter', 'Dog Collar', 'Pet Bowl', 'AA Batteries', 'AAA Batteries', 'LED Bulb 9W', 'Extension Cord', 'Matchbox', 'Candles', 'Agarbatti', 'Dhoop Cones', 'Notebook', 'Ball Pens', 'Tape Roll', 'Glue Stick', 'Scissors', 'Umbrella', 'Water Bottle', 'Lunch Box', 'Cotton Towel', 'Safety Pins'] },
];

const BRANDS = ['FirstFresh', 'Amul', 'Aashirvaad', 'Tata Sampann', 'Fortune', 'Haldiram', 'Britannia', 'Nestle', 'Dabur', 'Himalaya', 'Surf Excel', 'Pampers'];

async function seed() {
  await connectDB();
  console.log('Seeding FirstStore MongoDB database (full Phase 1 dataset)...');

  const defaultPassHash = await bcrypt.hash('FirstStore@2026', 12);

  // 1. All 6 Admin Roles (PRD 11.1)
  const adminUsers = [
    { email: 'admin@firststore.in', name: 'Aarav Sharma', phone: '9876543210', role: 'super_admin' as const, assignedRegions: [] },
    { email: 'ops@firststore.in', name: 'Priya Nair', phone: '9876543211', role: 'operations' as const, assignedRegions: [] },
    { email: 'catalogue@firststore.in', name: 'Kabir Joshi', phone: '9876543214', role: 'catalogue' as const, assignedRegions: [] },
    { email: 'finance@firststore.in', name: 'Meera Iyer', phone: '9876543215', role: 'finance' as const, assignedRegions: [] },
    { email: 'support@firststore.in', name: 'Rohan Verma', phone: '9876543212', role: 'support' as const, assignedRegions: [] },
    { email: 'fm.jaipur@firststore.in', name: 'Neha Gupta', phone: '9876543213', role: 'franchise_manager' as const, assignedRegions: ['Rajasthan'] },
  ];

  for (const u of adminUsers) {
    await AdminUser.findOneAndUpdate(
      { email: u.email },
      { ...u, status: 'active', mustChangePassword: false, passwordHash: defaultPassHash },
      { upsert: true, new: true }
    );
  }

  // 2. City Settings & App Config (3 cities)
  const cities = [
    { city: 'Jaipur', region: 'Rajasthan', minOrderValue: 99, deliveryFee: 25, freeDeliveryThreshold: 199, surgeFee: 0, defaultGstPercent: 5, isServiceable: true },
    { city: 'Indore', region: 'Madhya Pradesh', minOrderValue: 99, deliveryFee: 25, freeDeliveryThreshold: 199, surgeFee: 0, defaultGstPercent: 5, isServiceable: true },
    { city: 'Surat', region: 'Gujarat', minOrderValue: 99, deliveryFee: 20, freeDeliveryThreshold: 199, surgeFee: 0, defaultGstPercent: 5, isServiceable: true },
  ];
  for (const c of cities) {
    await CitySetting.findOneAndUpdate({ city: c.city }, c, { upsert: true });
  }
  await AppConfig.findOneAndUpdate({ key: 'global' }, { key: 'global' }, { upsert: true });

  // 3. 5 Franchises
  const franchisesData = [
    { franchiseCode: 'FRN-100001', ownerName: 'Vikram Rathore', phone: '9829012345', email: 'vikram@rathorestores.in', businessName: 'Rathore Quick Mart', businessType: 'proprietorship', city: 'Jaipur', region: 'Rajasthan', pan: 'ABCDE1234F', gstNumber: '08ABCDE1234F1Z5', fssaiNumber: '12224026000123', securityDeposit: 200000, franchiseFee: 100000, paymentStatus: 'paid', status: 'active' },
    { franchiseCode: 'FRN-100002', ownerName: 'Suresh Agarwal', phone: '9829012346', email: 'suresh@agarwalfresh.in', businessName: 'Agarwal Fresh Hub', businessType: 'partnership', city: 'Jaipur', region: 'Rajasthan', pan: 'BCDEA2345G', gstNumber: '08BCDEA2345G1Z2', fssaiNumber: '12224026000124', securityDeposit: 200000, franchiseFee: 100000, paymentStatus: 'paid', status: 'active' },
    { franchiseCode: 'FRN-100003', ownerName: 'Manish Tiwari', phone: '9826012347', email: 'manish@tiwarimart.in', businessName: 'Tiwari Essentials LLP', businessType: 'company', city: 'Indore', region: 'Madhya Pradesh', pan: 'CDEAB3456H', gstNumber: '23CDEAB3456H1Z9', fssaiNumber: '11424026000201', securityDeposit: 250000, franchiseFee: 100000, paymentStatus: 'paid', status: 'active' },
    { franchiseCode: 'FRN-100004', ownerName: 'Kiran Patel', phone: '9825012348', email: 'kiran@patelmart.in', businessName: 'Patel Daily Needs', businessType: 'proprietorship', city: 'Surat', region: 'Gujarat', pan: 'DEABC4567J', gstNumber: '24DEABC4567J1Z1', fssaiNumber: '10724026000305', securityDeposit: 200000, franchiseFee: 100000, paymentStatus: 'paid', status: 'active' },
    { franchiseCode: 'FRN-100005', ownerName: 'Deepak Jain', phone: '9829012349', email: 'deepak@jainretail.in', businessName: 'Jain Express Store', businessType: 'proprietorship', city: 'Jaipur', region: 'Rajasthan', pan: 'EABCD5678K', securityDeposit: 0, franchiseFee: 0, paymentStatus: 'pending', status: 'kyc_in_review' },
  ];

  const franchises = [];
  for (const f of franchisesData) {
    const doc = await Franchise.findOneAndUpdate(
      { franchiseCode: f.franchiseCode },
      { ...f, onboardedAt: f.status === 'active' ? new Date() : undefined },
      { upsert: true, new: true }
    );
    franchises.push(doc);
  }

  // 4. 8 Stores across 3 cities
  const storesData = [
    { franchiseId: franchises[0]._id, name: 'FirstStore Malviya Nagar', code: 'STR-JAI-001', address: 'Plot 42, Sector 5, Malviya Nagar, Jaipur', city: 'Jaipur', region: 'Rajasthan', lng: 75.8189, lat: 26.8549, status: 'open' },
    { franchiseId: franchises[0]._id, name: 'FirstStore Vaishali Nagar', code: 'STR-JAI-002', address: 'Shop 12, Amrapali Marg, Vaishali Nagar, Jaipur', city: 'Jaipur', region: 'Rajasthan', lng: 75.7438, lat: 26.9114, status: 'open' },
    { franchiseId: franchises[1]._id, name: 'FirstStore Mansarovar', code: 'STR-JAI-003', address: 'Shipra Path, Mansarovar, Jaipur', city: 'Jaipur', region: 'Rajasthan', lng: 75.7681, lat: 26.8673, status: 'open' },
    { franchiseId: franchises[1]._id, name: 'FirstStore C-Scheme', code: 'STR-JAI-004', address: 'Ahinsa Circle, C-Scheme, Jaipur', city: 'Jaipur', region: 'Rajasthan', lng: 75.8022, lat: 26.9071, status: 'busy' },
    { franchiseId: franchises[2]._id, name: 'FirstStore Vijay Nagar', code: 'STR-IND-001', address: 'Scheme 54, Vijay Nagar, Indore', city: 'Indore', region: 'Madhya Pradesh', lng: 75.8937, lat: 22.7533, status: 'open' },
    { franchiseId: franchises[2]._id, name: 'FirstStore Palasia', code: 'STR-IND-002', address: 'New Palasia Main Road, Indore', city: 'Indore', region: 'Madhya Pradesh', lng: 75.8842, lat: 22.7244, status: 'open' },
    { franchiseId: franchises[3]._id, name: 'FirstStore Adajan', code: 'STR-SUR-001', address: 'LP Savani Road, Adajan, Surat', city: 'Surat', region: 'Gujarat', lng: 72.7933, lat: 21.1959, status: 'open' },
    { franchiseId: franchises[3]._id, name: 'FirstStore Vesu', code: 'STR-SUR-002', address: 'VIP Road, Vesu, Surat', city: 'Surat', region: 'Gujarat', lng: 72.7758, lat: 21.1429, status: 'open' },
  ];

  const stores = [];
  for (const s of storesData) {
    const doc = await Store.findOneAndUpdate(
      { code: s.code },
      {
        franchiseId: s.franchiseId,
        name: s.name,
        code: s.code,
        address: s.address,
        city: s.city,
        region: s.region,
        location: { type: 'Point', coordinates: [s.lng, s.lat] },
        deliveryRadiusKm: 3,
        maxOrdersAtOnce: 20,
        activeOrderCount: 2,
        packingTimeTargetMins: 3,
        minOrderValue: 99,
        deliveryFee: 25,
        freeDeliveryThreshold: 199,
        status: s.status,
        busyExtraMins: s.status === 'busy' ? 12 : 0,
        lastHeartbeatAt: new Date(),
        rating: 4.6,
      },
      { upsert: true, new: true }
    );
    stores.push(doc);
  }

  // 5. 12 Categories & 312 Products (26 per category)
  const categories = [];
  for (let i = 0; i < CATEGORIES_SPEC.length; i++) {
    const c = CATEGORIES_SPEC[i];
    const cat = await Category.findOneAndUpdate(
      { slug: c.slug },
      {
        name: c.name,
        nameHi: c.nameHi,
        slug: c.slug,
        level: 1,
        sortOrder: i + 1,
        iconUrl: `/images/products/${c.slug}.jpg`,
        isActive: true,
      },
      { upsert: true, new: true }
    );
    categories.push({ doc: cat, spec: c });
  }

  let allProducts = await Product.find().lean();
  {
    const bulkProducts = [];
    let skuCounter = 1;
    for (const { doc: catDoc, spec } of categories) {
      for (let j = 0; j < spec.items.length; j++) {
        const itemName = spec.items[j];
        const brand = BRANDS[(skuCounter + j) % BRANDS.length];
        const mrp = 25 + ((skuCounter * 17) % 380);
        const sellingPrice = j % 3 === 0 ? Math.max(15, Math.round(mrp * 0.9)) : mrp;
        const sku = `FS-${String(skuCounter).padStart(4, '0')}`;
        const img = `/images/products/${spec.slug}.jpg`;
        bulkProducts.push({
          sku,
          barcode: `8901000${String(skuCounter).padStart(6, '0')}`,
          name: `${brand} ${itemName}`,
          nameHi: `${spec.nameHi} - ${itemName}`,
          brand,
          description: `Fresh ${itemName} sourced centrally by FirstStore for 10-15 minute delivery.`,
          highlights: ['Quality checked', 'Direct central supply', 'Hygienic packaging'],
          ingredients: '100% authentic ingredients',
          storage: 'Store in a cool, dry place',
          manufacturer: `${brand} Foods India Pvt Ltd`,
          fssaiLicense: '10021011000456',
          categoryId: catDoc._id,
          tags: [spec.slug, itemName.toLowerCase(), brand.toLowerCase()],
          packSize: j % 2 === 0 ? '500 g' : '1 pack',
          unit: j % 2 === 0 ? 'g' : 'pack',
          mrp,
          sellingPrice,
          gstPercent: ([0, 5, 12, 18] as const)[skuCounter % 4],
          images: [img],
          isFood: true,
          vegFlag: 'veg' as const,
          shelfLifeDays: 30,
          returnPolicy: 'replace_only' as const,
          maxQuantityPerOrder: 5,
          status: 'active' as const,
          version: 1,
        });
        skuCounter++;
      }
    }
    await Product.bulkWrite(
      bulkProducts.map((p) => ({
        updateOne: {
          filter: { sku: p.sku },
          update: { $set: p },
          upsert: true,
        },
      }))
    );
    allProducts = await Product.find().lean();
  }

  // Inventory for all 8 stores
  const invCount = await InventoryItem.countDocuments();
  if (invCount < 1000) {
    await InventoryItem.deleteMany({});
    const invBulk = [];
    for (const st of stores) {
      for (let i = 0; i < allProducts.length; i++) {
        const p = allProducts[i];
        const onHand = i % 25 === 0 ? 0 : 15 + ((i * 7) % 90);
        invBulk.push({
          storeId: st._id,
          productId: p._id,
          onHand,
          reserved: onHand > 5 ? 1 : 0,
          reorderLevel: 10,
          isAvailable: onHand > 0,
          lastCountedAt: new Date(),
        });
      }
    }
    await InventoryItem.insertMany(invBulk, { ordered: false });
  }

  // 6. 10 Riders
  const riders = [];
  for (let i = 1; i <= 10; i++) {
    const st = stores[i % stores.length];
    const r = await Rider.findOneAndUpdate(
      { riderCode: `RDR-${String(i).padStart(3, '0')}` },
      {
        riderCode: `RDR-${String(i).padStart(3, '0')}`,
        name: `Rider ${['Ravi', 'Amit', 'Vikash', 'Sandeep', 'Karan', 'Rahul', 'Anil', 'Pankaj', 'Nitin', 'Tarun'][i - 1]} Kumar`,
        phone: `97000000${String(i).padStart(2, '0')}`,
        city: st.city,
        assignedStoreId: st._id,
        vehicleType: i % 3 === 0 ? 'ev' : 'bike',
        vehicleNumber: `RJ14AB${1000 + i}`,
        status:
          i <= 6 || i === 10
            ? 'approved'
            : i === 7
            ? 'under_review'
            : i === 8
            ? 'pending_kyc'
            : 'blocked',
        blockReason: i === 9 ? 'Multiple delivery violations' : undefined,
        availability: i <= 6 ? 'online' : 'offline',
        isOnline: i <= 6,
        rating: 4.5 + (i % 5) * 0.1,
        deliveriesCount: 40 + i * 12,
        acceptanceRate: 92 + (i % 7),
        cashHeld: i === 10 ? 1850 : i <= 6 ? (i - 1) * 200 : 0,
        strikes: i === 9 ? 3 : 0,
        location: st.location,
        lastLocationAt: new Date(),
        locationUpdatedAt: new Date(),
        lastHeartbeatAt: new Date(),
        documents: [
          { type: 'id_proof', status: i <= 6 || i === 10 ? 'approved' : 'pending' },
          { type: 'driving_licence', status: i <= 6 || i === 10 ? 'approved' : 'pending' },
        ],
      },
      { upsert: true, new: true }
    );
    riders.push(r);
  }

  // 7. 30 Customers
  const customers = [];
  for (let i = 1; i <= 30; i++) {
    const st = stores[i % stores.length];
    const c = await Customer.findOneAndUpdate(
      { phone: `98000000${String(i).padStart(2, '0')}` },
      {
        name: `Customer ${i}`,
        phone: `98000000${String(i).padStart(2, '0')}`,
        email: `customer${i}@example.in`,
        city: st.city,
        walletBalance: i % 3 === 0 ? 150 : 0,
        referralCode: `REF${String(i).padStart(4, '0')}`,
        addresses: [
          {
            label: 'home',
            house: `Flat ${100 + i}, Block A`,
            street: 'Main Market Road',
            city: st.city,
            lat: st.location.coordinates[1],
            lng: st.location.coordinates[0],
            isDefault: true,
          },
        ],
      },
      { upsert: true, new: true }
    );
    customers.push(c);
  }

  // 8. 100 Orders across all statuses
  const existingOrders = await Order.countDocuments();
  let ordersList = await Order.find().limit(20).lean();
  if (existingOrders < 100) {
    await Order.deleteMany({});
    const ordersBulk = [];
    for (let i = 1; i <= 100; i++) {
      const st = stores[i % stores.length];
      const cust = customers[i % customers.length];
      const rider = riders[i % 9];
      const prod1 = allProducts[(i * 3) % allProducts.length];
      const prod2 = allProducts[(i * 5 + 1) % allProducts.length];
      const status = ORDER_STATUSES[i % ORDER_STATUSES.length];
      const itemTotal = prod1.sellingPrice * 2 + prod2.sellingPrice;
      const deliveryFee = itemTotal >= 199 ? 0 : 25;
      const grandTotal = Math.round(itemTotal + deliveryFee + 5);
      const createdAt = new Date(Date.now() - (i % 48) * 30 * 60 * 1000);

      ordersBulk.push({
        orderNumber: `FS-2026${String(i).padStart(4, '0')}`,
        customerId: cust._id,
        customerName: cust.name,
        customerPhone: cust.phone,
        storeId: st._id,
        riderId: ['rider_assigned', 'picked_up', 'out_for_delivery', 'delivered'].includes(status)
          ? rider._id
          : undefined,
        deliveryAddress: {
          house: `Flat ${100 + i}`,
          street: 'Sector 4',
          city: st.city,
          lat: st.location.coordinates[1],
          lng: st.location.coordinates[0],
        },
        items: [
          {
            productId: prod1._id,
            sku: prod1.sku,
            name: prod1.name,
            packSize: prod1.packSize,
            qty: 2,
            mrp: prod1.mrp,
            unitPrice: prod1.sellingPrice,
            gstPercent: prod1.gstPercent,
            status: 'pending',
          },
          {
            productId: prod2._id,
            sku: prod2.sku,
            name: prod2.name,
            packSize: prod2.packSize,
            qty: 1,
            mrp: prod2.mrp,
            unitPrice: prod2.sellingPrice,
            gstPercent: prod2.gstPercent,
            status: 'pending',
          },
        ],
        bill: {
          itemTotal,
          discount: 10,
          couponDiscount: 0,
          deliveryFee,
          handlingFee: 5,
          surgeFee: 0,
          gstTotal: Math.round(itemTotal * 0.05),
          tip: i % 5 === 0 ? 20 : 0,
          walletUsed: 0,
          grandTotal,
        },
        paymentMode: i % 4 === 0 ? 'cod' : 'upi',
        paymentStatus: status === 'delivered' || i % 4 !== 0 ? 'paid' : 'pending',
        status,
        handoverCode: String(1000 + (i % 8999)),
        deliveryOtp: String(2000 + (i % 7999)),
        etaAt: new Date(createdAt.getTime() + 12 * 60 * 1000),
        deliveredAt: status === 'delivered' ? new Date(createdAt.getTime() + 11 * 60 * 1000) : undefined,
        timeline: [{ status: 'placed', actor: 'customer', at: createdAt }],
        createdAt,
        updatedAt: createdAt,
      });
    }
    const insertedOrders = await Order.insertMany(ordersBulk);
    ordersList = insertedOrders.map((o) => o.toObject()) as typeof ordersList;
  }

  // 9. Coupons & Banners
  const now = new Date();
  const nextMonth = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  await Coupon.findOneAndUpdate(
    { code: 'WELCOME50' },
    { code: 'WELCOME50', type: 'flat', value: 50, minCartValue: 199, maxDiscount: 50, validFrom: now, validTo: nextMonth, firstOrderOnly: false, isActive: true },
    { upsert: true }
  );
  await Coupon.findOneAndUpdate(
    { code: 'SAVE10' },
    { code: 'SAVE10', type: 'percent', value: 10, minCartValue: 299, maxDiscount: 75, validFrom: now, validTo: nextMonth, firstOrderOnly: false, isActive: true },
    { upsert: true }
  );
  await Coupon.findOneAndUpdate(
    { code: 'FREEDEL' },
    { code: 'FREEDEL', type: 'free_delivery', value: 25, minCartValue: 99, maxDiscount: 25, validFrom: now, validTo: nextMonth, firstOrderOnly: false, isActive: true },
    { upsert: true }
  );

  await Banner.findOneAndUpdate(
    { title: '10-Minute Morning Dairy & Bread' },
    {
      title: '10-Minute Morning Dairy & Bread',
      imageUrl: makeProductSvg('10 Min Dairy', '#865D36'),
      linkType: 'category',
      linkTarget: 'dairy-bread-eggs',
      placement: 'home_top',
      city: 'All',
      startDate: now,
      endDate: nextMonth,
      isActive: true,
      sortOrder: 1,
    },
    { upsert: true }
  );
  await Banner.findOneAndUpdate(
    { title: 'Flat ₹50 Off on Orders Above ₹199' },
    {
      title: 'Flat ₹50 Off on Orders Above ₹199',
      imageUrl: makeProductSvg('WELCOME50', '#3E362E'),
      linkType: 'category',
      linkTarget: 'snacks-munchies',
      placement: 'home_top',
      city: 'All',
      startDate: now,
      endDate: nextMonth,
      isActive: true,
      sortOrder: 2,
    },
    { upsert: true }
  );

  // 10. Sample Refunds, Tickets & Settlements
  if (ordersList.length > 0 && (await Refund.countDocuments()) === 0) {
    const sampleOrder = ordersList[0];
    await Refund.create([
      {
        refundNumber: 'RFD-100001',
        orderId: sampleOrder._id,
        orderNumber: sampleOrder.orderNumber,
        customerId: sampleOrder.customerId,
        customerName: sampleOrder.customerName,
        customerPhone: sampleOrder.customerPhone,
        storeId: sampleOrder.storeId,
        amount: 60,
        type: 'partial',
        reason: 'missing_item',
        destination: 'original_method',
        status: 'requested',
        requestedBy: 'Rohan Verma (support)',
      },
      {
        refundNumber: 'RFD-100002',
        orderId: ordersList[1]._id,
        orderNumber: ordersList[1].orderNumber,
        customerId: ordersList[1].customerId,
        customerName: ordersList[1].customerName,
        customerPhone: ordersList[1].customerPhone,
        storeId: ordersList[1].storeId,
        amount: 120,
        type: 'partial',
        reason: 'damaged',
        destination: 'wallet',
        status: 'approved',
        requestedBy: 'Priya Nair (operations)',
        approvedBy: 'Priya Nair (auto)',
      },
    ]);

    await SupportTicket.create({
      ticketNumber: 'TKT-100001',
      customerId: sampleOrder.customerId,
      customerName: sampleOrder.customerName,
      customerPhone: sampleOrder.customerPhone,
      orderId: sampleOrder._id,
      orderNumber: sampleOrder.orderNumber,
      category: 'missing_item',
      priority: 'high',
      channel: 'chat',
      status: 'open',
      slaDueAt: new Date(Date.now() + 5 * 60 * 1000),
      messages: [{ sender: sampleOrder.customerName, text: 'One milk pack was missing from my bag.', at: new Date() }],
    });
  }

  if ((await Settlement.countDocuments()) === 0) {
    await Settlement.create({
      batchNumber: 'STL-2026-W50-001',
      franchiseId: franchises[0]._id,
      periodStart: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
      periodEnd: new Date(),
      orderCount: 24,
      grossSales: 8420,
      platformFee: 360,
      refunds: 180,
      penalties: 0,
      incentives: 250,
      netPayable: 8130,
      status: 'draft',
    });
  }

  if (franchises.length > 0 && stores.length > 0) {
    const pinHash = await bcrypt.hash('1234', 10);
    const partnerSpecs = [
      { name: 'Rajesh Sharma', phone: '9600000001', role: 'owner' as const },
      { name: 'Neha Rathore', phone: '9600000002', role: 'store_manager' as const },
      { name: 'Vikram Meena', phone: '9600000003', role: 'picker' as const },
    ];
    for (const p of partnerSpecs) {
      await StaffUser.updateOne(
        { phone: p.phone },
        {
          $setOnInsert: {
            name: p.name,
            phone: p.phone,
            role: p.role,
            franchiseId: franchises[0]._id,
            storeIds: [stores[0]._id],
            pinHash,
            isActive: true,
            onDuty: true,
          },
        },
        { upsert: true }
      );
    }
  }

  if (riders.length > 0 && ordersList.length > 0 && (await RiderEarning.countDocuments()) === 0) {
    await RiderEarning.create({
      riderId: riders[0]._id,
      orderId: ordersList[0]._id,
      deliveryFee: 41,
      tip: 10,
      incentive: 0,
      total: 51,
      status: 'paid',
    });
  }

  console.log('Full Phase 1 seed complete!');
  await disconnectDB();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
