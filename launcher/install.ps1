# Установка ярлыков «Clipseed Studio» на рабочий стол и в меню «Пуск». -Remove — убрать их.
# Программа остаётся в папке проекта: ярлык запускает launcher\studio.ps1.
# -Demo — демо-студия для гостей: ярлык «Clipseed Studio DEMO» и ещё один в автозагрузке (студия открывается при входе в Windows).
# -Desktop / -Programs / -Startup — папки другого пользователя (демо-установщик из учётки гостя с правами администратора)
param([switch]$Remove, [switch]$Demo, [string]$Desktop = "", [string]$Programs = "", [string]$Startup = "")
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$here = $PSScriptRoot
$name = if ($Demo) { "Clipseed Studio DEMO.lnk" } else { "Clipseed Studio.lnk" }
$old = "Моушн-студия.lnk" # прежнее название — ярлык с ним убираем
$places = @(
  $(if ($Desktop) { $Desktop } else { [Environment]::GetFolderPath("Desktop") }),
  $(if ($Programs) { $Programs } else { [Environment]::GetFolderPath("Programs") })
)
if ($Demo) { $places += $(if ($Startup) { $Startup } else { [Environment]::GetFolderPath("Startup") }) }
$shell = New-Object -ComObject WScript.Shell
foreach ($dir in $places) {
  $lnk = Join-Path $dir $name
  $oldLnk = Join-Path $dir $old
  if (Test-Path $oldLnk) { Remove-Item $oldLnk }
  if ($Remove) { if (Test-Path $lnk) { Remove-Item $lnk; "Убран: $lnk" }; continue }
  # WScript.Shell не сохраняет ярлык с кириллицей в имени (кодовая страница системы) — пишем латиницей и переименовываем
  $tmp = Join-Path $dir "motion-studio-tmp.lnk"
  $s = $shell.CreateShortcut($tmp)
  $s.TargetPath = Join-Path $env:WINDIR "System32\WindowsPowerShell\v1.0\powershell.exe"
  $s.Arguments = "-NoProfile -WindowStyle Hidden -File `"$(Join-Path $here 'studio.ps1')`""
  $s.WorkingDirectory = Split-Path $here -Parent
  $s.IconLocation = "$(Join-Path $here 'studio.ico'),0"
  $s.Description = "Clipseed Studio: сборка роликов"
  $s.Save()
  Move-Item -Force $tmp $lnk
  "Ярлык: $lnk"
}
