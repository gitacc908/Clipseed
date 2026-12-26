import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

// Exercise the WSL runner with real flock and setsid, without launching Studio,
// contacting a provider, or using the production batch directory.
test("daily production excludes overlapping runs but releases the lock while its helpers stay open", {
  skip: process.platform !== "linux",
}, (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "clipseed-daily-"));
  const bin = path.join(root, ".runtime/node/bin");
  const batches = path.join(root, ".runtime/batches");
  const date = "2026-01-10";
  const lock = path.join(batches, "daily.lock");
  const script = "scripts/daily-run.sh";
  const widgets = path.join(root, "widgets");
  const service = path.join(root, "comfy");
  t.after(() => {
    for (const file of [widgets, service]) {
      if (!fs.existsSync(file)) continue;
      for (const pid of fs.readFileSync(file, "utf8").trim().split("\n")) {
        try {
          if (Number(pid) > 1 && fs.readlinkSync(`/proc/${pid}/cwd`) === root) process.kill(Number(pid));
        } catch (error) {
          if (!["ENOENT", "ESRCH"].includes(error.code)) throw error;
        }
      }
    }
    fs.rmSync(root, { recursive: true, force: true });
  });
  for (const dir of [bin, batches, path.join(root, "scripts")]) fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(new URL("../scripts/daily-run.sh", import.meta.url), path.join(root, script));
  const command = (name, body) => fs.writeFileSync(path.resolve(bin, name), "#!/bin/bash\n" + body, { mode: 0o755 });
  // Force the fallback startup once. Skip the real service readiness delays.
  const python = path.join(root, "ComfyUI/.venv/bin/python");
  fs.mkdirSync(path.dirname(python), { recursive: true });
  command(python, 'cd "$HOME" || exit 1; echo $$ >> comfy; exec sleep 30');
  command("seq", "exit 0");
  command("curl", 'if [[ "$*" == */queue && ! -s comfy ]]; then exit 1; fi; echo --use-sage-attention');
  command("ss", "exit 0");
  command("wslpath", 'echo "$2"');
  command("powershell.exe", 'echo $$ >> widgets; exec sleep 30');
  command("node", `
    case "$1" in
      server.js)
        if [[ /proc/$$/fd/9 -ef .runtime/batches/daily.lock ]]; then touch studio-inherited-lock; fi
        touch studio-ready
        exec sleep 30 ;;
      scripts/daily-topics.mjs) exit 0 ;;
      scripts/daily-batch.mjs)
        for i in {1..100}; do [[ -s widgets && -s comfy && -f studio-ready ]] && break; sleep 0.02; done
        echo started >> starts
        flock -n .runtime/batches/daily.lock true && touch missing-lock
        cp result.json .runtime/batches/${date}.json ;;
      -e) exec "$REAL_NODE" "$@" ;;
      *) exit 1 ;;
    esac`);
  const run = (program, args) => spawnSync(program, args, {
    cwd: root, encoding: "utf8", timeout: 10000,
    env: { HOME: root, PATH: "/usr/bin:/bin", REAL_NODE: process.execPath },
  });
  const batch = () => run("bash", [script, date]);
  fs.writeFileSync(path.join(batches, date + ".topics.json"), JSON.stringify({ reels: [{ theme: "gymmotion", round: 1 }] }));
  const result = (count) => {
    const uploads = Object.fromEntries(["en", "ru", "ko", "ja", "zh", "pt", "es"].slice(0, count).map(lang => [lang, { bytes: 10 }]));
    fs.writeFileSync(path.join(root, "result.json"), JSON.stringify({ reels: { "gymmotion-1": { uploads } } }));
  };
  const busy = run("flock", [lock, "bash", script, date]);
  assert.equal(busy.status, 75, busy.stderr);
  assert.match(busy.stdout, /already running/);
  assert.equal(fs.existsSync(widgets), false);

  result(6);
  const partial = batch();
  assert.equal(partial.status, 1, partial.stderr);
  assert.match(partial.stdout, /incomplete/);
  assert.equal(fs.existsSync(path.join(root, "missing-lock")), false);
  assert.equal(fs.existsSync(path.join(root, "studio-inherited-lock")), false);
  for (const file of [widgets, service]) {
    const pid = Number(fs.readFileSync(file, "utf8").trim());
    assert.ok(pid > 1);
    process.kill(pid, 0);
  }
  assert.equal(run("flock", ["-n", lock, "true"]).status, 0, "a detached helper kept the daily lock");

  result(7);
  const resumed = batch();
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.match(resumed.stdout, /2026-01-10 DONE/);
  const finished = batch();
  assert.equal(finished.status, 0, finished.stderr);
  assert.match(finished.stdout, /already done/);
  // A long run can outlive the terminal that started it.
  const log = path.join(batches, "daily-run.log");
  const before = fs.statSync(log).size;
  const closed = run("bash", ["-o", "pipefail", "-c", 'bash "$1" "$2" | head -n 0', "test", script, date]);
  assert.equal(closed.status, 0, closed.stderr);
  assert.match(fs.readFileSync(log, "utf8").slice(before), /already done/);
  assert.equal(fs.readFileSync(path.join(root, "starts"), "utf8"), "started\nstarted\n");
});
