const $=id=>document.getElementById(id),token=document.querySelector('meta[name="local-token"]').content;
let current=null,dirty=false,taskRunning=false,pendingAction=null,loading=false;
const message=(text,error=false)=>{$('message').textContent=text;$('message').className=error?'error':'';};
async function api(path,data){const response=await fetch(path,{method:data?'POST':'GET',headers:{'x-maintenance-token':token,...(data?{'content-type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});const result=await response.json();if(!response.ok)throw Error(result.error||'请求失败');return result;}
function safeToLeave(){return !dirty||confirm('当前输入尚未保存。确定放弃本页输入吗？');}
async function refresh(selected){const posts=await api('/api/posts');$('post-select').replaceChildren(new Option('请选择一篇手稿',''),...posts.map(post=>new Option(`${post.status==='published'?'公开':'草稿'} · ${post.title}`,post.path)));if(selected)$('post-select').value=selected;}
function showDiagnostics(ir){$('diagnostics').textContent=ir.diagnostics.length?ir.diagnostics.map(d=>`${d.severity==='error'?'错误':'提醒'} · 第 ${d.position?.start?.line||'?'} 行 · ${d.code}\n${d.message}`).join('\n\n'):'检查通过，没有编译诊断。';$('ir-output').textContent=JSON.stringify(ir,null,2);}
async function validate(){if(!current)throw Error('请先选择文章');const result=await api('/api/validate',{path:current.path,source:$('source').value});showDiagnostics(result.ir);$('article-preview').srcdoc=result.html;message(result.ir.valid?'当前输入检查通过；预览已更新。':'手稿有错误，请根据下方诊断修改。',!result.ir.valid);return result;}
async function load(path){if(!path)return;if(loading)return;loading=true;try{current=await api('/api/post?path='+encodeURIComponent(path));$('source').value=current.source;$('editor-title').textContent=current.ir.frontmatter.title||'未命名手稿';$('post-info').textContent=path;$('post-select').value=path;dirty=false;await validate();}finally{loading=false;}}
async function attempt(action){try{await action();}catch(e){message(e.message,true);}}
$('post-select').addEventListener('change',()=>attempt(async()=>{const selected=$('post-select').value;if(!safeToLeave()){$('post-select').value=current?.path||'';return;}await load(selected);}));
$('source').addEventListener('input',()=>{dirty=true;});
$('validate').addEventListener('click',()=>attempt(validate));
$('save').addEventListener('click',()=>attempt(async()=>{if(!current)throw Error('请选择文章');current=await api('/api/save',{path:current.path,source:$('source').value,revision:current.revision});dirty=false;showDiagnostics(current.ir);await refresh(current.path);message('手稿已保存，旧版已留存在 .maintenance/history。请编译网站以更新公开预览。');}));
$('refresh').addEventListener('click',()=>attempt(async()=>{if(!safeToLeave())return;await refresh(current?.path);if(current)await load(current.path);}));
$('new-form').addEventListener('submit',event=>{event.preventDefault();attempt(async()=>{if(!safeToLeave())return;const post=await api('/api/new',Object.fromEntries(new FormData(event.currentTarget)));await refresh(post.path);await load(post.path);message('草稿已创建。先写正文；准备公开时修改 status，再编译。');});});
for(const button of document.querySelectorAll('[data-job]'))button.addEventListener('click',()=>attempt(async()=>{
 if(dirty)throw Error('先保存手稿，再运行维护任务，确保构建使用的是你看到的版本。');
 pendingAction=button.dataset.job;await api('/api/job',{action:pendingAction});taskRunning=true;message('任务已开始，请查看下方日志。');await poll();
}));
async function poll(){
 const state=await api('/api/status');const job=state.job;
 taskRunning=job?.state==='running';
 for(const button of document.querySelectorAll('[data-job],#save,#new-form button'))button.disabled=taskRunning;
 if(job){$('job-status').textContent=job.action+' · '+({running:'运行中',success:'完成',failed:'失败'}[job.state]);$('log').textContent=job.log||'正在执行…';}
 if(pendingAction&&job?.state!=='running'){
  const action=pendingAction;pendingAction=null;
  if(job.state==='success'){
   message('任务完成：'+job.action+(action==='package'||action==='public-package'?'。ZIP 路径见下方日志。':''));
   if(action==='preview'||action==='backend'){
    // No popup dependency after an asynchronous task: use a visible link.
    const link=document.createElement('a');link.href=action==='preview'?state.previewUrl:'http://127.0.0.1:4313/autumn/admin?tab=knowledge';link.target='_blank';link.rel='noreferrer';link.textContent=' 点击打开页面 ↗';$('message').append(link);
   }
  }else message('任务失败，请查看下方日志；原稿和上一次成功构建保留。',true);
 }
}
window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
$('shutdown').addEventListener('click',()=>attempt(async()=>{if(!safeToLeave())return;if(taskRunning)throw Error('任务正在运行，请完成后停止维护台');await api('/api/shutdown',{});message('维护台已停止，可以关闭本页。');}));
await attempt(async()=>{await refresh();const first=[...$('post-select').options].find(x=>x.value==='content/posts/one-manuscript.md')||$('post-select').options[1];if(first)await load(first.value);else message('点击左侧新建帖子开始写作。');});
setInterval(()=>poll().catch(()=>{}),1200);
