import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
const project=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../integrations/vip-manager');
export const vipFrontend=path.join(project,'frontend/site-dist');

// Compatibility views for the site's names export and three-day spring reminder.
export function vipSchedule(dataDir){
 const file=path.join(dataDir,'vip-manager.sqlite');if(!fs.existsSync(file))return [];
 const db=new DatabaseSync(file,{readOnly:true});
 try{if(!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='subscriptions'").get())return [];return db.prepare('SELECT id,name,start_date AS startDate,end_date AS endDate FROM subscriptions WHERE user_id=1 ORDER BY name').all();}finally{db.close();}
}

export function createVipBridge({dataDir}){
 const contexts=new WeakMap();let pending,runtime,closed=false;
 const load=async origin=>{
  if(runtime)return runtime;
  if(!pending)pending=(async()=>{
   const module=async name=>import(pathToFileURL(path.join(project,'backend/src',name+'.ts')).href);
   const [{openDatabase},{readConfig},{createApp},{SubscriptionService},{PaymentService},{EmailNotificationService},{startRenewalScheduler,startNotificationScheduler}]=await Promise.all(['database','config','app','subscriptions','payments','notifications','renewal-scheduler'].map(module));
   if(closed)throw Error('Subscription service is closed');
   const config=readConfig({PUBLIC_ORIGIN:origin,COOKIE_SECURE:String(origin.startsWith('https:')),APP_TIMEZONE:'Asia/Shanghai',PUBLIC_DASHBOARD:'true'});
   const db=openDatabase(path.join(dataDir,'vip-manager.sqlite'));
   // A foreign-key owner row, deliberately unable to authenticate. Autumn owns all credentials.
   db.prepare('INSERT OR IGNORE INTO users(id,username,password_hash,created_at) VALUES (1,?,?,?)').run('site-owner','site-session-only',Date.now());
   const notifications=new EmailNotificationService(db,config);
   const app=createApp(db,config,notifications,undefined,{
    user:req=>contexts.get(req)?.admin?{id:1,username:'site-owner'}:null,
    origin:req=>contexts.get(req)?.origin||origin,
    logout:req=>contexts.get(req)?.logout(),
   });
   const stopRenewals=startRenewalScheduler(new SubscriptionService(db,config.timeZone));
   const stopNotifications=startNotificationScheduler(notifications);
   const rateService=new SubscriptionService(db,config.timeZone),payments=new PaymentService(db,undefined,{timeZone:config.timeZone});
   const stopRates=startNotificationScheduler({sendDueReminders:async()=>{await Promise.all([rateService.refreshPendingRates(),payments.refreshPendingRates()]);return 0;}});
   runtime={app,db,stopRenewals,stopNotifications,stopRates};return runtime;
  })().catch(error=>{pending=undefined;throw error;});
  return pending;
 };
 return {
  start:load,
  async handle(req,res,context){
   contexts.set(req,context);res.once('finish',()=>contexts.delete(req));
   const service=await load(context.origin);req.url=req.url.replace(/^\/api\/vip-manager(?=\/|\?|$)/,'/api');service.app(req,res);
  },
  close(){closed=true;if(runtime){runtime.stopRenewals();void Promise.all([runtime.stopNotifications(),runtime.stopRates()]).finally(()=>runtime.db.close());}},
 };
}
