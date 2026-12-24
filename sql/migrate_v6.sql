-- Aşama 5: bakım hatırlatma (km + sonraki bakım planı)
-- Tüm ifadeler tekrar çalıştırılabilir (idempotent) olacak şekilde yazılmıştır.

ALTER TABLE araclar ADD COLUMN IF NOT EXISTS km INT UNSIGNED NULL;

ALTER TABLE araclar ADD COLUMN IF NOT EXISTS sonraki_bakim_tarihi DATE NULL;

ALTER TABLE araclar ADD COLUMN IF NOT EXISTS sonraki_bakim_km INT UNSIGNED NULL;

ALTER TABLE araclar ADD COLUMN IF NOT EXISTS bakim_notu VARCHAR(120) NOT NULL DEFAULT '';

ALTER TABLE araclar ADD COLUMN IF NOT EXISTS hatirlatma_at DATETIME NULL;

ALTER TABLE araclar ADD INDEX IF NOT EXISTS idx_arac_bakim (sonraki_bakim_tarihi);
