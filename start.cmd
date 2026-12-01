@echo off
setlocal
set "PATH=%~dp0.runtime\node;%PATH%"
node "%~dp0launcher\clipseed.mjs" %*
if errorlevel 1 pause
