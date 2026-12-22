-- Customer credit / Udhari module. Additive migration; existing financial tables are preserved.
CREATE TABLE IF NOT EXISTS customer_credit_profiles (
  customer_id INT UNSIGNED PRIMARY KEY,
  status ENUM('pending','approved','rejected','suspended') NOT NULL DEFAULT 'pending',
  customer_type ENUM('existing','new') NOT NULL DEFAULT 'new',
  customer_status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  credit_limit DECIMAL(12,2) NOT NULL DEFAULT 0,
  outstanding_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  repayment_due_days SMALLINT UNSIGNED NOT NULL DEFAULT 30,
  application_reason VARCHAR(500) NULL,
  decision_reason VARCHAR(500) NULL,
  applied_by INT UNSIGNED NULL,
  approved_by INT UNSIGNED NULL,
  approved_at DATETIME NULL,
  due_date DATE NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ccp_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
  CONSTRAINT fk_ccp_applied_by FOREIGN KEY (applied_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_ccp_approved_by FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_ccp_amounts CHECK (credit_limit >= 0 AND outstanding_amount >= 0),
  INDEX idx_ccp_status (status), INDEX idx_ccp_due (due_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS credit_ledger (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  entry_ref VARCHAR(40) NOT NULL UNIQUE,
  customer_id INT UNSIGNED NOT NULL,
  entry_type ENUM('credit_sale','payment','adjustment','reversal','opening') NOT NULL,
  sale_id INT UNSIGNED NULL,
  receipt_id BIGINT UNSIGNED NULL,
  debit_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  credit_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  balance_after DECIMAL(12,2) NOT NULL,
  description VARCHAR(255) NOT NULL,
  due_date DATE NULL,
  reversal_of BIGINT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_cl_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
  CONSTRAINT fk_cl_sale FOREIGN KEY (sale_id) REFERENCES sales(id),
  CONSTRAINT fk_cl_user FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT chk_cl_amounts CHECK (debit_amount >= 0 AND credit_amount >= 0 AND NOT (debit_amount > 0 AND credit_amount > 0)),
  INDEX idx_cl_customer_date (customer_id, created_at, id), INDEX idx_cl_sale (sale_id), INDEX idx_cl_type_date (entry_type, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS credit_receipts (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  receipt_no VARCHAR(40) NOT NULL UNIQUE,
  idempotency_key VARCHAR(64) NOT NULL UNIQUE,
  customer_id INT UNSIGNED NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  method ENUM('cash','upi','card','bank','other') NOT NULL,
  reference VARCHAR(100) NULL,
  collected_by INT UNSIGNED NOT NULL,
  collected_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_cr_customer FOREIGN KEY (customer_id) REFERENCES customers(id),
  CONSTRAINT fk_cr_user FOREIGN KEY (collected_by) REFERENCES users(id),
  CONSTRAINT chk_cr_amount CHECK (amount > 0),
  INDEX idx_cr_customer_date (customer_id, collected_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS credit_receipt_allocations (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  receipt_id BIGINT UNSIGNED NOT NULL,
  sale_id INT UNSIGNED NULL,
  ledger_entry_id BIGINT UNSIGNED NULL,
  amount DECIMAL(12,2) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_cra_receipt FOREIGN KEY (receipt_id) REFERENCES credit_receipts(id),
  CONSTRAINT fk_cra_sale FOREIGN KEY (sale_id) REFERENCES sales(id),
  CONSTRAINT fk_cra_ledger FOREIGN KEY (ledger_entry_id) REFERENCES credit_ledger(id),
  CONSTRAINT chk_cra_amount CHECK (amount > 0),
  CONSTRAINT chk_cra_target CHECK ((sale_id IS NOT NULL AND ledger_entry_id IS NULL) OR (sale_id IS NULL AND ledger_entry_id IS NOT NULL)),
  UNIQUE KEY uq_cra_receipt_sale (receipt_id, sale_id), UNIQUE KEY uq_cra_receipt_ledger (receipt_id, ledger_entry_id), INDEX idx_cra_sale (sale_id), INDEX idx_cra_ledger (ledger_entry_id)
) ENGINE=InnoDB;

ALTER TABLE credit_ledger ADD CONSTRAINT fk_cl_receipt FOREIGN KEY (receipt_id) REFERENCES credit_receipts(id);
ALTER TABLE credit_ledger ADD CONSTRAINT fk_cl_reversal FOREIGN KEY (reversal_of) REFERENCES credit_ledger(id);
ALTER TABLE credit_ledger ADD UNIQUE KEY uq_cl_reversal (reversal_of);

-- Preserve existing returns while separating the portion refunded in cash from the debt reduction.
ALTER TABLE sale_returns ADD COLUMN cash_refund_amount DECIMAL(12,2) NOT NULL DEFAULT 0, ADD COLUMN credit_adjustment_amount DECIMAL(12,2) NOT NULL DEFAULT 0;
UPDATE sale_returns SET cash_refund_amount=CASE WHEN refund_method='cash' THEN refund_amount ELSE 0 END;
