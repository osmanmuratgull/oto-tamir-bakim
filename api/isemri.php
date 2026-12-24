<?php
declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_lib.php';
$user = require_auth();

$action = $_GET['action'] ?? 'board';
$DURUMLAR = ['bekliyor', 'islemde', 'hazir', 'teslim'];

try {
    $pdo = db();

    if ($action === 'board' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $ayar = ayar_hepsi($pdo);
        $rows = $pdo->query(
            "SELECT e.*, a.plaka, a.marka_model, a.musteri_id,
                    COALESCE(m.ad, a.musteri_adi) AS musteri_adi,
                    it.ara_toplam, od.odenen,
                    u.ad AS kullanici_ad,
                    (SELECT dosya_yolu FROM fotograflar f WHERE f.arac_id = a.id AND f.silindi_at IS NULL ORDER BY f.id DESC LIMIT 1) AS foto
             FROM is_emirleri e
             INNER JOIN araclar a ON a.id = e.arac_id
             LEFT JOIN musteriler m ON m.id = a.musteri_id
             LEFT JOIN users u ON u.id = e.user_id
             " . isemri_toplam_join() . "
             WHERE e.closed_at IS NULL AND e.durum != 'teslim'
             ORDER BY FIELD(e.durum, 'bekliyor','islemde','hazir'), e.updated_at IS NULL, e.updated_at DESC, e.id DESC
             LIMIT 200"
        )->fetchAll();

        $kdv = (float)$ayar['kdv_orani'];
        $board = ['bekliyor' => [], 'islemde' => [], 'hazir' => []];
        foreach ($rows as $i => $r) {
            $rows[$i] = isemri_satir_finans($r, $kdv);
            $d = $r['durum'];
            if (isset($board[$d])) {
                $board[$d][] = $rows[$i];
            }
        }
        json_response(['ok' => true, 'board' => $board, 'items' => $rows]);
    }

    if ($action === 'get' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $id = (int)($_GET['id'] ?? 0);
        json_response(['ok' => true] + isemri_detay($pdo, $id));
    }

    if ($action === 'active' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        $aracId = (int)($_GET['arac_id'] ?? 0);
        $stmt = $pdo->prepare(
            "SELECT * FROM is_emirleri
             WHERE arac_id = ? AND closed_at IS NULL AND durum != 'teslim'
             ORDER BY id DESC LIMIT 1"
        );
        $stmt->execute([$aracId]);
        json_response(['ok' => true, 'isemri' => $stmt->fetch() ?: null]);
    }

    if ($action === 'create' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $body = read_json_body();
        $aracId = (int)($body['arac_id'] ?? 0);
        $aciklama = trim((string)($body['aciklama'] ?? ''));
        if ($aracId <= 0) {
            json_response(['ok' => false, 'error' => 'Araç gerekli'], 422);
        }

        $chk = $pdo->prepare('SELECT id FROM araclar WHERE id = ?');
        $chk->execute([$aracId]);
        if (!$chk->fetch()) {
            json_response(['ok' => false, 'error' => 'Araç bulunamadı'], 404);
        }

        $pdo->beginTransaction();
        try {
            // Aktif emir varsa yenisini açma (araç satırını kilitleyerek yarışı önle)
            $pdo->prepare('SELECT id FROM araclar WHERE id = ? FOR UPDATE')->execute([$aracId]);
            $aktif = $pdo->prepare(
                "SELECT id FROM is_emirleri WHERE arac_id = ? AND closed_at IS NULL AND durum != 'teslim' LIMIT 1"
            );
            $aktif->execute([$aracId]);
            if ($aktif->fetch()) {
                $pdo->rollBack();
                json_response(['ok' => false, 'error' => 'Bu araçta zaten açık iş emri var'], 409);
            }

            $yil = (int)date('Y');
            $s = $pdo->prepare('SELECT COALESCE(MAX(sira), 0) + 1 FROM is_emirleri WHERE yil = ? FOR UPDATE');
            $s->execute([$yil]);
            $sira = (int)$s->fetchColumn();
            $no = isemri_numara($yil, $sira);

            $pdo->prepare(
                'INSERT INTO is_emirleri (arac_id, durum, aciklama, user_id, yil, sira, no) VALUES (?, ?, ?, ?, ?, ?, ?)'
            )->execute([$aracId, 'bekliyor', $aciklama !== '' ? $aciklama : null, $user['id'], $yil, $sira, $no]);
            $id = (int)$pdo->lastInsertId();
            $pdo->prepare('UPDATE araclar SET updated_at = NOW() WHERE id = ?')->execute([$aracId]);
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
        audit_log('isemri_ac', 'isemri', $id, ['arac_id' => $aracId, 'no' => $no]);

        $row = $pdo->prepare('SELECT * FROM is_emirleri WHERE id = ?');
        $row->execute([$id]);
        json_response(['ok' => true, 'isemri' => $row->fetch()], 201);
    }

    if ($action === 'update' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        $body = read_json_body();
        $id = (int)($body['id'] ?? 0);
        $durum = (string)($body['durum'] ?? '');
        if ($id <= 0 || !in_array($durum, $DURUMLAR, true)) {
            json_response(['ok' => false, 'error' => 'Geçersiz durum'], 422);
        }

        $cur = $pdo->prepare('SELECT * FROM is_emirleri WHERE id = ?');
        $cur->execute([$id]);
        $emir = $cur->fetch();
        if (!$emir) {
            json_response(['ok' => false, 'error' => 'İş emri bulunamadı'], 404);
        }

        // Teslim edilmiş işi geri açmak yalnızca yöneticiye açık; aynı araçta başka açık iş emri varsa engellenir
        if ($emir['durum'] === 'teslim' && $durum !== 'teslim') {
            require_role($user, 'admin');
            $open = $pdo->prepare(
                "SELECT id FROM is_emirleri WHERE arac_id = ? AND id != ? AND closed_at IS NULL AND durum != 'teslim' LIMIT 1"
            );
            $open->execute([(int)$emir['arac_id'], $id]);
            if ($open->fetchColumn()) {
                json_response(['ok' => false, 'error' => 'Bu araçta zaten açık bir iş emri var; teslim edilmiş iş emri geri açılamaz'], 422);
            }
        }

        $pdo->prepare(
            'UPDATE is_emirleri SET durum = ?, closed_at = ?, user_id = COALESCE(user_id, ?) WHERE id = ?'
        )->execute([
            $durum,
            $durum === 'teslim' ? ($emir['closed_at'] ?: date('Y-m-d H:i:s')) : null,
            $user['id'],
            $id,
        ]);

        $pdo->prepare('UPDATE araclar SET updated_at = NOW() WHERE id = ?')->execute([(int)$emir['arac_id']]);
        if ($emir['durum'] !== $durum) {
            audit_log('isemri_durum', 'isemri', $id, ['arac_id' => (int)$emir['arac_id'], 'eski' => $emir['durum'], 'yeni' => $durum]);
        }

        $row = $pdo->prepare('SELECT * FROM is_emirleri WHERE id = ?');
        $row->execute([$id]);
        json_response(['ok' => true, 'isemri' => $row->fetch()]);
    }

    if ($action === 'indirim' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        require_role($user, 'admin');
        $body = read_json_body();
        $id = (int)($body['id'] ?? 0);
        $indirim = round((float)($body['indirim'] ?? 0), 2);

        $d = isemri_detay($pdo, $id);
        $ara = $d['ozet']['ara_toplam'];
        if ($indirim < 0 || $indirim > $ara) {
            json_response(['ok' => false, 'error' => 'İndirim 0 ile ara toplam (' . number_format($ara, 2, ',', '.') . ' ₺) arasında olmalı'], 422);
        }
        $eski = $d['isemri']['indirim'];
        $pdo->prepare('UPDATE is_emirleri SET indirim = ? WHERE id = ?')->execute([$indirim, $id]);
        audit_log('isemri_indirim', 'isemri', $id, ['no' => $d['isemri']['no'], 'eski' => $eski, 'yeni' => $indirim]);
        json_response(['ok' => true] + isemri_detay($pdo, $id));
    }

    json_response(['ok' => false, 'error' => 'Geçersiz istek'], 400);
} catch (Throwable $e) {
    handle_exception($e);
}

/** İş emri + araç + müşteri + kalemler + ödemeler + finans özeti. */
function isemri_detay(PDO $pdo, int $id): array
{
    $s = $pdo->prepare(
        'SELECT e.*, u.ad AS kullanici_ad FROM is_emirleri e LEFT JOIN users u ON u.id = e.user_id WHERE e.id = ?'
    );
    $s->execute([$id]);
    $emir = $s->fetch();
    if (!$emir) {
        json_response(['ok' => false, 'error' => 'İş emri bulunamadı'], 404);
    }

    $s = $pdo->prepare(
        'SELECT a.id, a.plaka, a.marka_model, a.musteri_id,
                COALESCE(m.ad, a.musteri_adi) AS musteri_adi,
                COALESCE(m.telefon, a.telefon) AS telefon
         FROM araclar a LEFT JOIN musteriler m ON m.id = a.musteri_id WHERE a.id = ?'
    );
    $s->execute([(int)$emir['arac_id']]);
    $arac = $s->fetch() ?: null;

    $s = $pdo->prepare(
        'SELECT i.*, u.ad AS kullanici_ad, b.ad AS birim_fiyat_ad
         FROM islemler i
         LEFT JOIN users u ON u.id = i.user_id
         LEFT JOIN birim_fiyatlar b ON b.id = i.birim_fiyat_id
         WHERE i.is_emri_id = ? AND i.silindi_at IS NULL
         ORDER BY i.id ASC'
    );
    $s->execute([$id]);
    $kalemler = $s->fetchAll();

    $s = $pdo->prepare(
        'SELECT o.*, u.ad AS kullanici_ad
         FROM odemeler o LEFT JOIN users u ON u.id = o.user_id
         WHERE o.is_emri_id = ? ORDER BY o.id ASC'
    );
    $s->execute([$id]);
    $odemeler = $s->fetchAll();

    return [
        'isemri' => $emir,
        'arac' => $arac,
        'kalemler' => islemlere_foto_ekle($pdo, $kalemler),
        'odemeler' => $odemeler,
        'ozet' => isemri_ozet($pdo, $id),
    ];
}
