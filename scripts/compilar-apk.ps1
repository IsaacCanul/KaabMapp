# Compila la APK de KaabMap fuera de OneDrive (C:\KaabMap_build).
#
# Uso (PowerShell, desde la carpeta del proyecto):
#   powershell -ExecutionPolicy Bypass -File scripts\compilar-apk.ps1
#
# Requisitos: Android Studio (JDK en "jbr"), Android SDK con CMake 3.31.6
# (sdkmanager "cmake;3.31.6") y node_modules instalados.
#
# Por qué fuera de OneDrive: las rutas de compilación nativa superan el
# límite de 260 caracteres de Windows y OneDrive sincronizaría miles de
# archivos temporales.

$ErrorActionPreference = "Stop"
$origen  = Split-Path -Parent $PSScriptRoot
$destino = "C:\KaabMap_build"
$sdk     = "$env:LOCALAPPDATA\Android\Sdk"
$env:JAVA_HOME    = "C:\Program Files\Android\Android Studio\jbr"
$env:ANDROID_HOME = $sdk
$env:PATH         = "$env:JAVA_HOME\bin;$env:PATH"

Write-Host "1/4 Copiando el proyecto a $destino..."
New-Item -ItemType Directory -Force $destino | Out-Null
robocopy $origen $destino /MIR /NFL /NDL /NJH /NJS /NP /R:1 /W:1 /MT:16 `
  /XD "$origen\.git" "$origen\android" "$origen\ios" "$origen\.expo" "$destino\android" | Out-Null
if ($LASTEXITCODE -ge 8) { throw "Falló la copia (robocopy $LASTEXITCODE)." }

Write-Host "2/4 Generando el proyecto Android (prebuild)..."
Push-Location $destino
$env:CI = "1"
npx expo prebuild --platform android --no-install | Out-Host
Pop-Location

Write-Host "3/4 Ajustes de compilación..."
$props = "$destino\android\gradle.properties"
(Get-Content $props) -replace '^android.enableMinifyInReleaseBuilds=true', 'android.enableMinifyInReleaseBuilds=false' |
  Set-Content $props -Encoding ascii
$sdkSlash = $sdk -replace '\\', '/'
"sdk.dir=$sdkSlash`ncmake.dir=$sdkSlash/cmake/3.31.6" | Set-Content "$destino\android\local.properties" -Encoding ascii

Write-Host "4/4 Compilando la APK (puede tardar varios minutos)..."
Push-Location "$destino\android"
.\gradlew.bat assembleRelease "-PreactNativeArchitectures=arm64-v8a,x86_64"
$codigo = $LASTEXITCODE
Pop-Location
if ($codigo -ne 0) { throw "La compilación falló (código $codigo)." }

$version = (Get-Content "$origen\app.json" -Raw | ConvertFrom-Json).expo.version
$apk = "$destino\KaabMap-$version.apk"
Copy-Item "$destino\android\app\build\outputs\apk\release\app-release.apk" $apk -Force
Write-Host "Listo: $apk"
