$ErrorActionPreference = "Stop"
$raiz = Split-Path -Parent $MyInvocation.MyCommand.Path
$fallos = 0

function Ok($texto) { Write-Host "  OK    $texto" -ForegroundColor Green }
function Falla($texto) { Write-Host "  FALLA $texto" -ForegroundColor Red; $script:fallos++ }

Write-Host ""
Write-Host "Lotería de Año Nuevo · verificación" -ForegroundColor Cyan
Write-Host ""

Write-Host "1. Archivos base" -ForegroundColor Yellow
$archivos = @(
  "index.html", "tele.html", "mando.html", "juego.html", "panel.html",
  "assets\estilos.css", "assets\datos.js", "assets\nucleo.js", "assets\base.js",
  "assets\guia.js",
  "assets\rimas1.json", "assets\rimas2.json", "assets\reloj.png", "assets\icono.ico",
  "assets\reversos\reverso1.jpg", "assets\reversos\reverso2.jpg", "assets\reversos\reverso3.jpg",
  "assets\reversos\reverso4.jpg", "assets\reversos\reverso5.jpg",
  "assets\icono.png", "assets\fondos\celular.jpg", "assets\fondos\tele.jpg",
  "firestore.rules", "README.md", "docs\reglas.md",
  "docs\publicar.md", "docs\rimas.md", "docs\pruebas.md"
)
foreach ($rel in $archivos) {
  $ruta = Join-Path $raiz $rel
  if (Test-Path -LiteralPath $ruta) { Ok $rel } else { Falla "Falta $rel" }
}

Write-Host ""
Write-Host "2. Cartas" -ForegroundColor Yellow
$cartasMal = 0
for ($n = 1; $n -le 40; $n++) {
  $rel = "assets\cartas\{0:D2}.jpg" -f $n
  $ruta = Join-Path $raiz $rel
  if (-not (Test-Path -LiteralPath $ruta)) { Falla "Falta $rel"; $cartasMal++ }
  elseif ((Get-Item -LiteralPath $ruta).Length -lt 10KB) { Falla "Carta muy pequeña: $rel"; $cartasMal++ }
}
if ($cartasMal -eq 0) { Ok "40 cartas presentes" }

Write-Host ""
Write-Host "3. Rimas" -ForegroundColor Yellow
foreach ($archivoRimas in @("assets\rimas1.json", "assets\rimas2.json")) {
  try {
    $rimas = Get-Content -LiteralPath (Join-Path $raiz $archivoRimas) -Raw -Encoding UTF8 | ConvertFrom-Json
    $claves = @($rimas.PSObject.Properties.Name)
    $faltan = @()
    for ($n = 1; $n -le 40; $n++) {
      $clave = "{0:D2}" -f $n
      if ($claves -notcontains $clave) { $faltan += $clave }
    }
    if ($faltan.Count -gt 0) { Falla "Faltan rimas en ${archivoRimas}: $($faltan -join ', ')" } else { Ok "40 rimas declaradas en $archivoRimas" }
  } catch {
    Falla "$archivoRimas no es válido: $($_.Exception.Message)"
  }
}

Write-Host ""
Write-Host "4. JavaScript" -ForegroundColor Yellow
$node = Get-Command node -ErrorAction SilentlyContinue
if ($node) {
  Get-ChildItem -LiteralPath (Join-Path $raiz "assets") -Filter *.js | ForEach-Object {
    $salida = & node --check $_.FullName 2>&1
    if ($LASTEXITCODE -ne 0) { Falla "JS con error: $($_.Name)"; Write-Host ($salida | Out-String) }
    else { Ok "JS $($_.Name)" }
  }
} else {
  Falla "Node no está instalado; no se pudo revisar el JavaScript"
}

Write-Host ""
Write-Host "5. HTML" -ForegroundColor Yellow
foreach ($h in @("index.html", "tele.html", "mando.html", "juego.html", "panel.html")) {
  $ruta = Join-Path $raiz $h
  if (-not (Test-Path -LiteralPath $ruta)) { continue }
  $txt = Get-Content -LiteralPath $ruta -Raw -Encoding UTF8
  if ($txt -notmatch "<!DOCTYPE html>" -or $txt -notmatch "</html>") { Falla "HTML incompleto: $h" }
  else { Ok "HTML $h" }
}

Write-Host ""
if ($fallos -eq 0) {
  Write-Host "Verificación en verde." -ForegroundColor Green
  exit 0
} else {
  Write-Host "$fallos fallo(s)." -ForegroundColor Red
  exit 1
}
