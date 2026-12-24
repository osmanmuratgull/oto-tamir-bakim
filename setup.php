<?php
declare(strict_types=1);

/**
 * Kurulum / güncelleme: veritabanını oluşturur, şemayı ve migration'ları uygular.
 * Tarayıcıdan: http://localhost/bakim/setup.php
 *
 * Güvenlik:
 *  - Yalnızca bu bilgisayardan (localhost) çalışır.
 *  - Başarılı olunca storage/setup.lock yazılır; tekrar çalıştırmak için o dosyayı silin.
 *  - Mevcut admin şifresini ASLA sıfırlamaz.
 */

require_once __DIR__ . '/config/db.php';

header('Content-Type: text/html; charset=utf-8');

$remote = $_SERVER['REMOTE_ADDR'] ?? '';
if (!in_array($remote, ['127.0.0.1', '::1'], true)) {
    http_response_code(403);
    exit('<h1>403</h1><p>Kurulum yalnızca sunucu bilgisayarından çalıştırılabilir.</p>');
}

$lockFile = storage_dir() . DIRECTORY_SEPARATOR . 'setup.lock';
if (is_file($lockFile)) {
    http_response_code(403);
    exit('<h1>Kurulum zaten tamamlanmış</h1><p>Yeniden çalıştırmak için <code>storage/setup.lock</code> dosyasını silin.</p>');
}

/** SQL dosyasını ifadelere böler (yorum satırları temizlenir). */
function sql_statements(string $path): array
{
    $sql = file_get_contents($path);
    if ($sql === false) {
        throw new RuntimeException(basename($path) . ' okunamadı');
    }
    $out = [];
    foreach (preg_split('/;\s*\n/', $sql) ?: [] as $part) {
        $clean = trim(preg_replace('/^--.*$/m', '', $part) ?? $part);
        if ($clean !== '') {
            $out[] = $clean;
        }
    }
    return $out;
}

$warnings = [];
$generatedPass = null;

try {
    $pdo = new PDO('mysql:host=' . DB_HOST . ';charset=' . DB_CHARSET, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::MYSQL_ATTR_USE_BUFFERED_QUERY => true,
    ]);

    $dbName = DB_NAME;
    $pdo->exec("CREATE DATABASE IF NOT EXISTS `{$dbName}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $pdo->exec("USE `{$dbName}`");

    // 1) Ana şema
    foreach (sql_statements(__DIR__ . '/sql/schema.sql') as $stmt) {
        if (preg_match('/^(CREATE DATABASE|USE)\b/i', $stmt)) {
            continue;
        }
        $pdo->exec($stmt);
    }

    // 2) Migration'lar (numara sırasıyla)
    $files = glob(__DIR__ . '/sql/migrate_v*.sql') ?: [];
    natsort($files);
    foreach ($files as $file) {
        foreach (sql_statements($file) as $stmt) {
            if (preg_match('/^(USE|SET|PREPARE|EXECUTE|DEALLOCATE)\b/i', $stmt)) {
                continue;
            }
            try {
                $pdo->exec($stmt);
            } catch (Throwable $ex) {
                // Tekrar çalıştırmada "zaten var" türü hataları sessizce geç
                if (preg_match('/Duplicate|already exists/i', $ex->getMessage())) {
                    continue;
                }
                $warnings[] = basename($file) . ': ' . $ex->getMessage();
            }
        }
    }

    // 3) Admin kullanıcısı (varsa dokunma)
    $find = $pdo->prepare('SELECT id, sifre_hash FROM users WHERE kullanici_adi = ?');
    $find->execute(['admin']);
    $admin = $find->fetch();

    if (!$admin) {
        $alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        $generatedPass = '';
        for ($i = 0; $i < 12; $i++) {
            $generatedPass .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        }
        $pdo->prepare(
            'INSERT INTO users (kullanici_adi, sifre_hash, ad, rol, aktif, sifre_degistirmeli) VALUES (?, ?, ?, ?, 1, 1)'
        )->execute(['admin', password_hash($generatedPass, PASSWORD_DEFAULT), 'Yönetici', 'admin']);
    } elseif (password_verify('admin123', (string)$admin['sifre_hash'])) {
        // Eski varsayılan şifre hâlâ geçerliyse ilk girişte değiştirmeye zorla
        $pdo->prepare('UPDATE users SET sifre_degistirmeli = 1 WHERE id = ?')->execute([(int)$admin['id']]);
    }

    // 4) Örnek birim fiyatlar (tablo boşsa)
    $countFiyat = (int)$pdo->query('SELECT COUNT(*) FROM birim_fiyatlar')->fetchColumn();
    if ($countFiyat === 0) {
        $seed = $pdo->prepare('INSERT INTO birim_fiyatlar (ad, fiyat, birim, aktif) VALUES (?, ?, ?, 1)');
        foreach ([
            ['Motor Yağı Değişimi', 1500.00, 'işlem'],
            ['Yağ Filtresi', 250.00, 'adet'],
            ['Hava Filtresi', 350.00, 'adet'],
            ['Polen Filtresi', 400.00, 'adet'],
            ['Genel Bakım', 2000.00, 'işlem'],
        ] as $row) {
            $seed->execute($row);
        }
    }

    // 5) Klasörler
    $uploads = uploads_dir() . DIRECTORY_SEPARATOR . 'araclar';
    if (!is_dir($uploads)) {
        mkdir($uploads, 0775, true);
    }
    $logs = storage_dir() . DIRECTORY_SEPARATOR . 'logs';
    if (!is_dir($logs)) {
        mkdir($logs, 0775, true);
    }
    file_put_contents(storage_dir() . DIRECTORY_SEPARATOR . '.htaccess', "Require all denied\n");

    file_put_contents($lockFile, date('c') . "\n");

    echo '<h1>Kurulum tamam</h1>';
    if ($generatedPass !== null) {
        echo '<p>Yönetici hesabı oluşturuldu:</p>';
        echo '<p>Kullanıcı: <strong>admin</strong><br>Geçici şifre: <strong style="font-size:1.3em">'
            . htmlspecialchars($generatedPass, ENT_QUOTES, 'UTF-8') . '</strong></p>';
        echo '<p style="color:#a00">Bu şifre yalnızca şimdi gösterilir. İlk girişte değiştirmeniz istenecek.</p>';
    } else {
        echo '<p>Mevcut kullanıcılar korundu. Eski varsayılan şifre kullanılıyorsa ilk girişte değiştirmeniz istenecek.</p>';
    }
    if ($warnings) {
        echo '<h3>Uyarılar</h3><pre>' . htmlspecialchars(implode("\n", $warnings), ENT_QUOTES, 'UTF-8') . '</pre>';
    }
    echo '<p><a href="public/">Uygulamaya git</a></p>';
} catch (Throwable $e) {
    http_response_code(500);
    echo '<h1>Kurulum hatası</h1>';
    echo '<pre>' . htmlspecialchars($e->getMessage(), ENT_QUOTES, 'UTF-8') . '</pre>';
}
