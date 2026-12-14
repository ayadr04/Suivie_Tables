@echo off
REM Lance le backend et le frontend dans deux fenetres, attend qu'ils soient prets, puis ouvre le navigateur.
cd /d "%~dp0"
start "TableVision API" cmd /k lancer_backend.bat
start "RestauAI frontend" cmd /k lancer_frontend.bat

echo Attente du backend (http://127.0.0.1:8000/health)...
set /a n=0
:wait_api
curl.exe -s -o nul -m 2 http://127.0.0.1:8000/health && goto api_ok
set /a n+=1
if %n% GEQ 90 goto api_ok
timeout /t 2 /nobreak >nul
goto wait_api
:api_ok

echo Attente du frontend (http://localhost:8080/app)...
set /a n=0
:wait_front
curl.exe -s -o nul -m 5 http://localhost:8080/app && goto front_ok
set /a n+=1
if %n% GEQ 90 goto front_ok
timeout /t 2 /nobreak >nul
goto wait_front
:front_ok

echo Ouverture de http://localhost:8080/app
start "" http://localhost:8080/app
