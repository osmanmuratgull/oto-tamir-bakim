<?php
declare(strict_types=1);

/**
 * Yazdırılabilir servis fişi / teslim formu (A4 ve dar fiş yazıcısı uyumlu).
 * Kullanım: api/fis.php?id=<iş emri id>[&print=1]
 * Tarayıcının "Yazdır" penceresinden "PDF olarak kaydet" seçilerek PDF alınır.
 */

require_once __DIR__ . '/_bootstrap.php';
require_once __DIR__ . '/_lib.php';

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
    if (!$s) {
        return '—';
    }
    $t = strtotime($s);
    return $t ? date($saat ? 'd.m.Y H:i' : 'd.m.Y', $t) : '—';
}

header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');

$user = current_user();
if (!$user || $user['sifre_degistirmeli']) {
    http_response_code(401);
    exit('<!doctype html><meta charset="utf-8"><p style="font-family:sans-serif">Oturum gerekli. Lütfen uygulamaya giriş yapıp tekrar deneyin.</p>');
}

try {
    $pdo = db();
    $id = (int)($_GET['id'] ?? 0);

    $s = $pdo->prepare('SELECT e.*, u.ad AS kullanici_ad FROM is_emirleri e LEFT JOIN users u ON u.id = e.user_id WHERE e.id = ?');
    $s->execute([$id]);
    $emir = $s->fetch();
    if (!$emir) {
        http_response_code(404);
        exit('<!doctype html><meta charset="utf-8"><p style="font-family:sans-serif">İş emri bulunamadı.</p>');
    }

    $s = $pdo->prepare(
        'SELECT a.plaka, a.marka_model, COALESCE(m.ad, a.musteri_adi) AS musteri_adi,
                COALESCE(m.telefon, a.telefon) AS telefon, m.adres, m.vergi_no
         FROM araclar a LEFT JOIN musteriler m ON m.id = a.musteri_id WHERE a.id = ?'
    );
    $s->execute([(int)$emir['arac_id']]);
    $arac = $s->fetch() ?: [];

    $s = $pdo->prepare(
        'SELECT i.*, b.ad AS birim_fiyat_ad FROM islemler i
         LEFT JOIN birim_fiyatlar b ON b.id = i.birim_fiyat_id
         WHERE i.is_emri_id = ? AND i.silindi_at IS NULL ORDER BY i.id'
    );
    $s->execute([$id]);
    $kalemler = $s->fetchAll();

    $s = $pdo->prepare('SELECT * FROM odemeler WHERE is_emri_id = ? AND iptal_at IS NULL ORDER BY id');
    $s->execute([$id]);
    $odemeler = $s->fetchAll();

    $ayar = ayar_hepsi($pdo);
    $o = isemri_ozet($pdo, $id, $ayar);
} catch (Throwable $ex) {
    handle_exception($ex);
}

$tipAd = ['yag_bakimi' => 'Yağ bakımı', 'filtre' => 'Filtre', 'genel' => 'Genel bakım', 'diger' => 'Diğer'];
$yontemAd = ['nakit' => 'Nakit', 'kart' => 'Kart', 'havale' => 'Havale/EFT', 'diger' => 'Diğer'];
$durumAd = ['bekliyor' => 'Bekliyor', 'islemde' => 'İşlemde', 'hazir' => 'Hazır', 'teslim' => 'Teslim edildi'];
$odemeAd = ['yok' => '—', 'odendi' => 'ÖDENDİ', 'kismi' => 'KISMİ ÖDEME', 'odenmedi' => 'ÖDENMEDİ', 'fazla' => 'FAZLA ÖDEME'];
$no = $emir['no'] ?: ('#' . $emir['id']);
?>
<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Servis Fişi <?= e($no) ?> — <?= e($arac['plaka'] ?? '') ?></title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { font: 13px/1.45 "Segoe UI", Arial, sans-serif; color: #111; margin: 0; background: #eceff3; }
  .bar { position: sticky; top: 0; background: #1f2937; color: #fff; padding: 10px 16px; display: flex; gap: 10px; align-items: center; }
  .bar button, .bar a { background: #2563eb; color: #fff; border: 0; border-radius: 6px; padding: 8px 14px; font: inherit; cursor: pointer; text-decoration: none; }
  .bar a.sec { background: #374151; }
  .bar .sp { flex: 1; }
  .sheet { background: #fff; width: 210mm; max-width: 100%; margin: 14px auto; padding: 14mm 14mm 12mm; box-shadow: 0 2px 10px rgba(0,0,0,.15); }
  header.f { display: flex; justify-content: space-between; gap: 16px; border-bottom: 2px solid #111; padding-bottom: 10px; margin-bottom: 12px; }
  header.f h1 { margin: 0 0 2px; font-size: 20px; }
  header.f .muted { color: #444; font-size: 12px; }
  .doc { text-align: right; }
  .doc .t { font-size: 16px; font-weight: 700; letter-spacing: .5px; }
  .doc .n { font-size: 18px; font-weight: 700; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 12px; }
  .box { border: 1px solid #bbb; border-radius: 4px; padding: 8px 10px; }
  .box h3 { margin: 0 0 4px; font-size: 11px; text-transform: uppercase; letter-spacing: .6px; color: #555; }
  .box .v { font-size: 14px; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
  th, td { padding: 6px 8px; border-bottom: 1px solid #ddd; text-align: left; vertical-align: top; }
  th { background: #f3f4f6; font-size: 11px; text-transform: uppercase; letter-spacing: .5px; }
  td.r, th.r { text-align: right; white-space: nowrap; }
  .small { font-size: 11px; color: #555; }
  .tot { margin-left: auto; width: 62%; }
  .tot td { border: 0; padding: 3px 8px; }
  .tot tr.g td { font-size: 15px; font-weight: 700; border-top: 2px solid #111; padding-top: 6px; }
  .tot tr.k td { font-weight: 700; }
  .stamp { display: inline-block; border: 2px solid #111; padding: 2px 10px; font-weight: 700; letter-spacing: 1px; border-radius: 4px; }
  .note { border-top: 1px dashed #999; margin-top: 10px; padding-top: 8px; font-size: 12px; color: #333; }
  .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 30px; margin-top: 26px; }
  .sign div { border-top: 1px solid #111; padding-top: 4px; text-align: center; font-size: 12px; min-height: 48px; }
  .wr { font-size: 11px; color: #333; margin-top: 8px; }
  .plate { display: inline-flex; align-items: stretch; height: 34px; border: 2px solid #111; border-radius: 5px; overflow: hidden; background: #fff; font-family: "Arial Narrow", "Roboto Condensed", Impact, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .plate .eu { width: 20px; background: #003399; color: #fff; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 3px; }
  .plate .eu b { font: 700 9px/1 Arial, sans-serif; }
  .plate .num { display: flex; align-items: center; gap: 5px; padding: 0 9px 0 7px; font-size: 25px; font-weight: 700; color: #111; line-height: 1; }
  .plate .num i { font-style: normal; }
  @page { size: A4; margin: 8mm; }
  @media print {
    body { background: #fff; }
    .bar { display: none; }
    .sheet { box-shadow: none; margin: 0; padding: 0; width: auto; }
  }
  @media (max-width: 600px) { .sheet { padding: 10px; } .grid { grid-template-columns: 1fr; } .tot { width: 100%; } }
</style>
</head>
<body>
<div class="bar">
  <button type="button" onclick="window.print()">Yazdır / PDF kaydet</button>
  <a class="sec" href="javascript:window.close()">Kapat</a>
  <span class="sp"></span>
  <span class="small" style="color:#cbd5e1">PDF için yazdır penceresinde “PDF olarak kaydet” seçin</span>
</div>

<main class="sheet">
  <header class="f">
    <div>
      <h1><?= e($ayar['firma_adi']) ?></h1>
      <?php if ($ayar['firma_adres'] !== ''): ?><div class="muted"><?= e($ayar['firma_adres']) ?></div><?php endif; ?>
      <div class="muted">
        <?php if ($ayar['firma_telefon'] !== ''): ?>Tel: <?= e($ayar['firma_telefon']) ?><?php endif; ?>
        <?php if ($ayar['firma_vergi'] !== ''): ?> &nbsp; Vergi: <?= e($ayar['firma_vergi']) ?><?php endif; ?>
      </div>
    </div>
    <div class="doc">
      <div class="t">SERVİS FİŞİ</div>
      <div class="n"><?= e($no) ?></div>
      <div class="muted">Tarih: <?= e(tarih($emir['created_at'], true)) ?></div>
      <div class="muted">Durum: <?= e($durumAd[$emir['durum']] ?? $emir['durum']) ?></div>
    </div>
  </header>

  <section class="grid">
    <div class="box">
      <h3>Müşteri</h3>
      <div class="v"><?= e($arac['musteri_adi'] ?? '') ?: '—' ?></div>
      <div class="small"><?= e($arac['telefon'] ?? '') ?></div>
      <?php if (!empty($arac['adres'])): ?><div class="small"><?= e($arac['adres']) ?></div><?php endif; ?>
      <?php if (!empty($arac['vergi_no'])): ?><div class="small">Vergi/TC: <?= e($arac['vergi_no']) ?></div><?php endif; ?>
    </div>
    <div class="box">
      <h3>Araç</h3>
      <div class="v"><?php
        $pl = strtoupper(preg_replace('/\s+/', '', (string)($arac['plaka'] ?? '')));
        $pp = preg_match('/^(\d{2})([A-Z]{1,3})(\d{2,4})$/', $pl, $pm) ? array_slice($pm, 1) : [$pl !== '' ? $pl : '—'];
      ?><span class="plate"><span class="eu"><b>TR</b></span><span class="num"><?php foreach ($pp as $x): ?><i><?= e($x) ?></i><?php endforeach; ?></span></span></div>
      <div class="small"><?= e($arac['marka_model'] ?? '') ?></div>
      <?php if ($emir['closed_at']): ?><div class="small">Teslim: <?= e(tarih($emir['closed_at'], true)) ?></div><?php endif; ?>
    </div>
  </section>

  <?php if (!empty($emir['aciklama'])): ?>
    <div class="box" style="margin-bottom:12px"><h3>Yapılacak / Şikâyet</h3><?= nl2br(e($emir['aciklama'])) ?></div>
  <?php endif; ?>

  <table>
    <thead><tr><th style="width:28px">#</th><th>İşlem / Parça</th><th class="r">Miktar</th><th class="r">Birim</th><th class="r">Tutar</th></tr></thead>
    <tbody>
    <?php if (!$kalemler): ?>
      <tr><td colspan="5" class="small">Henüz kalem eklenmemiş.</td></tr>
    <?php endif; ?>
    <?php foreach ($kalemler as $i => $k):
        $ad = $k['birim_fiyat_ad'] ?: ($k['aciklama'] ?: ($tipAd[$k['tip']] ?? $k['tip']));
        $miktar = (float)$k['miktar'];
        $birim = $miktar > 0 ? (float)$k['tutar'] / $miktar : (float)$k['tutar'];
    ?>
      <tr>
        <td><?= $i + 1 ?></td>
        <td>
          <?= e($ad) ?>
          <?php if ($k['birim_fiyat_ad'] && $k['aciklama']): ?><div class="small"><?= e($k['aciklama']) ?></div><?php endif; ?>
          <?php if ($k['garanti_bitis']): ?><div class="small">Garanti bitiş: <?= e(tarih($k['garanti_bitis'])) ?></div><?php endif; ?>
        </td>
        <td class="r"><?= e(rtrim(rtrim(number_format($miktar, 2, ',', '.'), '0'), ',')) ?></td>
        <td class="r"><?= e(para($birim)) ?></td>
        <td class="r"><?= e(para((float)$k['tutar'])) ?></td>
      </tr>
    <?php endforeach; ?>
    </tbody>
  </table>

  <table class="tot">
    <tr><td>Ara toplam</td><td class="r"><?= e(para($o['ara_toplam'])) ?></td></tr>
    <?php if ($o['indirim'] > 0): ?>
      <tr><td>İndirim</td><td class="r">− <?= e(para($o['indirim'])) ?></td></tr>
    <?php endif; ?>
    <tr class="g"><td>GENEL TOPLAM</td><td class="r"><?= e(para($o['genel_toplam'])) ?></td></tr>
    <?php if ($o['kdv_orani'] > 0): ?>
      <tr><td class="small">Matrah</td><td class="r small"><?= e(para($o['matrah'])) ?></td></tr>
      <tr><td class="small">KDV %<?= e(rtrim(rtrim(number_format($o['kdv_orani'], 2, ',', ''), '0'), ',')) ?> (fiyatlara dahildir)</td><td class="r small"><?= e(para($o['kdv'])) ?></td></tr>
    <?php endif; ?>
    <tr><td>Ödenen</td><td class="r"><?= e(para($o['odenen'])) ?></td></tr>
    <tr class="k"><td><?= $o['kalan'] < 0 ? 'Fazla ödeme' : 'Kalan' ?></td><td class="r"><?= e(para(abs($o['kalan']))) ?></td></tr>
  </table>
  <div style="text-align:right;margin-bottom:8px"><span class="stamp"><?= e($odemeAd[$o['odeme_durumu']]) ?></span></div>

  <?php if ($odemeler): ?>
    <table>
      <thead><tr><th>Ödeme tarihi</th><th>Yöntem</th><th>Açıklama</th><th class="r">Tutar</th></tr></thead>
      <tbody>
      <?php foreach ($odemeler as $od): ?>
        <tr>
          <td><?= e(tarih($od['created_at'], true)) ?></td>
          <td><?= e($yontemAd[$od['yontem']] ?? $od['yontem']) ?></td>
          <td><?= e($od['aciklama']) ?></td>
          <td class="r"><?= e(para((float)$od['tutar'])) ?></td>
        </tr>
      <?php endforeach; ?>
      </tbody>
    </table>
  <?php endif; ?>

  <?php if ($ayar['fis_notu'] !== ''): ?><div class="note"><?= nl2br(e($ayar['fis_notu'])) ?></div><?php endif; ?>
  <div class="wr">Garanti kapsamındaki işlemler belirtilen tarihe kadar geçerlidir. Bu belge mali değeri olmayan servis bilgi fişidir.</div>

  <div class="sign">
    <div>Teslim eden<?= $emir['kullanici_ad'] ? ' — ' . e($emir['kullanici_ad']) : '' ?></div>
    <div>Teslim alan (müşteri)</div>
  </div>
</main>
<?php if (!empty($_GET['print'])): ?><script>window.addEventListener('load', function () { setTimeout(function () { window.print(); }, 300); });</script><?php endif; ?>
</body>
</html>
