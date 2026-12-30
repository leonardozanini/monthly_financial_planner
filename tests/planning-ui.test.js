import test from 'node:test';
import assert from 'node:assert/strict';
import { bindIncomePlanning, categoryColor } from '../src/planning-ui.js';

class Field extends EventTarget {
  constructor(value='', checked=false){super();this.value=value;this.checked=checked}
  change(){this.dispatchEvent(new Event('change'))}
  input(){this.dispatchEvent(new Event('input'))}
}

test('same-day receipt follows the expected date and can be changed',()=>{
  const elements={
    allocation_type:new Field('month'), destination_month:new Field('2027-02'),
    received_date:new Field(), received:new Field(), expected_date:new Field('2027-01-01'),
    same_as_expected:new Field()
  };
  bindIncomePlanning({elements});
  elements.same_as_expected.checked=true;
  elements.same_as_expected.change();
  assert.equal(elements.received.checked,true);
  assert.equal(elements.received_date.value,'2027-01-01');
  assert.equal(elements.received_date.readOnly,true);
  elements.expected_date.value='2027-01-05';
  elements.expected_date.input();
  assert.equal(elements.received_date.value,'2027-01-05');
  elements.same_as_expected.checked=false;
  elements.same_as_expected.change();
  elements.received_date.value='2027-01-06';
  elements.received_date.input();
  assert.equal(elements.received_date.readOnly,false);
  assert.equal(elements.received_date.value,'2027-01-06');
});

test('category colors are distinct and stable',()=>{
  assert.notEqual(categoryColor('Moradia'),categoryColor('Mercado'));
  assert.equal(categoryColor('Mercado'),categoryColor('Mercado'));
});
