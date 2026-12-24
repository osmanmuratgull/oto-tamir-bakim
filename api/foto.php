<?php
declare(strict_types=1);

/**
 * Fotoğraf açıklaması düzenleme ve silme (yumuşak silme; dosya diskte kalır).
 */

require_once __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_lib.php';
$user = require_auth();

$action = $_GET['action'] ?? '';

try {
    $pdo = db();
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(['ok' => false, 'error' => 'POST gerekli'], 405);
    }
    $body = read_json_body();
    $id = (int)($body['id'] ?? 0);

    $s = $pdo->prepare('SELECT * FROM fotograflar WHERE id = ? AND silindi_at IS NULL');
    $s->execute([$id]);
    $foto = $s->fetch();
    if (!$foto) {
        json_response(['ok' => false, 'error' => 'Fotoğraf bulunamadı'], 404);
    }

    if ($action === 'update') {
        $aciklama = foto_aciklama_temizle($body['aciklama'] ?? '');
        $pdo->prepare('UPDATE fotograflar SET aciklama = ? WHERE id = ?')->execute([$aciklama, $id]);
        audit_log('foto_aciklama', 'arac', (int)$foto['arac_id'], ['foto_id' => $id]);
        json_response(['ok' => true, 'aciklama' => $aciklama]);
    }

    if ($action === 'delete') {
        // Admin her fotoğrafı, personel yalnızca kendi yüklediğini silebilir
        $sahibi = $foto['user_id'] !== null && (int)$foto['user_id'] === (int)$user['id'];
        if ($user['rol'] !== 'admin' && !$sahibi) {
            json_response(['ok' => false, 'error' => 'Bu fotoğrafı silme yetkiniz yok', 'kod' => 'yetki'], 403);
        }
        $pdo->prepare('UPDATE fotograflar SET silindi_at = NOW() WHERE id = ?')->execute([$id]);
        audit_log('foto_sil', 'arac', (int)$foto['arac_id'], ['foto_id' => $id, 'islem_id' => $foto['islem_id']]);
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'error' => 'Geçersiz istek'], 400);
} catch (Throwable $e) {
    handle_exception($e);
}
