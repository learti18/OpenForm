$ErrorActionPreference = 'Stop'
$portable = Join-Path $PSScriptRoot '..\releases\portable'
New-Item -ItemType Directory -Force -Path $portable | Out-Null
Copy-Item -LiteralPath 'desktop\target\release\openform.exe' -Destination (Join-Path $portable 'OpenForm.exe')
Copy-Item -LiteralPath 'LICENSE','THIRD_PARTY_NOTICES.txt','docs\guide.md','docs\room.png','examples\Alder.openform' -Destination $portable
$metadata = cargo metadata --format-version 1 --locked --manifest-path desktop/Cargo.toml --filter-platform x86_64-pc-windows-msvc | ConvertFrom-Json
if ($LASTEXITCODE -ne 0) { throw 'Failed to obtain desktop dependency licenses' }
$notices = New-Object System.Text.StringBuilder
foreach ($package in $metadata.packages | Sort-Object name,version) {
    if ($package.name -eq 'openform') { continue }
    $null = $notices.AppendLine("$($package.name) $($package.version)    $($package.license)")
    $null = $notices.AppendLine("https://crates.io/crates/$($package.name)/$($package.version)")
    $licenses = Get-ChildItem -LiteralPath (Split-Path -Parent $package.manifest_path) -File |
        Where-Object { $_.Name -match '^(LICENSE|LICENCE|COPYING|NOTICE)([-.].+)?$' }
    foreach ($license in $licenses) {
        $null = $notices.AppendLine((Get-Content -Raw -LiteralPath $license.FullName -Encoding utf8))
    }
    $null = $notices.AppendLine()
}
$notices.ToString() | Set-Content -LiteralPath (Join-Path $portable 'DESKTOP_NOTICES.txt') -Encoding utf8
Compress-Archive -Path "$portable\*" -DestinationPath 'releases\OpenForm-0.2.0-Windows-x64.zip' -Force
$compiler = Join-Path ${env:ProgramFiles(x86)} 'Inno Setup 6\ISCC.exe'
if (Test-Path -LiteralPath $compiler) {
    & $compiler 'desktop\installer.iss'
    if ($LASTEXITCODE -ne 0) { throw 'Installer build failed' }
} else {
    Write-Warning 'Install Inno Setup 6 to generate the optional per-user installer.'
}
