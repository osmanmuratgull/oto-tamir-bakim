<?php
declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';
$user = require_auth();

$action = $_GET['action'] ?? 'create';

try {
    $pdo = db();

    if ($action === 'create' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $body = read_json_body();
        $aracId = (int)($body['arac_id'] ?? 0);
        $tip = trim((string)($body['tip'] ?? 'diger'));
        $aciklama = trim((string)($body['aciklama'] ?? ''));
        $birimFiyatId = isset($body['birim_fiyat_id']) && $body['birim_fiyat_id'] !== '' && $body['birim_fiyat_id'] !== null
            ? (int)$body['birim_fiyat_id']
            : null;
        $miktar = (float)($body['miktar'] ?? 1);
        if ($miktar <= 0) {
            $miktar = 1;
        }
        $garantiGun = isset($body['garanti_gun']) && $body['garanti_gun'] !== '' && $body['garanti_gun'] !== null
            ? (int)$body['garanti_gun']
            : null;

        if ($aracId <= 0) {
            json_response(['ok' => false, 'error' => 'Araç gerekli'], 422);
        }
        if (!in_array($tip, ['yag_bakimi', 'filtre', 'genel', 'diger'], true)) {
            $tip = 'diger';
        }

        $check = $pdo->prepare('SELECT id FROM araclar WHERE id = ?');
        $check->execute([$aracId]);
        if (!$check->fetch()) {
            json_response(['ok' => false, 'error' => 'Araç bulunamadı'], 404);
        }

        $birimFiyat = 0.0;
        if ($birimFiyatId) {
            $f = $pdo->prepare('SELECT fiyat FROM birim_fiyatlar WHERE id = ? AND aktif = 1');
            $f->execute([$birimFiyatId]);
            $fr = $f->fetch();
            if (!$fr) {
                json_response(['ok' => false, 'error' => 'Birim fiyat bulunamadı'], 404);
            }
            $birimFiyat = (float)$fr['fiyat'];
        } elseif (isset($body['tutar'])) {
            $birimFiyat = (float)$body['tutar'];
            $miktar = 1;
            $birimFiyatId = null;
        }

        $tutar = round($birimFiyat * $miktar, 2);
        if (isset($body['tutar']) && $body['tutar'] !== '' && $birimFiyatId === null) {
            $tutar = round((float)$body['tutar'], 2);
        }

        $garantiBitis = null;
        if ($garantiGun !== null && $garantiGun > 0) {
            $garantiBitis = (new DateTimeImmutable('today'))->modify("+{$garantiGun} days")->format('Y-m-d');
        } else {
            $garantiGun = null;
        }

        // İş emri bağlama: belirtilmişse doğrula, yoksa aracın açık iş emrine otomatik bağla
        $emirId = null;
        if (!empty($body['is_emri_id'])) {
            $e = $pdo->prepare('SELECT id, arac_id, durum, no FROM is_emirleri WHERE id = ?');
            $e->execute([(int)$body['is_emri_id']]);
            $emir = $e->fetch();
            if (!$emir || (int)$emir['arac_id'] !== $aracId) {
                json_response(['ok' => false, 'error' => 'İş emri bu araca ait değil'], 422);
            }
            if ($emir['durum'] === 'teslim') {
                json_response(['ok' => false, 'error' => 'Teslim edilmiş iş emrine kalem eklenemez'], 409);
            }
            $emirId = (int)$emir['id'];
        } else {
            $e = $pdo->prepare(
                "SELECT id FROM is_emirleri WHERE arac_id = ? AND closed_at IS NULL AND durum != 'teslim' ORDER BY id DESC LIMIT 1"
            );
            $e->execute([$aracId]);
            $emirId = ($r = $e->fetch()) ? (int)$r['id'] : null;
        }

        $stmt = $pdo->prepare(
            'INSERT INTO islemler (arac_id, is_emri_id, user_id, tip, aciklama, birim_fiyat_id, miktar, tutar, garanti_gun, garanti_bitis)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $aracId,
            $emirId,
            $user['id'],
            $tip,
            $aciklama !== '' ? $aciklama : null,
            $birimFiyatId,
            $miktar,
            $tutar,
            $garantiGun,
            $garantiBitis,
        ]);

        $id = (int)$pdo->lastInsertId();
        $pdo->prepare('UPDATE araclar SET updated_at = NOW() WHERE id = ?')->execute([$aracId]);
        audit_log('islem_ekle', 'islem', $id, ['arac_id' => $aracId, 'is_emri_id' => $emirId, 'tip' => $tip, 'tutar' => $tutar]);

        $row = $pdo->prepare(
            'SELECT i.*, u.ad AS kullanici_ad, b.ad AS birim_fiyat_ad
             FROM islemler i
             LEFT JOIN users u ON u.id = i.user_id
             LEFT JOIN birim_fiyatlar b ON b.id = i.birim_fiyat_id
             WHERE i.id = ?'
        );
        $row->execute([$id]);
        json_response(['ok' => true, 'islem' => $row->fetch()], 201);
    }

    if ($action === 'delete' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        require_role($user, 'admin');
        $body = read_json_body();
        $id = (int)($body['id'] ?? 0);

        $cur = $pdo->prepare('SELECT id, arac_id, tip, tutar FROM islemler WHERE id = ? AND silindi_at IS NULL');
        $cur->execute([$id]);
        $islem = $cur->fetch();
        if (!$islem) {
            json_response(['ok' => false, 'error' => 'İşlem bulunamadı'], 404);
        }

        // Yumuşak silme: kayıt veritabanında kalır, listelerde görünmez
        $pdo->prepare('UPDATE islemler SET silindi_at = NOW(), silen_user_id = ? WHERE id = ?')
            ->execute([$user['id'], $id]);
        audit_log('islem_sil', 'islem', $id, [
            'arac_id' => (int)$islem['arac_id'],
            'tip' => $islem['tip'],
            'tutar' => $islem['tutar'],
        ]);
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'error' => 'Geçersiz istek'], 400);
} catch (Throwable $e) {
    handle_exception($e);
}
