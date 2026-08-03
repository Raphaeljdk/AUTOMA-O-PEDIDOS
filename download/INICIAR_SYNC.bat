@echo off
title SyncPolyexcel - Sincronizador Automatico
color 0B
echo.
echo  ============================================
echo   SyncPolyexcel - Polyexcel Plasticos
echo  ============================================
echo.
echo   Iniciando sincronizacao automatica...
echo   (Nao feche esta janela!)
echo.

PowerShell -ExecutionPolicy Bypass -File "%~dp0SyncPolyexcel.ps1"

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo   ERRO ao executar o script.
    echo   Talvez voce precise executar como Administrador.
    echo.
    pause
)