[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string] $ExtensionId,
    [switch] $CheckOnly
)

$ErrorActionPreference = 'Stop'
if ($ExtensionId -cnotmatch '\A[a-p]{32}\z') { throw 'Invalid Chrome extension ID (32 lowercase letters a-p required).' }
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) { throw '64-bit Windows with .NET Framework 4.8 required.' }

$hostName = 'com.orbit.launcher'
$root = if ($CheckOnly) { Join-Path $PSScriptRoot '.checks' } else {
    Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'OrbitLauncher'
}
$folder = Join-Path $root $ExtensionId
$program = Join-Path $folder 'OrbitLauncher.exe'
$manifest = Join-Path $folder "$hostName.json"
$key = "Software\Google\Chrome\NativeMessagingHosts\$hostName"
if (!$CheckOnly) {
    $old = [Microsoft.Win32.Registry]::GetValue("HKEY_CURRENT_USER\$key", '', $null)
    if ($old -and $old -ne $manifest) { throw "Another native host is registered for $hostName. Nothing was changed." }
}
foreach ($path in @($root, $folder, $program, $manifest)) {
    if ([IO.File]::Exists($path) -or [IO.Directory]::Exists($path)) {
        if (([IO.File]::GetAttributes($path) -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
            throw 'Installation paths must not be links or junctions.'
        }
    }
}
[void][IO.Directory]::CreateDirectory($folder)
$sources = @((Join-Path $PSScriptRoot 'Launcher.cs'), (Join-Path $PSScriptRoot 'LocalApp.cs'))
$options = @('/nologo','/noconfig','/platform:x64','/target:exe','/optimize+','/warnaserror+','/codepage:65001',
    '/r:System.dll','/r:System.Core.dll','/r:System.Windows.Forms.dll','/r:System.Security.dll','/r:System.Web.Extensions.dll')
& $compiler @options "/out:$program" @sources
if ($LASTEXITCODE -ne 0) { throw 'Native messaging build failed.' }

$json = [ordered]@{
    name = $hostName
    description = 'Orbit local application launcher'
    path = $program
    type = 'stdio'
    allowed_origins = @("chrome-extension://$ExtensionId/")
} | ConvertTo-Json
[IO.File]::WriteAllText($manifest, $json, [Text.UTF8Encoding]::new($false))

if ($CheckOnly) {
    & $compiler @options '/main:LauncherTests' "/out:$folder\Tests.exe" @sources (Join-Path $PSScriptRoot 'Tests.cs')
    if ($LASTEXITCODE -ne 0) { throw 'Test build failed.' }
    return
}

$registration = [Microsoft.Win32.Registry]::CurrentUser.CreateSubKey($key)
try {
    $registration.SetValue('', $manifest, [Microsoft.Win32.RegistryValueKind]::String)
    if ($registration.GetValue('') -cne $manifest) { throw 'Native host registration failed.' }
} finally {
    $registration.Dispose()
}
Write-Output "Registered $hostName (HKCU) at $manifest"
