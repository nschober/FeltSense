@echo off
setlocal
echo ============================================
echo  Building FeltSense Windows Installer (.exe)
echo ============================================

if not exist node_modules (
  echo Installing dependencies...
  call npm install
  if errorlevel 1 exit /b 1
)

echo Building frontend and packaging Windows NSIS installer...
call npm run dist:win
if errorlevel 1 exit /b 1

echo.
echo Done! Installer created inside the "release" folder.
pause
