@echo off
REM Backend Python TableVision v5 (API pour le frontend) sur http://127.0.0.1:8000
cd /d "%~dp0"
if exist .venv\Scripts\activate.bat call .venv\Scripts\activate.bat
python -m uvicorn api_server:app --host 127.0.0.1 --port 8000
pause
