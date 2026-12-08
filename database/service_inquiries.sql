-- Service inquiries table. Run after schema.sql.
-- Re-runnable.
DROP TABLE IF EXISTS service_inquiries;

CREATE TABLE service_inquiries (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  service_slug VARCHAR(80) NOT NULL,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  phone VARCHAR(40) DEFAULT NULL,
  company VARCHAR(190) DEFAULT NULL,
  message TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_inquiry_service (service_slug),
  INDEX idx_inquiry_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;