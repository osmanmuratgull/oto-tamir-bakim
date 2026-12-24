<?php
declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';
$user = require_auth();

$action = $_GET['action'] ?? 'list';

try {
    $pdo = db();

    if ($action === 'list' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $all = isset($_GET['all']) && $_GET['all'] === '1';
        $sql = $all
            ? 'SELECT * FROM birim_fiyatlar ORDER BY aktif DESC, ad ASC'
            : 'SELECT * FROM birim_fiyatlar WHERE aktif = 1 ORDER BY ad ASC';
        json_response(['ok' => true, 'items' => $pdo->query($sql)->fetchAll()]);
    }

    if ($action === 'lookup' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $kod = trim((string)($_GET['kod'] ?? ''));
        $kod = preg_replace('/\s+/', '', $kod) ?? '';
        if ($kod === '') {
            json_response(['ok' => false, 'error' => 'Kod gerekli'], 422);
        }
        $stmt = $pdo->prepare('SELECT * FROM birim_fiyatlar WHERE barkod = ? AND aktif = 1 LIMIT 1');
        $stmt->execute([$kod]);
        $item = $stmt->fetch();
        if (!$item) {
            json_response(['ok' => false, 'error' => 'Barkod bulunamadı'], 404);
        }
        json_response(['ok' => true, 'item' => $item, 'tur' => 'fiyat']);
    }

    if ($action === 'create' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        require_role($user, 'admin');
        $body = read_json_body();
        $ad = trim((string)($body['ad'] ?? ''));
        $fiyat = (float)($body['fiyat'] ?? 0);
        $birim = trim((string)($body['birim'] ?? 'adet'));
        $barkod = trim((string)($body['barkod'] ?? ''));
        if ($ad === '') {
            json_response(['ok' => false, 'error' => 'Ad gerekli'], 422);
        }
        $stmt = $pdo->prepare('INSERT INTO birim_fiyatlar (ad, fiyat, birim, barkod, aktif) VALUES (?, ?, ?, ?, 1)');
        $stmt->execute([
            $ad,
            $fiyat,
            $birim !== '' ? $birim : 'adet',
            $barkod !== '' ? $barkod : null,
        ]);
        $id = (int)$pdo->lastInsertId();
        audit_log('fiyat_olustur', 'fiyat', $id, ['ad' => $ad, 'fiyat' => $fiyat]);
        $row = $pdo->prepare('SELECT * FROM birim_fiyatlar WHERE id = ?');
        $row->execute([$id]);
        json_response(['ok' => true, 'item' => $row->fetch()], 201);
    }

    if ($action === 'update' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        require_role($user, 'admin');
        $body = read_json_body();
        $id = (int)($body['id'] ?? 0);
        $ad = trim((string)($body['ad'] ?? ''));
        $fiyat = (float)($body['fiyat'] ?? 0);
        $birim = trim((string)($body['birim'] ?? 'adet'));
        $barkod = trim((string)($body['barkod'] ?? ''));
        $aktif = isset($body['aktif']) ? (int)(bool)$body['aktif'] : 1;
        if ($id <= 0 || $ad === '') {
            json_response(['ok' => false, 'error' => 'Geçersiz veri'], 422);
        }
        $old = $pdo->prepare('SELECT ad, fiyat, birim, barkod, aktif FROM birim_fiyatlar WHERE id = ?');
        $old->execute([$id]);
        $eski = $old->fetch();
        if (!$eski) {
            json_response(['ok' => false, 'error' => 'Birim fiyat bulunamadı'], 404);
        }
        $stmt = $pdo->prepare('UPDATE birim_fiyatlar SET ad = ?, fiyat = ?, birim = ?, barkod = ?, aktif = ? WHERE id = ?');
        $stmt->execute([$ad, $fiyat, $birim, $barkod !== '' ? $barkod : null, $aktif, $id]);
        audit_log('fiyat_guncelle', 'fiyat', $id, [
            'ad' => $ad,
            'eski_fiyat' => $eski['fiyat'],
            'yeni_fiyat' => number_format($fiyat, 2, '.', ''),
            'aktif' => $aktif,
        ]);
        $row = $pdo->prepare('SELECT * FROM birim_fiyatlar WHERE id = ?');
        $row->execute([$id]);
        json_response(['ok' => true, 'item' => $row->fetch()]);
    }

    if ($action === 'delete' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        require_role($user, 'admin');
        $body = read_json_body();
        $id = (int)($body['id'] ?? 0);
        $pdo->prepare('UPDATE birim_fiyatlar SET aktif = 0 WHERE id = ?')->execute([$id]);
        audit_log('fiyat_pasif', 'fiyat', $id);
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'error' => 'Geçersiz istek'], 400);
} catch (Throwable $e) {
    handle_exception($e);
}
