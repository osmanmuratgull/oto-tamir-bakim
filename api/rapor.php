<?php
declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_lib.php';
$user = require_auth();
require_role($user, 'admin');

$action = $_GET['action'] ?? 'ozet';

try {
    $pdo = db();

    if ($action === 'ozet' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $gun = min(365, max(7, (int)($_GET['gun'] ?? 30)));

        $topTip = $pdo->prepare(
            "SELECT tip, COUNT(*) AS adet, COALESCE(SUM(tutar),0) AS tutar
             FROM islemler
             WHERE silindi_at IS NULL AND created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
             GROUP BY tip
             ORDER BY adet DESC"
        );
        $topTip->execute([$gun]);

        $topFiyat = $pdo->prepare(
            "SELECT COALESCE(b.ad, i.aciklama, i.tip) AS ad,
                    COUNT(*) AS adet,
                    COALESCE(SUM(i.tutar),0) AS tutar
             FROM islemler i
             LEFT JOIN birim_fiyatlar b ON b.id = i.birim_fiyat_id
             WHERE i.silindi_at IS NULL AND i.created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
             GROUP BY ad
             ORDER BY adet DESC
             LIMIT 15"
        );
        $topFiyat->execute([$gun]);

        $risk = $pdo->query(
            "SELECT i.*, a.plaka, a.marka_model, COALESCE(mu.ad, a.musteri_adi) AS musteri_adi, COALESCE(mu.telefon, a.telefon) AS telefon, b.ad AS birim_fiyat_ad,
                    DATEDIFF(i.garanti_bitis, CURDATE()) AS kalan_gun,
                    CASE
                      WHEN i.garanti_bitis < CURDATE() THEN 'yuksek'
                      WHEN i.garanti_bitis <= DATE_ADD(CURDATE(), INTERVAL 7 DAY) THEN 'orta'
                      WHEN i.garanti_bitis <= DATE_ADD(CURDATE(), INTERVAL 30 DAY) THEN 'dusuk'
                      ELSE 'normal'
                    END AS risk
             FROM islemler i
             INNER JOIN araclar a ON a.id = i.arac_id
             LEFT JOIN musteriler mu ON mu.id = a.musteri_id
             LEFT JOIN birim_fiyatlar b ON b.id = i.birim_fiyat_id
             WHERE i.silindi_at IS NULL AND i.garanti_bitis IS NOT NULL
               AND i.garanti_bitis <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
             ORDER BY i.garanti_bitis ASC
             LIMIT 150"
        )->fetchAll();

        $riskCounts = ['yuksek' => 0, 'orta' => 0, 'dusuk' => 0];
        foreach ($risk as $r) {
            if (isset($riskCounts[$r['risk']])) {
                $riskCounts[$r['risk']]++;
            }
        }

        // Finans: dönem tahsilatı, bugünkü kasa, açık alacaklar
        $ayar = ayar_hepsi($pdo);
        $kdv = (float)$ayar['kdv_orani'];

        $tah = $pdo->prepare(
            "SELECT yontem, COUNT(*) AS adet, COALESCE(SUM(tutar),0) AS tutar
             FROM odemeler WHERE iptal_at IS NULL AND created_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
             GROUP BY yontem"
        );
        $tah->execute([$gun]);
        $tahsilat = $tah->fetchAll();

        $bugun = $pdo->query(
            "SELECT yontem, COUNT(*) AS adet, COALESCE(SUM(tutar),0) AS tutar
             FROM odemeler WHERE iptal_at IS NULL AND created_at >= CURDATE()
             GROUP BY yontem"
        )->fetchAll();

        $emirRows = $pdo->query(
            "SELECT e.id, e.no, e.durum, e.indirim, e.created_at, a.plaka,
                    COALESCE(m.ad, a.musteri_adi) AS musteri_adi, COALESCE(m.telefon, a.telefon) AS telefon,
                    it.ara_toplam, od.odenen
             FROM is_emirleri e
             INNER JOIN araclar a ON a.id = e.arac_id
             LEFT JOIN musteriler m ON m.id = a.musteri_id
             " . isemri_toplam_join()
        )->fetchAll();
        $alacaklar = [];
        $acikToplam = 0.0;
        foreach ($emirRows as $r) {
            $f = isemri_satir_finans($r, $kdv);
            if ($f['kalan'] > 0.004) {
                $acikToplam += $f['kalan'];
                $alacaklar[] = $f;
            }
        }
        usort($alacaklar, fn($x, $y) => $y['kalan'] <=> $x['kalan']);

        json_response([
            'ok' => true,
            'finans' => [
                'tahsilat' => $tahsilat,
                'bugun' => $bugun,
                'acik_toplam' => round($acikToplam, 2),
                'acik_adet' => count($alacaklar),
                'alacaklar' => array_slice($alacaklar, 0, 20),
            ],
            'gun' => $gun,
            'top_tip' => $topTip->fetchAll(),
            'top_islem' => $topFiyat->fetchAll(),
            'garanti_risk' => $risk,
            'risk_ozet' => $riskCounts,
        ]);
    }

    json_response(['ok' => false, 'error' => 'Geçersiz istek'], 400);
} catch (Throwable $e) {
    handle_exception($e);
}
