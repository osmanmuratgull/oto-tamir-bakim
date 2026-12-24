<#
  Bakım uygulaması yedeği: veritabanı (mysqldump) + yüklenen fotoğraflar -> tek zip dosyası.

  Kullanım:   powershell -ExecutionPolicy Bypass -File tools\yedekle.ps1
  Seçenekler: -Hedef "E:\Yedekler\bakim"   (varsayılan: <XAMPP>\yedekler\bakim)
              -Gun 30                       (kaç gün saklansın, varsayılan 14)
              -DbUser root -DbPass ""       (config/config.local.php'deki bilgilerle aynı olmalı)

  Not: Yedek aynı diskte kalırsa disk arızasında kaybolur. -Hedef ile harici disk / ağ
  klasörü verin veya oluşan zip'leri düzenli olarak başka yere kopyalayın.
#>
param(
    [string]$Hedef = '',
    [int]$Gun = 14,
    [string]$DbName = 'bakim',
    [string]$DbUser = 'root',
    [string]$DbPass = '',
    [string]$DbHost = '127.0.0.1'
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path          # ...\htdocs\bakim
$xampp = (Resolve-Path (Join-Path $root '..\..')).Path               # ...\XAMPP2
if (-not $Hedef) { $Hedef = Join-Path $xampp 'yedekler\bakim' }
$dump = Join-Path $xampp 'mysql\bin\mysqldump.exe'
$stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
$log = Join-Path $Hedef 'yedek.log'

New-Item -ItemType Directory -Force -Path $Hedef | Out-Null
function Log($m) { "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')  $m" | Tee-Object -FilePath $log -Append }

$tmp = Join-Path $env:TEMP "bakim_yedek_$stamp"
try {
    if (-not (Test-Path $dump)) { throw "mysqldump bulunamadı: $dump" }
    New-Item -ItemType Directory -Force -Path $tmp | Out-Null

    $sql = Join-Path $tmp "$DbName.sql"
    $args = @("--host=$DbHost", "--user=$DbUser", '--single-transaction', '--routines', '--default-character-set=utf8mb4', "--result-file=$sql", $DbName)
    if ($DbPass -ne '') { $args = @("--password=$DbPass") + $args }
    & $dump @args
    if ($LASTEXITCODE -ne 0) { throw "mysqldump hata kodu $LASTEXITCODE" }
    if (-not (Test-Path $sql) -or (Get-Item $sql).Length -lt 1024) { throw 'Veritabanı dökümü boş veya çok küçük' }

    $uploads = Join-Path $root 'uploads'
    if (Test-Path $uploads) { Copy-Item $uploads (Join-Path $tmp 'uploads') -Recurse -Force }

    $zip = Join-Path $Hedef "bakim_yedek_$stamp.zip"
    Compress-Archive -Path (Join-Path $tmp '*') -DestinationPath $zip -Force
    Log ("OK  {0}  ({1:N1} MB)" -f $zip, ((Get-Item $zip).Length / 1MB))

    Get-ChildItem $Hedef -Filter 'bakim_yedek_*.zip' |
        Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$Gun) } |
        ForEach-Object { Remove-Item $_.FullName -Force; Log "Eski yedek silindi: $($_.Name)" }
}
catch {
    Log "HATA  $($_.Exception.Message)"
    exit 1
}
finally {
    if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
}
