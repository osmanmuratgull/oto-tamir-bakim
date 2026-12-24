USE bakim;

CREATE TABLE IF NOT EXISTS is_emirleri (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  arac_id INT UNSIGNED NOT NULL,
  durum ENUM('bekliyor','islemde','hazir','teslim') NOT NULL DEFAULT 'bekliyor',
  aciklama VARCHAR(255) NULL,
  user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
  closed_at DATETIME NULL,
  KEY idx_arac_aktif (arac_id, closed_at),
  KEY idx_durum (durum, closed_at),
  CONSTRAINT fk_isemri_arac FOREIGN KEY (arac_id) REFERENCES araclar(id) ON DELETE CASCADE,
  CONSTRAINT fk_isemri_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Barkod alanı (yoksa ekle)
SET @col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'birim_fiyatlar' AND COLUMN_NAME = 'barkod'
);
SET @sql := IF(@col = 0,
  'ALTER TABLE birim_fiyatlar ADD COLUMN barkod VARCHAR(64) NULL, ADD UNIQUE KEY uk_barkod (barkod)',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
