import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {html,languagePicker} from '../src/i18n.js';

const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');

test('top bar opens the account menu on desktop and mobile',()=>{
  const topbar=source.slice(source.indexOf('function topbar()'),source.indexOf('function selectMonth()'));
  const result=runInNewContext(topbar+'; topbar()',{html,languagePicker,state:{user:{email:'test@example.test'}}});
  assert.match(result,/data-action="profile"/);
  assert.match(result,/aria-label="Sua conta"/);
  assert.match(result,/data-ui-language/);
  assert.match(source,/if\(a==='profile'\)profileModal\(\)/);
});
