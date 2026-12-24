<?php
declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_lib.php';
$user = require_auth();

$action = $_GET['action'] ?? 'list';

try {
    $pdo = db();
    $method = $_SERVER['REQUEST_METHOD'];

    if (($action === 'list' || $action === 'search') && $method === 'GET') {
        $q = trim((string)($_GET['q'] ?? ''));
        $limit = $action === 'search' ? 8 : min(100, max(1, (int)($_GET['limit'] ?? 50)));
        $offset = $action === 'search' ? 0 : max(0, (int)($_GET['offset'] ?? 0));

        $where = '1=1';
        $params = [];
        if ($q !== '') {
            $like = '%' . str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $q) . '%';
            $where = '(m.ad LIKE ? OR m.telefon LIKE ? OR m.email LIKE ? OR EXISTS (SELECT 1 FROM araclar a WHERE a.musteri_id = m.id AND a.plaka LIKE ?))';
            $params = [$like, $like, $like, '%' . normalize_plaka($q) . '%'];
            $digits = telefon_digits($q);
            if (strlen($digits) >= 4) {
                $where = '(' . substr($where, 1, -1) . ' OR m.telefon_digits LIKE ?)';
                $params[] = '%' . $digits . '%';
            }
        }

        $count = $pdo->prepare("SELECT COUNT(*) FROM musteriler m WHERE {$where}");
        $count->execute($params);
        $total = (int)$count->fetchColumn();

        $stmt = $pdo->prepare(
            "SELECT m.id, m.ad, m.telefon, m.email, m.created_at,
                    (SELECT COUNT(*) FROM araclar a WHERE a.musteri_id = m.id) AS arac_sayisi
             FROM musteriler m
             WHERE {$where}
             ORDER BY m.ad ASC, m.id ASC
             LIMIT {$limit} OFFSET {$offset}"
        );
        $stmt->execute($params);
        $items = $stmt->fetchAll();

        $borclar = musteri_borclari($pdo, array_map(fn($r) => (int)$r['id'], $items));
        foreach ($items as $i => $r) {
            $items[$i]['borc'] = $borclar[(int)$r['id']] ?? 0.0;
        }
        json_response(['ok' => true, 'items' => $items, 'total' => $total]);
    }

    if ($action === 'get' && $method === 'GET') {
        $id = (int)($_GET['id'] ?? 0);
        $m = fetch_musteri($pdo, $id);
        if (!$m) {
            json_response(['ok' => false, 'error' => 'Müşteri bulunamadı'], 404);
        }

        $a = $pdo->prepare(
            "SELECT a.id, a.plaka, a.marka_model, a.updated_at,
                    (SELECT dosya_yolu FROM fotograflar f WHERE f.arac_id = a.id AND f.silindi_at IS NULL ORDER BY f.id DESC LIMIT 1) AS foto
             FROM araclar a WHERE a.musteri_id = ? ORDER BY a.plaka"
        );
        $a->execute([$id]);

        $ayar = ayar_hepsi($pdo);
        $e = $pdo->prepare(
            'SELECT e.id, e.no, e.durum, e.created_at, e.closed_at, e.indirim, a.plaka, it.ara_toplam, od.odenen
             FROM is_emirleri e
             INNER JOIN araclar a ON a.id = e.arac_id
             ' . isemri_toplam_join() . '
             WHERE a.musteri_id = ?
             ORDER BY e.id DESC LIMIT 100'
        );
        $e->execute([$id]);
        $emirler = array_map(
            fn($r) => isemri_satir_finans($r, (float)$ayar['kdv_orani']),
            $e->fetchAll()
        );

        $borc = 0.0;
        $ciro = 0.0;
        $odenen = 0.0;
        foreach ($emirler as $r) {
            if ($r['kalan'] > 0) {
                $borc += $r['kalan'];
            }
            $ciro += $r['genel_toplam'];
            $odenen += $r['odenen'];
        }

        json_response([
            'ok' => true,
            'musteri' => $m,
            'araclar' => $a->fetchAll(),
            'isemirleri' => $emirler,
            'ozet' => ['borc' => round($borc, 2), 'ciro' => round($ciro, 2), 'odenen' => round($odenen, 2)],
        ]);
    }

    if ($action === 'create' && $method === 'POST') {
        $body = read_json_body();
        $d = musteri_alanlari($body);

        if ($d['telefon_digits'] !== '' && empty($body['force'])) {
            $dup = $pdo->prepare('SELECT id, ad FROM musteriler WHERE telefon_digits = ? LIMIT 1');
            $dup->execute([$d['telefon_digits']]);
            if ($mevcut = $dup->fetch()) {
                json_response([
                    'ok' => false,
                    'kod' => 'telefon_var',
                    'error' => 'Bu telefon numarası "' . $mevcut['ad'] . '" adlı müşteride kayıtlı',
                    'mevcut' => $mevcut,
                ], 409);
            }
        }

        $pdo->prepare(
            'INSERT INTO musteriler (ad, telefon, telefon_digits, email, vergi_no, adres, notlar) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )->execute([$d['ad'], $d['telefon'], $d['telefon_digits'], $d['email'], $d['vergi_no'], $d['adres'], $d['notlar']]);
        $id = (int)$pdo->lastInsertId();
        audit_log('musteri_olustur', 'musteri', $id, ['ad' => $d['ad']]);
        json_response(['ok' => true, 'musteri' => fetch_musteri($pdo, $id)], 201);
    }

    if ($action === 'update' && $method === 'POST') {
        $body = read_json_body();
        $id = (int)($body['id'] ?? 0);
        $eski = fetch_musteri($pdo, $id);
        if (!$eski) {
            json_response(['ok' => false, 'error' => 'Müşteri bulunamadı'], 404);
        }
        $d = musteri_alanlari($body);

        $pdo->prepare(
            'UPDATE musteriler SET ad = ?, telefon = ?, telefon_digits = ?, email = ?, vergi_no = ?, adres = ?, notlar = ? WHERE id = ?'
        )->execute([$d['ad'], $d['telefon'], $d['telefon_digits'], $d['email'], $d['vergi_no'], $d['adres'], $d['notlar'], $id]);

        $yeni = fetch_musteri($pdo, $id);
        $degisen = [];
        foreach (['ad', 'telefon', 'email', 'vergi_no', 'adres', 'notlar'] as $alan) {
            if ((string)($eski[$alan] ?? '') !== (string)($yeni[$alan] ?? '')) {
                $degisen[$alan] = [$eski[$alan] ?? '', $yeni[$alan] ?? ''];
            }
        }
        if ($degisen) {
            audit_log('musteri_guncelle', 'musteri', $id, ['ad' => $yeni['ad'], 'degisen' => $degisen]);
        }
        json_response(['ok' => true, 'musteri' => $yeni]);
    }

    json_response(['ok' => false, 'error' => 'Geçersiz istek'], 400);
} catch (Throwable $e) {
    handle_exception($e);
}

function fetch_musteri(PDO $pdo, int $id): ?array
{
    $s = $pdo->prepare('SELECT * FROM musteriler WHERE id = ?');
    $s->execute([$id]);
    $m = $s->fetch();
    return $m ?: null;
}

/** İstekten müşteri alanlarını doğrulayıp temizler. */
function musteri_alanlari(array $body): array
{
    $ad = trim((string)($body['ad'] ?? ''));
    if ($ad === '') {
        json_response(['ok' => false, 'error' => 'Müşteri adı gerekli'], 422);
    }
    if (mb_strlen($ad) > 120) {
        json_response(['ok' => false, 'error' => 'Müşteri adı en fazla 120 karakter olabilir'], 422);
    }
    $telefon = trim((string)($body['telefon'] ?? ''));
    if (mb_strlen($telefon) > 30) {
        json_response(['ok' => false, 'error' => 'Telefon en fazla 30 karakter olabilir'], 422);
    }
    $email = trim((string)($body['email'] ?? ''));
    if ($email !== '' && (mb_strlen($email) > 120 || !filter_var($email, FILTER_VALIDATE_EMAIL))) {
        json_response(['ok' => false, 'error' => 'E-posta adresi geçersiz'], 422);
    }
    $vergi = trim((string)($body['vergi_no'] ?? ''));
    if ($vergi !== '' && !preg_match('/^\d{10,11}$/', $vergi)) {
        json_response(['ok' => false, 'error' => 'Vergi no 10, TC kimlik no 11 haneli olmalı'], 422);
    }
    $adres = trim((string)($body['adres'] ?? ''));
    if (mb_strlen($adres) > 255) {
        json_response(['ok' => false, 'error' => 'Adres en fazla 255 karakter olabilir'], 422);
    }

    return [
        'ad' => $ad,
        'telefon' => $telefon,
        'telefon_digits' => telefon_digits($telefon),
        'email' => $email,
        'vergi_no' => $vergi,
        'adres' => $adres,
        'notlar' => trim((string)($body['notlar'] ?? '')) ?: null,
    ];
}

/** Müşteri başına açık bakiye (iş emirlerindeki pozitif kalanların toplamı). */
function musteri_borclari(PDO $pdo, array $ids): array
{
    if (!$ids) {
        return [];
    }
    $ayar = ayar_hepsi($pdo);
    $in = implode(',', array_fill(0, count($ids), '?'));
    $s = $pdo->prepare(
        "SELECT a.musteri_id, e.indirim, it.ara_toplam, od.odenen
         FROM is_emirleri e
         INNER JOIN araclar a ON a.id = e.arac_id
         " . isemri_toplam_join() . "
         WHERE a.musteri_id IN ({$in})"
    );
    $s->execute($ids);
    $out = [];
    foreach ($s->fetchAll() as $r) {
        $o = isemri_ozet_hesapla((float)$r['ara_toplam'], (float)$r['indirim'], (float)$r['odenen'], (float)$ayar['kdv_orani']);
        if ($o['kalan'] > 0) {
            $out[(int)$r['musteri_id']] = round(($out[(int)$r['musteri_id']] ?? 0) + $o['kalan'], 2);
        }
    }
    return $out;
}
