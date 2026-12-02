import test from 'node:test';
import assert from 'node:assert/strict';
import {flipProgress} from '../src/effects/scrollFlip.mjs';
test('summer flip follows scroll in both directions instead of toggling on click',()=>{
 const top=64,face=700,track=1700;
 assert.equal(flipProgress(top,track,face,top),0);
 assert.equal(flipProgress(top-250,track,face,top)*180,45);
 assert.equal(flipProgress(top-500,track,face,top)*180,90);
 assert.equal(flipProgress(top-1000,track,face,top)*180,180);
 assert.equal(flipProgress(top-500,track,face,top),.5);
 assert.equal(flipProgress(top,track,face,top),0);
});
test('scroll beyond the scene clamps at a complete face and viewport changes stay proportional',()=>{
 assert.equal(flipProgress(100,1700,700,64),0);
 assert.equal(flipProgress(-3000,1700,700,64),1);
 assert.equal(flipProgress(-436,1700,700,64),flipProgress(-218,850,350,32));
 assert.equal(flipProgress(0,700,700,64),0);
});
