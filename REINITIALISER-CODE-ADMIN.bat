@echo off
chcp 65001 >nul
echo Reinitialisation du code administrateur (Revone123)...
call npm run reset-admin-code
echo.
echo Redemarrez ensuite l'application (npm run dev).
pause
