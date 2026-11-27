@echo off
title NeuroVision AI - Startup
color 0A

echo.
echo  =========================================
echo   NeuroVision AI - Local Startup Script
echo  =========================================
echo.

REM ── Check Python ──────────────────────────────────────────────────────────
python --version >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Python not found. Install Python 3.10+ from https://python.org
  pause
  exit /b 1
)

REM ── Check Node ────────────────────────────────────────────────────────────
node --version >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js not found. Install Node 18+ from https://nodejs.org
  pause
  exit /b 1
)

REM ── Check .env files ──────────────────────────────────────────────────────
if not exist "neuro\backend\.env" (
  echo [WARN] neuro\backend\.env not found — copying from .env.example
  if exist "neuro\backend\.env.example" (
    copy "neuro\backend\.env.example" "neuro\backend\.env" >nul
    echo        Please edit neuro\backend\.env with your settings before running.
  ) else (
    echo [ERROR] neuro\backend\.env.example not found either. Aborting.
    pause
    exit /b 1
  )
)

REM ── Install backend venv if needed ────────────────────────────────────────
if not exist "neuro\backend\.venv\Scripts\activate.bat" (
  echo [INFO] Creating Python virtual environment...
  python -m venv "neuro\backend\.venv"
  echo [INFO] Installing backend dependencies...
  "neuro\backend\.venv\Scripts\pip.exe" install -r "neuro\backend\requirements.txt" --quiet
  echo [INFO] Backend dependencies installed.
)

REM ── Install frontend node_modules if needed ───────────────────────────────
if not exist "neuro\frontend\node_modules" (
  echo [INFO] Installing frontend dependencies...
  cd "neuro\frontend"
  npm install --legacy-peer-deps --silent
  cd ..\..
  echo [INFO] Frontend dependencies installed.
)

echo.
echo  Starting services...
echo  ─────────────────────────────────────────
echo   Backend  → http://localhost:8000
echo   Frontend → http://localhost:5173
echo   API Docs → http://localhost:8000/docs
echo  ─────────────────────────────────────────
echo.

REM ── Start backend ─────────────────────────────────────────────────────────
start "NeuroVision Backend" cmd /k "cd /d ""%~dp0neuro\backend"" && .venv\Scripts\activate && python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000"

REM ── Wait 3 seconds for backend to start ───────────────────────────────────
timeout /t 3 /nobreak >nul

REM ── Start frontend ────────────────────────────────────────────────────────
start "NeuroVision Frontend" cmd /k "cd /d ""%~dp0neuro\frontend"" && npm run dev"

echo  [OK] Both services started in separate windows.
echo  [OK] Open http://localhost:5173 in your browser.
echo.
echo  To create an Admin account, run in the backend window:
echo    python scripts/create_admin.py
echo.
pause
