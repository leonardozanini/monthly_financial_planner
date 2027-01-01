import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {html,markup,setLanguage,t,uiLocale} from '../src/i18n.js';

test('language changes interface labels without changing interpolated data or option values',()=>{
  try{
    setLanguage('en');
    assert.equal(uiLocale(),'en-GB');
    assert.equal(t('Visão geral'),'Overview');
    assert.equal(t('Meu Espaço'),'My Finance Space');
    assert.equal(t('Finanças compartilhadas'),'Shared Finance Planner');
    const userText='Moradia';
    const result=html`<label>Categoria<select><option>Moradia</option></select></label><b>${userText}</b>`;
    assert.match(result,/<option value="Moradia">Housing<\/option>/);
    assert.match(result,/<b>Moradia<\/b>/);
    assert.match(markup('<p>Sem despesas neste período.</p>'),/No expenses/);
    assert.equal(t('Dias 1–7'),'Days 1–7');
    setLanguage('pt');
    assert.equal(t('Visão geral'),'Visão geral');
    assert.match(markup('<p>Recebido neste mês.</p>'),/Recebido neste mês/);
  }finally{setLanguage('pt')}
});

test('both install manifests reference valid PNG icons with the advertised sizes',()=>{
  for(const name of ['manifest.webmanifest','manifest-en.webmanifest']){
    const manifest=JSON.parse(readFileSync(new URL('../public/'+name,import.meta.url),'utf8'));
    assert.equal(manifest.name,name==='manifest.webmanifest'?'Meu Espaço':'My Finance Space');
    assert.equal(manifest.display,'standalone');
    for(const icon of manifest.icons){
      const png=readFileSync(new URL('../public'+icon.src,import.meta.url));
      const size=Number(icon.sizes.split('x')[0]);
      assert.equal(png.subarray(1,4).toString(),'PNG');
      assert.equal(png.readUInt32BE(16),size);
      assert.equal(png.readUInt32BE(20),size);
    }
  }
  const apple=readFileSync(new URL('../public/brand/apple-touch-icon.png',import.meta.url));
  assert.equal(apple.readUInt32BE(16),180);
  assert.equal(apple.readUInt32BE(20),180);
});
