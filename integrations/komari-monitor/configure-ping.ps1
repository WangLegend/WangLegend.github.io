$ErrorActionPreference='Stop'
$taskBase='https://83047295.xyz:2053'
$taskCredentials=Get-Content 'E:\VPS\服务探针\管理账号-请勿公开.json' -Raw | ConvertFrom-Json
$taskLogin=@{username=$taskCredentials.username;password=$taskCredentials.password}|ConvertTo-Json
Invoke-RestMethod "$taskBase/api/login" -Method Post -ContentType 'application/json' -Body $taskLogin -SessionVariable taskSession -TimeoutSec 25 | Out-Null
function Invoke-MonitorRpc($taskMethod,$taskParams=@{}) {
    $taskBody=@{jsonrpc='2.0';id=1;method=$taskMethod;params=$taskParams}|ConvertTo-Json -Depth 12
    $taskResponse=Invoke-RestMethod "$taskBase/api/rpc2" -Method Post -ContentType 'application/json' -Body $taskBody -WebSession $taskSession -TimeoutSec 25
    if($taskResponse.error){throw ($taskResponse.error|ConvertTo-Json -Compress)}
    $taskResponse.result
}
$taskExisting=@(Invoke-MonitorRpc 'admin:getAllPingTasks')
$taskPublic=(Invoke-RestMethod "$taskBase/api/public" -TimeoutSec 25).data
$taskAuditDir=Join-Path $PSScriptRoot '..\..\.maintenance\komari-deploy'
@{tasks=$taskExisting;theme_settings=$taskPublic.theme_settings}|ConvertTo-Json -Depth 15|Set-Content (Join-Path $taskAuditDir ('ping-before-'+(Get-Date -Format yyyyMMdd-HHmmss)+'.json')) -Encoding utf8
$taskTarget='1.1.1.1:443'
$taskPing=$taskExisting|Where-Object {$_.target -eq $taskTarget -and $_.type -eq 'tcp'}|Select-Object -First 1
if(-not $taskPing){
    $taskCreated=Invoke-MonitorRpc 'admin:addPingTask' @{name='Cloudflare · TCP 443';target=$taskTarget;type='tcp';interval=20;clients=@($taskCredentials.client_uuid);default_on=$false}
    $taskPing=[pscustomobject]@{id=$taskCreated.task_id;target=$taskTarget}
}
$taskTheme=@{}
if($taskPublic.theme_settings){foreach($taskProperty in $taskPublic.theme_settings.PSObject.Properties){$taskTheme[$taskProperty.Name]=$taskProperty.Value}}
$taskBindings=@{}
if($taskTheme.homepagePingBindings){foreach($taskProperty in $taskTheme.homepagePingBindings.PSObject.Properties){$taskBindings[$taskProperty.Name]=@($taskProperty.Value|Where-Object {$_ -ne $taskCredentials.client_uuid})}}
$taskBindings[[string]$taskPing.id]=@($taskCredentials.client_uuid)
$taskTheme.homepagePingBindings=$taskBindings
$taskTheme.Remove('homepageMultiPingEnabled')
$taskTheme.enableHomepageMultiPing=$false
$taskTheme.fakePingForUnbound=$false
Invoke-RestMethod "$taskBase/api/admin/theme/settings?theme=SAO" -Method Post -ContentType 'application/json' -Body ($taskTheme|ConvertTo-Json -Depth 12) -WebSession $taskSession -TimeoutSec 25 | Out-Null
[pscustomobject]@{TaskId=$taskPing.id;Target=$taskTarget;Type='tcp';IntervalSeconds=20;HomepageBound=$true;SimulatedData=$false}
