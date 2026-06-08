-- Admin user is seeded at runtime from SUPER_ADMIN_USERNAME / SUPER_ADMIN_PASSWORD env vars (see start.sh)

-- Seed: Branches
INSERT INTO "Branch" (id, name, "shopName", address, phone, email, "isMain", "isActive", "createdAt")
VALUES
  ('main-branch', 'Vasanth Nagar (Main)', 'Sri Chennakesava Milk Center', 'Road No 15/4, Vasanth Nagar Main Rd, near Village Vanta, Hyderabad, Telangana 500085', '8008415951', 'sck.milkcenter@gmail.com', true, true, NOW()),
  ('meerpet-branch', 'Meerpet (Janapriya)', 'Sri Chennakesava Milk Center', 'Janapriya Mahanagar Apartments, 2nd Block, Lenin Nagar, Meerpet, Hyderabad, Telangana 500097', '9581304298', 'sck.meerpet@gmail.com', false, true, NOW())
ON CONFLICT (id) DO NOTHING;

-- Seed: Products
INSERT INTO "Product" (id, name, unit, price, category) VALUES
  ('milk-1l', 'Milk 1 Liter', 'liter', 85, 'milk'),
  ('curd-homemade', 'Curd (Homemade)', 'packet', 40, 'milk'),
  ('curd-buffalo', 'Curd (Vendor)', 'packet', 40, 'milk'),
  ('junnu-250g', 'Junnu 250g', '250g', 70, 'milk'),
  ('junnu-small', 'Junnu Small Box', 'box', 30, 'milk'),
  ('lassi', 'Lassi', 'glass', 30, 'milk'),
  ('ghee-buffalo-250g', 'Buffalo Ghee 250g', '250g', 230, 'ghee'),
  ('ghee-cow-half-kg', 'Cow Ghee 500g', '500g', 450, 'ghee'),
  ('ghee-cow-250g', 'Cow Ghee 250g', '250g', 230, 'ghee'),
  ('chakodilu', 'Chakodi', 'packet', 50, 'snacks'),
  ('morkulu', 'Morkulu', 'packet', 50, 'snacks'),
  ('murmuralu', 'Murmura', 'packet', 30, 'snacks'),
  ('papadam', 'Papad', 'packet', 40, 'snacks'),
  ('dry-fruit-chikilo', 'Dry Fruit Chikki', 'packet', 80, 'sweets'),
  ('kalakand', 'Kalakand', 'pack', 120, 'sweets'),
  ('mango-tandoi', 'Mango Tanda', 'packet', 80, 'sweets'),
  ('nuvu-laddolu', 'Nuvvu Laddu', 'packet', 60, 'sweets'),
  ('palli-pattilu', 'Palli Patti', 'packet', 50, 'sweets'),
  ('putharekalu', 'Puthareakulu', 'packet', 100, 'sweets'),
  ('regi-odiyalu', 'Regi Vadiyalu', 'packet', 30, 'sweets'),
  ('sweet-gotalu', 'Sweet Gavvalu', 'packet', 50, 'sweets'),
  ('pickle-avakaya', 'Avakaya', 'packet', 100, 'pickles'),
  ('pickle-ginger', 'Ginger', 'packet', 80, 'pickles'),
  ('pickle-gongura', 'Gongura', 'packet', 80, 'pickles'),
  ('pickle-kakara', 'Kakara', 'packet', 80, 'pickles'),
  ('pickle-lemon', 'Lemon', 'packet', 80, 'pickles'),
  ('pickle-red-chili', 'Red Chilli', 'packet', 80, 'pickles'),
  ('pickle-tamarind', 'Tamarind', 'packet', 80, 'pickles'),
  ('pickle-tomato', 'Tomato', 'packet', 80, 'pickles'),
  ('pickle-usiri', 'Usiri', 'packet', 80, 'pickles')
ON CONFLICT (id) DO NOTHING;

-- Seed: Stock for each product in each branch
INSERT INTO "Stock" (id, "branchId", "productId", quantity, "minAlert", "updatedAt")
SELECT gen_random_uuid(), b.id, p.id, 0, 5, NOW()
FROM "Branch" b CROSS JOIN "Product" p
WHERE NOT EXISTS (
  SELECT 1 FROM "Stock" s WHERE s."branchId" = b.id AND s."productId" = p.id
);

-- Seed: BranchProduct for each product in each branch (sellPrice and costPrice from product price)
INSERT INTO "BranchProduct" (id, "branchId", "productId", "isEnabled", "sellPrice", "costPrice")
SELECT gen_random_uuid(), b.id, p.id, true, p.price, p.price
FROM "Branch" b CROSS JOIN "Product" p
WHERE NOT EXISTS (
  SELECT 1 FROM "BranchProduct" bp WHERE bp."branchId" = b.id AND bp."productId" = p.id
);
