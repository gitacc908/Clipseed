# Ярлык «Clipseed Studio»: поднимает сервер без окна консоли, открывает студию отдельным окном (Chrome / Edge
# в режиме приложения) и выключает сервер, когда окно закрыто и сборок больше нет.
# Если сервер уже запущен (npm start), просто открывает окно и сервер не трогает.
# Порт — STUDIO_PORT или PORT, иначе 3210. Лог сервера — .cache\studio.log.
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$port = if ($env:CLIPSEED_PORT) { $env:CLIPSEED_PORT } elseif ($env:STUDIO_PORT) { $env:STUDIO_PORT } elseif ($env:PORT) { $env:PORT } else { "3210" }
$url = "http://localhost:$port"
$api = "http://127.0.0.1:$port" # не localhost: Windows PowerShell идёт по IPv6 (::1), а сервер слушает 127.0.0.1
$cache = Join-Path $root ".cache"
$log = Join-Path $cache "studio.log"
Add-Type -AssemblyName System.Windows.Forms

function Say($text) { [void][System.Windows.Forms.MessageBox]::Show($text, "Clipseed Studio") }
# слушает ли кто-то порт — прямым подключением, ждём не дольше 0.5 с (стук в закрытый порт своего же компьютера Windows повторяет ~2 с).
# Не по таблице портов: после обновлений Windows 2026-11 GetActiveTcpListeners и netstat теряют порт, который слушается, —
# сторож принимал рабочий сервер за упавший и убивал его вместе со сборкой
function Listening {
  $c = New-Object System.Net.Sockets.TcpClient
  try { return $c.ConnectAsync("127.0.0.1", [int]$port).Wait(500) } catch { return $false } finally { $c.Close() }
}
function Ping-Studio {
  if (-not (Listening)) { return $null }
  try { return Invoke-RestMethod "$api/api/busy" -TimeoutSec 2 } catch { return $null }
}

# сервер через cmd: вывод в лог, без окна консоли; дерево процессов потом гасится целиком.
# append — после падения лог дописывается (что было до падения, остаётся видно)
function Recover-Update {
  $stateFile = Join-Path $cache "update-active.json"
  if (-not (Test-Path -LiteralPath $stateFile)) { return }
  $updateState = Get-Content -LiteralPath $stateFile -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($updateState.status -in @("committed", "rolled_back", "preparation_failed")) { return }
  if ($updateState.id -notmatch '^[a-f0-9-]{36}$') { throw "Повреждён журнал обновления — проверьте .cache\update-active.json" }
  if (Get-Process -Id ([int]$updateState.pid) -ErrorAction SilentlyContinue) { Say "Обновление студии ещё выполняется. Дождитесь его завершения."; exit 0 }
  $runner = Join-Path $cache ("update-transactions\" + $updateState.id + "\runner\updater.mjs")
  if (-not (Test-Path -LiteralPath $runner)) { throw "Не найдена резервная копия исполнителя обновления" }
  & node $runner --recover --no-start --dest $root --port $port >> $log 2>&1
  if ($LASTEXITCODE -ne 0) { throw "Не удалось восстановить программу. Смотрите .cache\update\update.log и .cache\studio.log" }
}
function Start-Server([bool]$append) {
  Recover-Update
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = "cmd.exe"
  $redir = if ($append) { ">>" } else { ">" }
  $psi.Arguments = "/c node server.js $redir `"$log`" 2>&1"
  $psi.WorkingDirectory = $root
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.EnvironmentVariables["PORT"] = $port
  return [System.Diagnostics.Process]::Start($psi)
}
# идёт обновление (сервер выключился нарочно, файлы меняет scripts/updater.mjs) — флажок не старше 10 минут
function Updating {
  $stateFile = Join-Path $cache "update-active.json"
  if (Test-Path -LiteralPath $stateFile) {
    try {
      $updateState = Get-Content -LiteralPath $stateFile -Raw -Encoding UTF8 | ConvertFrom-Json
      if ($updateState.status -notin @("committed", "rolled_back", "preparation_failed")) {
        return [bool](Get-Process -Id ([int]$updateState.pid) -ErrorAction SilentlyContinue)
      }
    } catch { return $true } # при неясном состоянии не запускаем сервер поверх замены файлов
  }
  $flag = Join-Path $cache "update\updating.flag"
  return (Test-Path $flag) -and ((Get-Date) - (Get-Item $flag).LastWriteTime).TotalMinutes -lt 10
}

# окно приложения: свой профиль браузера — процесс живёт, пока окно открыто
$browsers = @(@(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe",
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { $_ -and (Test-Path $_) }) # @() — иначе один найденный путь станет строкой
$profileDir = Join-Path $cache "studio-window"
# демо-студия для гостей (файл demo.json кладёт демо-установщик): окно сразу на весь экран, выйти — F11
$demo = Test-Path (Join-Path $root "demo.json")
function Open-Window($target) {
  $a = @("--app=$target", "--user-data-dir=`"$profileDir`"", "--window-size=1440,920",
    "--no-first-run", "--no-default-browser-check", "--disable-features=Translate")
  if ($demo) { $a += "--start-fullscreen" }
  return Start-Process $browsers[0] -PassThru -ArgumentList $a
}

$server = $null
$win = $null
if (-not (Ping-Studio)) {
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Say "Не найден Node.js. Установите его с nodejs.org и запустите ярлык снова."; exit 1 }
  New-Item -ItemType Directory -Force $cache | Out-Null
  $server = Start-Server $false
  # окно — сразу, с заставкой (launcher\loading.html): она сама ждёт сервер и переходит в студию, без паузы перед окном
  if ($browsers) { $win = Open-Window (([System.Uri](Join-Path $PSScriptRoot "loading.html")).AbsoluteUri + "?port=$port") }
  $deadline = (Get-Date).AddSeconds(60)
  while (-not (Ping-Studio)) {
    if ($server.HasExited -or (Get-Date) -gt $deadline) {
      if ($win -and -not $win.HasExited) { & taskkill /PID $win.Id /T /F | Out-Null }
      $tail = if (Test-Path $log) { (Get-Content $log -Tail 15 -Encoding UTF8) -join "`n" } else { "" }
      Say "Сервер студии не запустился.`n`n$tail"
      if (-not $server.HasExited) { & taskkill /PID $server.Id /T /F | Out-Null }
      exit 1
    }
    Start-Sleep -Milliseconds 400
  }
}

try {
  if ($browsers) {
    if (-not $win) { $win = Open-Window $url }
    # пока окно открыто — сторож: сервер, который запускали мы, упал (не отвечает 30 с — 6 проверок подряд — и это не
    # обновление) — поднимаем заново; окно оживёт при следующем запросе
    $miss = 0
    while (-not $win.WaitForExit(5000)) {
      if (-not $server) { continue }
      if ((Ping-Studio) -or (Updating)) { $miss = 0; continue }
      $miss++
      if ($miss -lt 6) { continue }
      if (-not $server.HasExited) { & taskkill /PID $server.Id /T /F | Out-Null }
      Add-Content -Path $log -Value "[$(Get-Date -Format s)] ярлык: сервер не отвечал — запускаю заново" -Encoding UTF8
      $server = Start-Server $true
      $miss = 0
    }
  } else {
    Start-Process $url
    Say "Студия открыта в браузере. Нажмите ОК, когда закончите, — сервер выключится."
  }
} finally {
  # сервер запускали мы — дожидаемся конца сборок и склеек, потом выключаем (и при ошибке тоже).
  # После обновления сервер перезапущен уже не нами (scripts/updater.mjs) — его находим по порту.
  if ($server) {
    while ($true) {
      $s = Ping-Studio
      if (-not $s -or -not $s.busy) { break }
      Start-Sleep -Seconds 5
    }
    if (-not $server.HasExited) { & taskkill /PID $server.Id /T /F | Out-Null }
    # без -State Listen: состояние в таблице теперь бывает неверным; у соединений клиентов этот порт — чужой, так что здесь только сервер
    $owner = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue | Where-Object { $_.OwningProcess -gt 0 } | Select-Object -First 1 -ExpandProperty OwningProcess
    if ($owner) {
      $p = Get-Process -Id $owner -ErrorAction SilentlyContinue
      if ($p -and $p.ProcessName -eq "node") { & taskkill /PID $owner /T /F | Out-Null }
    }
  }
}
