#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

trap 'kill 0' EXIT

echo "Запуск Сбер Игры (API :8000 + Web :5173)..."
PYTHONPATH="${ROOT_DIR}/api" uvicorn app.main:app --app-dir "${ROOT_DIR}/api" --reload --port 8000 &
npm --prefix "${ROOT_DIR}/web" run dev &

wait
