-- Run once on the BOT's database after backup, separately from MoboCom migrations.
CREATE TABLE IF NOT EXISTS mobocom_wallet_credits (
  delivery_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  order_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  user_id VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  fingerprint CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  received_rial VARCHAR(19) NOT NULL,
  credit_rial VARCHAR(19) NOT NULL,
  disposition ENUM('ALL_WALLET','SURPLUS') NOT NULL DEFAULT 'ALL_WALLET',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS mobocom_wallet_service_claims (
  order_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
