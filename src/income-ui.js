import {html,markup,t} from './i18n.js';
import { frequencyValue } from './income-recurrence.js';
import { nextMonth } from './planning.js';

const labels={once:'Pontual',weekly:'Semanal — a cada 7 dias',four_weekly:'A cada 4 semanas — 28 dias',monthly:'Mensal',annual:'Anual'};
export function frequencyLabel(row) {
  return t(labels[frequencyValue(row)]||labels.once);
}
export function incomeFrequencyFields(income) {
  if(income?.recurrenceParentId){
    return html`<p class="modal-hint full">Previsão individual · ${frequencyLabel(income)}. Alterações aqui afetam somente este pagamento.</p>`;
  }
  const selected=frequencyValue(income);
  return html`<label>Frequência<select name="frequency">${Object.entries(labels).map(([v,label])=>html`<option value="${v}" ${v===selected?'selected':''}>${t(label)}</option>`).join('')}</select></label>
    <label data-frequency-end>Última data prevista (opcional)<input type="date" name="recurrence_end_date" value="${income?.recurrence_end_date||''}"></label>`;
}
export function bindIncomeFrequency(form,isNew) {
  const frequency=form.elements.frequency;
  if(!frequency)return;
  const end=form.elements.recurrence_end_date, expected=form.elements.expected_date;
  const type=form.elements.allocation_type, month=form.elements.destination_month;
  let destinationTouched=false,suggesting=false;
  const sync=()=>{
    const once=frequency.value==='once';
    end.disabled=once;
    end.closest('[data-frequency-end]').hidden=once;
    end.min=expected.value;
  };
  const suggest=()=>{
    if(!isNew||destinationTouched)return;
    if(['monthly','four_weekly','annual'].includes(frequency.value)){
      type.value='month';
      if(expected.value)month.value=nextMonth(expected.value.slice(0,7));
    }else if(frequency.value==='weekly')type.value='unassigned';
    suggesting=true;
    type.dispatchEvent(new Event('change'));
    suggesting=false;
  };
  type.addEventListener('change',()=>{if(!suggesting)destinationTouched=true});
  month.addEventListener('change',()=>{destinationTouched=true});
  frequency.addEventListener('change',()=>{sync();suggest()});
  expected.addEventListener('change',()=>{sync();suggest()});
  sync();
}
