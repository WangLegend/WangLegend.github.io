import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRoute,resolveMovedRoute} from '../src/domain.mjs';
test('shared friends live in autumn while old spring bookmarks keep language and hash',()=>{
 assert.equal(parseRoute('/autumn/friends').page,'friends');
 assert.equal(resolveMovedRoute('/spring/friends?lang=en#apply'),'/autumn/friends?lang=en#apply');
 assert.equal(resolveMovedRoute('/spring/memberships'),'/spring/memberships');
});
