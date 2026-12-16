#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

usage() {
  cat <<'EOF'
Использование:
  ./deploy.sh <user@host> [remote_dir] [--overwrite-db] [--https] [--port PORT]
  ./deploy.sh --pack [archive_path]

Примеры:
  ./deploy.sh root@185.10.20.30
  ./deploy.sh ubuntu@my-server.ru /opt/sber-games --https
  ./deploy.sh root@185.10.20.30 /opt/sber-games --overwrite-db
  ./deploy.sh --pack ./sber-games-deploy.tar.gz

Что переносится на сервер:
  - Исходники api/ и web/ (без node_modules, web/dist, __pycache__, .git)
  - ВСЕ статические ассеты: web/public/ (assets/, hd/, textures/, models3d/, anim/, covers/, draco/, fonts/)
  - Каталоги и векторный индекс ИИ: api/app/data/
  - Загруженные/сгенерированные ассеты БД: api/data/assets/ (добавляются без удаления серверных)
  - База SQLite: api/data/sber_games.db (при первом деплое или с флагом --overwrite-db)
  - Конфигурация: .env (если есть локально; иначе создаётся из .env.example)

Опции:
  --overwrite-db   Принудительно перезаписать серверную api/data/sber_games.db локальной (создаст .bak)
  --https          Поднять с профилем Caddy для автоматического HTTPS (нужен DOMAIN в .env и WEB_PORT=127.0.0.1:8080)
  --port PORT      SSH-порт (по умолчанию 22)
  --pack           Упаковать проект со всеми ассетами в tar.gz для ручного переноса
EOF
}

PACK_ONLY=0
ARCHIVE_PATH="${ROOT_DIR}/sber-games-deploy.tar.gz"
TARGET=""
REMOTE_DIR="/opt/sber-games"
OVERWRITE_DB=0
USE_HTTPS=0
SSH_PORT=22

while [[ $# -gt 0 ]]; do
  case "$1" in
    -h|--help)
      usage
      exit 0
      ;;
    --pack)
      PACK_ONLY=1
      if [[ $# -ge 2 && "$2" != --* ]]; then
        ARCHIVE_PATH="$2"
        shift
      fi
      shift
      ;;
    --overwrite-db)
      OVERWRITE_DB=1
      shift
      ;;
    --https)
      USE_HTTPS=1
      shift
      ;;
    --port)
      SSH_PORT="${2:?Укажите порт после --port}"
      shift 2
      ;;
    --*)
      echo "Неизвестная опция: $1" >&2
      usage
      exit 1
      ;;
    *)
      if [[ -z "${TARGET}" ]]; then
        TARGET="$1"
      else
        REMOTE_DIR="$1"
      fi
      shift
      ;;
  esac
done

if [[ "${PACK_ONLY}" -eq 1 ]]; then
  echo "Упаковка проекта со всеми ассетами в ${ARCHIVE_PATH}..."
  tar -czf "${ARCHIVE_PATH}" \
    -C "${ROOT_DIR}" \
    --exclude=".git" \
    --exclude="node_modules" \
    --exclude="web/node_modules" \
    --exclude="web/dist" \
    --exclude="web/tsconfig.tsbuildinfo" \
    --exclude="__pycache__" \
    --exclude="*.pyc" \
    --exclude=".pytest_cache" \
    --exclude=".venv" \
    --exclude="venv" \
    --exclude="*кейса*.md" \
    --exclude="$(basename "${ARCHIVE_PATH}")" \
    .
  echo "Готово: $(du -h "${ARCHIVE_PATH}" | cut -f1)"
  echo "На сервере распакуйте и запустите:"
  echo "  mkdir -p /opt/sber-games && tar -xzf $(basename "${ARCHIVE_PATH}") -C /opt/sber-games"
  echo "  cd /opt/sber-games && docker compose -f docker-compose.prod.yml up -d --build"
  exit 0
fi

if [[ -z "${TARGET}" ]]; then
  echo "Ошибка: укажите цель вида user@host или используйте --pack." >&2
  usage
  exit 1
fi

for cmd in ssh rsync; do
  if ! command -v "${cmd}" >/dev/null 2>&1; then
    echo "Ошибка: не найдена утилита ${cmd}." >&2
    exit 1
  fi
done

SSH_OPTS=(-p "${SSH_PORT}" -o StrictHostKeyChecking=accept-new)
RSYNC_SSH="ssh -p ${SSH_PORT} -o StrictHostKeyChecking=accept-new"

echo "[1/5] Подготовка директории ${REMOTE_DIR} на ${TARGET}..."
ssh "${SSH_OPTS[@]}" "${TARGET}" "mkdir -p '${REMOTE_DIR}/api/data/assets'"

echo "[2/5] Синхронизация кода и всех статических ассетов (web/public, api/app/data)..."
rsync -avz --delete --progress \
  -e "${RSYNC_SSH}" \
  --exclude=".git/" \
  --exclude="node_modules/" \
  --exclude="web/node_modules/" \
  --exclude="web/dist/" \
  --exclude="web/tsconfig.tsbuildinfo" \
  --exclude="__pycache__/" \
  --exclude="*.py[cod]" \
  --exclude=".pytest_cache/" \
  --exclude=".venv/" \
  --exclude="venv/" \
  --exclude=".env" \
  --exclude="api/.env" \
  --exclude="api/data/" \
  --exclude="*кейса*.md" \
  --exclude="sber-games-deploy*.tar.gz" \
  "${ROOT_DIR}/" "${TARGET}:${REMOTE_DIR}/"

echo "[3/5] Синхронизация пользовательских ассетов и БД (api/data)..."
if [[ -d "${ROOT_DIR}/api/data/assets" ]]; then
  rsync -avz --ignore-existing \
    -e "${RSYNC_SSH}" \
    "${ROOT_DIR}/api/data/assets/" "${TARGET}:${REMOTE_DIR}/api/data/assets/"
fi

if [[ -f "${ROOT_DIR}/api/data/sber_games.db" ]]; then
  REMOTE_HAS_DB=$(ssh "${SSH_OPTS[@]}" "${TARGET}" "test -f '${REMOTE_DIR}/api/data/sber_games.db' && echo yes || echo no")
  if [[ "${REMOTE_HAS_DB}" == "no" ]]; then
    echo "  -> Переносим начальную БД sber_games.db на сервер..."
    rsync -avz -e "${RSYNC_SSH}" "${ROOT_DIR}/api/data/sber_games.db" "${TARGET}:${REMOTE_DIR}/api/data/sber_games.db"
  elif [[ "${OVERWRITE_DB}" -eq 1 ]]; then
    echo "  -> Создаём бэкап серверной БД и перезаписываем локальной..."
    ssh "${SSH_OPTS[@]}" "${TARGET}" "cp '${REMOTE_DIR}/api/data/sber_games.db' '${REMOTE_DIR}/api/data/sber_games.db.bak.$(date +%Y%m%d%H%M%S)'"
    rsync -avz -e "${RSYNC_SSH}" "${ROOT_DIR}/api/data/sber_games.db" "${TARGET}:${REMOTE_DIR}/api/data/sber_games.db"
  else
    echo "  -> Серверная БД уже существует — сохраняем её (для перезаписи используйте --overwrite-db)."
  fi
fi

echo "[4/5] Передача конфигурации .env..."
if [[ -f "${ROOT_DIR}/.env" ]]; then
  rsync -avz -e "${RSYNC_SSH}" "${ROOT_DIR}/.env" "${TARGET}:${REMOTE_DIR}/.env"
else
  ssh "${SSH_OPTS[@]}" "${TARGET}" "test -f '${REMOTE_DIR}/.env' || cp '${REMOTE_DIR}/.env.example' '${REMOTE_DIR}/.env'"
fi

echo "[5/5] Сборка и запуск контейнеров на сервере..."
COMPOSE_CMD="docker compose -f docker-compose.prod.yml"
COMPOSE_ENV=""
if [[ "${USE_HTTPS}" -eq 1 ]]; then
  COMPOSE_CMD="${COMPOSE_CMD} --profile https"
  COMPOSE_ENV="WEB_PORT=127.0.0.1:8080"
fi

ssh "${SSH_OPTS[@]}" "${TARGET}" bash -s <<EOF
set -euo pipefail
cd '${REMOTE_DIR}'
if ! command -v docker >/dev/null 2>&1; then
  echo "Ошибка: на сервере не установлен Docker." >&2
  exit 1
fi
${COMPOSE_ENV} ${COMPOSE_CMD} up -d --build --remove-orphans
${COMPOSE_CMD} ps
echo "Проверка здоровья API..."
for i in \$(seq 1 20); do
  if ${COMPOSE_CMD} exec -T api python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=3).read().decode())" 2>/dev/null; then
    exit 0
  fi
  sleep 2
done
echo "API не ответил вовремя, последние логи:" >&2
${COMPOSE_CMD} logs --tail=50 api >&2
exit 1
EOF

echo "Деплой завершён успешно!"
