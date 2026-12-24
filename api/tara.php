<?php
declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';
require_auth();

/**
 * Birleşik QR / barkod çözümleyici:
 * 1) BAKIM:xxxx veya etiket kodu → araç
 * 2) birim fiyat barkodu → ürün
 */
try {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        json_response(['ok' => false, 'error' => 'GET gerekli'], 405);
    }

    $raw = trim((string)($_GET['kod'] ?? ''));
    if ($raw === '') {
        json_response(['ok' => false, 'error' => 'Kod gerekli'], 422);
    }

    $pdo = db();
    $kod = $raw;
    if (stripos($kod, 'BAKIM:') === 0) {
        $kod = substr($kod, 6);
    }
    $etiketKod = strtoupper(preg_replace('/[^A-Z0-9]/i', '', $kod) ?? '');
    $barkod = preg_replace('/\s+/', '', $raw) ?? '';

    if ($etiketKod !== '') {
        $stmt = $pdo->prepare(
            'SELECT e.*, a.plaka, a.marka_model
             FROM etiketler e
             LEFT JOIN araclar a ON a.id = e.arac_id
             WHERE e.kod = ?
             LIMIT 1'
        );
        $stmt->execute([$etiketKod]);
        $e = $stmt->fetch();
        if ($e && $e['cikarildi_at'] === null && $e['arac_id']) {
            json_response([
                'ok' => true,
                'tur' => 'etiket',
                'arac_id' => (int)$e['arac_id'],
                'etiket' => $e,
            ]);
        }
    }

    $f = $pdo->prepare('SELECT * FROM birim_fiyatlar WHERE barkod = ? AND aktif = 1 LIMIT 1');
    $f->execute([$barkod]);
    $item = $f->fetch();
    if ($item) {
        json_response(['ok' => true, 'tur' => 'fiyat', 'item' => $item]);
    }

    // Ham kod etiket olarak da dene
    if ($etiketKod !== '' && $etiketKod !== strtoupper($barkod)) {
        $stmt = $pdo->prepare('SELECT e.* FROM etiketler e WHERE e.kod = ? LIMIT 1');
        $stmt->execute([$etiketKod]);
        $e = $stmt->fetch();
        if ($e && $e['cikarildi_at'] === null && $e['arac_id']) {
            json_response([
                'ok' => true,
                'tur' => 'etiket',
                'arac_id' => (int)$e['arac_id'],
                'etiket' => $e,
            ]);
        }
    }

    json_response(['ok' => false, 'error' => 'Kod eşleşmedi (etiket veya barkod)'], 404);
} catch (Throwable $e) {
    handle_exception($e);
}
