$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$vswhere = Join-Path ${env:ProgramFiles(x86)} "Microsoft Visual Studio\Installer\vswhere.exe"
if (Test-Path $vswhere) {
    $vsPath = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
} else {
    $vsPath = $null
}
if (-not $vsPath) {
    $candidates = @(
        "C:\Program Files\Microsoft Visual Studio\2022\Community",
        "C:\Program Files\Microsoft Visual Studio\2022\BuildTools",
        "C:\Program Files\Microsoft Visual Studio\2022\Professional",
        "C:\Program Files\Microsoft Visual Studio\18\Community",
        "C:\Program Files\Microsoft Visual Studio\18\BuildTools"
    )
    $vsPath = $candidates | Where-Object { Test-Path (Join-Path $_ "VC\Auxiliary\Build\vcvars64.bat") } | Select-Object -First 1
}
if (-not $vsPath) { throw "Visual Studio C++ build tools were not found." }

$vcvars = Join-Path $vsPath "VC\Auxiliary\Build\vcvars64.bat"
if (-not (Test-Path $vcvars)) { throw "vcvars64.bat was not found under $vsPath" }

$cl = @"
call "$vcvars" >nul
cl /nologo /O2 /MT /EHsc- /GL /DWin32 /DNDEBUG /D_WINDOWS /D_USRDLL /D_CRT_SECURE_NO_WARNINGS /LD CamDeskVirtualCamera.cpp streams.cpp /Fe:CamDeskVirtualCamera.dll /link /DEF:CamDeskVirtualCamera.def /SUBSYSTEM:WINDOWS /MACHINE:X64 strmiids.lib ole32.lib oleaut32.lib uuid.lib user32.lib gdi32.lib advapi32.lib quartz.lib winmm.lib
"@

cmd /c $cl
if ($LASTEXITCODE -ne 0) { throw "Compilation failed with exit code $LASTEXITCODE" }

$resourceDir = Join-Path (Split-Path $PSScriptRoot -Parent) "src-tauri\resources"
New-Item -ItemType Directory -Force -Path $resourceDir | Out-Null
Copy-Item (Join-Path $PSScriptRoot "CamDeskVirtualCamera.dll") (Join-Path $resourceDir "CamDeskVirtualCamera.dll") -Force
Write-Host "Built and copied CamDeskVirtualCamera.dll to src-tauri\resources"
