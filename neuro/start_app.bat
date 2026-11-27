@echo off
cd /d "D:\Clg\3-1 project\neuro"

start "Neuro Backend" cmd /k "cd /d ""D:\Clg\3-1 project\neuro\backend"" && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000"
start "Neuro Frontend" cmd /k "cd /d ""D:\Clg\3-1 project\neuro\frontend"" && npm run dev -- --host 0.0.0.0 --port 5173"

echo Both servers started in separate terminals.
echo Backend: http://localhost:8000
echo Frontend: http://localhost:5173
pause
