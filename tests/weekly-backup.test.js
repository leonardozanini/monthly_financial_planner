import test from 'node:test';
import assert from 'node:assert/strict';
import { seal, unseal, dpapi } from '../scripts/weekly-backup.mjs';

test('portable backup decrypts only with the correct passphrase',()=>{
  const data=Buffer.from('synthetic financial snapshot');
  const encrypted=seal(data,'frase longa de teste');
  assert.ok(!encrypted.includes(data));
  assert.deepEqual(unseal(encrypted,'frase longa de teste'),data);
  assert.throws(()=>unseal(encrypted,'wrong passphrase'));
});

test('tampering is detected',()=>{
  const envelope=JSON.parse(seal(Buffer.from('test'),'frase de teste').toString());
  const bytes=Buffer.from(envelope.ciphertext,'base64');
  bytes[0]^=1;envelope.ciphertext=bytes.toString('base64');
  assert.throws(()=>unseal(Buffer.from(JSON.stringify(envelope)),'frase de teste'));
});

test('Windows protects local automation credentials', {skip:process.platform!=='win32'},()=>{
  const data=Buffer.from('synthetic configuration');
  assert.deepEqual(dpapi(dpapi(data,true),false),data);
});
