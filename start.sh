#!/usr/bin/env bash
set -e

PORT=8080
TUNNEL_NAME="rpi-cam" # change to your tunnel name if using your own domain.

cleanup() {
    echo -e "\nZatrzymywanie serwera i tunelu..."
    kill "$UVICORN_PID" "$TUNNEL_PID" 2>/dev/null || true
    wait "$UVICORN_PID" "$TUNNEL_PID" 2>/dev/null || true
    echo "Zatrzymano."
}

trap cleanup EXIT INT TERM

echo "Uruchamianie FastAPI (Uvicorn) na porcie $PORT..."
uv run uvicorn app.main:app --host 127.0.0.1 --port "$PORT" &
UVICORN_PID=$!

sleep 1

echo "Uruchamianie tunelu Cloudflare ($TUNNEL_NAME) -> https://cam.olafskrzypiec.dev ..."
cloudflared tunnel run "$TUNNEL_NAME" &
TUNNEL_PID=$!

wait