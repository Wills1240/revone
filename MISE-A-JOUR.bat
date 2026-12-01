@echo off
chcp 65001 >nul
echo ◈ REVONE - mise a jour
echo.
node -v >nul 2>&1 || (echo Node.js est introuvable. Installez la version LTS sur https://nodejs.org & pause & exit /b 1)
echo [1/2] Installation des dependances...
call npm install
if errorlevel 1 (echo Erreur pendant npm install & pause & exit /b 1)
if not exist .env copy .env.example .env >nul
echo [2/2] Demarrage...
call npm run dev
