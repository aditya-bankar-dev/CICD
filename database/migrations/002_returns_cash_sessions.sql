-- Run once on an existing database:  mysql -u root -p grocery_db < database/migrations/002_returns_cash_sessions.sql
CREATE TABLE IF NOT EXISTS sale_returns (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  return_no VARCHAR(30) NOT NULL UNIQUE,
  sale_id INT UNSIGNED NOT NULL,
  reason VARCHAR(255),
  refund_amount DECIMAL(12,2) NOT NULL,
  refund_method ENUM('cash','upi','card') NOT NULL DEFAULT 'cash',
  created_by INT UNSIGNED NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (sale_id) REFERENCES sales(id),
  FOREIGN KEY (created_by) REFERENCES users(id),
  INDEX idx_ret_date (created_at)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS sale_return_items (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  return_id INT UNSIGNED NOT NULL,
  sale_item_id INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  quantity DECIMAL(12,3) NOT NULL CHECK (quantity > 0),
  line_amount DECIMAL(12,2) NOT NULL,       -- value of returned goods at selling price (before bill discount)
  gst_amount DECIMAL(12,2) NOT NULL,        -- GST included in the refund
  cost DECIMAL(12,2) NOT NULL DEFAULT 0,    -- purchase cost of goods put back on the shelf (0 if discarded)
  restocked TINYINT(1) NOT NULL DEFAULT 1,
  FOREIGN KEY (return_id) REFERENCES sale_returns(id) ON DELETE CASCADE,
  FOREIGN KEY (sale_item_id) REFERENCES sale_items(id),
  FOREIGN KEY (product_id) REFERENCES products(id),
  INDEX idx_ri_item (sale_item_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS cash_sessions (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  cashier_id INT UNSIGNED NOT NULL,
  opened_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  opening_cash DECIMAL(12,2) NOT NULL,
  closed_at DATETIME NULL,
  closing_cash DECIMAL(12,2) NULL,
  expected_cash DECIMAL(12,2) NULL,
  difference DECIMAL(12,2) NULL,
  note VARCHAR(255),
  status ENUM('open','closed') NOT NULL DEFAULT 'open',
  FOREIGN KEY (cashier_id) REFERENCES users(id),
  INDEX idx_cash_user (cashier_id, status)
) ENGINE=InnoDB;
