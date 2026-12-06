@echo off
title Real Estate CRM - Installer
color 0A
cd /d "%~dp0"

echo.
echo  ==============================================
echo    Real Estate CRM - Installing Dependencies
echo  ==============================================
echo.

:: Check Node.js
node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo ERROR: Node.js is not installed!
    echo Please download from https://nodejs.org and install, then run this again.
    pause
    exit /b 1
)
echo Node.js version:
node -v
echo.

:: Install windows build tools first (needed for better-sqlite3)
echo [Step 1/3] Installing Windows Build Tools...
npm install --global windows-build-tools --vs2015 2>nul
echo Done (errors above can be ignored if Python is already installed)
echo.

:: Install packages
echo [Step 2/3] Installing application packages...
npm install --legacy-peer-deps

if %errorlevel% neq 0 (
    echo.
    echo Retrying with --ignore-scripts to skip native compilation...
    npm install --ignore-scripts --legacy-peer-deps
)

echo.
echo [Step 3/3] Checking installation...
node -e "require('express'); require('ejs'); require('bcryptjs'); require('express-session'); console.log('OK: Core packages installed');"

if %errorlevel% neq 0 (
    echo ERROR: Some packages failed. Please run as Administrator and try again.
    pause
    exit /b 1
)

echo.
echo  ==============================================
echo    Installation Complete! Run START.bat
echo  ==============================================
pause
