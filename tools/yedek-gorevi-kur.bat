@echo off
REM Her gün 23:30'da otomatik yedek alan Windows görevi oluşturur (BakimYedek).
REM Kaldırmak için:  schtasks /Delete /TN BakimYedek /F

schtasks /Create /SC DAILY /ST 23:30 /TN "BakimYedek" /F ^
  /TR "powershell.exe -NoProfile -ExecutionPolicy Bypass -File \"%~dp0yedekle.ps1\""

if %ERRORLEVEL% EQU 0 (
  echo.
  echo Gorev olusturuldu. Hemen denemek icin:  schtasks /Run /TN BakimYedek
) else (
  echo.
  echo Gorev olusturulamadi. Dosyaya sag tiklayip "Yonetici olarak calistir" deneyin.
)
pause
