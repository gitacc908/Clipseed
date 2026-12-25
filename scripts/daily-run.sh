#!/usr/bin/env bash
# One day's production, started by the Windows scheduled task "Clipseed daily reels" (scripts/install-daily-task.ps1).
# Picks today's topics, starts its own Studio, makes every reel with its language versions and post text,
# uploads to Dropbox, then stops its Studio. Running it again the same day resumes and only does what is missing.
set -uo pipefail
ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
export PATH="$ROOT/.runtime/node/bin:$ROOT/.venv/bin:$HOME/.local/bin:$PATH"
BATCHES="$ROOT/.runtime/batches"
mkdir -p "$BATCHES"
LOG="$BATCHES/daily-run.log"
PORT="${DAILY_PORT:-3215}"
export CLIPSEED_URL="http://127.0.0.1:$PORT"
log() { echo "$(date '+%F %T') $*" | tee -a "$LOG"; }

# One run at a time: the daily trigger and the logon trigger can both fire.
exec 9>"$BATCHES/daily.lock"
if ! flock -n 9; then log "already running, skip"; exit 0; fi

# A day is finished when every reel uploaded all 7 videos.
finished() {
  [ -f "$BATCHES/$1.json" ] && [ -f "$BATCHES/$1.topics.json" ] && node -e '
    const s = require(process.argv[1]), t = require(process.argv[2]);
    const ok = t.reels.every((r) => Object.values(s.reels[`${r.theme}-${r.round}`]?.uploads || {}).filter((u) => u && u.bytes > 0).length >= 7);
    process.exit(ok ? 0 : 1);' "$BATCHES/$1.json" "$BATCHES/$1.topics.json"
}

TODAY="$(date +%F)"
YESTERDAY="$(date -d yesterday +%F)"
DAYS=()
if [ $# -gt 0 ]; then
  # Catch-up: the dates given (YYYY-MM-DD), in order, skipping any already finished.
  for d in "$@"; do finished "$d" || DAYS+=("$d"); done
else
  # Yesterday's batch is resumed if it was cut short (PC off, crash); a day that never started is not made up.
  if [ -f "$BATCHES/$YESTERDAY.topics.json" ] && ! finished "$YESTERDAY"; then DAYS+=("$YESTERDAY"); fi
  if ! finished "$TODAY"; then DAYS+=("$TODAY"); fi
fi
if [ ${#DAYS[@]} -eq 0 ]; then log "$TODAY already done"; exit 0; fi
log "RUN START: ${DAYS[*]}"

# ComfyUI (clips) runs as a system service; give it time to come up after a boot.
for i in $(seq 60); do curl -sf -m 5 127.0.0.1:8188/queue >/dev/null && break; sleep 5; done
if ! curl -sf -m 5 127.0.0.1:8188/queue >/dev/null; then
  log "ComfyUI not answering, starting it with SageAttention"
  (cd "$HOME/ComfyUI" && setsid nohup .venv/bin/python main.py --listen 127.0.0.1 --port 8188 --disable-smart-memory --use-sage-attention > "$HOME/ComfyUI/comfyui.log" 2>&1 < /dev/null &)
  for i in $(seq 60); do curl -sf -m 5 127.0.0.1:8188/queue >/dev/null && break; sleep 5; done
fi

# Clips must run with SageAttention, or they take about twice as long. Restart the idle service if it lost the flag.
sage() { curl -sf -m 5 127.0.0.1:8188/system_stats | grep -q -- '--use-sage-attention'; }
if ! sage; then
  log "ComfyUI runs without SageAttention, restarting it"
  sudo -n systemctl restart comfyui 2>>"$LOG"
  for i in $(seq 60); do sage && break; sleep 5; done
  if ! sage; then log "ComfyUI still without SageAttention: add --use-sage-attention to /etc/systemd/system/comfyui.service. Stopping."; exit 1; fi
fi

# Our own Studio on its own port, started fresh so it runs today's code; stopped when the run ends.
PIDFILE="$BATCHES/daily-studio.pid"
if [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then kill "$(cat "$PIDFILE")"; sleep 3; fi
if ss -ltn "sport = :$PORT" | grep -q LISTEN; then log "port $PORT is taken by another program, stop"; exit 1; fi
PORT="$PORT" VIDEO_PROVIDER=comfyui CLIPSEED_PARALLEL_TASKS=5 setsid node server.js >> "$BATCHES/daily-studio.log" 2>&1 < /dev/null &
STUDIO=$!
echo "$STUDIO" > "$PIDFILE"
trap 'kill "$STUDIO" 2>/dev/null; rm -f "$PIDFILE"; log "RUN END"' EXIT
for i in $(seq 60); do curl -sf -m 5 "$CLIPSEED_URL/api/options" >/dev/null && break; sleep 2; done
log "Studio up on $PORT (pid $STUDIO)"

FILES=()
for d in "${DAYS[@]}"; do
  if node scripts/daily-topics.mjs "$d" >> "$LOG" 2>&1; then FILES+=("$BATCHES/$d.topics.json"); else log "topics for $d failed"; fi
done
[ ${#FILES[@]} -gt 0 ] || exit 1
# The progress widget on the Windows desktop (it only reads progress; closing it does not stop the batch).
setsid powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "$(wslpath -w "$ROOT/scripts/batch-progress.ps1")" > /dev/null 2>&1 < /dev/null &
node scripts/daily-batch.mjs "${FILES[@]}" >> "$BATCHES/driver.out" 2>&1
for d in "${DAYS[@]}"; do if finished "$d"; then log "$d DONE"; else log "$d incomplete, see $d.log"; fi; done
# A long run (catch-up) can pass midnight, and the daily start skips while it runs: make the new day too.
if [ "$(date +%F)" != "$TODAY" ] && ! finished "$(date +%F)"; then
  log "a new day started during the run, making $(date +%F)"
  kill "$STUDIO" 2>/dev/null; rm -f "$PIDFILE"; trap - EXIT
  exec bash "$ROOT/scripts/daily-run.sh"
fi
