@echo off
setlocal
rem ---------------------------------------------------------------
rem  Project Kovak - GTX 1060 3GB (Pascal + Mesh Emulation) Launcher
rem
rem  First time:  Run-GTX1060-3GB.cmd "F:\Games\YourGameFolder"
rem  Note: Avoid placing a D3D12\ Agility folder beside kovak.exe,
rem        or keep KOVAK_AGILITY=0 so Windows System32 D3D12Core.dll
rem        loads alongside Pascal's d3d12.dll meshemu proxy.
rem ---------------------------------------------------------------

set "GAME=%~1"
set "KOVAK_RESOLUTION=%~2"
if defined GAME (
    if exist "%GAME%\" (
        set "GAMEDIR=%GAME%"
    ) else (
        set "GAMEDIR=%~dp1"
    )
)
if not defined GAMEDIR (
    echo.
    echo   Usage: Run-GTX1060-3GB.cmd "F:\Games\YourGameFolder"
    echo          or:  Run-GTX1060-3GB.cmd "F:\Games\YourGameFolder\game_scarlett_master.exe"
    echo.
    pause
    exit /b 1
)

set "GAME_EXE=%GAMEDIR%\game_scarlett_master.exe"
if not exist "%GAME_EXE%" (
    echo   No game_scarlett_master.exe in "%GAMEDIR%"
    pause
    exit /b 1
)

if "%KOVAK_RESOLUTION%"=="" set "KOVAK_RESOLUTION=1600x900"

if exist "%~dp0fsr\amd_fidelityfx_loader_dx12.dll" set "KOVAK_FSR_PATH=%~dp0fsr"

rem --- GTX 1060 3GB VRAM budget & Pascal D3D12 compatibility ---
set "KOVAK_AGILITY=0"
set "KOVAK_LOW_VRAM=1"
set "KOVAK_ALIAS_SHARE=1"
set "KOVAK_TEXHEAP_MB=16"
set "KOVAK_TEXTURE_DETAIL=1"

rem --- Upscaling & frame pacing (tuned for 2.45 GiB DXGI budget) ---
set "KOVAK_UPSCALER=fsr"
set "KOVAK_UPSCALER_SCALE=0.67"
set "KOVAK_SHARPENING=0.5"
set "KOVAK_FRAME_GENERATOR=off"
set "KOVAK_FRAME_GENERATION=off"
set "KOVAK_SKIP_SHADOW_MESH=far"
set "KOVAK_FRAME_RATE=60"
set "KOVAK_REFLEX=boost"
set "KOVAK_DISPLAY_MODE=windowed"
set "KOVAK_PROMPTS=xbox"

rem --- Indirect lighting stand-in (required on Pascal / < DXR 1.1) ---
set "KOVAK_AMBIENT=0.8"
set "KOVAK_AMBIENT_ASIDE=1"
if exist "%~dp0ambient-live.txt" set "KOVAK_AMBIENT_LIVE=%~dp0ambient-live.txt"
set "KOVAK_SKIP_PIPELINES=f22a76fcb967ee59,b58eb3ca6ee46427,f607780aa8e502d0"

rem --- Startup & hitch reporting ---
set "KOVAK_SKIP_INTRO=1"
set "KOVAK_HITCH_MS=70"

"%~dp0kovak.exe" run "%GAME_EXE%" --execute --console series-s
exit /b %ERRORLEVEL%
