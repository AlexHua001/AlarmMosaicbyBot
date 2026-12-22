@echo off
rem Start the Alarm Mosaic replica on Windows and open it in Chrome.
cd /d "%~dp0"
start "" chrome http://localhost:8080/
python tools\server.py 8080
