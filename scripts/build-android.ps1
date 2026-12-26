$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
if (-not $env:JAVA_HOME) {
    $studio = Join-Path $env:ProgramFiles 'Android\Android Studio\jbr'
    if (Test-Path -LiteralPath "$studio\bin\java.exe") { $env:JAVA_HOME = $studio }
}
if (-not $env:ANDROID_HOME) {
    $env:ANDROID_HOME = $env:ANDROID_SDK_ROOT
    if (-not $env:ANDROID_HOME) { $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
}
npm.cmd run cap:sync
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
& .\android\gradlew.bat -p android :app:testDebugUnitTest :app:assembleDebug --no-daemon
exit $LASTEXITCODE
