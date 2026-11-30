@echo off
set "PATH=C:\Program Files\nodejs;%PATH%"
cd /d "%~dp0..\frontend"
npm run dev -- --port 5173 --strictPort
