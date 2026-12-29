@echo off
chcp 65001 >nul
title 다른 지구 - 로컬 서버
cd /d "%~dp0"
echo 다른 지구를 시작합니다. 이 창을 닫으면 게임도 멈춥니다.
echo 브라우저가 열리지 않으면 http://localhost:8765/ 를 직접 입력하세요.
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:8765/"
python -m http.server 8765 --bind 127.0.0.1
pause
