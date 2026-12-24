<?php
declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

// Kullanıcı bulunamadığında da aynı sürede cevap vermek için sahte hash ("password")
const DUMMY_HASH = '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi';

try {
    if ($action === 'me' && $method === 'GET') {
        $user = current_user();
        if (!$user) {
            json_response(['ok' => false, 'user' => null], 401);
        }
        json_response(['ok' => true, 'user' => $user, 'csrf' => csrf_token()]);
    }

    if ($action === 'login' && $method === 'POST') {
        $pdo = db();
        $body = read_json_body();
        $kullanici = trim((string)($body['kullanici_adi'] ?? ''));
        $sifre = (string)($body['sifre'] ?? '');

        if ($kullanici === '' || $sifre === '') {
            json_response(['ok' => false, 'error' => 'Kullanıcı adı ve şifre gerekli'], 422);
        }
        $kullanici = mb_substr($kullanici, 0, 64);
        $key = mb_strtolower($kullanici);
        $ip = client_ip();

        // Eski deneme kayıtlarını temizle
        $pdo->exec('DELETE FROM login_attempts WHERE created_at < DATE_SUB(NOW(), INTERVAL 2 DAY)');

        // Kilit kontrolü (kullanıcı+IP ve sadece IP bazında)
        $lock = $pdo->prepare(
            'SELECT COUNT(*) AS c, TIMESTAMPDIFF(SECOND, MIN(created_at), NOW()) AS age
             FROM login_attempts
             WHERE kullanici_adi = ? AND ip = ? AND created_at > DATE_SUB(NOW(), INTERVAL ' . (int)LOGIN_LOCK_SECONDS . ' SECOND)'
        );
        $lock->execute([$key, $ip]);
        $l = $lock->fetch();

        $lockIp = $pdo->prepare(
            'SELECT COUNT(*) AS c, TIMESTAMPDIFF(SECOND, MIN(created_at), NOW()) AS age
             FROM login_attempts
             WHERE ip = ? AND created_at > DATE_SUB(NOW(), INTERVAL ' . (int)LOGIN_LOCK_SECONDS . ' SECOND)'
        );
        $lockIp->execute([$ip]);
        $li = $lockIp->fetch();

        $blocked = null;
        if ((int)$l['c'] >= LOGIN_MAX_FAILS) {
            $blocked = LOGIN_LOCK_SECONDS - (int)$l['age'];
        } elseif ((int)$li['c'] >= LOGIN_MAX_FAILS * 4) {
            $blocked = LOGIN_LOCK_SECONDS - (int)$li['age'];
        }
        if ($blocked !== null) {
            $dk = max(1, (int)ceil($blocked / 60));
            audit_log('login_engellendi', 'user', null, [], null, $kullanici);
            json_response(['ok' => false, 'error' => "Çok fazla hatalı deneme. Yaklaşık {$dk} dakika sonra tekrar deneyin."], 429);
        }

        $stmt = $pdo->prepare('SELECT id, kullanici_adi, sifre_hash, ad, rol, aktif, sifre_degistirmeli FROM users WHERE kullanici_adi = ? LIMIT 1');
        $stmt->execute([$kullanici]);
        $row = $stmt->fetch();

        $valid = password_verify($sifre, $row ? $row['sifre_hash'] : DUMMY_HASH) && $row;

        if (!$valid) {
            $pdo->prepare('INSERT INTO login_attempts (kullanici_adi, ip) VALUES (?, ?)')->execute([$key, $ip]);
            audit_log('login_basarisiz', 'user', $row ? (int)$row['id'] : null, [], null, $kullanici);
            $kalan = max(0, LOGIN_MAX_FAILS - (int)$l['c'] - 1);
            $msg = 'Kullanıcı adı veya şifre hatalı';
            if ($kalan > 0 && $kalan <= 2) {
                $msg .= " ({$kalan} deneme hakkı kaldı)";
            }
            json_response(['ok' => false, 'error' => $msg], 401);
        }

        if (!(int)$row['aktif']) {
            audit_log('login_pasif_hesap', 'user', (int)$row['id'], [], null, $kullanici);
            json_response(['ok' => false, 'error' => 'Hesabınız pasif durumda, yöneticinize başvurun'], 403);
        }

        $pdo->prepare('DELETE FROM login_attempts WHERE kullanici_adi = ? AND ip = ?')->execute([$key, $ip]);

        if (password_needs_rehash($row['sifre_hash'], PASSWORD_DEFAULT)) {
            $pdo->prepare('UPDATE users SET sifre_hash = ? WHERE id = ?')
                ->execute([password_hash($sifre, PASSWORD_DEFAULT), (int)$row['id']]);
        }
        $pdo->prepare('UPDATE users SET son_giris_at = NOW() WHERE id = ?')->execute([(int)$row['id']]);

        session_regenerate_id(true);
        $_SESSION['user'] = ['id' => (int)$row['id']];
        $_SESSION['last_activity'] = time();
        $_SESSION['csrf'] = bin2hex(random_bytes(32));

        $user = current_user(true);
        audit_log('login', 'user', (int)$row['id'], [], $user);
        json_response(['ok' => true, 'user' => $user, 'csrf' => csrf_token()]);
    }

    if ($action === 'change_password' && $method === 'POST') {
        $user = require_auth(true);
        $body = read_json_body();
        $eski = (string)($body['eski_sifre'] ?? '');
        $yeni = (string)($body['yeni_sifre'] ?? '');

        $pdo = db();
        $stmt = $pdo->prepare('SELECT sifre_hash FROM users WHERE id = ?');
        $stmt->execute([$user['id']]);
        $hash = (string)$stmt->fetchColumn();

        if (!password_verify($eski, $hash)) {
            audit_log('sifre_degistirme_hatali', 'user', $user['id']);
            json_response(['ok' => false, 'error' => 'Mevcut şifre hatalı'], 422);
        }
        if ($yeni === $eski) {
            json_response(['ok' => false, 'error' => 'Yeni şifre mevcut şifreyle aynı olamaz'], 422);
        }
        $problem = password_problem($yeni, $user['kullanici_adi']);
        if ($problem !== null) {
            json_response(['ok' => false, 'error' => $problem], 422);
        }

        $pdo->prepare('UPDATE users SET sifre_hash = ?, sifre_degistirmeli = 0 WHERE id = ?')
            ->execute([password_hash($yeni, PASSWORD_DEFAULT), $user['id']]);

        session_regenerate_id(true);
        $user = current_user(true);
        audit_log('sifre_degistirdi', 'user', $user['id']);
        json_response(['ok' => true, 'user' => $user, 'csrf' => csrf_token()]);
    }

    if ($action === 'logout' && $method === 'POST') {
        $user = current_user();
        if ($user) {
            audit_log('logout', 'user', $user['id'], [], $user);
        }
        destroy_session();
        json_response(['ok' => true]);
    }

    json_response(['ok' => false, 'error' => 'Geçersiz istek'], 400);
} catch (Throwable $e) {
    handle_exception($e);
}
