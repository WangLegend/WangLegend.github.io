param([ValidateSet('start','install','build','test','package','public-package')][string]$Action='start')
$ErrorActionPreference = 'Stop'
$taskRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $taskRoot
$taskCandidates = @(
 (Join-Path $taskRoot 'runtime\node.exe'),
 (Join-Path $taskRoot '.maintenance\runtime\node.exe')
)
$taskCommand = Get-Command node.exe -ErrorAction SilentlyContinue
if ($taskCommand) { $taskCandidates += $taskCommand.Source }
$taskCandidates += (Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe')
$taskNode = $taskCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $taskNode) { Write-Host 'Node.js 24+ is missing. Use the complete maintenance ZIP with runtime/node.exe.'; exit 1 }
$taskMajor = & $taskNode -p 'parseInt(process.versions.node)'
if ([int]$taskMajor -lt 24) { Write-Host 'Node.js 24+ is required.'; exit 1 }
& $taskNode (Join-Path $PSScriptRoot 'cli.mjs') $Action
exit $LASTEXITCODE
