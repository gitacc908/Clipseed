# Registers the Windows scheduled task that runs Clipseed's daily production (scripts/daily-run.sh) in WSL.
# Run from WSL: powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$(wslpath -w scripts/install-daily-task.ps1)" [-At 09:00]
param([string]$At = "09:00", [string]$Distro = "Ubuntu-24.04", [string]$LinuxUser = "lawlight")
$name = "Clipseed daily reels"
# Hidden: no console window to close by accident. The task keeps WSL running until the day's batch ends.
$action = New-ScheduledTaskAction -Execute "$env:WINDIR\System32\conhost.exe" `
  -Argument "--headless $env:WINDIR\System32\wsl.exe -d $Distro -u $LinuxUser -- bash /home/$LinuxUser/Clipseed/scripts/daily-run.sh"
$daily = New-ScheduledTaskTrigger -Daily -At $At
# After a reboot or sign-in, resume a day that was cut short (the script exits at once if the day is done).
$logon = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$logon.Delay = "PT3M"
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -WakeToRun -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Hours 20) -MultipleInstances IgnoreNew
$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $name -Action $action -Trigger @($daily, $logon) -Settings $settings -Principal $principal `
  -Description "Makes the day's Clipseed reels, language versions and post text, and uploads them to Dropbox." -Force | Out-Null
Get-ScheduledTask -TaskName $name | Get-ScheduledTaskInfo | Select-Object TaskName, NextRunTime | Format-List
