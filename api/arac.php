<?php
declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_lib.php';
$user = require_auth();

const ARAC_SELECT = 'SELECT a.*, COALESCE(m.ad, a.musteri_adi) AS musteri_adi, COALESCE(m.telefon, a.telefon) AS telefon
                     FROM araclar a LEFT JOIN musteriler m ON m.id = a.musteri_id';

$action = $_GET['action'] ?? 'list';

try {
    $pdo = db();

    if ($action === 'search' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $plaka = normalize_plaka((string)($_GET['plaka'] ?? ''));
        if ($plaka === '') {
            json_response(['ok' => false, 'error' => 'Plaka gerekli'], 422);
        }
        $stmt = $pdo->prepare(ARAC_SELECT . ' WHERE a.plaka = ? LIMIT 1');
        $stmt->execute([$plaka]);
        $arac = $stmt->fetch();
        if (!$arac) {
            json_response(['ok' => true, 'found' => false, 'plaka' => $plaka]);
        }
        json_response(['ok' => true, 'found' => true, 'arac' => enrich_arac($pdo, $arac)]);
    }

    if ($action === 'get' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $id = (int)($_GET['id'] ?? 0);
        $arac = fetch_arac($pdo, $id);
        if (!$arac) {
            json_response(['ok' => false, 'error' => 'Araç bulunamadı'], 404);
        }
        json_response(['ok' => true, 'arac' => enrich_arac($pdo, $arac)]);
    }

    if ($action === 'create' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $body = read_json_body();
        $plaka = normalize_plaka((string)($body['plaka'] ?? ''));
        if ($plaka === '') {
            json_response(['ok' => false, 'error' => 'Plaka gerekli'], 422);
        }

        $exists = $pdo->prepare('SELECT id FROM araclar WHERE plaka = ?');
        $exists->execute([$plaka]);
        if ($exists->fetch()) {
            json_response(['ok' => false, 'error' => 'Bu plaka zaten kayıtlı'], 409);
        }

        $musteriAd = trim((string)($body['musteri_adi'] ?? ''));
        $musteriTel = trim((string)($body['telefon'] ?? ''));
        $musteriId = null;
        if (!empty($body['musteri_id'])) {
            $m = musteri_bul($pdo, (int)$body['musteri_id']);
            $musteriId = (int)$m['id'];
            $musteriAd = $m['ad'];
            $musteriTel = $m['telefon'];
        }

        $stmt = $pdo->prepare(
            'INSERT INTO araclar (plaka, marka_model, musteri_id, musteri_adi, telefon, notlar) VALUES (?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $plaka,
            trim((string)($body['marka_model'] ?? '')),
            $musteriId,
            $musteriAd,
            $musteriTel,
            trim((string)($body['notlar'] ?? '')),
        ]);
        $id = (int)$pdo->lastInsertId();
        $arac = fetch_arac($pdo, $id);
        audit_log('arac_olustur', 'arac', $id, ['plaka' => $plaka]);
        json_response(['ok' => true, 'arac' => enrich_arac($pdo, $arac)], 201);
    }

    if ($action === 'update' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $body = read_json_body();
        $id = (int)($body['id'] ?? 0);
        $arac = fetch_arac($pdo, $id);
        if (!$arac) {
            json_response(['ok' => false, 'error' => 'Araç bulunamadı'], 404);
        }

        $musteriId = $arac['musteri_id'] !== null ? (int)$arac['musteri_id'] : null;
        $musteriAd = trim((string)($body['musteri_adi'] ?? $arac['musteri_adi']));
        $musteriTel = trim((string)($body['telefon'] ?? $arac['telefon']));
        if (array_key_exists('musteri_id', $body)) {
            if (empty($body['musteri_id'])) {
                // Müşteri bağlantısını kaldır
                $musteriId = null;
                $musteriAd = trim((string)($body['musteri_adi'] ?? ''));
                $musteriTel = trim((string)($body['telefon'] ?? ''));
            } else {
                $m = musteri_bul($pdo, (int)$body['musteri_id']);
                $musteriId = (int)$m['id'];
                $musteriAd = $m['ad'];
                $musteriTel = $m['telefon'];
            }
        } elseif ($musteriId !== null) {
            // Bağlı müşterinin bilgisi müşteri kartından yönetilir
            $musteriAd = (string)$arac['musteri_adi'];
            $musteriTel = (string)$arac['telefon'];
        }

        $stmt = $pdo->prepare(
            'UPDATE araclar SET marka_model = ?, musteri_id = ?, musteri_adi = ?, telefon = ?, notlar = ? WHERE id = ?'
        );
        $stmt->execute([
            trim((string)($body['marka_model'] ?? $arac['marka_model'])),
            $musteriId,
            $musteriAd,
            $musteriTel,
            trim((string)($body['notlar'] ?? $arac['notlar'] ?? '')),
            $id,
        ]);
        $yeni = fetch_arac($pdo, $id);
        $degisen = [];
        foreach (['marka_model', 'musteri_id', 'musteri_adi', 'telefon', 'notlar'] as $alan) {
            if ((string)($arac[$alan] ?? '') !== (string)($yeni[$alan] ?? '')) {
                $degisen[$alan] = [$arac[$alan] ?? '', $yeni[$alan] ?? ''];
            }
        }
        if ($degisen) {
            audit_log('arac_guncelle', 'arac', $id, ['plaka' => $arac['plaka'], 'degisen' => $degisen]);
        }
        json_response(['ok' => true, 'arac' => enrich_arac($pdo, $yeni)]);
    }

    // Müşteri takip bağlantısı: yoksa oluşturur, yenile=true ise eskisini geçersiz kılıp yenisini üretir
    if ($action === 'takip' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $body = read_json_body();
        $id = (int)($body['arac_id'] ?? 0);
        $arac = fetch_arac($pdo, $id);
        if (!$arac) {
            json_response(['ok' => false, 'error' => 'Araç bulunamadı'], 404);
        }
        $yenile = !empty($body['yenile']);
        $token = (string)($arac['takip_token'] ?? '');
        if ($token === '' || $yenile) {
            $upd = $pdo->prepare('UPDATE araclar SET takip_token = ? WHERE id = ?');
            for ($i = 0; $i < 5; $i++) {
                $token = bin2hex(random_bytes(16));
                try {
                    $upd->execute([$token, $id]);
                    break;
                } catch (PDOException $e) {
                    if ($i === 4 || ($e->errorInfo[1] ?? 0) !== 1062) {
                        throw $e;
                    }
                }
            }
            audit_log($yenile ? 'takip_link_yenile' : 'takip_link_olustur', 'arac', $id, ['plaka' => $arac['plaka']]);
        }
        json_response(['ok' => true, 'token' => $token]);
    }

    if ($action === 'recent' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $limit = min(50, max(1, (int)($_GET['limit'] ?? 20)));
        $rows = $pdo->query(
            "SELECT a.*, COALESCE(m.ad, a.musteri_adi) AS musteri_adi, COALESCE(m.telefon, a.telefon) AS telefon, (
                SELECT dosya_yolu FROM fotograflar f WHERE f.arac_id = a.id AND f.silindi_at IS NULL ORDER BY f.id DESC LIMIT 1
             ) AS foto
             FROM araclar a
             LEFT JOIN musteriler m ON m.id = a.musteri_id
             ORDER BY a.updated_at IS NULL, a.updated_at DESC, a.id DESC
             LIMIT {$limit}"
        )->fetchAll();
        json_response(['ok' => true, 'items' => $rows]);
    }

    json_response(['ok' => false, 'error' => 'Geçersiz istek'], 400);
} catch (Throwable $e) {
    handle_exception($e);
}

function fetch_arac(PDO $pdo, int $id): ?array
{
    $stmt = $pdo->prepare(ARAC_SELECT . ' WHERE a.id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function musteri_bul(PDO $pdo, int $id): array
{
    $s = $pdo->prepare('SELECT id, ad, telefon FROM musteriler WHERE id = ?');
    $s->execute([$id]);
    $m = $s->fetch();
    if (!$m) {
        json_response(['ok' => false, 'error' => 'Müşteri bulunamadı'], 404);
    }
    return $m;
}

function enrich_arac(PDO $pdo, array $arac): array
{
    $id = (int)$arac['id'];

    $etiket = $pdo->prepare(
        'SELECT id, kod, baglandi_at FROM etiketler WHERE arac_id = ? AND cikarildi_at IS NULL ORDER BY id DESC LIMIT 1'
    );
    $etiket->execute([$id]);
    $arac['etiket'] = $etiket->fetch() ?: null;

    $fotolar = $pdo->prepare(
        'SELECT id, islem_id, user_id, dosya_yolu, aciklama, created_at FROM fotograflar
         WHERE arac_id = ? AND silindi_at IS NULL ORDER BY id DESC LIMIT 60'
    );
    $fotolar->execute([$id]);
    $arac['fotograflar'] = $fotolar->fetchAll();

    $islemler = $pdo->prepare(
        'SELECT i.*, u.ad AS kullanici_ad, b.ad AS birim_fiyat_ad, e.no AS is_emri_no
         FROM islemler i
         LEFT JOIN users u ON u.id = i.user_id
         LEFT JOIN birim_fiyatlar b ON b.id = i.birim_fiyat_id
         LEFT JOIN is_emirleri e ON e.id = i.is_emri_id
         WHERE i.arac_id = ? AND i.silindi_at IS NULL
         ORDER BY i.id DESC
         LIMIT 50'
    );
    $islemler->execute([$id]);
    $arac['islemler'] = islemlere_foto_ekle($pdo, $islemler->fetchAll());
    unset($arac['takip_token']);

    $garanti = $pdo->prepare(
        'SELECT COUNT(*) AS aktif FROM islemler
         WHERE arac_id = ? AND silindi_at IS NULL AND garanti_bitis IS NOT NULL AND garanti_bitis >= CURDATE()'
    );
    $garanti->execute([$id]);
    $arac['garanti_aktif'] = (int)($garanti->fetch()['aktif'] ?? 0);

    $isemri = $pdo->prepare(
        "SELECT * FROM is_emirleri
         WHERE arac_id = ? AND closed_at IS NULL AND durum != 'teslim'
         ORDER BY id DESC LIMIT 1"
    );
    $isemri->execute([$id]);
    $arac['isemri'] = $isemri->fetch() ?: null;
    $ayar = ayar_hepsi($pdo);
    if ($arac['isemri']) {
        $arac['isemri']['ozet'] = isemri_ozet($pdo, (int)$arac['isemri']['id'], $ayar);
    }

    // Son iş emirleri (finans özetiyle)
    $gecmis = $pdo->prepare(
        'SELECT e.id, e.no, e.durum, e.aciklama, e.created_at, e.closed_at, e.indirim, it.ara_toplam, od.odenen
         FROM is_emirleri e ' . isemri_toplam_join() . '
         WHERE e.arac_id = ? ORDER BY e.id DESC LIMIT 10'
    );
    $gecmis->execute([$id]);
    $arac['isemirleri'] = array_map(
        fn($r) => isemri_satir_finans($r, (float)$ayar['kdv_orani']),
        $gecmis->fetchAll()
    );

    return $arac;
}
