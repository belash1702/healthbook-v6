@echo off
cd /d "%~dp0"
echo Stopping any old Node.js servers on port 5000 / 5173...
taskkill /F /IM node.exe >nul 2>&1

if not exist "backend\node_modules" (
  echo Installing backend dependencies...
  pushd backend
  call npm install
  popd
)

if not exist "frontend\node_modules" (
  echo Installing frontend dependencies...
  pushd frontend
  call npm install
  popd
)

echo Starting HealthBook Backend (Groq AI) and Frontend...
start "HealthBook Backend" cmd /k "cd /d "%~dp0backend" && npm run dev"
start "HealthBook Frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev"
