import test from 'node:test';
import assert from 'node:assert/strict';
import {hasSequentialRun,passwordRequirements} from '../src/password-policy.js';

test('rejects ascending and descending runs anywhere in the password',()=>{
  for(const value of ['X1234!a','AbCd!9x','X4321!a','xDCBA9!'])assert.equal(hasSequentialRun(value),true,value);
  for(const value of ['Nuvem!Gato7','A1b!2c3d4','abc!d','123!4'])assert.equal(hasSequentialRun(value),false,value);
});

test('requires each character class and no sequence',()=>{
  assert.ok(passwordRequirements('Nuvem!Gato7').every(rule=>rule.met));
  for(const value of ['nuvem!gato7','NUVEM!GATO7','Nuvem!Gato','NuvemGato7','Abcd!7xyz']){
    assert.ok(passwordRequirements(value).some(rule=>!rule.met),value);
  }
});
