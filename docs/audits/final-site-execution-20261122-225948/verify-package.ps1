$ErrorActionPreference='Stop'
$taskRoot='E:\个站'
$taskAudit=Join-Path $taskRoot 'docs\audits\final-site-execution-20261122-225948'
$taskPackage=Join-Path $taskRoot '.maintenance\exports\LuXun-完整私密维护包-2026-11-22_23-07-38.zip'
$taskExpected=(Get-Content -LiteralPath ($taskPackage+'.sha256') -Raw).Split(' ')[0].Trim()
$taskActual=(Get-FileHash -LiteralPath $taskPackage -Algorithm SHA256).Hash.ToLowerInvariant()
if($taskActual -ne $taskExpected){throw 'ZIP hash mismatch'}
Add-Type -AssemblyName System.IO.Compression.FileSystem
$taskZip=[System.IO.Compression.ZipFile]::OpenRead($taskPackage)
try {
 $taskManifestEntry=$taskZip.GetEntry('PACKAGE-CONTENTS.json')
 if(-not $taskManifestEntry){throw 'Missing package contents manifest'}
 $taskReader=[System.IO.StreamReader]::new($taskManifestEntry.Open())
 try{$taskManifest=$taskReader.ReadToEnd()|ConvertFrom-Json}finally{$taskReader.Dispose()}
 $taskErrors=[System.Collections.Generic.List[string]]::new()
 $taskEntryMap=@{}
 foreach($taskZipEntry in $taskZip.Entries){$taskEntryMap[$taskZipEntry.FullName.Replace('\','/')]=$taskZipEntry}
 $taskChecked=0
 foreach($taskItem in $taskManifest.files){
  $taskEntry=$taskEntryMap[$taskItem.path]
  if(-not $taskEntry){$taskErrors.Add('missing: '+$taskItem.path);continue}
  $taskStream=$taskEntry.Open();$taskHasher=[System.Security.Cryptography.SHA256]::Create()
  try{$taskHash=[Convert]::ToHexString($taskHasher.ComputeHash($taskStream)).ToLowerInvariant()}finally{$taskStream.Dispose();$taskHasher.Dispose()}
  if($taskHash -ne $taskItem.sha256 -or $taskEntry.Length -ne $taskItem.bytes){$taskErrors.Add('hash/size: '+$taskItem.path)}
  $taskChecked++
 }
 $taskDbDir=Join-Path $taskRoot 'docs\revisions\final-site-execution-20261122-225948\package-databases'
 New-Item -ItemType Directory -Path $taskDbDir -Force|Out-Null
 foreach($taskName in @('site.sqlite','vip-manager.sqlite')){
  $taskDbEntry=$taskEntryMap['worlds-site/data/'+$taskName]
  if(-not $taskDbEntry){throw ('Missing DB '+$taskName)}
  $taskDestination=Join-Path $taskDbDir $taskName
  if(Test-Path -LiteralPath $taskDestination){throw 'Refuse to overwrite extracted database'}
  [System.IO.Compression.ZipFileExtensions]::ExtractToFile($taskDbEntry,$taskDestination,$false)
 }
 $taskManifest|ConvertTo-Json -Depth 12|Set-Content -LiteralPath (Join-Path $taskAudit 'package-contents.json')
 $taskResult=[pscustomobject]@{package=$taskPackage;sha256=$taskActual;zipHashMatches=$true;filesChecked=$taskChecked;manifestCount=$taskManifest.files.Count;errors=@($taskErrors.ToArray());databaseCopies=$taskDbDir;verifiedAt=(Get-Date).ToString('o')}
 $taskResult|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $taskAudit 'package-verification.json')
 $taskResult|ConvertTo-Json -Depth 5 -Compress
 if($taskErrors.Count){throw 'Package entry verification failed'}
}finally{$taskZip.Dispose()}
