<?php
declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_lib.php';
$user = require_auth();

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        json_response(['ok' => false, 'error' => 'POST gerekli'], 405);
    }

    $aracId = (int)($_POST['arac_id'] ?? 0);
    if ($aracId <= 0) {
        json_response(['ok' => false, 'error' => 'Araç gerekli'], 422);
    }

    $pdo = db();
    $check = $pdo->prepare('SELECT id FROM araclar WHERE id = ?');
    $check->execute([$aracId]);
    if (!$check->fetch()) {
        json_response(['ok' => false, 'error' => 'Araç bulunamadı'], 404);
    }

    // İsteğe bağlı: fotoğrafı bir işleme bağla
    $islemId = null;
    if (!empty($_POST['islem_id'])) {
        $is = $pdo->prepare('SELECT id, arac_id FROM islemler WHERE id = ? AND silindi_at IS NULL');
        $is->execute([(int)$_POST['islem_id']]);
        $islem = $is->fetch();
        if (!$islem || (int)$islem['arac_id'] !== $aracId) {
            json_response(['ok' => false, 'error' => 'İşlem bu araca ait değil'], 422);
        }
        $islemId = (int)$islem['id'];
    }
    $aciklama = foto_aciklama_temizle($_POST['aciklama'] ?? '');

    if (empty($_FILES['foto']) || !is_uploaded_file($_FILES['foto']['tmp_name'])) {
        json_response(['ok' => false, 'error' => 'Fotoğraf gerekli'], 422);
    }

    $file = $_FILES['foto'];
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        json_response(['ok' => false, 'error' => 'Yükleme hatası'], 400);
    }
    if (($file['size'] ?? 0) > 8 * 1024 * 1024) {
        json_response(['ok' => false, 'error' => 'Dosya çok büyük (max 8MB)'], 413);
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($file['tmp_name']) ?: '';
    $map = [
        'image/jpeg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/gif' => 'gif',
    ];
    if (!isset($map[$mime])) {
        json_response(['ok' => false, 'error' => 'Sadece görsel dosyalar'], 415);
    }

    $dir = uploads_dir() . DIRECTORY_SEPARATOR . 'araclar' . DIRECTORY_SEPARATOR . $aracId;
    if (!is_dir($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) {
        json_response(['ok' => false, 'error' => 'Klasör oluşturulamadı'], 500);
    }

    $name = date('YmdHis') . '_' . bin2hex(random_bytes(4)) . '.' . $map[$mime];
    $dest = $dir . DIRECTORY_SEPARATOR . $name;
    if (!move_uploaded_file($file['tmp_name'], $dest)) {
        json_response(['ok' => false, 'error' => 'Kayıt başarısız'], 500);
    }

    $rel = 'uploads/araclar/' . $aracId . '/' . $name;
    $stmt = $pdo->prepare('INSERT INTO fotograflar (arac_id, islem_id, dosya_yolu, aciklama, user_id) VALUES (?, ?, ?, ?, ?)');
    $stmt->execute([$aracId, $islemId, $rel, $aciklama, $user['id']]);
    $id = (int)$pdo->lastInsertId();
    $pdo->prepare('UPDATE araclar SET updated_at = NOW() WHERE id = ?')->execute([$aracId]);
    audit_log('foto_ekle', 'arac', $aracId, ['foto_id' => $id, 'islem_id' => $islemId]);

    json_response([
        'ok' => true,
        'foto' => [
            'id' => $id,
            'islem_id' => $islemId,
            'aciklama' => $aciklama,
            'dosya_yolu' => $rel,
            'url' => '../' . $rel,
        ],
    ], 201);
} catch (Throwable $e) {
    handle_exception($e);
}
