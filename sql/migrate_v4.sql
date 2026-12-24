-- Aşama 2: Müşteri modülü, iş emri numarası / kalem bağlama, ödeme takibi, firma ayarları
-- Tüm ifadeler tekrar çalıştırılabilir (idempotent) olacak şekilde yazılmıştır.

CREATE TABLE IF NOT EXISTS musteriler (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ad VARCHAR(120) NOT NULL,
  telefon VARCHAR(30) NOT NULL DEFAULT '',
  telefon_digits VARCHAR(10) NOT NULL DEFAULT '',
  email VARCHAR(120) NOT NULL DEFAULT '',
  vergi_no VARCHAR(20) NOT NULL DEFAULT '',
  adres VARCHAR(255) NOT NULL DEFAULT '',
  notlar TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_ad (ad),
  KEY idx_tel (telefon_digits)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE araclar ADD COLUMN IF NOT EXISTS musteri_id INT UNSIGNED NULL;

ALTER TABLE araclar ADD INDEX IF NOT EXISTS idx_arac_musteri (musteri_id);

-- Mevcut araç kayıtlarındaki müşteri adı/telefondan müşteri kartları üret
INSERT INTO musteriler (ad, telefon, telefon_digits)
SELECT musteri_adi, telefon, RIGHT(REGEXP_REPLACE(telefon, '[^0-9]', ''), 10)
FROM araclar
WHERE musteri_id IS NULL AND TRIM(musteri_adi) <> ''
GROUP BY musteri_adi, telefon;

UPDATE araclar a
JOIN musteriler m ON m.ad = a.musteri_adi AND m.telefon = a.telefon
SET a.musteri_id = m.id
WHERE a.musteri_id IS NULL AND TRIM(a.musteri_adi) <> '';

ALTER TABLE araclar ADD CONSTRAINT fk_arac_musteri FOREIGN KEY (musteri_id) REFERENCES musteriler (id) ON DELETE SET NULL;

-- İş emri numaralandırma + indirim
ALTER TABLE is_emirleri ADD COLUMN IF NOT EXISTS yil SMALLINT UNSIGNED NULL;

ALTER TABLE is_emirleri ADD COLUMN IF NOT EXISTS sira INT UNSIGNED NULL;

ALTER TABLE is_emirleri ADD COLUMN IF NOT EXISTS no VARCHAR(20) NULL;

ALTER TABLE is_emirleri ADD COLUMN IF NOT EXISTS indirim DECIMAL(12,2) NOT NULL DEFAULT 0;

UPDATE is_emirleri e
JOIN (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY YEAR(created_at) ORDER BY id) AS rn
  FROM is_emirleri WHERE sira IS NULL
) x ON x.id = e.id
SET e.yil = YEAR(e.created_at), e.sira = x.rn;

UPDATE is_emirleri SET no = CONCAT('IE-', yil, '-', LPAD(sira, 4, '0')) WHERE no IS NULL AND sira IS NOT NULL;

ALTER TABLE is_emirleri ADD UNIQUE INDEX IF NOT EXISTS uk_emir_yil_sira (yil, sira);

-- Kalemleri iş emrine bağla
ALTER TABLE islemler ADD COLUMN IF NOT EXISTS is_emri_id INT UNSIGNED NULL;

ALTER TABLE islemler ADD INDEX IF NOT EXISTS idx_islem_emir (is_emri_id);

ALTER TABLE islemler ADD CONSTRAINT fk_islem_emir FOREIGN KEY (is_emri_id) REFERENCES is_emirleri (id) ON DELETE SET NULL;

-- Mevcut kalemleri, aynı araçtaki iş emrine (kalem tarihine en yakın önceki emir) bağla
UPDATE islemler i
SET i.is_emri_id = (
  SELECT e.id FROM is_emirleri e
  WHERE e.arac_id = i.arac_id AND e.created_at <= i.created_at
  ORDER BY e.id DESC LIMIT 1
)
WHERE i.is_emri_id IS NULL;

-- Ödemeler / tahsilat (silinmez, iptal edilir)
CREATE TABLE IF NOT EXISTS odemeler (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  is_emri_id INT UNSIGNED NOT NULL,
  tutar DECIMAL(12,2) NOT NULL,
  yontem ENUM('nakit','kart','havale','diger') NOT NULL DEFAULT 'nakit',
  aciklama VARCHAR(255) NOT NULL DEFAULT '',
  user_id INT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  iptal_at DATETIME NULL,
  iptal_user_id INT UNSIGNED NULL,
  iptal_neden VARCHAR(255) NULL,
  KEY idx_odeme_emir (is_emri_id),
  KEY idx_odeme_tarih (created_at),
  CONSTRAINT fk_odeme_emir FOREIGN KEY (is_emri_id) REFERENCES is_emirleri (id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Firma / fiş ayarları
CREATE TABLE IF NOT EXISTS ayarlar (
  anahtar VARCHAR(60) NOT NULL PRIMARY KEY,
  deger TEXT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO ayarlar (anahtar, deger) VALUES
  ('firma_adi', 'Bakım Servisi'),
  ('firma_adres', ''),
  ('firma_telefon', ''),
  ('firma_vergi', ''),
  ('kdv_orani', '20'),
  ('fis_notu', 'Bizi tercih ettiğiniz için teşekkür ederiz.');
