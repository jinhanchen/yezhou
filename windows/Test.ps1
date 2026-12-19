$ErrorActionPreference = 'Stop'
$id = 'abcdefghijklmnopabcdefghijklmnop'
& (Join-Path $PSScriptRoot 'Install.ps1') -CheckOnly -ExtensionId $id
$dir = Join-Path $PSScriptRoot ".checks\$id"
$manifest = [IO.File]::ReadAllText((Join-Path $dir 'com.orbit.launcher.json')) | ConvertFrom-Json
if ($manifest.name -cne 'com.orbit.launcher' -or $manifest.type -cne 'stdio' -or
    $manifest.allowed_origins.Count -ne 1 -or $manifest.allowed_origins[0] -cne "chrome-extension://$id/" -or
    $manifest.path -cne (Join-Path $dir 'OrbitLauncher.exe')) { throw 'Unexpected host manifest.' }

foreach ($badId in @("$id/", $id.ToUpperInvariant(), "$id.", ('z' * 32))) {
    $rejected = $false
    try { & (Join-Path $PSScriptRoot 'Install.ps1') -CheckOnly -ExtensionId $badId }
    catch { $rejected = $_.Exception.Message.StartsWith('Invalid Chrome extension ID') }
    if (!$rejected) { throw 'Accepted an invalid Chrome extension ID.' }
}
Write-Output 'PASS manifest and registration input validation (check-only)'
& (Join-Path $dir 'Tests.exe')
if ($LASTEXITCODE -ne 0) { throw 'Offline helper tests failed.' }

# Exercise the production executable's actual pipes with a deliberately unknown action.
$p = [Diagnostics.Process]::new()
$p.StartInfo = [Diagnostics.ProcessStartInfo]::new($manifest.path, "chrome-extension://$id/ --parent-window=0")
$p.StartInfo.UseShellExecute = $false
$p.StartInfo.RedirectStandardInput = $true
$p.StartInfo.RedirectStandardOutput = $true
$p.StartInfo.CreateNoWindow = $true
try {
    [void]$p.Start()
    $outgoing = [IO.BinaryWriter]::new($p.StandardInput.BaseStream)
    $message = [Text.Encoding]::UTF8.GetBytes('{"action":"test","id":"3254a3d4-c1d8-4c66-9ad1-e07c13bdb612"}')
    $outgoing.Write([int]$message.Length)
    $outgoing.Write($message)
    $outgoing.Flush()
    $p.StandardInput.Close()
    if (!$p.WaitForExit(5000) -or $p.ExitCode -ne 0) { throw 'No host response.' }
    $incoming = [IO.BinaryReader]::new($p.StandardOutput.BaseStream)
    $response = [Text.Encoding]::UTF8.GetString($incoming.ReadBytes($incoming.ReadInt32())) | ConvertFrom-Json
    if ($response.ok -ne $false -or !$response.error) { throw 'Unexpected pipe response.' }
    Write-Output 'PASS production stdio framing and rejection'
} finally { $p.Dispose() }
