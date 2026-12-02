import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRoute} from '../src/domain.mjs';
test('shared friends stay in autumn and the old spring URL is retired',()=>{
 assert.equal(parseRoute('/autumn/friends').page,'friends');
 assert.equal(parseRoute('/spring/friends?lang=en#apply').page,'404');
 assert.equal(parseRoute('/spring/memberships').page,'memberships');
});
