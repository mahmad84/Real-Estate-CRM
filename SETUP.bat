@echo off
title Real Estate CRM - Complete Setup
color 0A
cd /d "%~dp0"

echo.
echo  ################################################
echo  #    Real Estate CRM - Complete Setup Script   #
echo  ################################################
echo.

:: ── 1. Check Node.js ──────────────────────────────────────────────────────
echo [1/4] Checking Node.js...
node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo.
    echo  ERROR: Node.js is NOT installed!
    echo  Please install Node.js from: https://nodejs.org
    echo  Download the LTS version, install it, then run this file again.
    echo.
    pause
    exit /b 1
)
for /f "tokens=*" %%i in ('node -v') do set NODE_VER=%%i
echo  Node.js %NODE_VER% - OK
echo.

:: ── 2. Install windows-build-tools (Python + MSVC for native addons) ──────
echo [2/4] Installing Python and Build Tools for native SQLite...
echo  (This may take 5-10 minutes on first run - please wait)
echo.
npm install --global node-gyp 2>nul
npm install --global windows-build-tools 2>nul

:: Also try the official Microsoft way
where python >nul 2>&1
if %errorlevel% neq 0 (
    echo  Python not found. Trying npm config to use built-in...
    npm config set python python3 2>nul
)
echo.

:: ── 3. Install app packages ────────────────────────────────────────────────
echo [3/4] Installing application packages...
echo  (Please wait - downloading from internet)
echo.
npm install

if %errorlevel% neq 0 (
    echo.
    echo  First attempt failed. Trying alternate method...
    npm install --legacy-peer-deps --ignore-scripts
    
    if %errorlevel% neq 0 (
        echo.
        echo  !! Installation failed !!
        echo.
        echo  SOLUTION: Run this file as Administrator:
        echo   - Right-click SETUP.bat
        echo   - Select "Run as administrator"
        echo.
        pause
        exit /b 1
    )
    
    echo  Installing native addon manually...
    cd node_modules\better-sqlite3
    npm run build-release 2>nul || node-pre-gyp install --fallback-to-build 2>nul
    cd ..\..
)

:: ── 4. Verify ──────────────────────────────────────────────────────────────
echo.
echo [4/4] Verifying installation...
node -e "require('express');require('ejs');require('bcryptjs');require('express-session');console.log('  Core packages: OK');" 2>&1
node -e "require('better-sqlite3');console.log('  SQLite:        OK');" 2>&1

echo.
echo  ################################################
echo  #  Setup Complete!                             #
echo  #  Double-click START.bat to run the app       #
echo  ################################################
echo.
pause
