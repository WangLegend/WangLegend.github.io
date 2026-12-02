import test from 'node:test';
import assert from 'node:assert/strict';
import {storage} from '../src/storage.mjs';
test('storage denial keeps drafts and navigation preferences usable in this tab',()=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new Error('SecurityError');}});
 try{storage.setItem('lx-test-draft','unfinished');assert.equal(storage.getItem('lx-test-draft'),'unfinished');assert.ok(storage.keys().includes('lx-test-draft'));storage.removeItem('lx-test-draft');assert.equal(storage.getItem('lx-test-draft'),null);}finally{if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage;}
});
