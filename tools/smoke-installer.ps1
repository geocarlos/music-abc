<#
.SYNOPSIS
  Automated smoke test of the built installer: install, run, restart, second start, uninstall.

.DESCRIPTION
  Replaces the "Installed app" part of tools/smoke.md. Needs one click on the Windows administrator prompt
  (the installer is per machine). The app runs with --preview, so your real progress, settings and tunes are not touched.
  Refuses to run when Music ABC is already installed or running, so it can never replace or uninstall your own copy.

.EXAMPLE
  npm run smoke:installer
  powershell -NoProfile -ExecutionPolicy Bypass -File tools\smoke-installer.ps1 [-Installer dist\installer\MusicABC-Setup-0.1.1.exe]
#>
param([string]$Installer)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$log = Join-Path $root 'dist\smoke-installer.log'

# ---- elevate once (the installer needs administrator rights) ----------------------------------------------------
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) {
    Write-Host 'Click Yes on the administrator prompt. The test runs in a separate window; its log follows here.'
    New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null
    Remove-Item $log -ErrorAction SilentlyContinue
    $args2 = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $PSCommandPath)
    if ($Installer) { $args2 += @('-Installer', (Resolve-Path $Installer).Path) }
    $p = Start-Process -FilePath (Get-Process -Id $PID).Path -ArgumentList $args2 -Verb RunAs -Wait -PassThru
    if (Test-Path $log) { Get-Content $log }
    exit $p.ExitCode
}

Start-Transcript -Path $log -Force | Out-Null
$script:failed = @()
function Check([string]$name, [scriptblock]$test) {
    try {
        $ok = & $test
        if ($ok) { Write-Host "PASS  $name" } else { Write-Host "FAIL  $name"; $script:failed += $name }
    } catch { Write-Host "FAIL  $name ($($_.Exception.Message))"; $script:failed += $name }
}
$node = (Get-Command node -ErrorAction Stop).Source
$cdpPort = 9333
function Cdp([string]$cmd) { $out = & $node (Join-Path $root 'tools\smoke-cdp.mjs') $cdpPort $cmd 2>&1; if ($LASTEXITCODE) { throw "$cmd`: $out" }; return ($out -join "`n") }
function Start-App([string[]]$extra = @()) {
    $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=$cdpPort"
    $p = Start-Process -FilePath $exe -ArgumentList (@('--preview') + $extra) -PassThru
    Remove-Item Env:\WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS
    return $p
}
function Stop-App($p) {
    [void]$p.CloseMainWindow()
    if (-not $p.WaitForExit(20000)) { $p.Kill(); throw 'the app did not close by itself' }
}

try {
    # ---- preflight ---------------------------------------------------------------------------------------------------
    if (-not $Installer) { $Installer = Get-ChildItem (Join-Path $root 'dist\installer\MusicABC-Setup-*.exe') | Sort-Object LastWriteTime | Select-Object -Last 1 -ExpandProperty FullName }
    if (-not $Installer -or -not (Test-Path $Installer)) { throw 'No installer found. Run build.ps1 first.' }
    Write-Host "Installer: $Installer"
    $appDir = Join-Path $env:ProgramFiles 'Music ABC'
    $exe = Join-Path $appDir 'MusicABC.exe'
    $uninstKey = 'SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\{65F2F1A4-1DA2-484E-85DA-E3D19BF42DC8}_is1'
    if ((Test-Path $appDir) -or (Test-Path "HKLM:\$uninstKey") -or (Test-Path "HKLM:\SOFTWARE\WOW6432Node\$($uninstKey.Substring(9))")) {
        throw "Music ABC is already installed. Uninstall it first, or this test would replace it."
    }
    if (Get-Process MusicABC -ErrorAction SilentlyContinue) { throw 'Music ABC is running. Close it first.' }
    $script:installing = $true

    # ---- install -----------------------------------------------------------------------------------------------------
    $setup = Start-Process -FilePath $Installer -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART', '/SP-' -Wait -PassThru
    Check 'the installer finishes with exit code 0' { $setup.ExitCode -eq 0 }
    foreach ($f in 'MusicABC.exe', 'README.md', 'LICENSE.txt', 'THIRD-PARTY-NOTICES.md', 'GeneralUser-GS-LICENSE.txt') {
        Check "Program Files holds $f" { Test-Path (Join-Path $appDir $f) }
    }
    Check 'a Start menu entry exists' { Test-Path (Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs\Music ABC.lnk') }
    Check 'Music ABC is not registered for .abc files' {
        -not (Test-Path 'Registry::HKEY_CLASSES_ROOT\Applications\MusicABC.exe') -and
        -not ((Get-Item 'Registry::HKEY_CLASSES_ROOT\.abc\OpenWithProgids' -ErrorAction SilentlyContinue).Property -match 'MusicABC')
    }

    # ---- first run -----------------------------------------------------------------------------------------------------
    $app = Start-App @('--reset-progress')
    Check 'the home screen loads: heading, 10 module cards, no error banner' { $script:home = Cdp 'wait' | ConvertFrom-Json; $true }
    $state = $null
    Check 'the bridge reports the installed version and the offline sound bank' {
        $script:state = Cdp 'state' | ConvertFrom-Json
        $want = (Get-Item $Installer).Name -replace '^MusicABC-Setup-(.+)\.exe$', '$1'
        ($script:state.version -eq $want) -and $script:state.offline_sound -and $script:state.preview
    }
    Check 'a fresh start shows Module 1 with 0 of 12 steps' { $script:home.firstCard -match '0 of 12' }

    # ---- a second start is refused ---------------------------------------------------------------------------------------
    $second = Start-App
    Check 'a second start shows "already running" and opens no second window' {
        $dialog = $false
        for ($i = 0; $i -lt 40 -and -not $dialog; $i++) {
            Start-Sleep -Milliseconds 500
            $second.Refresh()
            if ($second.MainWindowTitle -eq 'Music ABC') { $dialog = $true }
        }
        if ($dialog) { [void]$second.CloseMainWindow() }
        $closed = $second.WaitForExit(15000)
        if (-not $closed) { $second.Kill() }
        $dialog -and $closed -and ($second.ExitCode -eq 0)
    }

    # ---- progress survives a restart -------------------------------------------------------------------------------------
    Check 'a step can be recorded' { (Cdp 'record') -match 'recorded' }
    Stop-App $app
    Check 'the app closes by itself' { $app.HasExited }
    $app = Start-App
    Check 'after a restart the step and the home card keep the progress' {
        $h = Cdp 'wait' | ConvertFrom-Json
        $s = Cdp 'state' | ConvertFrom-Json
        $s.progress.lessons.'m1-l1'.steps.'m1-l1-s1'.passed -eq $true -and $h.firstCard -match '1 of 12'
    }
    Stop-App $app

    # ---- uninstall ---------------------------------------------------------------------------------------------------------
    $unins = Get-ChildItem (Join-Path $appDir 'unins*.exe') | Select-Object -First 1
    $un = Start-Process -FilePath $unins.FullName -ArgumentList '/VERYSILENT', '/SUPPRESSMSGBOXES', '/NORESTART' -Wait -PassThru
    Start-Sleep -Seconds 2
    Check 'the uninstaller finishes with exit code 0' { $un.ExitCode -eq 0 }
    Check 'Program Files\Music ABC is gone' { -not (Test-Path $exe) }
    Check 'the preview data folders are kept' {
        (Test-Path (Join-Path $env:APPDATA 'MusicABC-preview')) -and (Test-Path (Join-Path $env:LOCALAPPDATA 'MusicABC-preview'))
    }
} catch {
    Write-Host "ERROR $($_.Exception.Message)"
    $script:failed += 'run aborted'
} finally {
    # Only after the preflight passed: before that, a running Music ABC is yours.
    if ($script:installing) { Get-Process MusicABC -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue }
    if ($script:installing -and (Test-Path $exe)) { Write-Host "NOTE: the test copy is still installed in $appDir; uninstall it from Settings, Apps." }
}
if ($script:failed.Count) { Write-Host "`nSMOKE FAILED: $($script:failed.Count) problem(s)."; Stop-Transcript | Out-Null; exit 1 }
Write-Host "`nSMOKE PASSED."
Stop-Transcript | Out-Null
exit 0
