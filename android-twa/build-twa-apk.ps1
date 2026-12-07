param(
    [Parameter(Mandatory = $true)]
    [ValidatePattern("^https://")]
    [string]$WebsiteUrl,

    [Parameter(Mandatory = $true)]
    [ValidatePattern("^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$")]
    [string]$PackageId,

    [string]$KeystorePath = "$env:USERPROFILE\.aarogyaseva-android\twa-debug.keystore",
    [string]$KeyAlias = "aarogyaseva"
)

$ErrorActionPreference = "Stop"

# Configure discovered local Android SDK & Android Studio JDK paths
if (-not $env:ANDROID_HOME -and (Test-Path "$env:LOCALAPPDATA\Android\Sdk")) {
    $env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
}
if (-not $env:JAVA_HOME -and (Test-Path "C:\Program Files\Android\Android Studio\jbr")) {
    $env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
}

if (-not $env:ANDROID_HOME -or -not (Test-Path $env:ANDROID_HOME)) {
    throw "Android SDK not found. Install Android Studio / SDK and set ANDROID_HOME."
}
if (-not $env:JAVA_HOME -or -not (Test-Path "$env:JAVA_HOME\bin\java.exe")) {
    throw "Java JDK not found. Install JDK 17+ or Android Studio and set JAVA_HOME."
}

$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:Path"

$repoRoot = Split-Path -Parent $PSScriptRoot
$twaWorkDir = Join-Path $PSScriptRoot "twa-project"
$outputApkDir = Join-Path $repoRoot "output\apk"
New-Item -ItemType Directory -Force -Path $twaWorkDir, $outputApkDir | Out-Null

$ksDir = Split-Path -Parent $KeystorePath
New-Item -ItemType Directory -Force -Path $ksDir | Out-Null
if (-not (Test-Path $KeystorePath)) {
    Write-Host "Generating local test signing keystore outside the git repository at $KeystorePath..."
    & "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -v `
        -keystore $KeystorePath `
        -alias $KeyAlias `
        -keyalg RSA -keysize 2048 -validity 10000 `
        -storepass android -keypass android `
        -dname "CN=AarogyaSeva, OU=CommunityHealth, O=AarogyaSeva, L=India, S=IN, C=IN"
}

$manifestUrl = ($WebsiteUrl.TrimEnd("/")) + "/manifest.webmanifest"
Write-Host "Initializing Trusted Web Activity project from live PWA manifest: $manifestUrl"

Push-Location $twaWorkDir
try {
    if (-not (Test-Path "twa-manifest.json")) {
        npx --yes @bubblewrap/cli init --manifest $manifestUrl
    }
    npx --yes @bubblewrap/cli build --skipPwaValidation
}
finally {
    Pop-Location
}

$builtApk = Get-ChildItem -Path $twaWorkDir -Filter "*.apk" -Recurse | Select-Object -First 1
if (-not $builtApk) {
    throw "Bubblewrap build finished without producing an APK inside $twaWorkDir."
}

$destApk = Join-Path $outputApkDir "aarogyaseva-twa.apk"
Copy-Item -Force $builtApk.FullName $destApk

Write-Host "`nAPK generated at: $destApk"
Write-Host "SHA-256 fingerprint for frontend/public/.well-known/assetlinks.json:"
& "$env:JAVA_HOME\bin\keytool.exe" -list -v -keystore $KeystorePath -alias $KeyAlias -storepass android | Select-String "SHA256:"
