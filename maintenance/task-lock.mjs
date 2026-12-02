import {mkdir,open,readFile,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';

export async function withTaskLock(root,action,task){
 const directory=join(root,'.maintenance');await mkdir(directory,{recursive:true});
 const path=join(directory,'task.lock'),nonce=randomUUID();let handle;
 try{handle=await open(path,'wx');}
 catch(error){if(error.code==='EEXIST')throw Error('另一个维护任务正在运行（或上次异常退出留下锁）。请先等任务结束；确认没有构建窗口后，可删除 .maintenance/task.lock 再重试。');throw error;}
 try{
  await handle.writeFile(JSON.stringify({pid:process.pid,action,nonce,startedAt:new Date().toISOString()}));
  await handle.close();handle=null;
  return await task();
 }finally{
  if(handle)await handle.close();
  // Never remove a lock that has been replaced by another process.
  try{if(JSON.parse(await readFile(path,'utf8')).nonce===nonce)await unlink(path);}catch(error){if(error.code!=='ENOENT')throw error;}
 }
}
