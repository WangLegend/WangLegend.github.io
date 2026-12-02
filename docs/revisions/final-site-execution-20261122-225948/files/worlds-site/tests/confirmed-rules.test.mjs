import test from 'node:test';
import assert from 'node:assert/strict';
import {dueSoon,publicSubscriptions} from '../src/subscriptionPolicy.mjs';
import {randomCover,imageDepth} from '../src/designPolicy.mjs';
import {resolveMovedRoute} from '../src/domain.mjs';
test('public subscriptions expose names only, including against unexpected fields',()=>{
 assert.deepEqual(publicSubscriptions([{name:'Domain',amount:100,startDate:'2026-01-01',endDate:'2026-11-23',account:'secret',note:'private'}]),[{name:'Domain'}]);
});
test('three-day reminders use valid calendar days, skip old/cancelled entries and cross months',()=>{
 const items=[{name:'three',endDate:'2026-12-01'},{name:'today',endDate:'2026-11-28'},{name:'four',endDate:'2026-12-02'},{name:'old',endDate:'2026-11-27'},{name:'cancelled',endDate:'2026-11-29',status:'cancelled'},{name:'bad',endDate:'2026-02-30'}];
 assert.deepEqual(dueSoon(items,{today:'2026-11-28'}).map(x=>[x.name,x.daysLeft]),[['today',0],['three',3]]);
 assert.deepEqual(dueSoon([{name:'leap',endDate:'2028-03-01'}],{today:'2028-02-27'}).map(x=>x.daysLeft),[3]);
});
test('all legacy admin paths converge on autumn and retain query/hash',()=>{
 for(const world of ['spring','summer','winter'])assert.equal(resolveMovedRoute(`/${world}/admin?tab=knowledge#edit`),'/autumn/admin?tab=knowledge#edit');
});
test('gallery covers use bounded random selection; image movement is mild and clamped',()=>{
 assert.equal(randomCover(['a','b','c'],()=>0),'a');assert.equal(randomCover(['a','b','c'],()=>.999),'c');assert.equal(randomCover([],()=>0),null);
 assert.deepEqual(imageDepth(0,0),{x:0,y:0});assert.deepEqual(imageDepth(2,-2),imageDepth(1,-1));
 assert.ok(Math.abs(imageDepth(1,1).x)<=10&&Math.abs(imageDepth(1,1).y)<=8);
});
