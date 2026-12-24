<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/db.php';

// ——— Güvenlik başlıkları ———
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
header('Referrer-Policy: same-origin');

if (!APP_DEBUG) {
    ini_set('display_errors', '0');
}

// ——— Oturum ———
if (session_status() !== PHP_SESSION_ACTIVE) {
    $https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
    session_name('BAKIMSID');
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.gc_maxlifetime', (string)SESSION_IDLE_SECONDS);
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => $https,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

set_exception_handler('handle_exception');

// ——— Yardımcılar ———

function client_ip(): string
{
    return substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45);
}

function json_response(array $data, int $code = 200): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function read_json_body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || $raw === '') {
        return [];
    }
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

// ——— Hata yönetimi ———

function log_error(Throwable $e, string $ref): void
{
    try {
        $dir = storage_dir() . DIRECTORY_SEPARATOR . 'logs';
        if (!is_dir($dir)) {
            @mkdir($dir, 0775, true);
        }
        $u = current_user_cached_id();
        $line = sprintf(
            "[%s] ref=%s ip=%s user=%s %s %s\n%s: %s in %s:%d\n%s\n\n",
            date('Y-m-d H:i:s'),
            $ref,
            client_ip(),
            $u !== null ? (string)$u : '-',
            $_SERVER['REQUEST_METHOD'] ?? '-',
            $_SERVER['REQUEST_URI'] ?? '-',
            get_class($e),
            $e->getMessage(),
            $e->getFile(),
            $e->getLine(),
            $e->getTraceAsString()
        );
        @file_put_contents($dir . DIRECTORY_SEPARATOR . 'app-' . date('Y-m') . '.log', $line, FILE_APPEND | LOCK_EX);
    } catch (Throwable $ignored) {
        // Loglama hatası uygulamayı durdurmamalı
    }
}

function current_user_cached_id(): ?int
{
    return isset($_SESSION['user']['id']) ? (int)$_SESSION['user']['id'] : null;
}

/** Beklenmeyen hatayı loglar, istemciye detay sızdırmadan genel mesaj döner. */
function handle_exception(Throwable $e): void
{
    $ref = bin2hex(random_bytes(4));
    log_error($e, $ref);

    if ($e instanceof PDOException && ($e->errorInfo[0] ?? '') === '23000') {
        $code = (int)($e->errorInfo[1] ?? 0);
        if ($code === 1062) {
            json_response(['ok' => false, 'error' => 'Bu kayıt zaten mevcut (benzersiz alan çakışması)'], 409);
        }
        if ($code === 1451 || $code === 1452) {
            json_response(['ok' => false, 'error' => 'Kayıt başka kayıtlarla ilişkili olduğu için işlem yapılamadı'], 409);
        }
    }

    $payload = ['ok' => false, 'error' => 'Beklenmeyen bir hata oluştu. Referans: ' . $ref, 'ref' => $ref];
    if (APP_DEBUG) {
        $payload['debug'] = $e->getMessage();
    }
    json_response($payload, 500);
}

// ——— Kimlik doğrulama / yetki ———

function destroy_session(): void
{
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'] ?? '', (bool)$p['secure'], (bool)$p['httponly']);
    }
    if (session_status() === PHP_SESSION_ACTIVE) {
        session_destroy();
    }
}

/** Oturumdaki kullanıcıyı veritabanıyla doğrular (pasif/silinmiş kullanıcı düşer). */
function auth_load_user(): ?array
{
    $su = $_SESSION['user'] ?? null;
    if (!is_array($su) || empty($su['id'])) {
        return null;
    }

    $last = (int)($_SESSION['last_activity'] ?? 0);
    if ($last > 0 && (time() - $last) > SESSION_IDLE_SECONDS) {
        destroy_session();
        return null;
    }

    $stmt = db()->prepare('SELECT id, kullanici_adi, ad, rol, aktif, sifre_degistirmeli FROM users WHERE id = ? LIMIT 1');
    $stmt->execute([(int)$su['id']]);
    $row = $stmt->fetch();
    if (!$row || !(int)$row['aktif']) {
        destroy_session();
        return null;
    }

    $_SESSION['last_activity'] = time();
    $user = [
        'id' => (int)$row['id'],
        'kullanici_adi' => $row['kullanici_adi'],
        'ad' => $row['ad'],
        'rol' => $row['rol'],
        'sifre_degistirmeli' => (bool)(int)$row['sifre_degistirmeli'],
    ];
    $_SESSION['user'] = $user;
    return $user;
}

function current_user(bool $refresh = false): ?array
{
    static $cache = null;
    static $loaded = false;
    if ($refresh || !$loaded) {
        $cache = auth_load_user();
        $loaded = true;
    }
    return $cache;
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf']) || !is_string($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

function verify_csrf(): void
{
    $sent = (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
    $real = (string)($_SESSION['csrf'] ?? '');
    if ($real === '' || $sent === '' || !hash_equals($real, $sent)) {
        json_response(['ok' => false, 'error' => 'Güvenlik doğrulaması başarısız, sayfayı yenileyin', 'kod' => 'csrf'], 403);
    }
}

function require_auth(bool $allowPasswordChange = false): array
{
    $user = current_user();
    if (!$user) {
        json_response(['ok' => false, 'error' => 'Oturum gerekli'], 401);
    }
    if (!in_array($_SERVER['REQUEST_METHOD'] ?? 'GET', ['GET', 'HEAD'], true)) {
        verify_csrf();
    }
    if ($user['sifre_degistirmeli'] && !$allowPasswordChange) {
        json_response([
            'ok' => false,
            'error' => 'Devam etmeden önce şifrenizi değiştirmelisiniz',
            'kod' => 'sifre_degistir',
        ], 403);
    }
    return $user;
}

function require_role(array $user, string ...$roles): void
{
    if (!in_array($user['rol'] ?? '', $roles, true)) {
        json_response(['ok' => false, 'error' => 'Bu işlem için yetkiniz yok', 'kod' => 'yetki'], 403);
    }
}

/** Şifre politikası; sorun varsa Türkçe mesaj döner. */
function password_problem(string $pw, string $username = ''): ?string
{
    if (mb_strlen($pw) < 8) {
        return 'Şifre en az 8 karakter olmalı';
    }
    if (strlen($pw) > 72) {
        return 'Şifre en fazla 72 karakter olabilir';
    }
    if (!preg_match('/\p{L}/u', $pw) || !preg_match('/\d/', $pw)) {
        return 'Şifre en az bir harf ve bir rakam içermeli';
    }
    if ($username !== '' && mb_strtolower($pw) === mb_strtolower($username)) {
        return 'Şifre kullanıcı adıyla aynı olamaz';
    }
    $common = ['admin123', 'password1', '12345678', '123456789', 'qwerty123', 'abcd1234', 'sifre123', '1q2w3e4r'];
    if (in_array(mb_strtolower($pw), $common, true)) {
        return 'Bu şifre çok yaygın, daha güçlü bir şifre seçin';
    }
    return null;
}

// ——— Denetim kaydı ———

/**
 * İşlem geçmişi kaydı. Hata olursa asıl işlemi bozmaz.
 * $actor verilmezse oturumdaki kullanıcı kullanılır.
 */
function audit_log(string $aksiyon, ?string $hedefTip = null, ?int $hedefId = null, array $detay = [], ?array $actor = null, string $kullaniciAdi = ''): void
{
    try {
        $actor = $actor ?? current_user();
        $stmt = db()->prepare(
            'INSERT INTO audit_log (user_id, kullanici_adi, aksiyon, hedef_tip, hedef_id, detay, ip)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $actor['id'] ?? null,
            $actor['kullanici_adi'] ?? $kullaniciAdi,
            $aksiyon,
            $hedefTip,
            $hedefId,
            $detay ? json_encode($detay, JSON_UNESCAPED_UNICODE) : null,
            client_ip(),
        ]);
    } catch (Throwable $e) {
        log_error($e, 'audit');
    }
}
