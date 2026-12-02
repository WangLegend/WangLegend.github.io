import test from 'node:test';
import assert from 'node:assert/strict';
import {scanCoordinates,shouldToggleExposure} from '../src/effects/autumnExposure.mjs';

test('scanner tracks the image surface and clamps outside pointers',()=>{
 const rect={left:100,top:50,width:1000,height:500};
 assert.deepEqual(scanCoordinates(600,300,rect),{x:500,y:250,nx:0,ny:0});
 assert.deepEqual(scanCoordinates(-20,900,rect),{x:0,y:500,nx:-1,ny:1});
 assert.deepEqual(scanCoordinates(100,50,{...rect,width:0,height:0}),{x:0,y:0,nx:0,ny:0});
});
test('tap switches exposure while a drag or press remains a scan gesture',()=>{
 assert.equal(shouldToggleExposure({startX:10,startY:10,endX:12,endY:11,elapsed:110}),true);
 assert.equal(shouldToggleExposure({startX:10,startY:10,endX:70,endY:12,elapsed:150}),false);
 assert.equal(shouldToggleExposure({startX:10,startY:10,endX:11,endY:11,elapsed:700}),false);
 assert.equal(shouldToggleExposure({startX:10,startY:10,endX:11,endY:11,elapsed:100,cancelled:true}),false);
 assert.equal(shouldToggleExposure({startX:0,startY:0,endX:0,endY:0,elapsed:100,travel:35}),false);
});
