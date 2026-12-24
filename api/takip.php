<?php
declare(strict_types=1);

/**
 * Müşteri bilgilendirme sayfası (giriş gerektirmez, yalnızca okuma).
 * Erişim: api/takip.php?t=<araç takip anahtarı>
 * Anahtar 128 bit rastgeledir; personel araç sayfasından paylaşır / yeniler.
 */

require_once dirname(__DIR__) . '/config/db.php';
require_once __DIR__ . '/_lib.php';

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('Referrer-Policy: no-referrer');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'");

function e(?string $s): string
{
    return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
}
function para(float $n): string
{
    return number_format($n, 2, ',', '.') . ' ₺';
}
function tarih(?string $s, bool $saat = false): string
{
    $t = $s ? strtotime($s) : false;
    return $t ? date($saat ? 'd.m.Y H:i' : 'd.m.Y', $t) : '—';
}
function bulunamadi(): void
{
    http_response_code(404);
    usleep(300000);
    exit('<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">'
        . '<body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;background:#f3f5fb;color:#0b1224;text-align:center;padding:24px">'
        . '<div><h1 style="margin:0 0 8px">Bağlantı geçersiz</h1><p style="color:#667085">Bu takip bağlantısı bulunamadı veya yenilenmiş olabilir.<br>Lütfen servisten güncel bağlantıyı isteyin.</p></div></body></html>');
}

function plaka_html(string $plaka): string
{
    $p = strtoupper(preg_replace('/\s+/', '', $plaka) ?? '');
    $parts = preg_match('/^(\d{2})([A-Z]{1,3})(\d{2,4})$/', $p, $m) ? array_slice($m, 1) : [$p !== '' ? $p : '—'];
    $stars = '';
    for ($i = 0; $i < 12; $i++) {
        $a = $i / 12 * M_PI * 2;
        $stars .= sprintf('<circle cx="%.2f" cy="%.2f" r="1.6"/>', 12 + 7.6 * sin($a), 12 - 7.6 * cos($a));
    }
    $num = '';
    foreach ($parts as $x) {
        $num .= '<i>' . e($x) . '</i>';
    }
    return '<span class="plate" role="img" aria-label="Plaka ' . e($plaka) . '"><span class="eu"><svg viewBox="0 0 24 24" fill="#fc0" aria-hidden="true">'
        . $stars . '</svg><b>TR</b></span><span class="num">' . $num . '</span></span>';
}

function foto_grid(array $fotolar): string
{
    if (!$fotolar) {
        return '';
    }
    $h = '<div class="fotos">';
    foreach ($fotolar as $f) {
        $src = '../' . ltrim((string)$f['dosya_yolu'], '/');
        $cap = trim((string)($f['aciklama'] ?? ''));
        $h .= '<figure><img loading="lazy" src="' . e($src) . '" alt="' . e($cap !== '' ? $cap : 'Fotoğraf') . '" data-cap="' . e($cap) . '">'
            . ($cap !== '' ? '<figcaption>' . e($cap) . '</figcaption>' : '') . '</figure>';
    }
    return $h . '</div>';
}

$token = (string)($_GET['t'] ?? '');
if (!preg_match('/^[a-f0-9]{32}$/', $token)) {
    bulunamadi();
}

try {
    $pdo = db();
    $s = $pdo->prepare(
        'SELECT a.id, a.plaka, a.marka_model, COALESCE(m.ad, a.musteri_adi) AS musteri_adi
         FROM araclar a LEFT JOIN musteriler m ON m.id = a.musteri_id
         WHERE a.takip_token = ? LIMIT 1'
    );
    $s->execute([$token]);
    $arac = $s->fetch();
    if (!$arac) {
        bulunamadi();
    }
    $aracId = (int)$arac['id'];
    $ayar = ayar_hepsi($pdo);
    $fiyatGoster = ($ayar['takip_fiyat'] ?? '1') === '1';

    // Son iş emirleri
    $s = $pdo->prepare('SELECT * FROM is_emirleri WHERE arac_id = ? ORDER BY id DESC LIMIT 6');
    $s->execute([$aracId]);
    $emirler = $s->fetchAll();

    $aktif = null;
    foreach ($emirler as $em) {
        if ($em['closed_at'] === null && $em['durum'] !== 'teslim') {
            $aktif = $em;
            break;
        }
    }

    // Araca ait tüm işlemler (son 60)
    $s = $pdo->prepare(
        'SELECT i.id, i.is_emri_id, i.tip, i.aciklama, i.miktar, i.tutar, i.garanti_gun, i.garanti_bitis, i.created_at,
                b.ad AS birim_fiyat_ad
         FROM islemler i LEFT JOIN birim_fiyatlar b ON b.id = i.birim_fiyat_id
         WHERE i.arac_id = ? AND i.silindi_at IS NULL ORDER BY i.id DESC LIMIT 60'
    );
    $s->execute([$aracId]);
    $islemler = $s->fetchAll();
    $fotoMap = islem_fotolari($pdo, array_column($islemler, 'id'));

    $byEmir = [];
    $emirsiz = [];
    foreach ($islemler as $i) {
        if ($i['is_emri_id'] !== null) {
            $byEmir[(int)$i['is_emri_id']][] = $i;
        } else {
            $emirsiz[] = $i;
        }
    }

    $s = $pdo->prepare(
        'SELECT id, dosya_yolu, aciklama FROM fotograflar
         WHERE arac_id = ? AND islem_id IS NULL AND silindi_at IS NULL ORDER BY id DESC LIMIT 12'
    );
    $s->execute([$aracId]);
    $genelFoto = $s->fetchAll();

    $garantiler = array_values(array_filter(
        $islemler,
        fn($i) => $i['garanti_bitis'] !== null && $i['garanti_bitis'] >= date('Y-m-d')
    ));
} catch (Throwable $ex) {
    error_log('takip.php: ' . $ex->getMessage());
    http_response_code(500);
    exit('<!doctype html><meta charset="utf-8"><p style="font-family:sans-serif">Şu anda bilgilere ulaşılamıyor. Lütfen daha sonra tekrar deneyin.</p>');
}

$tipAd = ['yag_bakimi' => 'Yağ bakımı', 'filtre' => 'Filtre', 'genel' => 'Genel bakım', 'diger' => 'Diğer işlem'];
$durumAd = ['bekliyor' => 'Sırada', 'islemde' => 'İşlemde', 'hazir' => 'Hazır', 'teslim' => 'Teslim edildi'];
$durumMsj = [
    'bekliyor' => 'Aracınız sırada; kısa süre içinde işleme alınacak.',
    'islemde' => 'Aracınız şu anda işlemde.',
    'hazir' => 'Aracınız hazır, teslim alabilirsiniz.',
    'teslim' => 'Aracınız teslim edildi.',
];
$adimlar = ['bekliyor', 'islemde', 'hazir', 'teslim'];

$gosterEmir = $aktif ?? ($emirler[0] ?? null);
$durum = $gosterEmir['durum'] ?? null;

$telefon = trim((string)$ayar['firma_telefon']);
$telTel = preg_replace('/[^\d+]/', '', $telefon) ?? '';

function islem_html(array $i, array $fotoMap, array $tipAd, bool $fiyatGoster): string
{
    $baslik = $i['birim_fiyat_ad'] ?: ($i['aciklama'] ?: ($tipAd[$i['tip']] ?? $i['tip']));
    $alt = [];
    if ($i['birim_fiyat_ad'] && $i['aciklama']) {
        $alt[] = e($i['aciklama']);
    }
    $alt[] = e(tarih($i['created_at']));
    if ($i['garanti_bitis']) {
        $alt[] = 'Garanti: ' . e(tarih($i['garanti_bitis'])) . ' tarihine kadar';
    }
    $h = '<div class="islem"><div class="it"><strong>' . e((string)$baslik) . '</strong>'
        . ($fiyatGoster ? '<span class="amt">' . e(para((float)$i['tutar'])) . '</span>' : '') . '</div>'
        . '<div class="sub">' . implode(' · ', $alt) . '</div>'
        . foto_grid($fotoMap[(int)$i['id']] ?? []) . '</div>';
    return $h;
}
?>
<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#0f172e">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo+Black&display=swap">
<title><?= e($ayar['firma_adi']) ?> — Araç bilgilendirme</title>
<style>
  :root { --bg:#f3f5fb; --line:#e7eaf3; --text:#0b1224; --muted:#667085; --accent:#2563eb; --ok:#059669; --grad:linear-gradient(135deg,#2563eb,#6366f1); }
  * { box-sizing:border-box; }
  body { margin:0; font:15px/1.5 "Segoe UI",system-ui,-apple-system,Roboto,sans-serif; color:var(--text); background:var(--bg); -webkit-font-smoothing:antialiased; }
  .top { background:radial-gradient(500px 300px at 90% 0,rgba(99,102,241,.55),transparent 60%),linear-gradient(160deg,#080d1c,#0f172e 60%,#172554); color:#fff; padding:22px 18px 70px; }
  .wrap { max-width:720px; margin:0 auto; }
  .brand { display:flex; justify-content:space-between; align-items:center; gap:12px; }
  .brand h1 { margin:0; font-size:1.1rem; letter-spacing:-.01em; }
  .brand a { background:rgba(255,255,255,.14); color:#fff; text-decoration:none; padding:8px 14px; border-radius:999px; font-weight:600; font-size:.88rem; white-space:nowrap; }
  .hello { margin:22px 0 0; color:#a9b6d3; font-size:.95rem; }
  main { max-width:720px; margin:-52px auto 40px; padding:0 14px; }
  .card { background:#fff; border:1px solid var(--line); border-radius:20px; padding:18px; margin-bottom:14px; box-shadow:0 1px 2px rgba(16,24,40,.04),0 10px 28px rgba(16,24,40,.07); }
  .card h2 { margin:0 0 12px; font-size:.78rem; text-transform:uppercase; letter-spacing:.08em; color:#475467; display:flex; align-items:center; gap:8px; }
  .card h2::before { content:""; width:4px; height:14px; border-radius:3px; background:var(--grad); }
  .vehicle { text-align:center; }
  .vehicle .model { margin-top:12px; color:var(--muted); font-weight:600; }
  .status { margin-top:16px; padding:14px; border-radius:16px; background:#eef3ff; color:#1d4ed8; font-weight:700; text-align:center; }
  .status.hazir { background:#ebfaf3; color:#047857; }
  .status.teslim { background:#f1f4fb; color:#475467; }
  .status small { display:block; font-weight:500; opacity:.8; margin-top:2px; }
  .steps { display:flex; margin:18px 4px 4px; }
  .step { flex:1; text-align:center; position:relative; font-size:.74rem; font-weight:600; color:#98a2b3; }
  .step::before { content:""; display:block; width:16px; height:16px; margin:0 auto 6px; border-radius:50%; background:#fff; border:3px solid #d0d5dd; position:relative; z-index:1; }
  .step::after { content:""; position:absolute; top:7px; left:-50%; width:100%; height:3px; background:#d0d5dd; z-index:0; }
  .step:first-child::after { display:none; }
  .step.done { color:var(--text); }
  .step.done::before { background:var(--accent); border-color:var(--accent); }
  .step.done::after { background:var(--accent); }
  .step.now::before { box-shadow:0 0 0 5px rgba(37,99,235,.2); }
  .emir-h { display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px; }
  .chip { display:inline-block; padding:3px 10px; border-radius:999px; font-size:.74rem; font-weight:700; background:#eef3ff; color:#1d4ed8; }
  .chip.ok { background:#ebfaf3; color:#047857; } .chip.warn { background:#fff7e6; color:#b45309; } .chip.mut { background:#f1f4fb; color:#667085; }
  .islem { padding:12px 0; border-top:1px solid var(--line); }
  .islem:first-of-type { border-top:0; padding-top:0; }
  .it { display:flex; justify-content:space-between; gap:10px; }
  .amt { font-weight:700; color:var(--accent); white-space:nowrap; }
  .sub { color:var(--muted); font-size:.85rem; }
  .sum { display:grid; grid-template-columns:1fr auto; gap:3px 12px; margin-top:12px; padding-top:12px; border-top:1px dashed #cbd5e1; }
  .sum .v { text-align:right; font-weight:600; } .sum .big { font-size:1.1rem; font-weight:800; }
  .fotos { display:grid; grid-template-columns:repeat(auto-fill,minmax(130px,1fr)); gap:8px; margin-top:10px; }
  figure { margin:0; } figure img { width:100%; aspect-ratio:4/3; object-fit:cover; border-radius:12px; border:1px solid var(--line); background:#f1f4fb; cursor:zoom-in; display:block; }
  figcaption { font-size:.78rem; color:#475467; margin-top:4px; line-height:1.3; }
  .gar { display:flex; justify-content:space-between; gap:10px; padding:8px 0; border-top:1px solid var(--line); }
  .gar:first-of-type { border-top:0; padding-top:0; }
  .muted { color:var(--muted); }
  .foot { text-align:center; color:var(--muted); font-size:.82rem; padding:6px 14px 30px; }
  details summary { cursor:pointer; font-weight:700; list-style:none; } details summary::-webkit-details-marker { display:none; }
  details summary::after { content:"▾"; float:right; color:#98a2b3; } details[open] summary::after { content:"▴"; }
  details .body { margin-top:10px; }
  /* Plaka */
  .plate { --ph:64px; display:inline-flex; align-items:stretch; height:var(--ph); background:#fff; border:max(2px,calc(var(--ph)*.07)) solid #000; border-radius:calc(var(--ph)*.1); overflow:hidden; box-shadow:0 2px 8px rgba(15,23,42,.25); font-family:"Archivo Black","Arial Black","Helvetica Neue",Arial,sans-serif; line-height:1; max-width:100%; }
  .plate .eu { width:calc(var(--ph)*.5); background:#0a3ca8; color:#fff; display:flex; flex-direction:column; align-items:center; justify-content:flex-end; padding:0 0 calc(var(--ph)*.1); }
  .plate .eu svg { display:none; } .plate .eu b { font:800 calc(var(--ph)*.27)/1 Arial,sans-serif; }
  .plate .num { display:flex; align-items:center; gap:calc(var(--ph)*.2); padding:0 calc(var(--ph)*.22) 0 calc(var(--ph)*.2); font-size:calc(var(--ph)*.58); font-weight:400; color:#000; letter-spacing:.02em; }
  .plate .num i { font-style:normal; }
  @media (max-width:380px) { .plate { --ph:52px; } }
  /* Büyütme */
  #lb { position:fixed; inset:0; background:rgba(8,13,28,.92); display:none; flex-direction:column; align-items:center; justify-content:center; z-index:50; padding:16px; }
  #lb.on { display:flex; } #lb img { max-width:100%; max-height:80vh; border-radius:12px; } #lb p { color:#e2e8f0; margin:12px 0 0; text-align:center; max-width:640px; }
  #lb button { position:absolute; top:14px; right:14px; background:rgba(255,255,255,.15); color:#fff; border:0; border-radius:999px; width:42px; height:42px; font-size:1.3rem; cursor:pointer; }
</style>
</head>
<body>
<div class="top"><div class="wrap">
  <div class="brand">
    <h1><?= e($ayar['firma_adi']) ?></h1>
    <?php if ($telTel !== ''): ?><a href="tel:<?= e($telTel) ?>">Ara: <?= e($telefon) ?></a><?php endif; ?>
  </div>
  <p class="hello"><?= $arac['musteri_adi'] ? 'Merhaba ' . e($arac['musteri_adi']) . ', aracınızın güncel durumu aşağıdadır.' : 'Aracınızın güncel durumu aşağıdadır.' ?></p>
</div></div>

<main>
  <section class="card vehicle">
    <?= plaka_html((string)$arac['plaka']) ?>
    <?php if ($arac['marka_model']): ?><div class="model"><?= e($arac['marka_model']) ?></div><?php endif; ?>

    <?php if ($gosterEmir): ?>
      <div class="status <?= e($durum) ?>">
        <?= e($durumMsj[$durum] ?? '') ?>
        <small><?= e($gosterEmir['no'] ?: '#' . $gosterEmir['id']) ?> · Son güncelleme: <?= e(tarih($gosterEmir['updated_at'] ?? $gosterEmir['created_at'], true)) ?></small>
      </div>
      <?php $idx = array_search($durum, $adimlar, true); ?>
      <div class="steps" aria-label="İş durumu">
        <?php foreach ($adimlar as $n => $k): ?>
          <div class="step<?= $n <= $idx ? ' done' : '' ?><?= $n === $idx ? ' now' : '' ?>"><?= e($durumAd[$k]) ?></div>
        <?php endforeach; ?>
      </div>
    <?php else: ?>
      <div class="status teslim">Aracınız için henüz bir iş emri bulunmuyor.</div>
    <?php endif; ?>
  </section>

  <?php if ($aktif): ?>
    <?php $o = isemri_ozet($pdo, (int)$aktif['id'], $ayar); $ks = $byEmir[(int)$aktif['id']] ?? []; ?>
    <section class="card">
      <h2>Yapılan işlemler</h2>
      <?php if (!empty($aktif['aciklama'])): ?><p class="sub" style="margin:0 0 10px"><?= e($aktif['aciklama']) ?></p><?php endif; ?>
      <?php if ($ks): foreach (array_reverse($ks) as $i) { echo islem_html($i, $fotoMap, $tipAd, $fiyatGoster); } else: ?>
        <p class="muted" style="margin:0">Henüz işlem eklenmedi. Yapılan işlemler burada görünecek.</p>
      <?php endif; ?>
      <?php if ($fiyatGoster && $o['genel_toplam'] > 0): ?>
        <div class="sum">
          <?php if ($o['indirim'] > 0): ?><span>İndirim</span><span class="v">− <?= e(para($o['indirim'])) ?></span><?php endif; ?>
          <span>Toplam</span><span class="v big"><?= e(para($o['genel_toplam'])) ?></span>
          <span>Ödenen</span><span class="v"><?= e(para($o['odenen'])) ?></span>
          <span><?= $o['kalan'] < 0 ? 'Fazla ödeme' : 'Kalan' ?></span>
          <span class="v big" style="color:<?= $o['kalan'] > 0.004 ? '#dc2626' : '#059669' ?>"><?= e(para(abs($o['kalan']))) ?></span>
        </div>
      <?php endif; ?>
    </section>
  <?php endif; ?>

  <?php if ($garantiler): ?>
    <section class="card">
      <h2>Aktif garantiler</h2>
      <?php foreach ($garantiler as $g): ?>
        <div class="gar">
          <span><?= e((string)($g['birim_fiyat_ad'] ?: ($g['aciklama'] ?: ($tipAd[$g['tip']] ?? $g['tip'])))) ?></span>
          <span class="chip ok"><?= e(tarih($g['garanti_bitis'])) ?>'e kadar</span>
        </div>
      <?php endforeach; ?>
    </section>
  <?php endif; ?>

  <?php
  $gecmis = array_filter($emirler, fn($em) => !$aktif || (int)$em['id'] !== (int)$aktif['id']);
  if ($gecmis || $emirsiz): ?>
    <section class="card">
      <h2>Geçmiş işlemler</h2>
      <?php foreach ($gecmis as $em):
          $ks = $byEmir[(int)$em['id']] ?? [];
          $o = isemri_ozet($pdo, (int)$em['id'], $ayar); ?>
        <details style="padding:10px 0;border-top:1px solid var(--line)">
          <summary>
            <?= e($em['no'] ?: '#' . $em['id']) ?>
            <span class="chip <?= $em['durum'] === 'teslim' ? 'mut' : '' ?>" style="margin-left:6px"><?= e($durumAd[$em['durum']] ?? $em['durum']) ?></span>
            <span class="sub" style="margin-left:6px"><?= e(tarih($em['created_at'])) ?></span>
          </summary>
          <div class="body">
            <?php if ($ks): foreach (array_reverse($ks) as $i) { echo islem_html($i, $fotoMap, $tipAd, $fiyatGoster); } else: ?>
              <p class="muted" style="margin:0">Bu iş emrinde işlem kaydı yok.</p>
            <?php endif; ?>
            <?php if ($fiyatGoster && $o['genel_toplam'] > 0): ?>
              <div class="sum"><span>Toplam</span><span class="v big"><?= e(para($o['genel_toplam'])) ?></span>
              <span><?= $o['kalan'] > 0.004 ? 'Kalan' : 'Durum' ?></span>
              <span class="v"><?= $o['kalan'] > 0.004 ? e(para($o['kalan'])) : 'Ödendi' ?></span></div>
            <?php endif; ?>
          </div>
        </details>
      <?php endforeach; ?>
      <?php if ($emirsiz): ?>
        <details style="padding:10px 0;border-top:1px solid var(--line)">
          <summary>Diğer işlemler <span class="sub" style="margin-left:6px"><?= count($emirsiz) ?> kayıt</span></summary>
          <div class="body"><?php foreach ($emirsiz as $i) { echo islem_html($i, $fotoMap, $tipAd, $fiyatGoster); } ?></div>
        </details>
      <?php endif; ?>
    </section>
  <?php endif; ?>

  <?php if ($genelFoto): ?>
    <section class="card"><h2>Araç fotoğrafları</h2><?= foto_grid($genelFoto) ?></section>
  <?php endif; ?>

  <p class="foot">
    <?= e($ayar['firma_adi']) ?>
    <?php if ($ayar['firma_adres'] !== ''): ?><br><?= e($ayar['firma_adres']) ?><?php endif; ?>
    <?php if ($ayar['fis_notu'] !== ''): ?><br><?= e($ayar['fis_notu']) ?><?php endif; ?>
  </p>
</main>

<div id="lb" role="dialog" aria-modal="true"><button type="button" aria-label="Kapat">×</button><img alt=""><p></p></div>
<script>
(function () {
  var lb = document.getElementById('lb'), im = lb.querySelector('img'), cp = lb.querySelector('p');
  document.addEventListener('click', function (ev) {
    var t = ev.target;
    if (t.tagName === 'IMG' && t.closest('figure')) { im.src = t.src; cp.textContent = t.getAttribute('data-cap') || ''; lb.classList.add('on'); }
    else if (lb.classList.contains('on')) { lb.classList.remove('on'); im.removeAttribute('src'); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') lb.classList.remove('on'); });
})();
</script>
</body>
</html>
