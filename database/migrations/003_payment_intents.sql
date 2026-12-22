-- Online / card payment requests and the gateway events that confirm them (safe to run more than once)
CREATE TABLE IF NOT EXISTS payment_intents (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  intent_ref VARCHAR(24) NOT NULL UNIQUE,
  method ENUM('upi','card','other') NOT NULL,
  amount DECIMAL(12,2) NOT NULL CHECK (amount > 0),
  status ENUM('pending','success','failed','expired','cancelled') NOT NULL DEFAULT 'pending',
  provider VARCHAR(20) NOT NULL,
  provider_ref VARCHAR(60) NULL,
  qr_image TEXT NULL,
  upi_uri VARCHAR(500) NULL,
  provider_payment_id VARCHAR(60) NULL UNIQUE,
  payer VARCHAR(120) NULL,
  sale_id INT UNSIGNED NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  paid_at DATETIME NULL,
  last_checked_at DATETIME NULL,
  FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id),
  INDEX idx_pi_match (status, method, amount),
  INDEX idx_pi_created (created_at)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS payment_events (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  provider VARCHAR(20) NOT NULL,
  event_id VARCHAR(80) NOT NULL,
  event_type VARCHAR(60) NOT NULL,
  payload JSON NULL,
  received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_event (provider, event_id)
) ENGINE=InnoDB;
