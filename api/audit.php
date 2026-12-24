<?php
declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';
$me = require_auth();
require_role($me, 'admin');

try {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
        json_response(['ok' => false, 'error' => 'GET gerekli'], 405);
    }

    $pdo = db();
    $limit = min(100, max(10, (int)($_GET['limit'] ?? 50)));
    $offset = max(0, (int)($_GET['offset'] ?? 0));
    $aksiyon = trim((string)($_GET['aksiyon'] ?? ''));
    $userId = (int)($_GET['user_id'] ?? 0);

    $where = [];
    $params = [];
    if ($aksiyon !== '') {
        $where[] = 'aksiyon = ?';
        $params[] = $aksiyon;
    }
    if ($userId > 0) {
        $where[] = 'user_id = ?';
        $params[] = $userId;
    }
    $sqlWhere = $where ? 'WHERE ' . implode(' AND ', $where) : '';

    $count = $pdo->prepare("SELECT COUNT(*) FROM audit_log {$sqlWhere}");
    $count->execute($params);
    $toplam = (int)$count->fetchColumn();

    $stmt = $pdo->prepare(
        "SELECT id, user_id, kullanici_adi, aksiyon, hedef_tip, hedef_id, detay, ip, created_at
         FROM audit_log {$sqlWhere}
         ORDER BY id DESC
         LIMIT {$limit} OFFSET {$offset}"
    );
    $stmt->execute($params);

    $aksiyonlar = $pdo->query('SELECT DISTINCT aksiyon FROM audit_log ORDER BY aksiyon')->fetchAll(PDO::FETCH_COLUMN);

    json_response([
        'ok' => true,
        'items' => $stmt->fetchAll(),
        'toplam' => $toplam,
        'limit' => $limit,
        'offset' => $offset,
        'aksiyonlar' => $aksiyonlar,
    ]);
} catch (Throwable $e) {
    handle_exception($e);
}
