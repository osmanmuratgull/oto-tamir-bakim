# M&A Oto Tamir — Servis / Bakım Takip Uygulaması

Oto tamir servisi için araç, müşteri, iş emri ve bakım kayıtlarını tutan, telefona
uygulama gibi kurulabilen (PWA) web uygulaması. PHP + MySQL arka uç, tek sayfa JavaScript ön yüz.

## Ne işe yarar?

- **Müşteri ve araç kayıtları:** Plaka, şasi, kilometre, araç fotoğrafları.
- **Plaka okuma:** Kamerayla plaka fotoğrafından otomatik okuma (Tesseract OCR) ve QR kod tarama.
- **İş emirleri ve bakım:** Yapılan işlemler, kullanılan parçalar, birim fiyat listesi.
- **Fiş / etiket:** Servis fişi ve araç etiketi (QR kodlu) yazdırma.
- **Ödeme ve garanti takibi**, sonraki bakım hatırlatma takibi.
- **Raporlar**, kullanıcı/rol yönetimi, işlem geçmişi (audit log).
- **Yedekleme:** Veritabanının zamanlanmış görevle otomatik yedeklenmesi.

## Klasör yapısı

| Klasör / dosya | Açıklama |
|---|---|
| `public/` | Uygulama arayüzü (`index.html`, `assets/app.js`, PWA dosyaları) |
| `api/` | PHP API uçları (araç, müşteri, iş emri, ödeme, rapor, kullanıcı vb.) |
| `config/` | Veritabanı ayarları (`config.local.example.php` örnek dosya) |
| `sql/` | Veritabanı şeması ve sürüm güncellemeleri (`migrate_v*.sql`) |
| `tools/` | Otomatik yedekleme betikleri ve Windows görev kurulumu |
| `setup.php` | İlk kurulum: veritabanını oluşturur, admin hesabı açar |
| `uploads/`, `storage/` | Yüklenen fotoğraflar ve loglar (repoda yok) |

## Kurulum

1. `config/config.local.example.php` dosyasını `config/config.local.php` olarak kopyalayıp veritabanı bilgilerini girin.
2. Sunucu bilgisayarında `http://localhost/bakim/setup.php` adresini açın; geçici admin şifresi ekranda gösterilir.
3. Uygulama: `http://localhost/bakim/public/`
