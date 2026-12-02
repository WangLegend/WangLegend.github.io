$ErrorActionPreference = 'Stop'
$taskLock = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'release-lock.json') -Raw | ConvertFrom-Json
$taskAssetDir = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\.maintenance\komari-deploy\assets'))
New-Item -ItemType Directory -Path $taskAssetDir -Force | Out-Null
foreach ($taskComponent in @('server', 'agent', 'theme')) {
    $taskRelease = $taskLock.$taskComponent
    $taskName = [IO.Path]::GetFileName(([uri]$taskRelease.url).AbsolutePath)
    $taskDestination = Join-Path $taskAssetDir $taskName
    if (-not (Test-Path -LiteralPath $taskDestination)) {
        Invoke-WebRequest -Uri $taskRelease.url -OutFile $taskDestination -TimeoutSec 180
    }
    $taskHash = (Get-FileHash -LiteralPath $taskDestination -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($taskHash -ne $taskRelease.sha256) {
        throw "Checksum mismatch: $taskName. Do not install this file."
    }
    [pscustomobject]@{ Component = $taskComponent; Version = $taskRelease.version; SHA256Verified = $true; Path = $taskDestination }
}
