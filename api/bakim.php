<?php
declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_lib.php';
$user = require_auth();

$action = $_GET['action'] ?? 'list';

try {
    $pdo = db();

    // Bakım planı olan araçlar (aciliyete göre sıralı)
    if ($action === 'list' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $aralik = (string)($_GET['aralik'] ?? 'ay');
        $items = bakim_liste($pdo);
        $items = array_values(array_filter($items, static function (array $r) use ($aralik): bool {
            return match ($aralik) {
                'gecikmis' => $r['durum'] === 'gecikmis',
                'hafta' => $r['durum'] === 'gecikmis' || ($r['gun'] !== null && $r['gun'] <= 7) || ($r['kalan_km'] !== null && $r['kalan_km'] <= 300),
                'ay' => $r['durum'] !== 'planli',
                default => true,
            };
        }));
        json_response(['ok' => true, 'items' => $items]);
    }

    // Ana sayfa özeti
    if ($action === 'ozet' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $gecikmis = 0;
        $yaklasan = 0;
        $bekleyen = 0;
        foreach (bakim_liste($pdo) as $r) {
            if ($r['durum'] === 'gecikmis') {
                $gecikmis++;
            } elseif ($r['durum'] === 'yaklasiyor') {
                $yaklasan++;
            }
            if ($r['durum'] !== 'planli' && empty($r['hatirlatma_at'])) {
                $bekleyen++;
            }
        }
        json_response(['ok' => true, 'gecikmis' => $gecikmis, 'yaklasan' => $yaklasan, 'hatirlatilmamis' => $bekleyen]);
    }

    // Bakım planı kaydet / temizle
    if ($action === 'plan' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $body = read_json_body();
        $id = (int)($body['arac_id'] ?? 0);
        $st = $pdo->prepare('SELECT id, plaka, km, sonraki_bakim_tarihi, sonraki_bakim_km, bakim_notu FROM araclar WHERE id = ?');
        $st->execute([$id]);
        $arac = $st->fetch();
        if (!$arac) {
            json_response(['ok' => false, 'error' => 'Araç bulunamadı'], 404);
        }

        $km = bakim_int($body['km'] ?? null, 'Km');
        $sonrakiKm = bakim_int($body['sonraki_bakim_km'] ?? null, 'Sonraki bakım km');
        $tarih = trim((string)($body['sonraki_bakim_tarihi'] ?? ''));
        if ($tarih !== '') {
            $d = DateTime::createFromFormat('Y-m-d', $tarih);
            if (!$d || $d->format('Y-m-d') !== $tarih) {
                json_response(['ok' => false, 'error' => 'Tarih geçersiz'], 422);
            }
            if ($d->format('Y') > (int)date('Y') + 10) {
                json_response(['ok' => false, 'error' => 'Tarih çok ileride'], 422);
            }
        }
        $not = mb_substr(trim((string)($body['bakim_notu'] ?? '')), 0, 120);

        $km = $km ?? ($arac['km'] !== null ? (int)$arac['km'] : null);
        if ($km !== null && $sonrakiKm !== null && $sonrakiKm <= $km && !empty($body['sonraki_bakim_km'])) {
            json_response(['ok' => false, 'error' => 'Sonraki bakım km, mevcut km\'den büyük olmalı'], 422);
        }

        $pdo->prepare(
            'UPDATE araclar SET km = ?, sonraki_bakim_tarihi = ?, sonraki_bakim_km = ?, bakim_notu = ?, hatirlatma_at = NULL WHERE id = ?'
        )->execute([$km, $tarih !== '' ? $tarih : null, $sonrakiKm, $not, $id]);

        audit_log('bakim_plan', 'arac', $id, [
            'plaka' => $arac['plaka'],
            'km' => $km,
            'tarih' => $tarih !== '' ? $tarih : null,
            'sonraki_km' => $sonrakiKm,
            'not' => $not,
        ]);
        json_response(['ok' => true]);
    }

    // Müşteriye hatırlatma gönderildi olarak işaretle
    if ($action === 'hatirlatildi' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $body = read_json_body();
        $id = (int)($body['arac_id'] ?? 0);
        $upd = $pdo->prepare('UPDATE araclar SET hatirlatma_at = NOW() WHERE id = ?');
        $upd->execute([$id]);
        if ($upd->rowCount() === 0) {
            json_response(['ok' => false, 'error' => 'Araç bulunamadı'], 404);
        }
        audit_log('bakim_hatirlatma', 'arac', $id, []);
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'error' => 'Geçersiz istek'], 400);
} catch (Throwable $e) {
    handle_exception($e);
}

function bakim_int(mixed $v, string $ad): ?int
{
    if ($v === null || $v === '') {
        return null;
    }
    if (!is_numeric($v) || (float)$v < 0 || (float)$v > 3000000) {
        json_response(['ok' => false, 'error' => "{$ad} geçersiz"], 422);
    }
    return (int)round((float)$v);
}

/** Planı olan tüm araçlar; durum: gecikmis | yaklasiyor | planli */
function bakim_liste(PDO $pdo): array
{
    $rows = $pdo->query(
        "SELECT a.id, a.plaka, a.marka_model, a.km, a.sonraki_bakim_tarihi, a.sonraki_bakim_km, a.bakim_notu, a.hatirlatma_at,
                COALESCE(m.ad, a.musteri_adi) AS musteri_adi, COALESCE(m.telefon, a.telefon) AS telefon,
                DATEDIFF(a.sonraki_bakim_tarihi, CURDATE()) AS gun
         FROM araclar a LEFT JOIN musteriler m ON m.id = a.musteri_id
         WHERE a.sonraki_bakim_tarihi IS NOT NULL OR a.sonraki_bakim_km IS NOT NULL"
    )->fetchAll();

    $out = [];
    foreach ($rows as $r) {
        $gun = $r['gun'] !== null ? (int)$r['gun'] : null;
        $kalanKm = ($r['sonraki_bakim_km'] !== null && $r['km'] !== null) ? (int)$r['sonraki_bakim_km'] - (int)$r['km'] : null;
        if (($gun !== null && $gun < 0) || ($kalanKm !== null && $kalanKm <= 0)) {
            $durum = 'gecikmis';
        } elseif (($gun !== null && $gun <= 30) || ($kalanKm !== null && $kalanKm <= 1000)) {
            $durum = 'yaklasiyor';
        } else {
            $durum = 'planli';
        }
        $r['gun'] = $gun;
        $r['kalan_km'] = $kalanKm;
        $r['durum'] = $durum;
        $out[] = $r;
    }
    usort($out, static function (array $a, array $b): int {
        $ka = $a['gun'] ?? ($a['kalan_km'] !== null ? (int)floor($a['kalan_km'] / 40) : 99999);
        $kb = $b['gun'] ?? ($b['kalan_km'] !== null ? (int)floor($b['kalan_km'] / 40) : 99999);
        return $ka <=> $kb;
    });
    return $out;
}
