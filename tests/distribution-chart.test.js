import test from 'node:test';
import assert from 'node:assert/strict';
import {renderDistributionChart} from '../src/distribution-chart.js';

test('distribution shows each day range and amount with proportional bars',()=>{
  const html=renderDistributionChart([{start:1,end:7,value:20000},{start:29,end:29,value:0}],n=>`€ ${n/100}`);
  assert.ok(html.includes('Dias 1–7'));
  assert.ok(html.includes('Dia 29'));
  assert.ok(html.includes('€ 200'));
  assert.ok(html.includes('--bar-height:82%'));
  assert.ok(html.includes('--bar-height:0%'));
});

test('distribution handles empty data and escapes formatted values',()=>{
  assert.ok(renderDistributionChart([],String).includes('Sem faixas'));
  const html=renderDistributionChart([{start:1,end:7,value:0}],()=>'<script>');
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('<script>'));
});
