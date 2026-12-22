-- Use for a REAL store: roles, categories and default settings only. Then run: npm run create-admin
USE grocery_db;
INSERT INTO roles(name) VALUES ('admin'),('manager'),('cashier');
INSERT INTO categories(name,default_gst) VALUES
('Grains & Pulses',0),('Oil & Ghee',5),('Spices',5),('Dairy',5),('Snacks',12),('Beverages',18),('Personal Care',18),('Household',18);
INSERT INTO store_settings(setting_key,setting_value) VALUES
('store_name','My Grocery Store'),('store_address','Enter store address in Settings'),('store_gstin',''),('store_phone',''),
('upi_id','yourshop@upi'),('currency','INR'),('invoice_prefix','INV'),('loyalty_points_per_100','1'),('receipt_width_mm','80'),('low_stock_default','10');
