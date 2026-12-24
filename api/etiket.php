<?php
declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';
$user = require_auth();

$action = $_GET['action'] ?? '';

try {
    $pdo = db();

    if ($action === 'create' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $body = read_json_body();
        $aracId = isset($body['arac_id']) && $body['arac_id'] !== '' && $body['arac_id'] !== null
            ? (int)$body['arac_id']
            : null;

        if ($aracId) {
            $check = $pdo->prepare('SELECT id FROM araclar WHERE id = ?');
            $check->execute([$aracId]);
            if (!$check->fetch()) {
                json_response(['ok' => false, 'error' => 'Araç bulunamadı'], 404);
            }
            // Araçta aktif etiket varsa yeni bağlamadan önce çıkar
            $pdo->prepare(
                'UPDATE etiketler SET cikarildi_at = NOW() WHERE arac_id = ? AND cikarildi_at IS NULL'
            )->execute([$aracId]);
        }

        $kod = generate_etiket_kod($pdo);
        $stmt = $pdo->prepare(
            'INSERT INTO etiketler (kod, arac_id, baglandi_at) VALUES (?, ?, ?)'
        );
        $baglandi = $aracId ? date('Y-m-d H:i:s') : null;
        $stmt->execute([$kod, $aracId, $baglandi]);
        $id = (int)$pdo->lastInsertId();

        $row = $pdo->prepare('SELECT * FROM etiketler WHERE id = ?');
        $row->execute([$id]);
        $etiket = $row->fetch();
        audit_log('etiket_olustur', 'etiket', $id, ['kod' => $kod, 'arac_id' => $aracId]);

        json_response([
            'ok' => true,
            'etiket' => $etiket,
            'qr_payload' => 'BAKIM:' . $kod,
        ], 201);
    }

    if ($action === 'bind' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $body = read_json_body();
        $kod = normalize_etiket_kod((string)($body['kod'] ?? ''));
        $aracId = (int)($body['arac_id'] ?? 0);
        if ($kod === '' || $aracId <= 0) {
            json_response(['ok' => false, 'error' => 'Kod ve araç gerekli'], 422);
        }

        $etiket = $pdo->prepare('SELECT * FROM etiketler WHERE kod = ? LIMIT 1');
        $etiket->execute([$kod]);
        $e = $etiket->fetch();
        if (!$e) {
            json_response(['ok' => false, 'error' => 'Etiket bulunamadı'], 404);
        }
        if ($e['cikarildi_at'] !== null) {
            json_response(['ok' => false, 'error' => 'Bu etiket çıkarılmış, yeniden kullanılamaz'], 409);
        }
        if ($e['arac_id'] !== null && (int)$e['arac_id'] !== $aracId) {
            json_response(['ok' => false, 'error' => 'Etiket başka araca bağlı'], 409);
        }

        $pdo->prepare(
            'UPDATE etiketler SET cikarildi_at = NOW() WHERE arac_id = ? AND cikarildi_at IS NULL AND id != ?'
        )->execute([$aracId, (int)$e['id']]);

        $pdo->prepare(
            'UPDATE etiketler SET arac_id = ?, baglandi_at = COALESCE(baglandi_at, NOW()) WHERE id = ?'
        )->execute([$aracId, (int)$e['id']]);

        $row = $pdo->prepare('SELECT * FROM etiketler WHERE id = ?');
        $row->execute([(int)$e['id']]);
        audit_log('etiket_bagla', 'etiket', (int)$e['id'], ['kod' => $kod, 'arac_id' => $aracId]);
        json_response(['ok' => true, 'etiket' => $row->fetch()]);
    }

    if ($action === 'lookup' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $kod = normalize_etiket_kod((string)($_GET['kod'] ?? ''));
        if ($kod === '') {
            json_response(['ok' => false, 'error' => 'Kod gerekli'], 422);
        }
        $stmt = $pdo->prepare(
            'SELECT e.*, a.plaka, a.marka_model, COALESCE(mu.ad, a.musteri_adi) AS musteri_adi
             FROM etiketler e
             LEFT JOIN araclar a ON a.id = e.arac_id
             LEFT JOIN musteriler mu ON mu.id = a.musteri_id
             WHERE e.kod = ?
             LIMIT 1'
        );
        $stmt->execute([$kod]);
        $row = $stmt->fetch();
        if (!$row) {
            json_response(['ok' => false, 'error' => 'Etiket bulunamadı'], 404);
        }
        if ($row['cikarildi_at'] !== null) {
            json_response(['ok' => false, 'error' => 'Etiket çıkarılmış', 'etiket' => $row], 410);
        }
        json_response(['ok' => true, 'etiket' => $row, 'arac_id' => $row['arac_id'] ? (int)$row['arac_id'] : null]);
    }

    if ($action === 'remove' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $body = read_json_body();
        $aracId = (int)($body['arac_id'] ?? 0);
        $etiketId = (int)($body['etiket_id'] ?? 0);
        $kod = normalize_etiket_kod((string)($body['kod'] ?? ''));

        if ($etiketId > 0) {
            $pdo->prepare(
                'UPDATE etiketler SET cikarildi_at = NOW() WHERE id = ? AND cikarildi_at IS NULL'
            )->execute([$etiketId]);
        } elseif ($aracId > 0) {
            $pdo->prepare(
                'UPDATE etiketler SET cikarildi_at = NOW() WHERE arac_id = ? AND cikarildi_at IS NULL'
            )->execute([$aracId]);
        } elseif ($kod !== '') {
            $pdo->prepare(
                'UPDATE etiketler SET cikarildi_at = NOW() WHERE kod = ? AND cikarildi_at IS NULL'
            )->execute([$kod]);
        } else {
            json_response(['ok' => false, 'error' => 'Etiket veya araç gerekli'], 422);
        }

        audit_log('etiket_cikar', 'etiket', $etiketId > 0 ? $etiketId : null, ['arac_id' => $aracId ?: null, 'kod' => $kod ?: null]);
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'error' => 'Geçersiz istek'], 400);
} catch (Throwable $e) {
    handle_exception($e);
}

function normalize_etiket_kod(string $raw): string
{
    $raw = trim($raw);
    if (stripos($raw, 'BAKIM:') === 0) {
        $raw = substr($raw, 6);
    }
    return strtoupper(preg_replace('/[^A-Z0-9]/i', '', $raw) ?? '');
}

function generate_etiket_kod(PDO $pdo): string
{
    for ($i = 0; $i < 20; $i++) {
        $kod = strtoupper(bin2hex(random_bytes(4))); // 8 hex
        $chk = $pdo->prepare('SELECT id FROM etiketler WHERE kod = ?');
        $chk->execute([$kod]);
        if (!$chk->fetch()) {
            return $kod;
        }
    }
    throw new RuntimeException('Etiket kodu üretilemedi');
}
