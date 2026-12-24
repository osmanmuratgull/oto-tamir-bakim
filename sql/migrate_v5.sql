-- Aşama 3: işlem fotoğrafları + açıklamalar, müşteri takip bağlantısı
-- Tüm ifadeler tekrar çalıştırılabilir (idempotent) olacak şekilde yazılmıştır.

ALTER TABLE fotograflar ADD COLUMN IF NOT EXISTS islem_id INT UNSIGNED NULL;

ALTER TABLE fotograflar ADD COLUMN IF NOT EXISTS aciklama VARCHAR(255) NOT NULL DEFAULT '';

ALTER TABLE fotograflar ADD COLUMN IF NOT EXISTS user_id INT UNSIGNED NULL;

ALTER TABLE fotograflar ADD COLUMN IF NOT EXISTS silindi_at DATETIME NULL;

ALTER TABLE fotograflar ADD INDEX IF NOT EXISTS idx_foto_islem (islem_id);

ALTER TABLE araclar ADD COLUMN IF NOT EXISTS takip_token CHAR(32) NULL;

ALTER TABLE araclar ADD UNIQUE INDEX IF NOT EXISTS uk_takip_token (takip_token);

INSERT IGNORE INTO ayarlar (anahtar, deger) VALUES ('takip_fiyat', '1');
