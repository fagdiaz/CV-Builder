# PowerShell Environment setup and validation for CV Builder (Node 22+ & TailwindCSS v4)
# Enforce UTF-8 encoding and console output stability
$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   Windows Environment Validation - CV Builder (Tailwind v4)" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Check current Node.js version
$currentNodeVersion = node -v 2>$null
if ($null -eq $currentNodeVersion) {
    Write-Host "[ERROR] Node.js no está instalado en el sistema." -ForegroundColor Red
    Write-Host "Por favor descarga e instala Node.js v22 LTS desde:" -ForegroundColor Yellow
    Write-Host "https://nodejs.org/dist/v22.13.0/node-v22.13.0-x64.msi" -ForegroundColor Cyan
    Exit 1
}

Write-Host "[INFO] Detectada versión de Node.js activa: $currentNodeVersion" -ForegroundColor Gray

# Parse major version number
$majorVersion = 0
if ($currentNodeVersion -match "v(\d+)\.") {
    $majorVersion = [int]$matches[1]
}

# 2. Hardening Check - Verify Node.js version is >= 22 (For strict ESLint v5 engine requirements)
if ($majorVersion -lt 22) {
    Write-Host "[ALERTA] Tu versión activa ($currentNodeVersion) es inferior a Node.js v22 LTS." -ForegroundColor Yellow
    Write-Host "Vite ESLint dependencies requieren Node.js >= 22.13.0 para evitar advertencias de EBADENGINE." -ForegroundColor Yellow
    Write-Host ""
    
    # Check if NVM for Windows is available in PATH
    $nvmPath = Get-Command nvm -ErrorAction SilentlyContinue
    if ($null -ne $nvmPath) {
        Write-Host "[DETECTOR] Se detectó 'NVM for Windows' instalado." -ForegroundColor Green
        Write-Host "Intentando cambiar automáticamente a Node.js v22..." -ForegroundColor Gray
        
        Write-Host "> nvm install 22.13.0" -ForegroundColor DarkGray
        nvm install 22.13.0
        
        Write-Host "> nvm use 22.13.0" -ForegroundColor DarkGray
        nvm use 22.13.0
        
        # Verify if nvm use succeeded in changing the version
        $newVersion = node -v
        if ($newVersion -match "v(\d+)\." -and [int]$matches[1] -ge 22) {
            Write-Host "[ÉXITO] Entorno actualizado con éxito a Node.js $newVersion via NVM." -ForegroundColor Green
        } else {
            Write-Host "[AVISO] NVM instaló Node 22 pero no se pudo activar en esta consola." -ForegroundColor Yellow
            Write-Host "Abre una nueva terminal con privilegios de Administrador y ejecuta: nvm use 22.13.0" -ForegroundColor Cyan
            Exit 1
        }
    } else {
        Write-Host "[INSTRUCCIONES EXACTAS PARA WINDOWS]" -ForegroundColor Cyan
        Write-Host "Para alinear tu sistema de forma nativa sin sobreingeniería:" -ForegroundColor White
        Write-Host "1. Descarga el instalador oficial de Node.js v22 LTS:" -ForegroundColor White
        Write-Host "   -> https://nodejs.org/dist/v22.13.0/node-v22.13.0-x64.msi" -ForegroundColor Cyan
        Write-Host "2. Instálalo sobreescribiendo tu versión actual." -ForegroundColor White
        Write-Host "3. Abre una nueva terminal de PowerShell y vuelve a ejecutar este script." -ForegroundColor White
        Exit 1
    }
} else {
    Write-Host "[COMPLIANCE] Tu entorno Node.js ($currentNodeVersion) es 100% compatible." -ForegroundColor Green
}

# 3. Check for dependencies and validation instructions
Write-Host ""
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   Chequeo de Integridad del Proyecto" -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

if (-not (Test-Path "node_modules")) {
    Write-Host "[INFO] No se detecta la carpeta node_modules." -ForegroundColor Yellow
    Write-Host "Ejecuta el siguiente comando para una instalación limpia y consistente:" -ForegroundColor White
    Write-Host "   npm install --no-audit --no-fund" -ForegroundColor Cyan
} else {
    Write-Host "[INFO] node_modules detectado." -ForegroundColor Green
    Write-Host "Si experimentas errores de compilación por bindings viejos, ejecuta en PowerShell:" -ForegroundColor Yellow
    Write-Host "   Remove-Item -Recurse -Force node_modules, package-lock.json" -ForegroundColor DarkGray
    Write-Host "   npm install --no-audit --no-fund" -ForegroundColor DarkGray
}

Write-Host ""
Write-Host "Para iniciar la aplicación en desarrollo:" -ForegroundColor White
Write-Host "   npm run dev" -ForegroundColor Green
Write-Host ""
Write-Host "Para compilar el empaquetado de producción optimizado y ofuscado:" -ForegroundColor White
Write-Host "   npm run build" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Cyan
