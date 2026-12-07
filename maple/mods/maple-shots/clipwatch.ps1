# Saves every image copied to the clipboard as <ms>.png in $dir, keeping the newest 8.
# Windows (powershell -STA). Exits after about 9.5 minutes (maple-status starts it again),
# or as soon as a newer copy writes its pid to .pid.
param($dir)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -Name Clip -Namespace Maple -MemberDefinition '[DllImport("user32.dll")] public static extern uint GetClipboardSequenceNumber();'
$pidFile = Join-Path $dir ".pid"
Set-Content -LiteralPath $pidFile -Value $PID -NoNewline
$seen = [Maple.Clip]::GetClipboardSequenceNumber()
$end = (Get-Date).AddSeconds(570)
while ((Get-Date) -lt $end) {
  Start-Sleep -Seconds 1
  if ((Get-Content -LiteralPath $pidFile -Raw -ErrorAction SilentlyContinue) -ne "$PID") { exit }
  $count = [Maple.Clip]::GetClipboardSequenceNumber()
  if ($count -eq $seen) { continue }
  $seen = $count
  if ([System.Windows.Forms.Clipboard]::ContainsFileDropList()) { continue }
  $img = [System.Windows.Forms.Clipboard]::GetImage()
  if (-not $img) { continue }
  $img.Save((Join-Path $dir "$([DateTimeOffset]::Now.ToUnixTimeMilliseconds()).png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $img.Dispose()
  Get-ChildItem -LiteralPath $dir -File | Where-Object { $_.Name -match '^\d+\.png$' } |
    Sort-Object { [long]$_.BaseName } -Descending | Select-Object -Skip 8 | Remove-Item
}
