import {storage} from './storage.mjs';

const prefix='lx-admin-draft-v2-';
export const newDraftId=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
export function readDrafts(scope){
 const records=[];
 for(const key of storage.keys()){
  if(!key.startsWith(prefix))continue;
  try{const record=JSON.parse(storage.getItem(key));if(record?.scope===scope&&record.id&&record.value&&typeof record.value==='object')records.push(record);}catch{}
 }
 return records.sort((a,b)=>String(b.savedAt).localeCompare(String(a.savedAt)));
}
export function writeDraft(scope,id,value){
 storage.setItem(prefix+id,JSON.stringify({scope,id,value,savedAt:new Date().toISOString()}));
}
export function removeDraft(id){if(id)storage.removeItem(prefix+id);}
export function migrateContentDraft(world){
 const key='lx-admin-draft-'+world;
 try{const value=JSON.parse(storage.getItem(key));if(value&&typeof value==='object'&&!Array.isArray(value)){writeDraft('content:'+world,newDraftId(),{...value,world});storage.removeItem(key);}}catch{}
}
