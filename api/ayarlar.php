<?php
declare(strict_types=1);

require_once __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_lib.php';
$user = require_auth();

$action = $_GET['action'] ?? 'get';

try {
    $pdo = db();

    if ($action === 'get' && $_SERVER['REQUEST_METHOD'] === 'GET') {
        json_response(['ok' => true, 'ayarlar' => ayar_hepsi($pdo)]);
    }

    if ($action === 'update' && $_SERVER['REQUEST_METHOD'] === 'POST') {
        require_role($user, 'admin');
        $body = read_json_body();

        $limits = ['firma_adi' => 120, 'firma_adres' => 255, 'firma_telefon' => 40, 'firma_vergi' => 60, 'fis_notu' => 500];
        $yeni = [];
        foreach ($limits as $k => $max) {
            if (array_key_exists($k, $body)) {
                $v = trim((string)$body[$k]);
                if (mb_strlen($v) > $max) {
                    json_response(['ok' => false, 'error' => "{$k} en fazla {$max} karakter olabilir"], 422);
                }
                $yeni[$k] = $v;
            }
        }
        if (array_key_exists('kdv_orani', $body)) {
            $kdv = (float)$body['kdv_orani'];
            if ($kdv < 0 || $kdv > 100) {
                json_response(['ok' => false, 'error' => 'KDV oranı 0 ile 100 arasında olmalı'], 422);
            }
            $yeni['kdv_orani'] = (string)$kdv;
        }
        if (array_key_exists('takip_fiyat', $body)) {
            $yeni['takip_fiyat'] = !empty($body['takip_fiyat']) && $body['takip_fiyat'] !== '0' ? '1' : '0';
        }
        if (isset($yeni['firma_adi']) && $yeni['firma_adi'] === '') {
            json_response(['ok' => false, 'error' => 'Firma adı boş olamaz'], 422);
        }

        $eski = ayar_hepsi($pdo);
        $up = $pdo->prepare('INSERT INTO ayarlar (anahtar, deger) VALUES (?, ?) ON DUPLICATE KEY UPDATE deger = VALUES(deger)');
        $degisen = [];
        foreach ($yeni as $k => $v) {
            if ((string)$eski[$k] !== $v) {
                $up->execute([$k, $v]);
                $degisen[$k] = [$eski[$k], $v];
            }
        }
        if ($degisen) {
            audit_log('ayar_guncelle', 'ayar', null, ['degisen' => $degisen]);
        }
        json_response(['ok' => true, 'ayarlar' => ayar_hepsi($pdo)]);
    }

    json_response(['ok' => false, 'error' => 'Geçersiz istek'], 400);
} catch (Throwable $e) {
    handle_exception($e);
}
