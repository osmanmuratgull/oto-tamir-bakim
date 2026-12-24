<?php
declare(strict_types=1);

/**
 * İş emri / ödeme / ayar yardımcıları (bootstrap'ten sonra yüklenir).
 */

const AYAR_VARSAYILAN = [
    'firma_adi' => 'M&A OTO TAMİR',
    'firma_adres' => '',
    'firma_telefon' => '',
    'firma_vergi' => '',
    'kdv_orani' => '20',
    'fis_notu' => '',
    'takip_fiyat' => '1',
];

function ayar_hepsi(PDO $pdo): array
{
    $out = AYAR_VARSAYILAN;
    foreach ($pdo->query('SELECT anahtar, deger FROM ayarlar')->fetchAll() as $r) {
        $out[$r['anahtar']] = (string)($r['deger'] ?? '');
    }
    return $out;
}

/** Telefonu karşılaştırma için son 10 haneye indirger. */
function telefon_digits(string $telefon): string
{
    $d = preg_replace('/\D+/', '', $telefon) ?? '';
    return substr($d, -10);
}

function isemri_numara(int $yil, int $sira): string
{
    return sprintf('IE-%d-%04d', $yil, $sira);
}

/** İş emrinin finansal özeti (KDV dahil fiyat varsayımıyla). */
function isemri_ozet(PDO $pdo, int $id, ?array $ayar = null): array
{
    $ayar ??= ayar_hepsi($pdo);

    $s = $pdo->prepare('SELECT COALESCE(SUM(tutar), 0) FROM islemler WHERE is_emri_id = ? AND silindi_at IS NULL');
    $s->execute([$id]);
    $ara = round((float)$s->fetchColumn(), 2);

    $s = $pdo->prepare('SELECT indirim FROM is_emirleri WHERE id = ?');
    $s->execute([$id]);
    $indirim = round((float)($s->fetchColumn() ?: 0), 2);

    $s = $pdo->prepare('SELECT COALESCE(SUM(tutar), 0) FROM odemeler WHERE is_emri_id = ? AND iptal_at IS NULL');
    $s->execute([$id]);
    $odenen = round((float)$s->fetchColumn(), 2);

    return isemri_ozet_hesapla($ara, $indirim, $odenen, (float)($ayar['kdv_orani'] ?? 0));
}

function isemri_ozet_hesapla(float $ara, float $indirim, float $odenen, float $kdvOrani): array
{
    $genel = round(max(0.0, $ara - $indirim), 2);
    $kdv = $kdvOrani > 0 ? round($genel - $genel / (1 + $kdvOrani / 100), 2) : 0.0;
    $kalan = round($genel - $odenen, 2);

    if ($genel <= 0.0 && $odenen <= 0.0) {
        $durum = 'yok';
    } elseif ($kalan < -0.004) {
        $durum = 'fazla';
    } elseif ($kalan <= 0.004) {
        $durum = 'odendi';
    } elseif ($odenen > 0) {
        $durum = 'kismi';
    } else {
        $durum = 'odenmedi';
    }

    return [
        'ara_toplam' => $ara,
        'indirim' => $indirim,
        'genel_toplam' => $genel,
        'kdv_orani' => $kdvOrani,
        'kdv' => $kdv,
        'matrah' => round($genel - $kdv, 2),
        'odenen' => $odenen,
        'kalan' => $kalan,
        'odeme_durumu' => $durum,
    ];
}

/**
 * Tüm iş emirleri için toplam/ödenen alt sorgusu (listeleme için).
 * Kullanım: FROM is_emirleri e {JOIN} ... -> sütunlar: ara_toplam, odenen
 */
function isemri_toplam_join(): string
{
    return "LEFT JOIN (SELECT is_emri_id, SUM(tutar) AS ara_toplam FROM islemler
                       WHERE silindi_at IS NULL AND is_emri_id IS NOT NULL GROUP BY is_emri_id) it ON it.is_emri_id = e.id
            LEFT JOIN (SELECT is_emri_id, SUM(tutar) AS odenen FROM odemeler
                       WHERE iptal_at IS NULL GROUP BY is_emri_id) od ON od.is_emri_id = e.id";
}

/** Liste satırına finans alanlarını ekler (ara_toplam/odenen/indirim sütunları gerekir). */
function isemri_satir_finans(array $r, float $kdvOrani): array
{
    $o = isemri_ozet_hesapla(
        (float)($r['ara_toplam'] ?? 0),
        (float)($r['indirim'] ?? 0),
        (float)($r['odenen'] ?? 0),
        $kdvOrani
    );
    $r['genel_toplam'] = $o['genel_toplam'];
    $r['odenen'] = $o['odenen'];
    $r['kalan'] = $o['kalan'];
    $r['odeme_durumu'] = $o['odeme_durumu'];
    unset($r['ara_toplam']);
    return $r;
}

// ——— Fotoğraf yardımcıları ———

function foto_aciklama_temizle(?string $s): string
{
    $s = trim((string)$s);
    $s = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $s) ?? '';
    return mb_substr($s, 0, 255);
}

/** İşlem kimliklerine göre fotoğrafları gruplar: [islem_id => [foto, ...]] */
function islem_fotolari(PDO $pdo, array $islemIds): array
{
    $ids = array_values(array_unique(array_filter(array_map('intval', $islemIds))));
    if (!$ids) {
        return [];
    }
    $in = implode(',', array_fill(0, count($ids), '?'));
    $s = $pdo->prepare(
        "SELECT id, arac_id, islem_id, user_id, dosya_yolu, aciklama, created_at FROM fotograflar
         WHERE islem_id IN ($in) AND silindi_at IS NULL ORDER BY id ASC"
    );
    $s->execute($ids);
    $out = [];
    foreach ($s->fetchAll() as $f) {
        $out[(int)$f['islem_id']][] = $f;
    }
    return $out;
}

/** İşlem satırlarına 'fotograflar' alanını ekler. */
function islemlere_foto_ekle(PDO $pdo, array $rows): array
{
    $map = islem_fotolari($pdo, array_column($rows, 'id'));
    foreach ($rows as &$r) {
        $r['fotograflar'] = $map[(int)$r['id']] ?? [];
    }
    unset($r);
    return $rows;
}