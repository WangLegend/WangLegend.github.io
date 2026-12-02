import {staticMode,staticMessage} from './static.mjs';
import {storage as localStorage} from './storage.mjs';
import React,{useEffect,useRef,useState} from 'react';
import {useSite,useData,api,Link,PageHead,Notice as BaseNotice,Icon,Empty,names} from './ui.jsx';
import {newDraftId,readDrafts,writeDraft,removeDraft,migrateContentDraft} from './adminDrafts.mjs';
import {KnowledgeAdmin} from './Knowledge.jsx';
const today=()=>new Date().toLocaleDateString('sv-SE');
export default function Admin(){const t=useAdminText();const {confirmLeave}=useSite();const session=useData('/api/session',null),[password,setPassword]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[tab,setTab]=useState(()=>new URLSearchParams(location.search).get('tab')==='knowledge'?'knowledge':'content');
async function login(e){e.preventDefault();setBusy(true);setMessage('');try{await api(session.data?.setupRequired?'/api/setup':'/api/login',{method:'POST',body:{password}});setPassword('');await session.refresh();}catch(e){setMessage(e.message);}finally{setBusy(false);}}
if(staticMode())return <div className="content-width auth-wrap"><PageHead title={t('公开只读站点')}/><BaseNotice>{staticMessage}</BaseNotice></div>;
if(session.loading)return <div className="content-width"><PageHead title={t('正在打开管理空间')}/></div>;
if(!session.data?.admin)return <div className="auth-wrap"><span className="auth-emblem">陆</span><PageHead label={t('仅管理员')} title={session.data?.setupRequired?t('第一次，设置一个密码。'):t('欢迎回来。')}>{session.data?.setupRequired?t('本地首次设置，只在此设备完成。密码不会写入源码。'):t('四个世界，一个管理空间。')}</PageHead><form className="auth-form" onSubmit={login}><label>{session.data?.setupRequired?t('设置管理密码'):t('管理密码')}<input required type="password" minLength={session.data?.setupRequired?12:1} maxLength={200} value={password} onChange={e=>setPassword(e.target.value)} autoComplete={session.data?.setupRequired?'new-password':'current-password'} placeholder={session.data?.setupRequired?t('至少 12 个字符'):t('输入密码')}/></label><Notice error>{message||session.error}</Notice><button className="button primary" disabled={busy}>{busy?t('请稍候…'):session.data?.setupRequired?t('建立管理空间'):t('登录')}</button></form><p className="muted">{t('探针数据、私人备注和管理操作只在登录后开放。')}</p></div>;
return <div className="admin-shell content-width"><div className="admin-heading"><PageHead label={t('管理空间')} title={t('照料这四个世界。')}/><button className="button" onClick={async()=>{if(!await confirmLeave())return;try{await api('/api/logout',{method:'POST'});session.refresh();}catch(e){setMessage(e.message);}}}><Icon name="logout" size={16}/>{t('退出')}</button></div><Notice error>{message}</Notice><nav className="admin-tabs" aria-label={t('后台模块')}>{[['content',t('文字')],['knowledge',langKnowledge()],['comments',t('留言')],['friends',t('友链')],['members',t('会员')],['monitor',t('探针')],['media',t('素材')],['backup',t('备份')]].map(([key,name])=><button key={key} className={tab===key?'active':''} onClick={async()=>{if(key!==tab&&await confirmLeave())setTab(key);}}>{name}</button>)}</nav>{tab==='content'?<ContentAdmin/>:tab==='knowledge'?<KnowledgeAdmin useDraftEditor={useDraftEditor} DraftShelf={DraftShelf}/>:tab==='comments'?<CommentAdmin/>:tab==='friends'?<FriendAdmin/>:tab==='members'?<MembershipAdmin/>:tab==='monitor'?<MonitorAdmin/>:tab==='media'?<MediaAdmin/>:<BackupAdmin/>}</div>;
}
function langKnowledge(){return '知识库 / Knowledge';}
function useDraftEditor(scope){
 const {setDirty,confirmLeave}=useSite(),[draft,setDraft]=useState(null),[shelf,setShelf]=useState(()=>readDrafts(scope)),current=useRef(null),mounted=useRef(true);
 const refreshShelf=()=>setShelf(readDrafts(scope));
 function register(value){if(!mounted.current)return;current.current=value;setDraft(value);setDirty(!!value?._unsaved,()=>{if(current.current?._draftId===value?._draftId){removeDraft(value?._draftId);current.current=null;if(mounted.current){setDraft(null);refreshShelf();}}});}
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;setDirty(false);};},[]);
 function persist(value){const next={...value,_draftId:value._draftId||newDraftId(),_unsaved:true};writeDraft(scope,next._draftId,next);register(next);refreshShelf();}
 async function open(value,{unsaved=false}={}){if(!await confirmLeave())return;const next={...value,_draftId:value._draftId||newDraftId()};if(unsaved)persist(next);else register(next);}
 async function restore(record){if(current.current?._draftId===record.id)return;if(!await confirmLeave())return;const fresh=readDrafts(scope).find(r=>r.id===record.id);if(fresh)register({...fresh.value,_draftId:fresh.id,_unsaved:true});refreshShelf();}
 function saved(value){if(current.current===value)clear(value?._draftId);else if(current.current?._draftId!==value?._draftId){removeDraft(value?._draftId);refreshShelf();}}
 function clear(id=current.current?._draftId){removeDraft(id);if(current.current?._draftId===id)register(null);refreshShelf();}
 return {draft,shelf,open,persist,restore,clear,current,refreshShelf,register,saved,close:confirmLeave};
}
function DraftShelf({editor}){const t=useAdminText();return editor.shelf.length>0&&<aside className="panel draft-shelf"><h3>{t('本机未提交草稿')}</h3><p className="muted">{t('每份草稿单独保留在当前浏览器；恢复后可继续编辑。')}</p>{editor.shelf.map(record=><div className="form-actions" key={record.id}><span>{record.value.title||record.value.name||record.value.slug||t('未命名草稿')} <small>{new Date(record.savedAt).toLocaleString()}</small></span><button type="button" className="button small" onClick={()=>editor.restore(record)}>{t('恢复草稿')}</button><button type="button" className="text-danger" onClick={()=>{if(confirm(t('仅删除这份本机草稿？服务器文件不受影响。')))editor.clear(record.id);}}>{t('放弃草稿')}</button></div>)}</aside>;}
function ContentAdmin(){const {route,confirmLeave}=useSite(),[world,setWorld]=useState(route.world);return <section><div className="toolbar"><WorldSelect value={world} onChange={async v=>{if(v!==world&&await confirmLeave())setWorld(v);}}/></div><ContentWorld key={world} world={world}/></section>;}
function ContentWorld({world}){
 const t=useAdminText(),{confirmLeave}=useSite();
 useState(()=>{migrateContentDraft(world);return true;});
 const list=useData(`/api/content?world=${world}`),editor=useDraftEditor('content:'+world),{draft}=editor,[message,setMessage]=useState(''),[error,setError]=useState(''),[saving,setSaving]=useState(false),[opening,setOpening]=useState(false);
 const blank=()=>({world,slug:'',title:'',body:'',summary:'',tags:[],status:'draft',kind:world==='winter'?'note':'article',lang:'zh',date:today()});
 const normalize=value=>{const next={...blank(),...value,world,tags:Array.isArray(value.tags)?value.tags.filter(tag=>typeof tag==='string'):[]};for(const key of ['slug','title','body','summary','category','series','revisionStatus','updatedAt','revisionNote'])next[key]=typeof next[key]==='string'?next[key]:'';next.date=typeof next.date==='string'?next.date:today();next.status=['draft','published'].includes(next.status)?next.status:'draft';next.lang=['zh','en'].includes(next.lang)?next.lang:'zh';next.kind=typeof next.kind==='string'?next.kind:blank().kind;return next;};
 async function edit(row){if(!await confirmLeave())return;setOpening(true);setError('');try{const value=await api(`/api/admin/content/${world}/${row.slug}`);editor.register({...normalize(value),_draftId:newDraftId()});}catch(e){setError(e.message);}finally{setOpening(false);}}
 async function save(e){e.preventDefault();setSaving(true);setError('');const {_draftId,_unsaved,...value}=draft;try{await api(`/api/admin/content/${world}/${value.slug}`,{method:'PUT',body:value});editor.saved(draft);setMessage(t('已保存 Markdown 文件。'));await list.refresh();}catch(e){setError(e.message);}finally{setSaving(false);}}
 const change=(key,value)=>editor.persist({...draft,[key]:value});
 async function importMd(e){const input=e.target,f=input.files?.[0];input.value='';if(!f||!await confirmLeave())return;setError('');try{const text=await f.text();let body=text,meta={};const m=text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);if(m){try{meta=JSON.parse(m[1]);if(!meta||typeof meta!=='object'||Array.isArray(meta))throw Error();body=text.slice(m[0].length);}catch{setError(t('元数据需使用 JSON；也可以上传不含元数据的 Markdown。'));return;}}editor.persist({...normalize(meta),_draftId:newDraftId(),slug:f.name.replace(/\.md$/i,'').replace(/[^a-zA-Z0-9_-]/g,'-').replace(/^[-_]+/,'').slice(0,120),body});}catch(e){setError(e.message);}}
 return <><div className="toolbar"><button className="button" disabled={saving||opening} onClick={()=>editor.open(blank(),{unsaved:true})}><Icon name="plus" size={16}/>{t('新建')}</button><label className="button file-button">{t('导入 Markdown')}<input disabled={saving||opening} type="file" accept=".md" onChange={importMd}/></label></div><Notice error>{error||list.error}</Notice><Notice>{message}</Notice><DraftShelf editor={editor}/><div className="admin-split"><div className="admin-records">{list.loading?<p role="status">{t('正在加载…')}</p>:list.data.length?list.data.map(row=><button disabled={saving||opening} className={draft?.slug===row.slug?'selected':''} onClick={()=>edit(row)} key={row.slug}><strong>{row.title}</strong><small>{row.status==='draft'?t('草稿'):t('已发布')} / {row.lang} / {row.slug}</small></button>):<Empty title={t('还没有文字')}>{t('直接导入 Markdown，或在右侧新建。')}</Empty>}</div>{draft?<form className="editor-form" onSubmit={save}><fieldset disabled={saving||opening} style={{border:0,padding:0,margin:0,minWidth:0}}><div className="form-grid"><label>{t('标题（碎碎念可留空）')}<input required={draft.kind!=='note'} maxLength={300} value={draft.title||''} onChange={e=>change('title',e.target.value)}/></label><label>{t('文件标识')}<input required maxLength={120} pattern="[a-zA-Z0-9][a-zA-Z0-9_-]*" value={draft.slug||''} onChange={e=>change('slug',e.target.value)} placeholder="my-first-note"/></label><label>{t('状态')}<select value={draft.status} onChange={e=>change('status',e.target.value)}><option value="draft">{t('草稿')}</option><option value="published">{t('发布')}</option></select></label><label>{t('类型')}<select value={draft.kind} onChange={e=>change('kind',e.target.value)}><option value="article">{t('文章')}</option><option value="note">{t('碎碎念')}</option><option value="project">{t('项目')}</option><option value="guide">{t('站点说明')}</option></select></label><label>{t('日期')}<input type="date" value={draft.date?.slice(0,10)||''} onChange={e=>change('date',e.target.value)}/></label><label>{t('语言')}<select value={draft.lang} onChange={e=>change('lang',e.target.value)}><option value="zh">{t('中文')}</option><option value="en">English</option></select></label></div><label>{t('摘要')}<input value={draft.summary||''} onChange={e=>change('summary',e.target.value)}/></label><label>{t('标签（逗号分隔）')}<input value={(draft.tags||[]).join(', ')} onChange={e=>change('tags',e.target.value.split(',').map(x=>x.trim()).filter(Boolean))}/></label><div className="form-grid">{[['category',t('分类')],['series',t('系列')],['revisionStatus',t('整理状态')],['updatedAt',t('修订日期')],['revisionNote',t('修改说明')]].map(([key,label])=><label key={key}>{label}<input value={draft[key]||''} onChange={e=>change(key,e.target.value)}/></label>)}</div><label>{t('Markdown 正文')}<textarea className="markdown-editor" required maxLength={500000} value={draft.body||''} onChange={e=>change('body',e.target.value)} spellCheck="false"/></label><div className="form-actions"><button disabled={saving} className="button primary">{saving?t('保存中…'):t('保存 Markdown')}</button>{draft.slug&&<Link className="button" to={`/${world}/read/${draft.slug}`}>{t('预览')}</Link>}<button type="button" className="text-danger" disabled={!draft.slug} onClick={async()=>{if(!confirm(t('删除这个内容文件？请先确认已有 Git 备份。')))return;setSaving(true);try{await api(`/api/admin/content/${world}/${draft.slug}`,{method:'DELETE'});editor.clear(draft._draftId);await list.refresh();}catch(e){setError(e.message);}finally{setSaving(false);}}}>{t('删除文件')}</button></div></fieldset></form>:<Empty title={t('文字从这里开始')}>{t('内容以 Markdown 文件保存，公开页面不显示草稿。')}</Empty>}</div></>;
}

function WorldSelect({value,onChange}){const t=useAdminText();return <label className="inline-field">{t('世界')}<select value={value} onChange={e=>onChange(e.target.value)}>{Object.entries(names).map(([w,n])=><option value={w} key={w}>{n}</option>)}</select></label>;}
function CommentAdmin(){const t=useAdminText();const {route}=useSite(),[world,setWorld]=useState(route.world);return <section><WorldSelect value={world} onChange={setWorld}/><CommentWorld key={world} world={world}/></section>;}
function CommentWorld({world}){const t=useAdminText();const q=useData(`/api/admin/comments?world=${world}`),[error,setError]=useState('');return <section><Notice error>{error||q.error}</Notice><p className="muted">{t('四个世界的留言池独立。删除留言会一并删除它下面的回复。')}</p>{q.loading?<p role="status">{t('正在加载…')}</p>:q.data.length?q.data.map(c=><article className="admin-comment" key={c.id}><div><strong>{c.name}</strong><small>{c.createdAt}</small></div><p>{c.body}</p><div className="form-actions"><button className="button small" onClick={async()=>{const body=prompt(t('修改留言内容'),c.body);if(body===null)return;try{await api(`/api/admin/comments/${c.id}`,{method:'PATCH',body:{body}});q.refresh();}catch(e){setError(e.message);}}}>{t('编辑')}</button><button className="text-danger" onClick={async()=>{if(!confirm(t('删除这条留言及回复？')))return;try{await api(`/api/admin/comments/${c.id}`,{method:'DELETE'});q.refresh();}catch(e){setError(e.message);}}}>{t('删除')}</button></div></article>):<Empty title={t('这里暂时安静')}>{t('只显示当前世界的留言。')}</Empty>}</section>;}
function FriendAdmin(){const t=useAdminText();const editor=useDraftEditor('friends'),{draft}=editor;const setDraft=value=>editor.persist(value);const q=useData('/api/friends'),requests=useData('/api/admin/friend-requests'),[error,setError]=useState('');return <section><div className="toolbar"><h2>{t('未闻花名 / 友链')}</h2><button className="button" onClick={()=>editor.open({name:'',url:'',description:'',avatar:''},{unsaved:true})}>{t('添加站点')}</button></div><Notice error>{error||q.error||requests.error}</Notice><DraftShelf editor={editor}/>{draft&&<form className="panel editor-form" onSubmit={async e=>{e.preventDefault();try{await api('/api/admin/friends'+(draft.id?'/'+draft.id:''),{method:draft.id?'PATCH':'POST',body:draft});editor.saved(draft);q.refresh();}catch(e){setError(e.message);}}}><div className="form-grid">{[['name',t('名称')],['url',t('网址')],['description',t('简短说明')],['avatar',t('头像网址（可选）')]].map(([k,n])=><label key={k}>{n}<input required={k==='name'||k==='url'} type={k==='url'||k==='avatar'?'url':'text'} value={draft[k]||''} onChange={e=>setDraft({...draft,[k]:e.target.value})}/></label>)}</div><div className="form-actions"><button className="button primary">{t('保存')}</button><button type="button" className="button" onClick={async()=>{if(await editor.close())editor.register(null);}}>{t('取消')}</button></div></form>}<div className="admin-table">{q.data.map(f=><div key={f.id}><strong>{f.name}</strong><span>{f.url}</span><button className="text-button" onClick={()=>editor.open(f)}>{t('编辑')}</button><button className="text-danger" onClick={async()=>{if(!confirm(t('移除这个站点？')))return;try{await api('/api/admin/friends/'+f.id,{method:'DELETE'});q.refresh();}catch(e){setError(e.message);}}}>{t('移除')}</button></div>)}</div><h2>{t('友链申请')}</h2>{requests.data.length?requests.data.map(r=><div className="request-item" key={r.id}><strong>{r.name}</strong><a href={r.url} target="_blank" rel="noreferrer">{r.url}</a><p>{r.description}</p><small>{({approved:t('已批准'),rejected:t('已拒绝'),pending:t('待处理')})[r.status]||r.status}</small><div className="form-actions">{['approved','rejected'].map(s=><button key={s} className="button small" onClick={async()=>{try{await api('/api/admin/friend-requests/'+r.id,{method:'PATCH',body:{status:s}});requests.refresh();q.refresh();}catch(e){setError(e.message);}}}>{s==='approved'?t('批准'):t('拒绝')}</button>)}</div></div>):<p className="muted">{t('暂无申请。')}</p>}</section>;}
function MembershipAdmin(){const t=useAdminText();const editor=useDraftEditor('subscriptions'),{draft}=editor;const setDraft=value=>editor.persist(value);const q=useData('/api/admin/subscriptions'),[error,setError]=useState(''),[message,setMessage]=useState('');const blank=()=>({name:'',plan:'',amount:0,currency:'CNY',category:'其他',startDate:today(),endDate:today(),account:'',note:''});return <section><div className="toolbar"><h2>{t('订阅与账期')}</h2><button className="button" onClick={()=>editor.open(blank(),{unsaved:true})}>{t('添加订阅')}</button><Link className="button" to="/winter/memberships">{t('公开页面')}</Link></div><p className="muted">{t('公开：名称、套餐、金额、日期。私人账号和备注只在管理界面显示。续费只记录账期，不实际付款。')}</p><Notice error>{error||q.error}</Notice><Notice>{message}</Notice><DraftShelf editor={editor}/>{draft&&<form className="panel editor-form" onSubmit={async e=>{e.preventDefault();try{await api('/api/admin/subscriptions'+(draft.id?'/'+draft.id:''),{method:draft.id?'PATCH':'POST',body:draft});editor.saved(draft);q.refresh();setMessage(t('订阅已保存。'));}catch(e){setError(e.message);}}}><div className="form-grid">{[['name',t('服务名称'),'text'],['plan',t('套餐'),'text'],['amount',t('金额'),'number'],['currency',t('币种'),'text'],['category',t('分类'),'text'],['startDate',t('开始日期'),'date'],['endDate',t('到期日期'),'date'],['account',t('私人账号'),'text']].map(([k,n,t])=><label key={k}>{n}<input required={['name','amount','startDate','endDate'].includes(k)} min={t==='number'?0:undefined} step={t==='number'?'.01':undefined} type={t} value={draft[k]??''} onChange={e=>setDraft({...draft,[k]:t==='number'?Number(e.target.value):e.target.value})}/></label>)}</div><label>{t('私人备注')}<textarea value={draft.note||''} onChange={e=>setDraft({...draft,note:e.target.value})}/></label><div className="form-actions"><button className="button primary">{t('保存')}</button><button type="button" className="button" onClick={async()=>{if(await editor.close())editor.register(null);}}>{t('取消')}</button></div></form>}{q.data.length?<div className="admin-table">{q.data.map(s=><div key={s.id}><strong>{s.name}<small>{s.plan}</small></strong><span>{s.amount} {s.currency}</span><span>{s.endDate}</span><button className="text-button" onClick={()=>editor.open(s)}>{t('编辑')}</button><button className="text-button" onClick={async()=>{const endDate=prompt(t('新的到期日期（YYYY-MM-DD）'),s.endDate);if(endDate===null)return;const amount=prompt(t('这次记录的金额'),String(s.amount));if(amount===null)return;try{await api(`/api/admin/subscriptions/${s.id}/renew`,{method:'POST',body:{endDate,amount:Number(amount)}});q.refresh();setMessage(t('已记录新账期；没有发生真实付款。'));}catch(e){setError(e.message);}}}>{t('记续费')}</button><button className="text-danger" onClick={async()=>{if(!confirm(t('删除此订阅及其续费记录？')))return;try{await api('/api/admin/subscriptions/'+s.id,{method:'DELETE'});q.refresh();}catch(e){setError(e.message);}}}>{t('删除')}</button></div>)}</div>:<Empty title={t('还没有订阅')}>{t('加入真实记录后，公开页面才会展示。')}</Empty>}</section>;}
function MonitorAdmin(){const t=useAdminText();const editor=useDraftEditor('monitoring');const q=useData('/api/admin/monitoring',{configured:false,hosts:[]}),[error,setError]=useState(''),[message,setMessage]=useState('');const text=editor.draft?.text??JSON.stringify(q.data,null,2);const setText=value=>editor.persist({...editor.draft,text:value});return <section><h2>{t('私人监控配置')}</h2><DraftShelf editor={editor}/><Notice error>{error||q.error}</Notice><Notice>{message}</Notice><p className="muted">{t('尚未连接采集端。不伪造实时指标；可先登记主机资料，后续接入真正的采集服务。通知渠道尚未配置。')}</p><form className="editor-form" onSubmit={async e=>{e.preventDefault();try{const savedDraft=editor.current.current,data=JSON.parse(text);await api('/api/admin/monitoring',{method:'PUT',body:data});editor.saved(savedDraft);setMessage(t('配置已保存。手动资料不会作为实时采集展示。'));q.refresh();}catch(e){setError(e.message);}}}><label>{t('主机配置 JSON')}<textarea disabled={q.loading||!!q.error} className="markdown-editor" value={text} onChange={e=>setText(e.target.value)} spellCheck="false"/></label><button disabled={q.loading||!!q.error} className="button primary">{t('保存配置')}</button></form><details><summary>{t('配置格式')}</summary><pre>{JSON.stringify({configured:false,note:t('等待接入采集端'),hosts:[{id:'my-vps',name:t('我的服务器'),cpu:null,memory:null,disk:null,network:null,uptime:null,latency:null,expiresAt:'',cost:null}]},null,2)}</pre></details></section>;}
function MediaAdmin(){const t=useAdminText();const {media}=useSite();return <section><h2>{t('四个世界的素材')}</h2><p className="muted">{t('补充文件到桌面素材目录后，在项目中运行素材导入脚本。下列内容为已接入清单。')}</p>{Object.entries(media).map(([w,m])=><section className="media-admin-world" key={w}><h3>{names[w]}</h3><div className="media-grid">{m.images.map(i=><figure key={i.src}><img src={i.src} alt={i.original} loading="lazy"/><figcaption>{i.original}</figcaption></figure>)}</div><p>{m.music?.map(t=>t.title).join(' / ')||t('尚未提供音频，不使用其他世界音乐替代。')}</p></section>)}</section>;}
function BackupAdmin(){const t=useAdminText();const [message,setMessage]=useState(''),[error,setError]=useState(''),[file,setFile]=useState(null);async function download(){try{const data=await api('/api/admin/export');const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='luxun-backup-'+today()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setMessage(t('已生成备份下载，包含业务数据和 Markdown；请安全保存。'));}catch(e){setError(e.message);}}return <section><h2>{t('把内容留在自己手里。')}</h2><p>{t('Git 保存代码和 Markdown。动态留言、会员、友链等从这里导出，不含管理员密码与登录会话。图片和音频另在素材目录保留。')}</p><Notice error>{error}</Notice><Notice>{message}</Notice><button className="button primary" onClick={download}>{t('导出业务备份')}</button><form className="panel editor-form" onSubmit={async e=>{e.preventDefault();if(!file)return;if(!confirm(t('这会覆盖当前业务数据和内容文件。确认已导出备份，并继续恢复？')))return;try{const backup=JSON.parse(await file.text());await api('/api/admin/import',{method:'POST',body:{confirm:true,backup}});setMessage(t('备份已恢复。'));}catch(e){setError(e.message);}}}><h3>{t('从备份恢复')}</h3><input type="file" required accept=".json" onChange={e=>setFile(e.target.files[0])}/><button className="button">{t('校验并恢复')}</button></form><h3>{t('本机偏好')}</h3><p className="muted">{t('清除本机数据会丢失阅读位置、草稿和匿名留言的作者凭证；不会删除服务器留言。')}</p><button className="button" onClick={()=>{if(!confirm(t('清除本机偏好和匿名作者凭证？此后可能无法编辑自己的匿名留言。')))return;for(const k of localStorage.keys())if(k.startsWith('lx-'))localStorage.removeItem(k);setMessage(t('本机偏好已清除，刷新后生效。'));}}>{t('清除本机偏好')}</button></section>;}

const adminLabels={
 "第一次，设置一个密码。": "First, set a password.",
 "欢迎回来。": "Welcome back.",
 "本地首次设置，只在此设备完成。密码不会写入源码。": "Complete initial setup on this device. Your password is never written into source code.",
 "四个世界，一个管理空间。": "Four worlds, one place to care for them.",
 "设置管理密码": "Set administrator password",
 "管理密码": "Administrator password",
 "至少 12 个字符": "At least 12 characters",
 "输入密码": "Enter your password",
 "请稍候…": "Please wait…",
 "建立管理空间": "Set up admin access",
 "登录": "Sign in",
 "文字": "Writing",
 "留言": "Comments",
 "友链": "Friends",
 "会员": "Memberships",
 "探针": "Monitor",
 "素材": "Media",
 "备份": "Backups",
 "本机未提交草稿": "Unsaved drafts on this device",
 "每份草稿单独保留在当前浏览器；恢复后可继续编辑。": "Each draft is saved separately in this browser. Restore one to continue editing.",
 "未命名草稿": "Untitled draft",
 "恢复草稿": "Restore draft",
 "仅删除这份本机草稿？服务器文件不受影响。": "Delete only this local draft? Server files will remain available.",
 "放弃草稿": "Discard draft",
 "已保存 Markdown 文件。": "Markdown file saved.",
 "元数据需使用 JSON；也可以上传不含元数据的 Markdown。": "Front matter must use JSON. You can also import Markdown without front matter.",
 "新建": "New",
 "导入 Markdown": "Import Markdown",
 "正在加载…": "Loading…",
 "草稿": "Draft",
 "已发布": "Published",
 "还没有文字": "No writing yet",
 "直接导入 Markdown，或在右侧新建。": "Import Markdown or start a new document in the editor.",
 "标题（碎碎念可留空）": "Title (optional for notes)",
 "文件标识": "File slug",
 "状态": "Status",
 "发布": "Publish",
 "类型": "Type",
 "文章": "Article",
 "碎碎念": "Note",
 "项目": "Project",
 "站点说明": "Site guide",
 "日期": "Date",
 "语言": "Language",
 "中文": "Chinese",
 "摘要": "Summary",
 "标签（逗号分隔）": "Tags (comma separated)",
 "分类": "Category",
 "系列": "Series",
 "整理状态": "Revision status",
 "修订日期": "Revision date",
 "修改说明": "Revision note",
 "Markdown 正文": "Markdown body",
 "保存中…": "Saving…",
 "保存 Markdown": "Save Markdown",
 "预览": "Preview",
 "删除这个内容文件？请先确认已有 Git 备份。": "Delete this content file? Make sure you have a Git backup first.",
 "删除文件": "Delete file",
 "文字从这里开始": "Your next page starts here",
 "内容以 Markdown 文件保存，公开页面不显示草稿。": "Content is saved as Markdown files. Drafts stay hidden from public pages.",
 "名称": "Name",
 "网址": "Website URL",
 "简短说明": "Short description",
 "头像网址（可选）": "Avatar URL (optional)",
 "批准": "Approve",
 "拒绝": "Reject",
 "其他": "Other",
 "订阅已保存。": "Subscription saved.",
 "服务名称": "Service name",
 "套餐": "Plan",
 "金额": "Amount",
 "币种": "Currency",
 "开始日期": "Start date",
 "到期日期": "Expiry date",
 "私人账号": "Private account",
 "这次记录的金额": "Amount to record",
 "已记录新账期；没有发生真实付款。": "New billing period recorded. No payment was made.",
 "删除此订阅及其续费记录？": "Delete this subscription and its renewal history?",
 "配置已保存。手动资料不会作为实时采集展示。": "Configuration saved. Manual entries are not shown as live measurements.",
 "等待接入采集端": "Awaiting a collector connection",
 "我的服务器": "My server",
 "尚未提供音频，不使用其他世界音乐替代。": "No audio has been supplied for this world yet.",
 "已生成备份下载，包含业务数据和 Markdown；请安全保存。": "Backup download prepared, including site data and Markdown. Keep it somewhere safe.",
 "这会覆盖当前业务数据和内容文件。确认已导出备份，并继续恢复？": "This will replace current site data and content files. Have you exported a backup, and do you want to restore?",
 "备份已恢复。": "Backup restored.",
 "清除本机偏好和匿名作者凭证？此后可能无法编辑自己的匿名留言。": "Clear local preferences and anonymous author credentials? You may lose access to edit your anonymous comments.",
 "本机偏好已清除，刷新后生效。": "Local preferences cleared. Refresh to apply.",
 "探针数据、私人备注和管理操作只在登录后开放。": "Monitoring data, private notes, and admin actions are available after sign-in.",
 "退出": "Sign out",
 "世界": "World",
 "四个世界的留言池独立。删除留言会一并删除它下面的回复。": "Each world has its own comments. Deleting a comment also removes its replies.",
 "修改留言内容": "Edit comment",
 "删除这条留言及回复？": "Delete this comment and its replies?",
 "编辑": "Edit",
 "删除": "Delete",
 "只显示当前世界的留言。": "Only comments from the selected world are shown.",
 "未闻花名 / 友链": "未闻花名 / Friends",
 "添加站点": "Add a site",
 "保存": "Save",
 "取消": "Cancel",
 "移除": "Remove",
 "移除这个站点？": "Remove this site?",
 "友链申请": "Friend link requests",
 "暂无申请。": "No requests yet.",
 "订阅与账期": "Subscriptions and billing",
 "添加订阅": "Add subscription",
 "公开页面": "Public page",
 "公开：名称、套餐、金额、日期。私人账号和备注只在管理界面显示。续费只记录账期，不实际付款。": "Names, plans, amounts, and dates are public. Account details and notes are private. Renewals record billing periods without making payments.",
 "私人备注": "Private notes",
 "记续费": "Record renewal",
 "新的到期日期（YYYY-MM-DD）": "New expiry date (YYYY-MM-DD)",
 "加入真实记录后，公开页面才会展示。": "The public page will show subscriptions once you add real records.",
 "私人监控配置": "Private monitoring configuration",
 "尚未连接采集端。不伪造实时指标；可先登记主机资料，后续接入真正的采集服务。通知渠道尚未配置。": "No collector is connected. You can register hosts now and connect a real collector later. Live metrics and notifications are not configured.",
 "主机配置 JSON": "Host configuration JSON",
 "保存配置": "Save configuration",
 "配置格式": "Configuration format",
 "四个世界的素材": "Media for the four worlds",
 "补充文件到桌面素材目录后，在项目中运行素材导入脚本。下列内容为已接入清单。": "Add files to the desktop media folder, then run the project's media import script. The inventory below shows imported media.",
 "把内容留在自己手里。": "Keep your content in your hands.",
 "Git 保存代码和 Markdown。动态留言、会员、友链等从这里导出，不含管理员密码与登录会话。图片和音频另在素材目录保留。": "Git stores code and Markdown. Export comments, memberships, and friend links here. Passwords and login sessions are excluded. Keep images and audio separately in the media folder.",
 "导出业务备份": "Export site backup",
 "从备份恢复": "Restore from backup",
 "校验并恢复": "Validate and restore",
 "本机偏好": "Local preferences",
 "清除本机数据会丢失阅读位置、草稿和匿名留言的作者凭证；不会删除服务器留言。": "Clearing local data removes reading positions, drafts, and anonymous author credentials. Server comments remain available.",
 "清除本机偏好": "Clear local preferences",
 "正在打开管理空间": "Opening admin space",
 "仅管理员": "Administrator only",
 "管理空间": "Admin space",
 "照料这四个世界。": "Care for these four worlds.",
 "后台模块": "Admin sections",
 "这里暂时安静": "Quiet for now",
 "还没有订阅": "No subscriptions yet",
 "已批准": "Approved",
 "已拒绝": "Rejected",
 "待处理": "Pending"
};
function useAdminText(){const {lang}=useSite();return (zh,en)=>lang==='en'?(en||adminLabels[zh]||zh):zh;}
function Notice({children,error=false}){const {lang}=useSite();let value=children;if(typeof value==='string'){if(lang==='en'){value=adminLabels[value]||({'服务返回了无法读取的响应':'The server returned an unreadable response.'})[value]||value;value=value.replace(/^请求失败 /,'Request failed ');}else{value=adminErrors[value]||Object.entries(adminLabels).find(([,en])=>en===value)?.[0]||value;if(/^(Unexpected |Expected |Unterminated |JSON.parse:)/.test(value))value='JSON 格式无效，请检查配置或备份文件。';}}return <BaseNotice error={error}>{value}</BaseNotice>;}
const adminErrors={
 'Invalid world':'无效的世界标识。',
 'Invalid slug':'文件标识须以英文字母或数字开头，仅含字母、数字、下划线和连字符，最多 120 个字符。',
 'A valid HTTP(S) URL is required':'请输入有效的 HTTP 或 HTTPS 网址。',
 'Invalid content':'内容格式无效。',
 'Title required':'请输入标题；碎碎念可使用正文自动生成标题。',
 'Invalid Markdown body':'Markdown 正文无效或超过 500000 个字符。',
 'Invalid status':'状态无效。',
 'Invalid language':'语言无效。',
 'Name required':'请输入名称。',
 'Invalid amount':'请输入有效的非负金额。',
 'Invalid hosts':'主机列表格式无效，最多允许 100 台主机。',
 'Too many requests; try again later':'请求过于频繁，请稍后再试。',
 'Invalid backup version':'备份版本无效。',
 'Invalid backup data':'备份数据格式无效。',
 'Duplicate document':'备份包含重复文档。',
 'Invalid record ID':'记录标识无效。',
 'Invalid comment':'留言格式无效。',
 'Invalid comment parent':'留言回复的关联无效。',
 'Cyclic comment tree':'留言回复存在循环关联。',
 'Invalid request':'申请格式无效。',
 'Invalid renewal':'续费记录格式无效。',
 'Duplicate record ID':'备份包含重复的记录标识。',
 'Local host required':'此操作需要在本地主机访问。',
 'Invalid path':'路径无效。',
 'Same-origin request required':'请求必须来自当前站点。',
 'JSON content type required':'请求必须使用 JSON 格式。',
 'Body too large':'提交内容过大。',
 'Invalid JSON':'JSON 格式无效，请检查配置或备份文件。',
 'JSON object required':'请输入 JSON 对象。',
 'Administrator login required':'请先登录管理员账号。',
 'Administrator already configured':'管理员已经完成设置。',
 'Local setup only':'首次设置仅允许在本机完成。',
 'Use a password between 8 and 200 characters':'密码长度须为 8 至 200 个字符。',
 'Invalid password':'密码错误，请重新输入。',
 'Content not found':'未找到此内容文件。',
 'World query required':'请指定世界。',
 'Name and body required':'请输入名称与正文。',
 'Parent must belong to the same world':'回复须属于同一世界。',
 'Comment not found':'未找到这条留言。',
 'Comment ownership required':'无权修改这条留言。',
 'Body required':'请输入正文。',
 'Request not found':'未找到这条申请。',
 'Record not found':'未找到这条记录。',
 'Subscription not found':'未找到这条订阅。',
 'End date and amount required':'请输入有效的到期日期与非负金额。',
 'Backup exceeds 256 MiB; use an offline copy of data and content folders':'备份超过 256 MiB，请离线复制 data 与 content 目录。',
 'Explicit confirmation required':'恢复备份前需要明确确认。',
 'Endpoint not found':'未找到此接口。',
 'Method not allowed':'不支持此操作。',
 'Not found':'未找到所请求的内容。',
 'Internal server error':'服务器内部错误，请稍后重试。',
 'Failed to fetch':'无法连接服务器，请检查网络后重试。',
 'NetworkError when attempting to fetch resource.':'网络请求失败，请稍后重试。'
};
