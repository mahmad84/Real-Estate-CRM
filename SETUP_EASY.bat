@echo off
title Real Estate CRM - Easy Setup (No Python needed)
color 0A
cd /d "%~dp0"

echo.
echo  ##################################################
echo  #   Real Estate CRM - Easy Setup                #
echo  #   (Uses pre-compiled SQLite - no Python)      #
echo  ##################################################
echo.

node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo ERROR: Node.js not found. Install from https://nodejs.org
    pause
    exit /b 1
)
echo Node.js found: 
node -v
echo.

echo Installing packages (skipping native compilation)...
npm install --ignore-scripts --legacy-peer-deps

echo.
echo Downloading pre-built better-sqlite3 binary...
node -e "
const https = require('https');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

try {
  // Try node-pre-gyp to get prebuilt binary
  process.chdir(path.join(__dirname,'node_modules','better-sqlite3'));
  execSync('node-pre-gyp install --fallback-to-build=false', {stdio:'inherit'});
  console.log('Pre-built binary installed OK');
} catch(e) {
  console.log('Pre-built download failed, trying prebuild-install...');
  try {
    execSync('npx prebuild-install', {stdio:'inherit', cwd: path.join(__dirname,'node_modules','better-sqlite3')});
  } catch(e2) {
    console.log('NOTE: SQLite native build skipped. Run SETUP.bat as Administrator for full install.');
  }
}
" 2>&1

echo.
echo Verifying core packages...
node -e "require('express');require('ejs');require('bcryptjs');require('express-session');console.log('Core packages OK');"

echo.
node -e "require('better-sqlite3');console.log('SQLite OK - Ready to start!');" 2>nul || (
    echo.
    echo  !! SQLite native module not built !!
    echo.
    echo  To fix this, run ONE of these options:
    echo.
    echo  Option A (Recommended):
    echo    1. Install Python 3: https://python.org/downloads
    echo    2. Install VS Build Tools: https://aka.ms/vs/17/release/vs_BuildTools.exe
    echo       (Select "Desktop development with C++" workload)
    echo    3. Run SETUP.bat as Administrator
    echo.
    echo  Option B (Quick):
    echo    Run this command in PowerShell as Admin:
    echo    npm install -g windows-build-tools
    echo    Then run SETUP.bat again
    echo.
)

pause
