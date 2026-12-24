<?php
declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_lib.php';
require_once __DIR__ . '/_yedek.php';
$user = require_auth();
require_role($user, 'admin');

$action = $_GET['action'] ?? 'durum';

try {
    if ($action === 'durum' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        json_response(['ok' => true, 'items' => array_slice(yedek_liste(), 0, 12)]);
    }

    // Anlık SQL yedeğini (gzip) indir — sunucu dışında bir kopya tutmak için
    if ($action === 'indir' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        audit_log('yedek_indir', 'yedek', null, []);
        @set_time_limit(120);
        while (ob_get_level() > 0) {
            ob_end_clean();
        }
        header('Content-Type: application/gzip');
        header('Content-Disposition: attachment; filename="bakim_yedek_' . date('Ymd_His') . '.sql.gz"');
        header('Cache-Control: no-store');
        $tmp = tempnam(sys_get_temp_dir(), 'bky');
        $gz = gzopen($tmp, 'wb6');
        yedek_db_dump(db(), static function (string $s) use ($gz): void {
            gzwrite($gz, $s);
        });
        gzclose($gz);
        header('Content-Length: ' . filesize($tmp));
        readfile($tmp);
        @unlink($tmp);
        exit;
    }

    json_response(['ok' => false, 'error' => 'Geçersiz istek'], 400);
} catch (Throwable $e) {
    handle_exception($e);
}
