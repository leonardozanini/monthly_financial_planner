import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');

test('top bar opens the account menu on desktop and mobile',()=>{
  const topbar=source.slice(source.indexOf('function topbar()'),source.indexOf('function selectMonth()'));
  const html=runInNewContext(topbar+'; topbar()',{state:{user:{email:'test@example.test'}}});
  assert.match(html,/data-action="profile"/);
  assert.match(html,/aria-label="Sua conta"/);
  assert.match(source,/if\(a==='profile'\)profileModal\(\)/);
});
