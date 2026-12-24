<?php
declare(strict_types=1);

/**
 * Yedekleme yardımcıları (saf PHP; mysqldump / exec gerektirmez).
 * Hem tools/yedekle.php (cron) hem de api/yedek.php (yönetici indirmesi) kullanır.
 */

/** Yedeklerin tutulacağı klasör. config.local.php'de BACKUP_DIR tanımlanabilir. */
function yedek_klasoru(): string
{
    $adaylar = [];
    if (defined('BACKUP_DIR') && BACKUP_DIR !== '') {
        $adaylar[] = (string)BACKUP_DIR;
    }
    $home = getenv('HOME') ?: '';
    if ($home === '' && function_exists('posix_getpwuid') && function_exists('posix_geteuid')) {
        $pw = @posix_getpwuid(posix_geteuid());
        $home = is_array($pw) ? (string)($pw['dir'] ?? '') : '';
    }
    if ($home !== '' && is_dir($home)) {
        $adaylar[] = rtrim($home, '/\\') . DIRECTORY_SEPARATOR . 'bakim_yedekler';
    }
    // Son çare: .htaccess ile dışarıya kapalı storage klasörü
    $adaylar[] = storage_dir() . DIRECTORY_SEPARATOR . 'yedek';

    foreach ($adaylar as $dir) {
        if (is_dir($dir) || @mkdir($dir, 0750, true)) {
            if (is_writable($dir)) {
                return $dir;
            }
        }
    }
    throw new RuntimeException('Yedek klasörü oluşturulamadı');
}

/** Veritabanını SQL olarak $yaz(string) geri çağrısına parça parça verir. */
function yedek_db_dump(PDO $pdo, callable $yaz): void
{
    $yaz("-- M&A Oto Tamir yedeği\n-- Tarih: " . date('Y-m-d H:i:s') . "\n-- Veritabanı: " . DB_NAME . "\n\n");
    $yaz("SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS=0;\nSET UNIQUE_CHECKS=0;\nSET SQL_MODE='NO_AUTO_VALUE_ON_ZERO';\n\n");

    $tablolar = $pdo->query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'")->fetchAll(PDO::FETCH_NUM);
    foreach ($tablolar as [$tablo]) {
        $q = '`' . str_replace('`', '``', (string)$tablo) . '`';
        $create = $pdo->query("SHOW CREATE TABLE {$q}")->fetch(PDO::FETCH_NUM);
        $yaz("-- Tablo: {$tablo}\nDROP TABLE IF EXISTS {$q};\n" . $create[1] . ";\n\n");

        $kolonlar = $pdo->query("SHOW COLUMNS FROM {$q}")->fetchAll();
        $ikili = [];
        foreach ($kolonlar as $i => $k) {
            if (preg_match('/blob|binary/i', (string)$k['Type'])) {
                $ikili[$i] = true;
            }
        }

        $st = $pdo->query("SELECT * FROM {$q}", PDO::FETCH_NUM);
        $grup = [];
        $adet = 0;
        while (($satir = $st->fetch(PDO::FETCH_NUM)) !== false) {
            $vals = [];
            foreach ($satir as $i => $v) {
                if ($v === null) {
                    $vals[] = 'NULL';
                } elseif (isset($ikili[$i])) {
                    $vals[] = $v === '' ? "''" : '0x' . bin2hex((string)$v);
                } else {
                    $vals[] = $pdo->quote((string)$v);
                }
            }
            $grup[] = '(' . implode(',', $vals) . ')';
            $adet++;
            if (count($grup) >= 200) {
                $yaz("INSERT INTO {$q} VALUES\n" . implode(",\n", $grup) . ";\n");
                $grup = [];
            }
        }
        if ($grup) {
            $yaz("INSERT INTO {$q} VALUES\n" . implode(",\n", $grup) . ";\n");
        }
        $yaz("-- {$adet} satır\n\n");
    }
    $yaz("SET FOREIGN_KEY_CHECKS=1;\nSET UNIQUE_CHECKS=1;\n-- Yedek tamamlandı\n");
}

/** Sunucudaki mevcut yedek dosyaları (yeniden eskiye). */
function yedek_liste(): array
{
    try {
        $dir = yedek_klasoru();
    } catch (Throwable $e) {
        return [];
    }
    $out = [];
    foreach (glob($dir . DIRECTORY_SEPARATOR . '*') ?: [] as $f) {
        if (!is_file($f) || !preg_match('/^(db|dosyalar)_.*\.(sql\.gz|zip|tar\.gz)$/', basename($f))) {
            continue;
        }
        $out[] = [
            'ad' => basename($f),
            'tur' => str_starts_with(basename($f), 'db_') ? 'Veritabanı' : 'Fotoğraflar',
            'boyut' => filesize($f),
            'tarih' => date('Y-m-d H:i:s', (int)filemtime($f)),
        ];
    }
    usort($out, static fn($a, $b) => strcmp($b['tarih'], $a['tarih']));
    return $out;
}
