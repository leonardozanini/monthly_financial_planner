import {html,markup,t,uiLocale} from './i18n.js';
import { localDate, nextMonth, receiptDate, allocationMonth, dashboardIncome, dashboardBalances, cashExpenses, sortIncomeByDate, isInvestment, investmentProgress } from './planning.js';
import { renderDistributionChart } from './distribution-chart.js';

const categoryColors = {
  'Moradia':'#b96c45', 'Mercado':'#39805b', 'Alimentação':'#bc8235',
  'Contas básicas':'#447fa5', 'Financiamentos':'#765bb0', 'Transporte':'#397f91',
  'Saúde':'#b65b80', 'Assinaturas':'#887343', 'Investimentos':'#287d79',
  'Lojas':'#a75b5b', 'Outros':'#687582'
};
export function categoryColor(name) {
  if(Object.prototype.hasOwnProperty.call(categoryColors,name))return categoryColors[name];
  const palette=['#447fa5','#39805b','#765bb0','#b96c45','#b65b80','#397f91'];
  const hash=Array.from(String(name)).reduce((n,c)=>(n*31+c.codePointAt(0))>>>0,0);
  return palette[hash%palette.length];
}

export function incomePlanningFields(income, defaultDate) {
  const type = income ? (income.allocation_type || 'unassigned') : 'month';
  const month = income?.destination_month?.slice(0,7) || nextMonth(income?.expected_date?.slice(0,7) || defaultDate.slice(0,7));
  return html`<label>Data efetiva do recebimento<input type="date" name="received_date" value="${income?.received_date || ''}"></label>
    <label class="check-label"><input type="checkbox" name="same_as_expected"> Recebido na data prevista</label>
    <label>Destino do dinheiro<select name="allocation_type">
      <option value="month" ${type==='month'?'selected':''}>Mês de planejamento</option>
      <option value="reserve" ${type==='reserve'?'selected':''}>Reserva</option>
      <option value="unassigned" ${type==='unassigned'?'selected':''}>Sem destino definido</option>
    </select></label>
    <label>Mês de destino<input type="month" name="destination_month" value="${month}" ${type!=='month'?'disabled':''}></label>`;
}

export function bindIncomePlanning(form) {
  const type=form.elements.allocation_type, month=form.elements.destination_month, date=form.elements.received_date, received=form.elements.received;
  const expected=form.elements.expected_date, same=form.elements.same_as_expected;
  const sync=()=>{
    month.disabled=type.value!=='month';
    month.required=type.value==='month';
    date.required=received.checked;
    date.readOnly=same.checked;
  };
  same.checked=Boolean(received.checked && date.value && date.value===expected.value);
  same.addEventListener('change',()=>{
    if(same.checked){
      if(!expected.value){same.checked=false;expected.reportValidity();return}
      received.checked=true;
      date.value=expected.value;
    }
    sync();
  });
  const followExpected=()=>{if(same.checked)date.value=expected.value};
  expected.addEventListener('input',followExpected);
  expected.addEventListener('change',followExpected);
  date.addEventListener('input',()=>{if(date.value!==expected.value){same.checked=false;sync()}});
  type.addEventListener('change',sync);
  received.addEventListener('change',()=>{
    if(!received.checked)same.checked=false;
    if(received.checked && !date.value) date.value=localDate();
    sync();
  });
  sync();
}

export function allocationLabel(row) {
  if(row.allocation_type==='reserve') return t('Reserva');
  if(!row.destination_month || row.allocation_type!=='month') return t('Sem destino definido');
  const [y,m]=row.destination_month.split('-').map(Number);
  return new Intl.DateTimeFormat(uiLocale(),{month:'long',year:'numeric'}).format(new Date(y,m-1,1));
}

export function renderPlanningDashboard(ctx) {
  const {state,money,esc,selectMonth,calendarRows,monthName,currentDate,total,billRow,incomeRows}=ctx;
  const cash=state.dashboardView==='cash';
  const ir=sortIncomeByDate(dashboardIncome(incomeRows,state.month,cash?'cash':'plan'),r=>r.status==='received'?receiptDate(r):r.expected_date);
  const calendar=calendarRows();
  const er=cash?cashExpenses(state.expenses,state.occurrenceStatuses,state.expenseRevisions,calendar,state.month):calendar;
  const spent=total(er), balances=dashboardBalances(ir,spent), received=balances.received;
  const projected=!cash&&state.includeExpectedIncome===true;
  const planned=total(ir,'expected_amount'), essential=total(er.filter(r=>r.essential&&!isInvestment(r)));
  const investments=er.filter(isInvestment);
  const investmentGoal=investmentProgress(investments);
  const nonEssential=total(er.filter(r=>!r.essential&&!isInvestment(r)));
  const reserves=incomeRows.filter(r=>r.allocation_type==='reserve' && r.status==='received' && receiptDate(r)?.startsWith(state.month));
  const estimated=(cash && (ir.some(r=>r.status==='received'&&!r.received_date)||er.some(r=>!r.paid_date)));
  const fallback=!cash && ir.some(r=>!r.allocation_type||r.allocation_type==='unassigned');
  const dateOf=r=>cash?(r.paid_date||r.due_date):r.due_date;
  const lastDay=new Date(currentDate().getFullYear(),currentDate().getMonth()+1,0).getDate();
  const bins=[1,8,15,22,29].filter(start=>start<=lastDay).map(start=>({start,end:Math.min(start+6,lastDay),value:total(er.filter(r=>{const d=Number(dateOf(r)?.slice(8,10));return d>=start&&d<start+7}))}));
  const cats=[...new Set(er.map(r=>r.category))].map(name=>({name,value:total(er.filter(r=>r.category===name))})).sort((a,b)=>b.value-a.value);
  const label=monthName(currentDate());
  return html`<div class="page-heading"><div><div class="eyebrow">SEU PANORAMA</div><h1>Visão geral <span>✦</span></h1><p>Receitas e despesas de ${label}.</p></div><div class="heading-right">${selectMonth()}<button class="primary-btn" data-action="quick-add">＋ Adicionar gasto</button></div></div>
    <div class="expense-view-switch"><span>VISUALIZAR POR</span><div class="expense-view-tabs" aria-label="Modo do dashboard">
      <button class="${cash?'':'active'}" aria-pressed="${!cash}" data-action="dashboard-plan">Planejamento mensal</button>
      <button class="${cash?'active':''}" aria-pressed="${cash}" data-action="dashboard-cash">Fluxo de caixa</button>
    </div></div>
    <p class="recurrence-note">${cash?t('Entradas confirmadas pela data efetiva e saídas pagas pela data de pagamento.'):t('Receitas pelo mês de destino e despesas pelo vencimento no mês calendário.')}
    ${estimated?t(' Datas antigas sem confirmação usam a data prevista ou o vencimento. Edite para informar a data real.'):''}
    ${fallback?t(' Receitas sem destino usam provisoriamente o mês do recebimento ou da previsão.'):''}</p>
    <section class="metric-grid">
      <article class="metric-card balance-card"><div class="metric-head"><span>${cash?t('Saldo do fluxo'):projected?t('Saldo projetado'):t('Saldo planejado')}</span><span class="metric-symbol">↗</span></div><div class="metric-value">${money(projected?balances.projectedBalance:balances.plannedBalance)}</div><div class="metric-foot">${cash?t('Entradas menos saídas pagas'):projected?t('Recebido e a receber destinados ao mês menos despesas do mês'):t('Recebido destinado ao mês menos despesas do mês')}</div>
      ${!cash?html`<button type="button" class="balance-projection-toggle" role="switch" aria-checked="${projected}" data-balance-projection><span class="balance-toggle-track" aria-hidden="true"></span><span>${t('Incluir receitas a receber')}</span></button>`:''}</article>
      <article class="metric-card"><div class="metric-head"><span>Receitas recebidas</span><span class="metric-symbol green">↗</span></div><div class="metric-value">${money(received)}</div><div class="metric-foot">Previsão ${money(planned)}</div></article>
      <article class="metric-card"><div class="metric-head"><span>${cash?t('Despesas pagas'):t('Despesas do mês')}</span><span class="metric-symbol orange">↘</span></div><div class="metric-value">${money(spent)}</div><div class="metric-foot">${er.length} lançamentos</div></article>
    </section>
    <section class="content-grid"><article class="panel trend-panel distribution-panel"><div class="panel-head"><div><h2>Distribuição das despesas</h2><p>Por faixa de dias do mês</p></div><button class="subtle-btn" data-page="expenses">Ver contas ↗</button></div>
      ${renderDistributionChart(bins,money)}
    </article><article class="panel split-panel"><div class="panel-head"><div><h2>Para onde vai</h2><p>Distribuição por categoria</p></div></div>
      <div class="category-list">${cats.map(c=>html`<div class="category-line"><span class="cat-dot" style="background:${categoryColor(c.name)}"></span><span>${esc(t(c.name))}</span><b>${money(c.value)}</b><div class="cat-track"><i style="width:${c.value/Math.max(spent,1)*100}%;background:${categoryColor(c.name)}"></i></div></div>`).join('')||markup('<div class="empty">Sem despesas neste período.</div>')}</div>
      <div class="panel-bottom-note"><span>Essenciais</span><b>${money(essential)}</b><span>Não essenciais</span><b>${money(nonEssential)}</b><span>Investimentos</span><b>${money(total(investments))}</b></div>
    </article></section>
    ${investments.length?html`<section class="panel planning-receipts"><div class="panel-head investment-panel-head"><div><h2>Investimentos</h2><p>Valores destinados a investir neste período</p></div>
      ${cash?html`<b>${money(total(investments))}</b>`:html`<div class="investment-progress">
        <div class="investment-progress-values"><b>${money(investmentGoal.paid)} / ${money(investmentGoal.provisioned)}</b><span>${Math.round(investmentGoal.percent)}%</span></div>
        <progress max="100" value="${investmentGoal.percent}" aria-label="Progresso dos investimentos"></progress>
        <small>${t('Pago / provisionado')}</small>
      </div>`}</div>
      ${investments.map(r=>html`<div class="planning-receipt"><div><b>${esc(r.description)}</b><small>${esc(cash?(r.paid_date||r.due_date):r.due_date)}</small></div><b>${money(r.amount)}</b></div>`).join('')}
      <p class="modal-hint">O total já está incluído nas saídas do período.</p></section>`:''}
    <section class="panel planning-receipts"><div class="panel-head"><div><h2>Receitas deste período</h2><p>Um lançamento por pagamento</p></div><button class="subtle-btn" data-page="income">Receitas ↗</button></div>
      ${ir.map(r=>html`<div class="planning-receipt"><div><b>${esc(r.source)}</b><small>Recebimento ${esc(receiptDate(r))} · Destino ${esc(allocationLabel(r))}</small></div><b>${money(r.status==='received'?r.received_amount:r.expected_amount)}</b><button class="expense-status-button" data-income-edit="${esc(r.id)}" aria-label="Editar receita" ${state.role==='viewer'?'disabled':''}>✎</button></div>`).join('')||markup('<div class="empty">Nenhuma receita neste período.</div>')}
      ${!cash&&reserves.length?html`<p class="modal-hint">Recebido neste mês e destinado à reserva ${money(total(reserves,'received_amount'))}. Não entra no saldo planejado.</p>`:''}
    </section>`;
}
