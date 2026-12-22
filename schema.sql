-- النسر للتوصيل — مخطط MySQL / MariaDB
-- استورده من phpMyAdmin، أو سيب التطبيق ينشئ الجداول تلقائيًا عند أول تشغيل.
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS shops (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  phone VARCHAR(32) DEFAULT '',
  address VARCHAR(255) DEFAULT '',
  zone VARCHAR(80) DEFAULT 'المنصورة', rating DOUBLE DEFAULT 0,
  lat DOUBLE NULL, lng DOUBLE NULL,
  pin_hash VARCHAR(255) NOT NULL,
  is_demo TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS couriers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  phone VARCHAR(32) DEFAULT '',
  vehicle VARCHAR(80) DEFAULT 'موتوسيكل',
  pin_hash VARCHAR(255) NOT NULL,
  is_online TINYINT(1) DEFAULT 0,
  lat DOUBLE NULL, lng DOUBLE NULL,
  last_seen TIMESTAMP NULL,
  is_demo TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(24) NOT NULL UNIQUE,
  shop_id INT NOT NULL,
  courier_id INT NULL,
  customer_name VARCHAR(160) NOT NULL,
  customer_phone VARCHAR(32) NOT NULL,
  customer_address VARCHAR(255) NOT NULL,
  details TEXT,
  cod_amount DECIMAL(10,2) DEFAULT 0,
  delivery_fee DECIMAL(10,2) DEFAULT 0,
  status VARCHAR(24) DEFAULT 'new',
  pickup_code VARCHAR(8) NULL, -- كود استلام المحل أرقام بس زي 444
  confirm_code VARCHAR(8) NULL, -- قديم/توافق فقط
  pickup_lat DOUBLE NULL, pickup_lng DOUBLE NULL,
  drop_lat DOUBLE NULL, drop_lng DOUBLE NULL,
  settled TINYINT(1) DEFAULT 0,
  is_demo TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_orders_status (status),
  INDEX idx_orders_shop (shop_id),
  INDEX idx_orders_courier (courier_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NULL,
  type VARCHAR(40) NOT NULL,
  message VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS login_attempts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  attempt_key VARCHAR(120) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_attempts_key (attempt_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS settings (
  setting_key VARCHAR(80) PRIMARY KEY,
  setting_value TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
