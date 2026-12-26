# Single-use launcher for a dedicated local Steam profile and portable OBS.
# All arguments to the processes are fixed except these paths, supplied by the local installation.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$request = [Console]::In.ReadToEnd() | ConvertFrom-Json
$game = Join-Path $request.game 'Bin64\BeamNG.drive.x64.exe'
$obs = Join-Path $request.obs 'bin\64bit\obs64.exe'
$profile = $request.root.Replace('\','/') + '/Filming/'

function Start-FilmProcess([string]$exe,[string]$folder,[string]$arguments) {
  if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) { throw 'The configured executable is missing.' }
  $p = Start-Process -PassThru -FilePath $exe -WorkingDirectory $folder -ArgumentList $arguments
  $identity = @{ id=$p.Id; birth=$p.StartTime.ToFileTimeUtc().ToString() }
  [Console]::WriteLine(($identity | ConvertTo-Json -Compress))
  [Console]::Out.Flush()
  # A Windows process started from WSL needs its launcher for the life of the session.
  $p.WaitForExit()
}
function Get-OwnedFilmProcess([string]$exe,$owner,[string]$marker) {
  if (-not $owner) { return }
  $p = Get-Process -Id $owner.id -ErrorAction SilentlyContinue
  if (-not $p) { return }
  if ($p.Path -ne $exe -or $p.StartTime.ToFileTimeUtc().ToString() -ne $owner.birth) {
    throw 'Process identity changed. Leaving that session alone.'
  }
  $argsUsed = (Get-CimInstance Win32_Process -Filter "ProcessId=$($p.Id)").CommandLine
  if (-not $argsUsed.Contains($marker)) { throw 'Unrecognized process arguments. Leaving that session alone.' }
  return $p
}
function Close-PortableWindow($p) {
  if (-not $p) { return }
  # The portable profile is normally minimized to the tray.
  if ($p.MainWindowTitle -like 'OBS *BeamNG*' -and $p.CloseMainWindow()) { return }
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public class ClipseedPortableWindow {
  public delegate bool EnumWindowsProc(IntPtr h, IntPtr e);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc cb, IntPtr extra);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint id);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr h,StringBuilder s,int size);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr h,StringBuilder s,int size);
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h,uint msg,IntPtr a,IntPtr b);
  public static void Close(uint owner) {
    EnumWindows((h,e)=>{
      uint id;
      GetWindowThreadProcessId(h,out id);
      if(id!=owner) return true;
      var title=new StringBuilder(512);
      var cls=new StringBuilder(512);
      GetWindowText(h,title,512);
      GetClassName(h,cls,512);
      string s=title.ToString();
      if(s.StartsWith("OBS ") && s.Contains("BeamNG") && cls.ToString().StartsWith("Qt"))
        PostMessage(h,0x10,IntPtr.Zero,IntPtr.Zero);
      return true;
    },IntPtr.Zero);
  }
}
'@
  [ClipseedPortableWindow]::Close($p.Id)
}
if ($request.action -eq 'check') {
  $busy = @(Get-Process -Name 'BeamNG.drive.x64','obs64' -ErrorAction SilentlyContinue)
  @{ busy = $busy.Count -gt 0; steam = [bool](Get-Process -Name 'steam' -ErrorAction SilentlyContinue) } | ConvertTo-Json -Compress
} elseif ($request.action -eq 'game') {
  if (Get-Process -Name 'BeamNG.drive.x64','obs64' -ErrorAction SilentlyContinue) { throw 'Close the existing BeamNG or OBS session first.' }
  $argument = if ($profile.Contains(' ')) { '"' + $profile + '"' } else { $profile }
  $start = '-userpath ' + $argument + ' -gfx d3d12 -dont-grab-window-focus -nosubmitcrashreport -notelemetry -nocmdlistener -level west_coast_usa -onLevelLoad_ext clipseedbus'
  Start-FilmProcess $game $request.game $start | ConvertTo-Json -Compress
} elseif ($request.action -eq 'obs') {
  if (Get-Process -Name 'obs64' -ErrorAction SilentlyContinue) { throw 'Another OBS instance is running.' }
  Start-FilmProcess $obs (Split-Path $obs) '--portable --disable-updater --minimize-to-tray --profile BeamNG --collection BeamNG --scene Gameplay' | ConvertTo-Json -Compress
} elseif ($request.action -eq 'close') {
  $o = Get-OwnedFilmProcess $obs $request.owners.obs '--portable'
  $g = Get-OwnedFilmProcess $game $request.owners.game $profile
  Close-PortableWindow $o
  if ($g) { [void]$g.CloseMainWindow() }
  foreach ($p in @($o,$g)) {
    if ($p -and -not $p.WaitForExit(25000)) { throw 'Close the dedicated filming window before resuming.' }
  }
  @{ok=$true} | ConvertTo-Json -Compress
} else {
  throw 'Unknown filming action.'
}
