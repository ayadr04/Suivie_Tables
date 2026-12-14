@echo off
REM Frontend RestauAI sur http://localhost:8080 (bun requis)
cd /d "%~dp0frontend"
if not exist node_modules (
  echo Installation des dependances du frontend...
  call bun install
)
call bun run dev
pause
