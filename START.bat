@echo off
title Real Estate CRM
color 0B
cd /d "%~dp0"

echo.
echo  ########################################
echo  #       Real Estate CRM System         #
echo  ########################################
echo.

:: Check packages
node -e "require('express')" >nul 2>&1
if %errorlevel% neq 0 (
    echo  Installing packages...
    npm install
)

echo  Starting CRM server...
echo.
echo  =========================================
echo   Open browser: http://localhost:3000
echo  =========================================
echo.
echo   LOGIN CREDENTIALS:
echo   Admin:       admin      / Admin@123
echo   Manager:     manager    / Manager@123
echo   Agent:       agent1     / Agent@123
echo   Accountant:  accountant / Account@123
echo  =========================================
echo.
echo  Press Ctrl+C to stop the server
echo.

node server/app.js

echo.
echo  Server stopped.
pause
