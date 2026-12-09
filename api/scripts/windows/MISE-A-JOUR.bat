@echo off
chcp 65001 >nul
echo ◈ REVONE - mise a jour
echo.
node -v >nul 2>&1 || (echo Node.js est introuvable. Installez la version LTS sur https://nodejs.org & pause & exit /b 1)
cd /d "%~dp0..\.."
echo [1/3] Installation des dependances de l'API...
call npm install
if errorlevel 1 (echo Erreur pendant npm install & pause & exit /b 1)
if not exist .env copy .env.example .env >nul
cd /d "%~dp0..\..\..\web"
echo [2/3] Installation des dependances du front...
call npm install
if errorlevel 1 (echo Erreur pendant npm install & pause & exit /b 1)
echo [3/3] Demarrage...
call npm run dev
