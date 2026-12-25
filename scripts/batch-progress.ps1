# Clipseed batch progress: a small rounded always-on-top Windows widget in Clipseed's colours, with a ring for the
# day and a bar per reel. Opened by scripts/daily-run.sh when a batch starts. It only reads the batch's progress
# files: closing it does not stop generation. Reopen it any time with the "Clipseed progress" desktop shortcut.
param([string]$Batches = "\\wsl.localhost\Ubuntu-24.04\home\lawlight\Clipseed\.runtime\batches",
      [string]$Fonts = "\\wsl.localhost\Ubuntu-24.04\home\lawlight\Clipseed\ui\fonts",
      [string]$Snapshot = "")  # Snapshot: draw once into this PNG and exit (for checking the look)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class Win {
  [DllImport("user32.dll")] public static extern bool ReleaseCapture();
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr h, int m, int w, int l);
  [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr h, int a, ref int v, int s);
}
"@

$created = $false
$mutex = New-Object System.Threading.Mutex($true, "ClipseedBatchProgress", [ref]$created)
if (-not $created) { exit }

# Clipseed's dark theme (ui/clipseed/theme.css).
function C($hex) { [System.Drawing.ColorTranslator]::FromHtml($hex) }
$P = @{ card = C "#272d29"; line = C "#434942"; soft = C "#303732"; ink = C "#f4f5ee"
        muted = C "#b4bcb3"; faint = C "#858d85"; teal = C "#6cdac7"; tint = C "#233f37"; bad = C "#e39a92"; deep = C "#3fae9c" }

# Inter, Clipseed's font, falling back to Segoe UI.
$pfc = New-Object System.Drawing.Text.PrivateFontCollection
foreach ($w in "400", "600", "700") {
  $src = Join-Path $Fonts "inter-$w.ttf"; $dst = Join-Path $env:TEMP "clipseed-inter-$w.ttf"
  try { if (-not (Test-Path $dst)) { Copy-Item $src $dst }; $pfc.AddFontFile($dst) } catch {}
}
function F($size, $weight) {
  $want = if ($weight -eq 700) { "Inter Bold" } elseif ($weight -eq 600) { "Inter SemiBold" } else { "Inter" }
  $fam = $pfc.Families | Where-Object { $_.Name -eq $want } | Select-Object -First 1
  $style = [System.Drawing.FontStyle]::Regular
  if (-not $fam) { $fam = $pfc.Families | Where-Object { $_.Name -eq "Inter" } | Select-Object -First 1; if ($weight -ge 600) { $style = [System.Drawing.FontStyle]::Bold } }
  if ($fam) { return New-Object System.Drawing.Font($fam, $size, $style, [System.Drawing.GraphicsUnit]::Pixel) }
  New-Object System.Drawing.Font("Segoe UI", $size, $(if ($weight -ge 600) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }), [System.Drawing.GraphicsUnit]::Pixel)
}
$fBrand = F 14 700; $fTiny = F 10 400; $fSmall = F 11 400; $fBody = F 12 400; $fName = F 12 600; $fBig = F 26 700; $fStat = F 13 600; $fNum = F 14 700

$names = @{ gainscan = "GainScan V0"; gainscan2 = "GainScan V2"; gainscan3 = "GainScan V3"; gainscan7 = "GainScan V7"; gymmotion = "Gym Motion"; gymcomic = "Gym Comic" }
$LANGS = "EN", "RU", "KO", "JA", "ZH", "PT", "ES"
$dot = [string][char]0x00B7
$utf8 = New-Object System.Text.UTF8Encoding($false)
$W = 420; $ROW = 40; $TOP = 196

$form = New-Object System.Windows.Forms.Form
$form.FormBorderStyle = "None"
$form.TopMost = $true
$form.Text = "Clipseed batch"
$form.BackColor = $P.card
$form.StartPosition = "Manual"
$form.ClientSize = New-Object System.Drawing.Size($W, ($TOP + 12 * $ROW + 8))
$form.GetType().GetProperty("DoubleBuffered", [Reflection.BindingFlags]"NonPublic,Instance").SetValue($form, $true)

function RoundRect($x, $y, $w, $h, $r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = [math]::Min($r * 2, [math]::Min($w, $h))
  $p.AddArc($x, $y, $d, $d, 180, 90); $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90); $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure(); $p
}

# Rounded corners: Windows 11 rounds the window itself (smooth edges); older Windows get a cut-out shape.
$form.Add_HandleCreated({
  $v = 2
  if ([Win]::DwmSetWindowAttribute($form.Handle, 33, [ref]$v, 4) -ne 0) { $form.Region = New-Object System.Drawing.Region((RoundRect 0 0 $form.Width $form.Height 16)) }
})

$script:model = $null
$script:doneAt = $null

# The newest day's state file is the batch being made (yesterday's resume runs first, then today).
function Newest { Get-ChildItem -Path $Batches -Filter "????-??-??.json" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1 }

# What a reel is doing now and how far it is (0-100), from its saved state and its last log line.
function Stage($r, $last) {
  if ($r.error) { return @(100, "Failed", "bad") }
  if ($r.totalSeconds) { return @(100, "Done", "done") }
  $up = @($r.uploads.PSObject.Properties | Where-Object { $_.Value.bytes -gt 0 }).Count
  if ($r.captions) { return @((90 + $up), "Uploading $up/7", "run") }
  if ($r.file) {
    $l = @($r.langs.PSObject.Properties | Where-Object { $_.Value.status -eq "done" }).Count
    return @((60 + [int](25 * $l / 6)), "Languages $l/6", "run")
  }
  if (-not $r.task) { return @(0, "Waiting", "wait") }
  if ($last -match "animating clips (\d+)/(\d+)") { return @((20 + [int](30 * [int]$matches[1] / [int]$matches[2])), "Animating clips $($matches[1])/$($matches[2])", "run") }
  if ($last -match "drawing stills (\d+)/(\d+)") { return @(15, "Drawing stills $($matches[1])/$($matches[2])", "run") }
  if ($last -match "new panels") { return @(25, "Drawing panels", "run") }
  if ($last -match "locating|check") { return @(52, "Checking clips", "run") }
  if ($last -match "Storyboard") { return @(10, "Storyboard", "run") }
  if (-not $last -or $last -match "Hook|Spoken") { return @(5, "Writing script", "run") }
  return @(55, "Rendering video", "run")
}
function Fmt([double]$s) { $t = [TimeSpan]::FromSeconds([math]::Max(0, $s)); if ($t.TotalHours -ge 1) { "{0}h {1:00}m" -f [int][math]::Floor($t.TotalHours), $t.Minutes } else { "{0}m" -f $t.Minutes } }

function Load {
  $f = Newest
  if (-not $f) { return $null }
  try { $state = [System.IO.File]::ReadAllText($f.FullName, $utf8) | ConvertFrom-Json } catch { return $script:model }
  $date = $state.date
  $topics = @{}; $order = @()
  $tf = Join-Path $Batches "$date.topics.json"
  if (Test-Path $tf) { foreach ($t in ([System.IO.File]::ReadAllText($tf, $utf8) | ConvertFrom-Json).reels) { $k = "$($t.theme)-$($t.round)"; $order += $k; $topics[$k] = $t.topic } }
  if (-not $order) { $order = @($state.reels.PSObject.Properties.Name) }
  $last = @{}; $lines = @()
  $log = Join-Path $Batches "$date.log"
  if (Test-Path $log) { $lines = @(Get-Content -LiteralPath $log -Tail 600 -Encoding UTF8) }
  foreach ($line in $lines) { if ($line -match "^\S+ (\S+-\d) \[\d+s\] (.*)$") { $last[$matches[1]] = $matches[2] } }
  $finished = @($lines | Where-Object { $_ -match "BATCH DONE $date" }).Count -gt 0
  $rows = @(); $sum = 0; $done = 0; $failed = 0; $videos = 0; $made = 0; $langs = 0
  foreach ($key in $order) {
    $theme, $round = $key -split "-"
    $r = $state.reels.$key
    $s = if ($r) { Stage $r $last[$key] } else { @(0, "Waiting", "wait") }
    $topic = if ($topics[$key]) { $topics[$key] } elseif ($r) { $r.topic } else { "" }
    $rows += @{ name = "$($names[$theme]) #$round"; topic = $topic; pct = [math]::Min(100, [int]$s[0]); text = $s[1]; kind = $s[2] }
    $sum += [math]::Min(100, [int]$s[0])
    if ($s[2] -eq "done") { $done++ }; if ($s[2] -eq "bad") { $failed++ }
    if ($r) {
      if ($r.file) { $made++ }
      $langs += @($r.langs.PSObject.Properties | Where-Object { $_.Value.status -eq "done" }).Count
      $videos += @($r.uploads.PSObject.Properties | Where-Object { $_.Value.bytes -gt 0 }).Count
    }
  }
  $n = [math]::Max(1, $order.Count)
  $pct = $sum / (100 * $n)
  $started = [DateTimeOffset]::FromUnixTimeMilliseconds([int64]$state.started).LocalDateTime
  $elapsed = ((Get-Date) - $started).TotalSeconds
  if ($finished) { if (-not $script:doneAt) { $script:doneAt = Get-Date } } else { $script:doneAt = $null }
  $status = if ($finished) { "Finished in $(Fmt $state.totalSeconds)" } else { "Running for $(Fmt $elapsed)" }
  $eta = if ($finished) { $(if ($failed) { "$failed failed $dot see $date.log" } else { "All reels uploaded to Dropbox" }) }
         elseif ($pct -ge 0.05) { $end = (Get-Date).AddSeconds($elapsed * (1 - $pct) / $pct); "About $(Fmt ($elapsed * (1 - $pct) / $pct)) left $dot done by $($end.ToString('HH:mm'))" }
         else { "Estimating time left" }
  $day = [datetime]::ParseExact($date, "yyyy-MM-dd", [Globalization.CultureInfo]::InvariantCulture).ToString("ddd d MMM yyyy", [Globalization.CultureInfo]::InvariantCulture)
  @{ date = $date; day = $day; started = $started.ToString("HH:mm"); pct = $pct; rows = $rows; done = $done; total = $order.Count; made = $made; langs = $langs
     videos = $videos; failed = $failed; status = $status; eta = $eta; finished = $finished }
}

function Place { $wa = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea; $form.Location = New-Object System.Drawing.Point(($wa.Right - $form.Width - 16), ($wa.Bottom - $form.Height - 16)) }
function Tick {
  $script:model = Load
  $m = $script:model
  if ($m) {
    $h = $TOP + $m.rows.Count * $ROW + 8
    if ($form.ClientSize.Height -ne $h) { $form.ClientSize = New-Object System.Drawing.Size($W, $h); Place }
    $form.Text = "Clipseed batch $([math]::Round(100 * $m.pct))%"
  }
  $form.Invalidate()
  # Close on its own an hour after the day is finished.
  if ($script:doneAt -and ((Get-Date) - $script:doneAt).TotalMinutes -gt 60) { $form.Close() }
}

function Text($g, $s, $font, $color, $x, $y, $w = 0, $align = "Near", $h = 20) {
  $b = New-Object System.Drawing.SolidBrush($color)
  if ($w -gt 0) {
    $fmt = New-Object System.Drawing.StringFormat; $fmt.Alignment = $align; $fmt.Trimming = "EllipsisCharacter"; $fmt.FormatFlags = "NoWrap"
    $g.DrawString($s, $font, $b, (New-Object System.Drawing.RectangleF($x, $y, $w, $h)), $fmt)
  } else { $g.DrawString($s, $font, $b, $x, $y) }
  $b.Dispose()
}
function Fill($g, $path, $color) { $b = New-Object System.Drawing.SolidBrush($color); $g.FillPath($b, $path); $b.Dispose() }

$paint = {
  param($g)
  $g.SmoothingMode = "AntiAlias"; $g.TextRenderingHint = "ClearTypeGridFit"
  $m = $script:model
  # Header: brand mark, the day being made, close button.
  $tb = New-Object System.Drawing.SolidBrush($P.teal); $g.FillEllipse($tb, 18, 17, 12, 12); $tb.Dispose()
  Text $g "Clipseed" $fBrand $P.ink 36 12
  Text $g $(if ($m) { "Generating $($m.day) $dot started $($m.started)" } else { "Daily batch" }) $fTiny $P.faint 37 30
  $pen = New-Object System.Drawing.Pen($P.muted, 1.6); $g.DrawLine($pen, ($W - 30), 16, ($W - 20), 26); $g.DrawLine($pen, ($W - 20), 16, ($W - 30), 26); $pen.Dispose()
  if (-not $m) { Text $g "Waiting for a batch to start" $fBody $P.muted 18 64; return }

  # Ring for the whole day.
  [float]$cx = 18; [float]$cy = 56; [float]$d = 116; [float]$t = 10
  $ring = New-Object System.Drawing.RectangleF(($cx + $t / 2), ($cy + $t / 2), ($d - $t), ($d - $t))
  $track = New-Object System.Drawing.Pen($P.soft, $t); $g.DrawEllipse($track, $ring); $track.Dispose()
  if ($m.pct -gt 0) {
    $ac = if ($m.failed) { $P.bad } else { $P.teal }
    $arc = New-Object System.Drawing.Pen([System.Drawing.Color]$ac, [float]$t)
    $arc.StartCap = [System.Drawing.Drawing2D.LineCap]::Round; $arc.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    try { $g.DrawArc($arc, $ring, [float]-90, [float](360 * [math]::Min([double]1, [double]$m.pct))) } catch { if ($Snapshot) { Write-Host "arc: $_" } }
    $arc.Dispose()
  }
  Text $g "$([math]::Round(100 * $m.pct))%" $fBig $P.ink $cx ($cy + 32) $d "Center" 36
  Text $g "$($m.done)/$($m.total) reels done" $fTiny $P.muted $cx ($cy + 68) $d "Center"

  # Day summary beside the ring.
  $x = 152
  Text $g $m.status $fStat $P.ink $x 60
  Text $g $m.eta $fSmall $(if ($m.failed) { $P.bad } else { $P.muted }) $x 80 ($W - $x - 16)
  $stats = @(@("Reels", $m.made, $m.total), @("Languages", $m.langs, (6 * $m.total)), @("Uploaded", $m.videos, (7 * $m.total)))
  $sx = $x
  foreach ($s in $stats) {
    Fill $g (RoundRect $sx 104 80 40 10) $P.tint
    Text $g "$($s[1])/$($s[2])" $fNum $P.teal ($sx + 9) 108
    Text $g $s[0] $fTiny $P.muted ($sx + 9) 127
    $sx += 86
  }
  Text $g "$($m.total) reels $dot 7 languages $dot $(7 * $m.total) videos" $fTiny $P.faint $x 152
  Text $g ($LANGS -join "  ") $fTiny $P.faint $x 166

  $lp = New-Object System.Drawing.Pen($P.line, 1); $g.DrawLine($lp, 18, ($TOP - 10), ($W - 18), ($TOP - 10)); $lp.Dispose()

  # One row per reel, with its topic as subtext.
  $i = 0
  foreach ($r in $m.rows) {
    $y = $TOP + $i * $ROW
    Text $g $r.name $fName $(if ($r.kind -eq "wait") { $P.muted } else { $P.ink }) 18 $y 108
    Text $g $r.topic $fTiny $P.faint 18 ($y + 16) ($W - 36)
    $bx = 130; $bw = 120; $by = $y + 5
    Fill $g (RoundRect $bx $by $bw 8 4) $P.soft
    if ($r.pct -gt 0) {
      $fc = if ($r.kind -eq "bad") { $P.bad } elseif ($r.kind -eq "done") { $P.deep } else { $P.teal }
      Fill $g (RoundRect $bx $by ([math]::Max(8, $bw * $r.pct / 100)) 8 4) $fc
    }
    $tc = if ($r.kind -eq "bad") { $P.bad } elseif ($r.kind -eq "done") { $P.teal } else { $P.muted }
    Text $g $(if ($r.kind -eq "done") { "$([char]0x2713) Done" } else { $r.text }) $fSmall $tc 262 ($y + 1) ($W - 262 - 16)
    $i++
  }
}
$form.Add_Paint({ param($sender, $e) & $paint $e.Graphics })
if ($Snapshot) {
  $script:model = Load
  $h = $TOP + $(if ($script:model) { $script:model.rows.Count } else { 0 }) * $ROW + 8
  $bmp = New-Object System.Drawing.Bitmap($W, $h); $g = [System.Drawing.Graphics]::FromImage($bmp); $g.Clear($P.card)
  & $paint $g; $bmp.Save($Snapshot); exit
}

# Drag anywhere; the cross closes the widget (generation keeps running).
$form.Add_MouseDown({
  param($s, $e)
  if ($e.X -ge ($W - 38) -and $e.Y -le 36) { $form.Close(); return }
  [Win]::ReleaseCapture() | Out-Null; [Win]::SendMessage($form.Handle, 0xA1, 2, 0) | Out-Null
})

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 5000
$timer.Add_Tick({ Tick })
$form.Add_Shown({ Tick; Place; $timer.Start() })
[void]$form.ShowDialog()
$mutex.ReleaseMutex()
