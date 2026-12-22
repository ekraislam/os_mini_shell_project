@echo off
title CSE 402 Operating Systems Lab — Pure Linux CLI
setlocal

set "REPO_WIN=%~dp0."
wsl.exe --cd "%REPO_WIN%" bash ./os_lab_cli.sh
if errorlevel 1 (
    echo.
    echo [ERROR] Could not start WSL Ubuntu CLI. Ensure WSL2 Ubuntu is installed.
    pause
)
