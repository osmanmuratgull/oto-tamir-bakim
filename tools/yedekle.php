<?php
declare(strict_types=1);

/**
 * Sunucu yedeği (cron ile çalışır):
 *   - Her çalışmada: veritabanı  -> db_YYYYmmdd_HHMMSS.sql.gz
 *   - Pazar günü (veya --foto ile): yüklenen fotoğraflar -> dosyalar_YYYYmmdd.zip
 *   - Eski yedekler silinir (DB 14 gün, fotoğraf 35 gün).
 *
 * Kullanım:  php tools/yedekle.php [--foto] [--dir=/yol]
 * Yalnızca komut satırından çalışır; web üzerinden erişim .htaccess ile kapalıdır.
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('Yasak');
}

require_once dirname(__DIR__) . '/config/db.php';
require_once dirname(__DIR__) . '/api/_yedek.php';

const DB_SAKLA_GUN = 14;
const FOTO_SAKLA_GUN = 35;

$opts = ['foto' => false, 'dir' => ''];
foreach (array_slice($argv, 1) as $a) {
    if ($a === '--foto') {
        $opts['foto'] = true;
    } elseif (str_starts_with($a, '--dir=')) {
        $opts['dir'] = substr($a, 6);
    }
}

$hata = false;
$dir = '';
try {
    if ($opts['dir'] !== '') {
        if (!is_dir($opts['dir'])) {
            mkdir($opts['dir'], 0750, true);
        }
        $dir = $opts['dir'];
    } else {
        $dir = yedek_klasoru();
    }
} catch (Throwable $e) {
    fwrite(STDERR, 'Hata: ' . $e->getMessage() . "\n");
    exit(1);
}

function yedek_log(string $dir, string $m): void
{
    @file_put_contents($dir . DIRECTORY_SEPARATOR . 'yedek.log', date('Y-m-d H:i:s') . '  ' . $m . "\n", FILE_APPEND);
    echo $m . "\n";
}

// 1) Veritabanı
$stamp = date('Ymd_His');
$dbDosya = $dir . DIRECTORY_SEPARATOR . "db_{$stamp}.sql.gz";
try {
    $gz = gzopen($dbDosya . '.tmp', 'wb9');
    if (!$gz) {
        throw new RuntimeException('Yedek dosyası açılamadı');
    }
    yedek_db_dump(db(), static function (string $s) use ($gz): void {
        gzwrite($gz, $s);
    });
    gzclose($gz);

    // Doğrula: son satır yazılmış olmalı
    $tail = '';
    $oku = gzopen($dbDosya . '.tmp', 'rb');
    while (!gzeof($oku)) {
        $tail = substr($tail . (string)gzread($oku, 65536), -200);
    }
    gzclose($oku);
    if (!str_contains($tail, '-- Yedek tamamlandı')) {
        throw new RuntimeException('Yedek doğrulanamadı (eksik dosya)');
    }
    rename($dbDosya . '.tmp', $dbDosya);
    yedek_log($dir, 'DB yedeği tamam: ' . basename($dbDosya) . ' (' . round(filesize($dbDosya) / 1024, 1) . ' KB)');
} catch (Throwable $e) {
    @unlink($dbDosya . '.tmp');
    yedek_log($dir, 'DB YEDEĞİ HATASI: ' . $e->getMessage());
    $hata = true;
}

// 2) Fotoğraflar (haftada bir ya da istenince)
$haftalik = date('w') === '0';
$sonFoto = array_filter(yedek_liste(), static fn($x) => $x['tur'] === 'Fotoğraflar');
if ($opts['foto'] || $haftalik || !$sonFoto) {
    $up = uploads_dir();
    if (is_dir($up)) {
        try {
            if (class_exists('ZipArchive')) {
                $zipYol = $dir . DIRECTORY_SEPARATOR . 'dosyalar_' . date('Ymd') . '.zip';
                @unlink($zipYol);
                $zip = new ZipArchive();
                if ($zip->open($zipYol, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
                    throw new RuntimeException('Zip açılamadı');
                }
                $n = 0;
                $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($up, FilesystemIterator::SKIP_DOTS));
                foreach ($it as $f) {
                    if ($f->isFile()) {
                        $zip->addFile($f->getPathname(), 'uploads/' . substr($f->getPathname(), strlen($up) + 1));
                        $n++;
                    }
                }
                $zip->close();
                yedek_log($dir, "Fotoğraf yedeği tamam: {$n} dosya, " . basename($zipYol));
            } else {
                $tarYol = $dir . DIRECTORY_SEPARATOR . 'dosyalar_' . date('Ymd') . '.tar';
                @unlink($tarYol);
                @unlink($tarYol . '.gz');
                $tar = new PharData($tarYol);
                $tar->buildFromDirectory($up);
                $tar->compress(Phar::GZ);
                unset($tar);
                @unlink($tarYol);
                yedek_log($dir, 'Fotoğraf yedeği tamam (tar.gz)');
            }
        } catch (Throwable $e) {
            yedek_log($dir, 'FOTOĞRAF YEDEĞİ HATASI: ' . $e->getMessage());
            $hata = true;
        }
    }
}

// 3) Eski yedekleri temizle
$simdi = time();
foreach (glob($dir . DIRECTORY_SEPARATOR . '*') ?: [] as $f) {
    $ad = basename($f);
    $yas = ($simdi - (int)filemtime($f)) / 86400;
    if ((str_starts_with($ad, 'db_') && $yas > DB_SAKLA_GUN) || (str_starts_with($ad, 'dosyalar_') && $yas > FOTO_SAKLA_GUN)) {
        @unlink($f);
        yedek_log($dir, 'Eski yedek silindi: ' . $ad);
    }
}

exit($hata ? 1 : 0);
