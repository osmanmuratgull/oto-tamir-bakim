<?php
declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';
$me = require_auth();
require_role($me, 'admin');

$action = $_GET['action'] ?? 'list';
$method = $_SERVER['REQUEST_METHOD'];

try {
    $pdo = db();

    if ($action === 'list' && $method === 'GET') {
        $rows = $pdo->query(
            'SELECT id, kullanici_adi, ad, rol, aktif, sifre_degistirmeli, son_giris_at, created_at
             FROM users ORDER BY aktif DESC, rol ASC, ad ASC, kullanici_adi ASC'
        )->fetchAll();
        json_response(['ok' => true, 'items' => $rows]);
    }

    if ($action === 'create' && $method === 'POST') {
        $body = read_json_body();
        $kullanici = mb_strtolower(trim((string)($body['kullanici_adi'] ?? '')));
        $ad = trim((string)($body['ad'] ?? ''));
        $rol = (string)($body['rol'] ?? 'personel');
        $sifre = (string)($body['sifre'] ?? '');

        if (!preg_match('/^[a-z0-9._-]{3,32}$/', $kullanici)) {
            json_response(['ok' => false, 'error' => 'Kullanıcı adı 3-32 karakter olmalı (harf, rakam, . _ -)'], 422);
        }
        if ($ad === '') {
            json_response(['ok' => false, 'error' => 'Ad soyad gerekli'], 422);
        }
        if (!in_array($rol, ['admin', 'personel'], true)) {
            json_response(['ok' => false, 'error' => 'Geçersiz rol'], 422);
        }
        $problem = password_problem($sifre, $kullanici);
        if ($problem !== null) {
            json_response(['ok' => false, 'error' => $problem], 422);
        }

        $exists = $pdo->prepare('SELECT id FROM users WHERE kullanici_adi = ?');
        $exists->execute([$kullanici]);
        if ($exists->fetch()) {
            json_response(['ok' => false, 'error' => 'Bu kullanıcı adı zaten kullanılıyor'], 409);
        }

        $pdo->prepare(
            'INSERT INTO users (kullanici_adi, sifre_hash, ad, rol, aktif, sifre_degistirmeli) VALUES (?, ?, ?, ?, 1, 1)'
        )->execute([$kullanici, password_hash($sifre, PASSWORD_DEFAULT), mb_substr($ad, 0, 120), $rol]);
        $id = (int)$pdo->lastInsertId();

        audit_log('kullanici_olustur', 'user', $id, ['kullanici_adi' => $kullanici, 'rol' => $rol]);
        json_response(['ok' => true, 'id' => $id], 201);
    }

    if ($action === 'update' && $method === 'POST') {
        $body = read_json_body();
        $id = (int)($body['id'] ?? 0);
        $ad = trim((string)($body['ad'] ?? ''));
        $rol = (string)($body['rol'] ?? '');
        $aktif = !empty($body['aktif']) ? 1 : 0;

        $cur = $pdo->prepare('SELECT * FROM users WHERE id = ?');
        $cur->execute([$id]);
        $target = $cur->fetch();
        if (!$target) {
            json_response(['ok' => false, 'error' => 'Kullanıcı bulunamadı'], 404);
        }
        if ($ad === '' || !in_array($rol, ['admin', 'personel'], true)) {
            json_response(['ok' => false, 'error' => 'Geçersiz veri'], 422);
        }

        if ($id === $me['id'] && ($rol !== $target['rol'] || $aktif !== (int)$target['aktif'])) {
            json_response(['ok' => false, 'error' => 'Kendi rolünüzü veya durumunuzu değiştiremezsiniz'], 422);
        }

        $adminKaybi = $target['rol'] === 'admin' && (int)$target['aktif'] === 1 && ($rol !== 'admin' || $aktif === 0);
        if ($adminKaybi) {
            $c = $pdo->prepare("SELECT COUNT(*) FROM users WHERE rol = 'admin' AND aktif = 1 AND id != ?");
            $c->execute([$id]);
            if ((int)$c->fetchColumn() < 1) {
                json_response(['ok' => false, 'error' => 'Sistemde en az bir aktif yönetici kalmalı'], 422);
            }
        }

        $pdo->prepare('UPDATE users SET ad = ?, rol = ?, aktif = ? WHERE id = ?')
            ->execute([mb_substr($ad, 0, 120), $rol, $aktif, $id]);

        $degisen = [];
        if ($ad !== $target['ad']) $degisen['ad'] = [$target['ad'], $ad];
        if ($rol !== $target['rol']) $degisen['rol'] = [$target['rol'], $rol];
        if ($aktif !== (int)$target['aktif']) $degisen['aktif'] = [(int)$target['aktif'], $aktif];
        audit_log('kullanici_guncelle', 'user', $id, ['kullanici_adi' => $target['kullanici_adi'], 'degisen' => $degisen]);
        json_response(['ok' => true]);
    }

    if ($action === 'reset_password' && $method === 'POST') {
        $body = read_json_body();
        $id = (int)($body['id'] ?? 0);
        $sifre = (string)($body['sifre'] ?? '');

        $cur = $pdo->prepare('SELECT id, kullanici_adi FROM users WHERE id = ?');
        $cur->execute([$id]);
        $target = $cur->fetch();
        if (!$target) {
            json_response(['ok' => false, 'error' => 'Kullanıcı bulunamadı'], 404);
        }
        $problem = password_problem($sifre, $target['kullanici_adi']);
        if ($problem !== null) {
            json_response(['ok' => false, 'error' => $problem], 422);
        }

        $pdo->prepare('UPDATE users SET sifre_hash = ?, sifre_degistirmeli = 1 WHERE id = ?')
            ->execute([password_hash($sifre, PASSWORD_DEFAULT), $id]);
        $pdo->prepare('DELETE FROM login_attempts WHERE kullanici_adi = ?')
            ->execute([mb_strtolower($target['kullanici_adi'])]);

        audit_log('sifre_sifirla', 'user', $id, ['kullanici_adi' => $target['kullanici_adi']]);
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'error' => 'Geçersiz istek'], 400);
} catch (Throwable $e) {
    handle_exception($e);
}
