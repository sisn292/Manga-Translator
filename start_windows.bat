@echo off
cd /d "%~dp0"
python -m pip install -r requirements.txt
if errorlevel 1 goto fail
python server\app.py
if errorlevel 1 goto fail
exit /b 0
:fail
echo Setup failed. Check Python and internet access, then try again.
pause
