import test from 'node:test';
import assert from 'node:assert/strict';
import {renderAuthScreen} from '../src/auth-screen.js';

test('invitation opens signup and preserves the invitation in confirmation redirect',async()=>{
  const id='00000000-0000-0000-0000-000000000001';
  const elements=Object.fromEntries(['app','auth-form','auth-feedback','auth-submit','auth-toggle','auth-eyebrow','auth-title','auth-description','auth-privacy','password-requirements'].map(key=>['#'+key,{replaceChildren(){}}]));
  elements['#auth-form'].elements={email:{value:'guest@example.test'},password:{value:'Nuvem!Gato7',addEventListener(){}}};
  globalThis.location={search:'?convite='+id,origin:'https://example.test'};
  globalThis.document={querySelector:key=>elements[key],createElement:()=>({})};
  let submitted;
  const supabase={auth:{signUp:async data=>{submitted=data;return {data:{session:null},error:null}}}};
  try{
    renderAuthScreen({supabase,onSignedIn:()=>{}});
    assert.equal(elements['#auth-title'].textContent,'Crie sua conta');
    await elements['#auth-form'].onsubmit({preventDefault(){}});
    assert.equal(submitted.email,'guest@example.test');
    assert.equal(new URL(submitted.options.emailRedirectTo).searchParams.get('convite'),id);
    submitted=null;
    elements['#auth-form'].elements.password.value='Teste!1234a';
    await elements['#auth-form'].onsubmit({preventDefault(){}});
    assert.equal(submitted,null);
    elements['#auth-toggle'].onclick();
    assert.equal(elements['#auth-submit'].textContent,'Entrar no meu espaço ↗');
  }finally{delete globalThis.location;delete globalThis.document}
});
