-- v3: güvenlik, kullanıcı yönetimi, denetim kaydı, yumuşak silme
-- Tüm ifadeler tekrar çalıştırılabilir (idempotent) olacak şekilde yazıldı.

ALTER TABLE users ADD COLUMN IF NOT EXISTS aktif TINYINT(1) NOT NULL DEFAULT 1;

ALTER TABLE users ADD COLUMN IF NOT EXISTS sifre_degistirmeli TINYINT(1) NOT NULL DEFAULT 0;

ALTER TABLE users ADD COLUMN IF NOT EXISTS son_giris_at DATETIME NULL;

ALTER TABLE islemler ADD COLUMN IF NOT EXISTS silindi_at DATETIME NULL;

ALTER TABLE islemler ADD COLUMN IF NOT EXISTS silen_user_id INT UNSIGNED NULL;

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  kullanici_adi VARCHAR(64) NOT NULL DEFAULT '',
  aksiyon VARCHAR(60) NOT NULL,
  hedef_tip VARCHAR(40) NULL,
  hedef_id INT UNSIGNED NULL,
  detay TEXT NULL,
  ip VARCHAR(45) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_created (created_at),
  KEY idx_aksiyon (aksiyon, created_at),
  KEY idx_user (user_id, created_at),
  KEY idx_hedef (hedef_tip, hedef_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS login_attempts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kullanici_adi VARCHAR(64) NOT NULL,
  ip VARCHAR(45) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_kullanici (kullanici_adi, created_at),
  KEY idx_ip (ip, created_at)
) ENGINE=InnoDB;
