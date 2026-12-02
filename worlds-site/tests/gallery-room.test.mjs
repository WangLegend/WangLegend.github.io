import test from 'node:test';
import assert from 'node:assert/strict';
import {roomArrangement} from '../src/designPolicy.mjs';
test('room keeps all pictures together and can choose a random central picture',()=>{
 const pictures=['a','b','c','d','e'].map(src=>({src}));const arranged=roomArrangement(pictures,'e');assert.equal(arranged[2].src,'e');assert.deepEqual(arranged.map(x=>x.src).sort(),pictures.map(x=>x.src).sort());assert.deepEqual(roomArrangement([],null),[]);
});
