<#
.SYNOPSIS
    Applies the GTX 1060 3GB + Pascal meshemu patch to wagnur/Project-Kovak
    and pulls the prebuilt meshemu proxy binaries from CheatoOfficial/pascalvodka.
#>
[CmdletBinding()]
param(
    [string]$KovakDir = (Join-Path $PWD 'Project-Kovak'),
    [string]$PascalVodkaDir = (Join-Path $PWD 'pascalvodka'),
    [switch]$SkipBuild
)

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$patchFile = Join-Path $here 'kovak-gtx1060-3gb-pascal.patch'

if (-not (Test-Path -LiteralPath $patchFile)) {
    throw "Missing patch file: $patchFile"
}

if (-not (Test-Path -LiteralPath $KovakDir)) {
    Write-Host "Cloning wagnur/Project-Kovak..." -ForegroundColor Cyan
    git clone https://github.com/wagnur/Project-Kovak.git $KovakDir
}

if (-not (Test-Path -LiteralPath $PascalVodkaDir)) {
    Write-Host "Cloning CheatoOfficial/pascalvodka for meshemu binaries..." -ForegroundColor Cyan
    git clone --depth 1 https://github.com/CheatoOfficial/pascalvodka.git $PascalVodkaDir
}

Write-Host "Applying GTX 1060 3GB + Pascal mesh-shader patch..." -ForegroundColor Cyan
git -C $KovakDir apply --check $patchFile
git -C $KovakDir apply $patchFile

$vendorMeshemu = Join-Path $KovakDir 'vendor\meshemu'
$vendorTools = Join-Path $vendorMeshemu 'meshemu\tools'
New-Item -ItemType Directory -Force -Path $vendorTools | Out-Null

Copy-Item -Force (Join-Path $PascalVodkaDir 'third-party\meshemu\d3d12.dll') (Join-Path $vendorMeshemu 'd3d12.dll')
foreach ($tool in @('meshemu-conv.exe', 'dxcompiler.dll', 'meshemu-conv-licenses.txt')) {
    $src = Join-Path $PascalVodkaDir "third-party\meshemu\meshemu\tools\$tool"
    if (Test-Path -LiteralPath $src) {
        Copy-Item -Force $src (Join-Path $vendorTools $tool)
    }
}

Write-Host "Staged meshemu proxy + converter binaries into vendor\meshemu\." -ForegroundColor Green

if (-not $SkipBuild) {
    Write-Host "Building release package via scripts\build-release.ps1..." -ForegroundColor Cyan
    & (Join-Path $KovakDir 'scripts\build-release.ps1')
    & (Join-Path $KovakDir 'dist\kovak-win64\scripts\check-install.ps1')
}
