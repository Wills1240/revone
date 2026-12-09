@echo off
chcp 65001 >nul
cd /d "%~dp0..\.."
echo Reinitialisation du code administrateur (Revone123)...
call npm run reset-admin-code
echo.
echo Redemarrez ensuite l'application (npm run dev dans le dossier web).
pause
