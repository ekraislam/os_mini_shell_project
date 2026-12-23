@echo off
title Mini Shell ^& OS Lab Studio Launcher
setlocal

echo ==================================================
echo   Mini Shell ^& 70 OS Lab Experiments Launcher
echo ==================================================
echo.

rem Run WSL commands from the folder this .bat file lives in, so the launcher
rem keeps working even if the project folder is moved or renamed.
set "REPO_WIN=%~dp0."

echo [1/3] Checking WSL2 setup ^& stopping stale Flask server...
where wsl.exe >nul 2>&1
if errorlevel 1 (
    echo [ERROR] WSL2 is not installed on this Windows PC.
    echo Run this ONCE in PowerShell ^(as Administrator^), restart, then run start_lab.bat again:
    echo     wsl --install -d Ubuntu
    pause
    exit /b 1
)
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='python.exe' OR Name='python3.exe'\" | Where-Object { $_.CommandLine -match 'web[/\\]app\.py' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>&1
wsl.exe --cd "%REPO_WIN%" bash -c "pkill -f '[w]eb/app.py' >/dev/null 2>&1 || true; bash ./setup.sh"
if errorlevel 1 (
    echo [ERROR] Setup failed in WSL2. Ensure Ubuntu is initialized ^(run 'wsl' once^) and check messages above.
    pause
    exit /b 1
)

rem Pick a Windows-bindable localhost port (avoids Hyper-V excluded ranges such as port 5000).
for /f "usebackq delims=" %%P in (`powershell -NoProfile -Command "foreach($p in @(8080,8081,8090,18080,18081)){ try { $l=[System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback,$p); $l.Start(); $l.Stop(); Write-Output $p; break } catch {} }"`) do set "APP_PORT=%%P"
if not defined APP_PORT set "APP_PORT=8080"

echo [2/3] Starting Flask backend on http://127.0.0.1:%APP_PORT% ...
start "Mini Shell Flask Server (Keep Open)" wsl.exe --cd "%REPO_WIN%" bash -c "{ export PORT=%APP_PORT%; if [ -x .venv/bin/python ] && .venv/bin/python -c 'import flask, flask_cors' >/dev/null 2>&1; then .venv/bin/python web/app.py; else python3 web/app.py; fi; } || { echo ''; echo '[ERROR] Flask server stopped unexpectedly.'; read -r -p 'Press Enter to close...'; }"

echo [3/3] Waiting for server readiness and opening browser...
powershell -NoProfile -Command "$url='http://127.0.0.1:%APP_PORT%'; $ok=$false; for($i=0;$i -lt 30;$i++){ try { $r=Invoke-WebRequest -UseBasicParsing -Uri ($url + '/api/status') -TimeoutSec 2; if($r.StatusCode -eq 200){ $ok=$true; break } } catch {}; Start-Sleep -Milliseconds 400 }; if($ok){ Start-Process $url } else { Write-Host 'Server taking longer than expected - check the server window.' }"

echo.
echo Dashboard opened at http://127.0.0.1:%APP_PORT%
echo Keep the server terminal window open while using the lab.
timeout /t 3 >nul
