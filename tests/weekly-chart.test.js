import test from 'node:test';
import assert from 'node:assert/strict';
import {renderWeeklyChart} from '../src/weekly-chart.js';

const format={
  total:rows=>rows.reduce((a,b)=>a+b,0),
  money:n=>'€ '+n.toFixed(2).replace('.',','),
  rangeLabel:()=> '31 dez 2026 – 06 jan 2027'
};
test('weekly chart keeps totals and date labels inside each column',()=>{
  const html=renderWeeklyChart([{n:1,rows:[150,20]},{n:2,rows:[85]}],format);
  assert.equal((html.match(/class="weekly-column"/g)||[]).length,2);
  assert.ok(html.includes('€ 170'));
  assert.ok(html.includes('31 dez 2026'));
  assert.ok(html.includes('06 jan 2027'));
  assert.ok(html.includes('--bar-height:82%'));
});
test('empty weeks and unsafe label text are handled',()=>{
  assert.ok(renderWeeklyChart([],format).includes('Nenhuma semana'));
  const html=renderWeeklyChart([{n:1,rows:[0]}],{...format,rangeLabel:()=>'<script> – fim'});
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});
