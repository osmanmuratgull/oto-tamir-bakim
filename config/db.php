<?php
declare(strict_types=1);

/**
 * Ayarlar: config/config.local.php dosyası varsa oradaki değerler önceliklidir
 * (bu dosya sürüm kontrolüne girmez; örnek için config.local.example.php).
 */
if (is_file(__DIR__ . '/config.local.php')) {
    require_once __DIR__ . '/config.local.php';
}

defined('DB_HOST') || define('DB_HOST', '127.0.0.1');
defined('DB_NAME') || define('DB_NAME', 'bakim');
defined('DB_USER') || define('DB_USER', 'root');
defined('DB_PASS') || define('DB_PASS', '');
defined('DB_CHARSET') || define('DB_CHARSET', 'utf8mb4');

/** true ise API hata detayını istemciye de döndürür (yalnızca geliştirme). */
defined('APP_DEBUG') || define('APP_DEBUG', false);
/** Oturum boşta kalma süresi (saniye). */
defined('SESSION_IDLE_SECONDS') || define('SESSION_IDLE_SECONDS', 60 * 60 * 10);
/** Girişte kilitlenme: bu kadar hatalı denemeden sonra... */
defined('LOGIN_MAX_FAILS') || define('LOGIN_MAX_FAILS', 5);
/** ...bu süre (saniye) boyunca yeni deneme engellenir. */
defined('LOGIN_LOCK_SECONDS') || define('LOGIN_LOCK_SECONDS', 15 * 60);

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = 'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=' . DB_CHARSET;
    $pdo = new PDO($dsn, DB_USER, DB_PASS, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    return $pdo;
}

function app_root(): string
{
    return dirname(__DIR__);
}

function uploads_dir(): string
{
    return app_root() . DIRECTORY_SEPARATOR . 'uploads';
}

function storage_dir(): string
{
    $dir = app_root() . DIRECTORY_SEPARATOR . 'storage';
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }
    return $dir;
}

function normalize_plaka(string $plaka): string
{
    $plaka = mb_strtoupper(trim($plaka), 'UTF-8');
    $plaka = preg_replace('/\s+/u', '', $plaka) ?? '';
    $plaka = str_replace(['-', '_', '.'], '', $plaka);
    return $plaka;
}
