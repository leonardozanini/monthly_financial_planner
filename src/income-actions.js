import {html,markup,t} from './i18n.js';
import { frequencyFields, incomeOverrideFields } from './income-recurrence.js';
import { frequencyLabel } from './income-ui.js';

export function createIncomeActions(ctx) {
  const {getState,supabase,persist,parseIncomeAmount,incomeModal,findIncomeRow,openModal,esc,saveDemo,render,toast}=ctx;
  async function loadIncomeOverrides() {
    const state=getState();
    if(!supabase||state.demo||!state.spaceId)return;
    const result=await supabase.from('income_occurrences').select('*,income!inner(space_id)').eq('income.space_id',state.spaceId);
    if(result.error)throw result.error;
    state.incomeOverrides=Object.fromEntries((result.data||[]).map(row=>[row.income_id+'::'+row.scheduled_date,incomeOverrideFields(row)]));
  }
  async function saveOccurrence(row) {
    const state=getState(), fields=incomeOverrideFields(row);
    if(supabase&&!state.demo){
      const result=await supabase.from('income_occurrences').upsert({
        income_id:row.recurrenceParentId,scheduled_date:row.scheduledDate,...fields,
        updated_at:new Date().toISOString()
      },{onConflict:'income_id,scheduled_date'}).select('income_id').single();
      if(result.error)throw result.error;
    }
    state.incomeOverrides[row.recurrenceParentId+'::'+row.scheduledDate]=fields;
  }
  async function saveIncome(income) {
    const state=getState(), form=document.querySelector('#income-form');
    if(!form||!form.reportValidity())return;
    const data=Object.fromEntries(new FormData(form)), expected=parseIncomeAmount(data.expected_amount);
    const received=form.elements.received.checked, actual=parseIncomeAmount(data.received_amount);
    if(data.allocation_type==='month'&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(data.destination_month||'')){toast('Informe um mês de destino válido.');return}
    if(expected===null||((data.received_amount||received)&&actual===null)){toast('Informe valores monetários válidos.');return}
    if(received&&!data.received_date){toast('Informe a data efetiva do recebimento.');return}
    const fields={source:data.source.trim(),expected_amount:expected,received_amount:actual??0,
      expected_date:data.expected_date,received_date:data.received_date||null,status:received?'received':'expected',
      allocation_type:data.allocation_type,destination_month:data.allocation_type==='month'?data.destination_month+'-01':null};
    if(!fields.source){toast('Informe a fonte de renda.');return}
    if(data.frequency){
      Object.assign(fields,frequencyFields(data.frequency),{
        recurrence_end_date:data.frequency==='once'?null:(data.recurrence_end_date||null)
      });
    }
    const button=document.querySelector('.modal [data-action="modal-save"]');
    if(button.disabled)return;
    button.disabled=true;
    try {
      if(income?.recurrenceParentId){
        await saveOccurrence({...income,...fields});
      }else if(income){
        if(supabase&&!state.demo){
          const result=await supabase.from('income').update(fields).eq('id',income.id).eq('space_id',state.spaceId).select('id').single();
          if(result.error)throw result.error;
        }
        Object.assign(income,fields);
      }else{
        const row={id:crypto.randomUUID(),...fields};
        const result=await persist('income',row);
        if(result.error)throw result.error;
        state.income.unshift(row);
      }
      state.page='income';saveDemo();document.querySelector('.modal-backdrop')?.remove();render();toast('Receita salva');
    }catch{toast('Não foi possível salvar a receita. Confira a conexão e o acesso.')}
    finally{button.disabled=false}
  }
  async function setIncomeStatus(id,status) {
    const state=getState();
    if(state.role==='viewer'||!['expected','received'].includes(status))return;
    const income=findIncomeRow(id);
    if(!income||income.status===status)return;
    if(status==='received'&&(!Number(income.received_amount)||!income.received_date)){incomeModal(income,'received');return}
    try{
      if(income.recurrenceParentId)await saveOccurrence({...income,status});
      else if(supabase&&!state.demo){
        const result=await supabase.from('income').update({status}).eq('id',id).eq('space_id',state.spaceId).select('id').single();
        if(result.error)throw result.error;
      }
      if(!income.recurrenceParentId)income.status=status;
      saveDemo();render();toast(status==='received'?'Recebimento confirmado':'Receita marcada como prevista');
    }catch{toast('Não foi possível alterar a situação da receita.')}
  }
  function incomeSeriesModal(id) {
    const state=getState(), source=state.income.find(row=>row.id===id);
    if(!source||state.role==='viewer')return;
    const amount=(Number(source.recurrence_amount??source.expected_amount)/100).toFixed(2).replace('.',',');
    openModal('Configurar série de receitas',html`<form id="income-series-form" class="form-grid">
      <label class="full">Fonte de renda<input required maxlength="160" name="source" value="${esc(source.source)}"></label>
      <label>Valor previsto padrão<input required name="amount" inputmode="decimal" value="${amount}"></label>
      <label>Última data prevista<input type="date" name="end" min="${source.expected_date}" value="${source.recurrence_end_date||''}"></label>
      </form><p class="modal-hint">${frequencyLabel(source)}. O valor padrão altera as demais previsões sem ajuste individual, inclusive anteriores. Valores recebidos e ajustes individuais são preservados. Deixe a última data vazia para continuar a série.</p>`,
      'Salvar série',async()=>{
        const form=document.querySelector('#income-series-form');
        if(!form.reportValidity())return;
        const data=Object.fromEntries(new FormData(form)), value=parseIncomeAmount(data.amount);
        if(value===null||!data.source.trim()){toast('Informe a fonte e um valor válido.');return}
        const fields={source:data.source.trim(),recurrence_amount:value,recurrence_end_date:data.end||null};
        const button=document.querySelector('.modal [data-action="modal-save"]');
        if(button.disabled)return;
        button.disabled=true;
        try{
          if(supabase&&!state.demo){
            const result=await supabase.from('income').update(fields).eq('id',id).eq('space_id',state.spaceId).select('id').single();
            if(result.error)throw result.error;
          }
          Object.assign(source,fields);saveDemo();document.querySelector('.modal-backdrop')?.remove();render();toast('Série atualizada');
        }catch{toast('Não foi possível atualizar a série.')}
        finally{button.disabled=false}
      });
  }
  return {saveIncome,setIncomeStatus,incomeSeriesModal,loadIncomeOverrides};
}
