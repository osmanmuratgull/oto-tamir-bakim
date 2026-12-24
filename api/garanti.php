<?php
declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';
require_auth();

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        json_response(['ok' => false, 'error' => 'GET gerekli'], 405);
    }

    $gun = min(90, max(1, (int)($_GET['gun'] ?? 7)));
    $pdo = db();

    $yaklasan = $pdo->prepare(
        'SELECT i.*, a.plaka, a.marka_model, COALESCE(mu.ad, a.musteri_adi) AS musteri_adi, b.ad AS birim_fiyat_ad,
                DATEDIFF(i.garanti_bitis, CURDATE()) AS kalan_gun
         FROM islemler i
         INNER JOIN araclar a ON a.id = i.arac_id
         LEFT JOIN musteriler mu ON mu.id = a.musteri_id
         LEFT JOIN birim_fiyatlar b ON b.id = i.birim_fiyat_id
         WHERE i.silindi_at IS NULL AND i.garanti_bitis IS NOT NULL
           AND i.garanti_bitis >= CURDATE()
           AND i.garanti_bitis <= DATE_ADD(CURDATE(), INTERVAL ? DAY)
         ORDER BY i.garanti_bitis ASC
         LIMIT 100'
    );
    $yaklasan->execute([$gun]);

    $dolmus = $pdo->query(
        'SELECT i.*, a.plaka, a.marka_model, COALESCE(mu.ad, a.musteri_adi) AS musteri_adi, b.ad AS birim_fiyat_ad,
                DATEDIFF(CURDATE(), i.garanti_bitis) AS gecen_gun
         FROM islemler i
         INNER JOIN araclar a ON a.id = i.arac_id
         LEFT JOIN musteriler mu ON mu.id = a.musteri_id
         LEFT JOIN birim_fiyatlar b ON b.id = i.birim_fiyat_id
         WHERE i.silindi_at IS NULL AND i.garanti_bitis IS NOT NULL
           AND i.garanti_bitis < CURDATE()
         ORDER BY i.garanti_bitis DESC
         LIMIT 100'
    )->fetchAll();

    json_response([
        'ok' => true,
        'gun' => $gun,
        'yaklasan' => $yaklasan->fetchAll(),
        'dolmus' => $dolmus,
    ]);
} catch (Throwable $e) {
    handle_exception($e);
}
