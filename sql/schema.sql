CREATE DATABASE IF NOT EXISTS bakim CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE bakim;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kullanici_adi VARCHAR(64) NOT NULL UNIQUE,
  sifre_hash VARCHAR(255) NOT NULL,
  ad VARCHAR(120) NOT NULL DEFAULT '',
  rol ENUM('admin','personel') NOT NULL DEFAULT 'personel',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS araclar (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  plaka VARCHAR(20) NOT NULL,
  marka_model VARCHAR(120) NOT NULL DEFAULT '',
  musteri_adi VARCHAR(120) NOT NULL DEFAULT '',
  telefon VARCHAR(30) NOT NULL DEFAULT '',
  notlar TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NULL ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_plaka (plaka),
  KEY idx_plaka (plaka)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS etiketler (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kod VARCHAR(32) NOT NULL,
  arac_id INT UNSIGNED NULL,
  baglandi_at DATETIME NULL,
  cikarildi_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_kod (kod),
  KEY idx_kod (kod),
  KEY idx_arac_aktif (arac_id, cikarildi_at),
  CONSTRAINT fk_etiket_arac FOREIGN KEY (arac_id) REFERENCES araclar(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS birim_fiyatlar (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ad VARCHAR(120) NOT NULL,
  fiyat DECIMAL(12,2) NOT NULL DEFAULT 0,
  birim VARCHAR(30) NOT NULL DEFAULT 'adet',
  barkod VARCHAR(64) NULL,
  aktif TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_barkod (barkod)
) ENGINE=InnoDB;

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

CREATE TABLE IF NOT EXISTS islemler (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  arac_id INT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NULL,
  tip VARCHAR(40) NOT NULL DEFAULT 'diger',
  aciklama TEXT NULL,
  birim_fiyat_id INT UNSIGNED NULL,
  miktar DECIMAL(12,2) NOT NULL DEFAULT 1,
  tutar DECIMAL(12,2) NOT NULL DEFAULT 0,
  garanti_gun INT UNSIGNED NULL,
  garanti_bitis DATE NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_arac (arac_id),
  KEY idx_garanti_bitis (garanti_bitis),
  CONSTRAINT fk_islem_arac FOREIGN KEY (arac_id) REFERENCES araclar(id) ON DELETE CASCADE,
  CONSTRAINT fk_islem_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_islem_fiyat FOREIGN KEY (birim_fiyat_id) REFERENCES birim_fiyatlar(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS fotograflar (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  arac_id INT UNSIGNED NOT NULL,
  dosya_yolu VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_foto_arac (arac_id),
  CONSTRAINT fk_foto_arac FOREIGN KEY (arac_id) REFERENCES araclar(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Admin kullanıcısı ve örnek birim fiyatlar setup.php tarafından eklenir.
-- Sonraki sürüm değişiklikleri sql/migrate_v*.sql dosyalarındadır.
