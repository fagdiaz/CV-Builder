$ErrorActionPreference = 'Stop'
$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

function Get-MajorVersion {
    param([string]$Version)
    if ($Version -match '(\d+)\.') { return [int]$Matches[1] }
    return 0
}

function Test-SupportedNodeVersion {
    param([string]$Version)

    try {
        $parsedVersion = [version]($Version.TrimStart('v'))
    } catch {
        return $false
    }

    $minimumNode20 = [version]'20.19.0'
    $minimumNode22 = [version]'22.12.0'

    return (
        ($parsedVersion.Major -eq 20 -and $parsedVersion -ge $minimumNode20) -or
        ($parsedVersion.Major -ge 22 -and $parsedVersion -ge $minimumNode22)
    )
}

Write-Host 'CV Builder - validacion del entorno' -ForegroundColor Cyan

$nodeCommand = Get-Command node -ErrorAction SilentlyContinue
$npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $nodeCommand -or -not $npmCommand) {
    throw 'Node.js y npm deben estar instalados y disponibles en PATH.'
}

$nodeVersion = node --version
$npmVersion = npm.cmd --version
if (-not (Test-SupportedNodeVersion $nodeVersion)) {
    throw "Se requiere Node.js 20.19+ o 22.12+. Version detectada: $nodeVersion"
}
if ((Get-MajorVersion $npmVersion) -lt 10) {
    throw "Se requiere npm 10 o superior. Version detectada: $npmVersion"
}

Write-Host "[OK] Node.js $nodeVersion" -ForegroundColor Green
Write-Host "[OK] npm $npmVersion" -ForegroundColor Green

$browserPaths = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
)
if ($browserPaths | Where-Object { $_ -and (Test-Path -LiteralPath $_) }) {
    Write-Host '[OK] Chrome o Edge disponible para Playwright' -ForegroundColor Green
} else {
    Write-Warning 'No se detecto Chrome ni Edge. Configura PLAYWRIGHT_CHROMIUM_EXECUTABLE.'
}

foreach ($tool in @('pdftotext', 'pdfinfo', 'pdffonts')) {
    if (Get-Command $tool -ErrorAction SilentlyContinue) {
        Write-Host "[OK] $tool disponible" -ForegroundColor Green
    } else {
        Write-Warning "$tool no esta en PATH. La prueba ATS completa requiere Poppler."
    }
}

if (Test-Path -LiteralPath 'node_modules') {
    Write-Host '[OK] Dependencias instaladas' -ForegroundColor Green
} else {
    Write-Host '[PENDIENTE] Ejecuta npm ci' -ForegroundColor Yellow
}

Write-Host 'Comandos recomendados:' -ForegroundColor Cyan
Write-Host '  npm ci'
Write-Host '  npm run dev'
Write-Host '  npm run lint'
Write-Host '  npm run build'
Write-Host '  npm run test:pdf'
