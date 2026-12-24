<?php
declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_lib.php';
$user = require_auth();

$action = $_GET['action'] ?? 'create';
const ODEME_YONTEMLERI = ['nakit', 'kart', 'havale', 'diger'];

try {
    $pdo = db();
    $method = $_SERVER['REQUEST_METHOD'];

    if ($action === 'create' && $method === 'POST') {
        $body = read_json_body();
        $emirId = (int)($body['is_emri_id'] ?? 0);
        $tutar = round((float)($body['tutar'] ?? 0), 2);
        $yontem = (string)($body['yontem'] ?? 'nakit');
        $aciklama = mb_substr(trim((string)($body['aciklama'] ?? '')), 0, 255);

        if ($tutar <= 0 || $tutar > 9999999) {
            json_response(['ok' => false, 'error' => 'Geçerli bir tutar girin'], 422);
        }
        if (!in_array($yontem, ODEME_YONTEMLERI, true)) {
            json_response(['ok' => false, 'error' => 'Geçersiz ödeme yöntemi'], 422);
        }

        $e = $pdo->prepare('SELECT id, no, arac_id FROM is_emirleri WHERE id = ?');
        $e->execute([$emirId]);
        $emir = $e->fetch();
        if (!$emir) {
            json_response(['ok' => false, 'error' => 'İş emri bulunamadı'], 404);
        }

        // Aynı kullanıcıdan art arda gelen aynı ödemeyi (çift tıklama / yeniden deneme) engelle
        $dup = $pdo->prepare(
            'SELECT id FROM odemeler WHERE is_emri_id = ? AND user_id = ? AND tutar = ? AND yontem = ?
             AND iptal_at IS NULL AND created_at >= (NOW() - INTERVAL 10 SECOND) LIMIT 1'
        );
        $dup->execute([$emirId, $user['id'], $tutar, $yontem]);
        if ($dup->fetch()) {
            json_response(['ok' => false, 'error' => 'Aynı ödeme az önce kaydedildi'], 409);
        }

        $pdo->prepare(
            'INSERT INTO odemeler (is_emri_id, tutar, yontem, aciklama, user_id) VALUES (?, ?, ?, ?, ?)'
        )->execute([$emirId, $tutar, $yontem, $aciklama, $user['id']]);
        $id = (int)$pdo->lastInsertId();
        $pdo->prepare('UPDATE araclar SET updated_at = NOW() WHERE id = ?')->execute([(int)$emir['arac_id']]);
        audit_log('odeme_al', 'odeme', $id, ['is_emri_id' => $emirId, 'no' => $emir['no'], 'tutar' => $tutar, 'yontem' => $yontem]);

        json_response(['ok' => true, 'id' => $id, 'ozet' => isemri_ozet($pdo, $emirId)], 201);
    }

    if ($action === 'cancel' && $method === 'POST') {
        require_role($user, 'admin');
        $body = read_json_body();
        $id = (int)($body['id'] ?? 0);
        $neden = mb_substr(trim((string)($body['neden'] ?? '')), 0, 255);
        if ($neden === '') {
            json_response(['ok' => false, 'error' => 'İptal nedeni gerekli'], 422);
        }

        $s = $pdo->prepare('SELECT * FROM odemeler WHERE id = ? AND iptal_at IS NULL');
        $s->execute([$id]);
        $o = $s->fetch();
        if (!$o) {
            json_response(['ok' => false, 'error' => 'Ödeme bulunamadı veya zaten iptal edilmiş'], 404);
        }

        $pdo->prepare('UPDATE odemeler SET iptal_at = NOW(), iptal_user_id = ?, iptal_neden = ? WHERE id = ?')
            ->execute([$user['id'], $neden, $id]);
        audit_log('odeme_iptal', 'odeme', $id, [
            'is_emri_id' => (int)$o['is_emri_id'],
            'tutar' => $o['tutar'],
            'yontem' => $o['yontem'],
            'neden' => $neden,
        ]);
        json_response(['ok' => true, 'ozet' => isemri_ozet($pdo, (int)$o['is_emri_id'])]);
    }

    json_response(['ok' => false, 'error' => 'Geçersiz istek'], 400);
} catch (Throwable $e) {
    handle_exception($e);
}
