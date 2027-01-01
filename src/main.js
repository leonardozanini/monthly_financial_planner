import {html,markup,t,uiLocale,languagePicker,initializeLanguage,bi} from './i18n.js';
import {renderAuthScreen} from './auth-screen.js';
import {renderWeeklyChart} from './weekly-chart.js';
import {privacyInformation,signOutCurrentSession,downloadAccountExport} from './privacy.js';
import {deletionRequest} from './account-deletion.js';
import {guidedDeletion,guidedDeletionContent} from './guided-deletion.js';
import './style.css';
import { loadUserSpaces, preferredSpace, rememberSpace } from './spaces.js';
import { renderMembersPage, createMembersActions } from './members.js';
import {invitationId,invitationUrl,withoutInvitation} from './invitation-links.js';
import { localDate, sortIncomeByDate, investmentCategory, isInvestment } from './planning.js';
import { incomePlanningFields, bindIncomePlanning, allocationLabel, renderPlanningDashboard } from './planning-ui.js';
import { expandIncomeForMonth } from './income-recurrence.js';
import { incomeFrequencyFields, bindIncomeFrequency, frequencyLabel } from './income-ui.js';
import { createIncomeActions } from './income-actions.js';
import { supabase, clearLocalAuth, sessionStorageKey } from './supabase.js';
import { verifyEmptyMembership } from './session-recovery.js';
import { checkSpaceAccess, authTransition } from './session-guard.js';
import { recoveryMarker, renderPasswordRecovery } from './password-recovery.js';
import { expandExpenses, resolveExpenseOccurrence, expenseStatusLabels } from './expense-recurrence.js';
import {upcomingReminders,reminderNoticeKey} from './reminders.js';

initializeLanguage();
const today = new Date();
const money = n => new Intl.NumberFormat(state.settings.locale || 'pt-BR', { style: 'currency', currency: state.settings.currency || 'BRL' }).format((Number(n) || 0) / 100);
const monthKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
const monthName = d => new Intl.DateTimeFormat(uiLocale(),{month:'long',year:'numeric'}).format(d);
const iso = (day, offset=0) => { const d = new Date(today.getFullYear(),today.getMonth()+offset,day); return d.toISOString().slice(0,10); };
const sample = {expenses:[],income:[],settings:{salary_min:0,pay_frequency:'monthly',pay_day:5,currency:'EUR',locale:'pt-BR'}};
const demoStorageKey='meu-espaco-financeiro-demo-v2';
let state={...sample, expenses:[],income:[],incomeOverrides:{},occurrenceStatuses:{},expenseRevisions:{},settings:{...sample.settings}, page:'overview', month:monthKey(today), expenseView:'financial', user:null, workspace:'Meu espaço', role:'admin', demo:!supabase};
let bootPromise=null;
let recoveryUserId=recoveryMarker();
let recoveryLinkPending=new URLSearchParams(location.search).get('recovery')==='1';
function removeRecoveryUrl(){
  const url=new URL(location.href);
  if(url.searchParams.has('recovery')){
    url.searchParams.delete('recovery');url.hash='';
    history.replaceState(null,'',url.href);
  }
}
function showRecovery(){
  if(!state.user?.id||recoveryUserId!==state.user.id)return false;
  document.querySelectorAll('.modal-backdrop').forEach(el=>el.remove());
  renderPasswordRecovery({client:supabase,onComplete:async()=>{
    recoveryUserId=null;recoveryMarker(null);recoveryLinkPending=false;removeRecoveryUrl();
    // Password changes can invalidate the recovery session. Start a fresh login.
    state.user=null;
    try{await supabase.auth.signOut({scope:'local'})}catch{}
    if(!clearLocalAuth()){
      showStartup('Senha alterada. Não foi possível limpar a sessão local. Feche esta aba e abra o aplicativo novamente.',true);
      return;
    }
    location.replace(location.origin+'/?passwordUpdated=1');
  },onCancel:async()=>{
    const {error}=await supabase.auth.signOut({scope:'local'});
    if(error){const feedback=document.querySelector('#recovery-feedback');if(feedback)feedback.textContent=t('Não foi possível sair. Tente novamente.');return}
    recoveryUserId=null;recoveryMarker(null);removeRecoveryUrl();location.replace(location.origin);
  }});
  return true;
}
if(!supabase){try{const saved=JSON.parse(localStorage.getItem(demoStorageKey)||'null');if(saved){state={...state,...saved,settings:{...state.settings,...saved.settings},demo:true}}}catch{}}
function saveDemo(){if(supabase)return;try{localStorage.setItem(demoStorageKey,JSON.stringify({expenses:state.expenses,income:state.income,occurrenceStatuses:state.occurrenceStatuses,expenseRevisions:state.expenseRevisions,settings:state.settings}))}catch{}}
let toastTimer,renderVersion=0,reminderRefresh=null;
const shownReminderNotices=new Set();
const icons={overview:'◫',expenses:'▤',income:'↗',insights:'◌',members:'♧'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function currentDate(){const [y,m]=state.month.split('-').map(Number);return new Date(y,m-1,1)}
function incomeMonthRows(){return expandIncomeForMonth(state.income,state.incomeOverrides||{},state.month)}
function findIncomeRow(id){return incomeMonthRows().find(row=>row.id===id)||state.income.find(row=>row.id===id)}
function inRows(){return sortIncomeByDate(incomeMonthRows().filter(x=>(x.expected_date||'').startsWith(state.month)))}
function addDays(date,days){return new Date(date.getFullYear(),date.getMonth(),date.getDate()+days)}
function monthRows(){const weeks=weekWindows();if(!weeks.length)return[];const start=weeks[0].start,end=addDays(weeks.at(-1).start,7);return expandExpenses(state.expenses,start,end,state.occurrenceStatuses,state.expenseRevisions).filter(x=>expenseMonth(x.due_date)===state.month)}
function calendarRows(){const start=currentDate(),end=new Date(start.getFullYear(),start.getMonth()+1,1);return expandExpenses(state.expenses,start,end,state.occurrenceStatuses,state.expenseRevisions)}
function weekStartForDate(date){return addDays(date,-((date.getDay()-4+7)%7))}
function expenseMonth(dateString){const date=new Date(dateString+'T12:00:00');return monthKey(addDays(weekStartForDate(date),3))}
function weekRangeLabel(start,end){const fmt=d=>`${String(d.getDate()).padStart(2,'0')} ${new Intl.DateTimeFormat(uiLocale(),{month:'short'}).format(d).replace('.','')}`;const sameYear=start.getFullYear()===end.getFullYear();return `${fmt(start)}${sameYear?'':' '+start.getFullYear()} – ${fmt(end)}${sameYear?'':' '+end.getFullYear()}`}
function weekWindows(){const first=currentDate(),last=new Date(first.getFullYear(),first.getMonth()+1,0),daysFromThursday=(first.getDay()-4+7)%7;let start=addDays(first,-daysFromThursday);const weeks=[];while(start<=last){if(monthKey(addDays(start,3))===state.month)weeks.push({n:weeks.length+1,start,end:addDays(start,6)});start=addDays(start,7)}return weeks}
function weekNo(d){const date=new Date(d+'T12:00:00');return weekWindows().find(w=>date>=w.start&&date<addDays(w.start,7))?.n||0}
function toast(s){s=t(s);const el=document.querySelector('.toast');if(!el)return;el.textContent=t(s);el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2500)}
function currentReminders(){
  if(accessSuspended||(!state.demo&&(!state.user?.id||!state.spaceId)))return [];
  return upcomingReminders(state.expenses,new Date(),state.occurrenceStatuses,state.expenseRevisions);
}
function reminderDataSignature(expenses,occurrences,revisions){
  const sortObject=obj=>Object.fromEntries(Object.entries(obj).sort(([a],[b])=>a.localeCompare(b)));
  return JSON.stringify([
    expenses.slice().sort((a,b)=>a.id.localeCompare(b.id)),
    sortObject(occurrences),
    sortObject(Object.fromEntries(Object.entries(revisions).map(([id,rows])=>[id,rows.slice().sort((a,b)=>a.effective_date.localeCompare(b.effective_date))])))
  ]);
}
async function refreshReminderData(){
  if(!supabase||state.demo||!state.user?.id||!state.spaceId||accessSuspended||
    document.querySelector('.modal-backdrop')||savingExpenseStatuses.size)return true;
  if(reminderRefresh)return reminderRefresh;
  const userId=state.user.id,spaceId=state.spaceId,version=renderVersion;
  reminderRefresh=(async()=>{
    try{
      const [expenses,occurrences,revisions]=await Promise.all([
        supabase.from('expenses').select('*').eq('space_id',spaceId),
        supabase.from('expense_occurrences').select('*,expenses!inner(space_id)').eq('expenses.space_id',spaceId),
        supabase.from('expense_revisions').select('*,expenses!inner(space_id)').eq('expenses.space_id',spaceId)
      ]);
      if(expenses.error||occurrences.error||revisions.error)return false;
      if(state.user?.id!==userId||state.spaceId!==spaceId||renderVersion!==version||accessSuspended||
        document.querySelector('.modal-backdrop')||savingExpenseStatuses.size)return true;
      const statuses=Object.fromEntries((occurrences.data||[]).map(row=>[`${row.expense_id}:${row.occurrence_date}`,row]));
      const changes={};
      for(const row of revisions.data||[])(changes[row.expense_id]??=[]).push(row);
      const rows=expenses.data||[];
      const changed=reminderDataSignature(rows,statuses,changes)!==
        reminderDataSignature(state.expenses,state.occurrenceStatuses,state.expenseRevisions);
      if(changed){state.expenses=rows;state.occurrenceStatuses=statuses;state.expenseRevisions=changes;render()}
      return true;
    }catch{return false}
    finally{reminderRefresh=null}
  })();
  return reminderRefresh;
}
function reminderTiming(days){
  return days===0?bi('Vence hoje','Due today'):days===1?bi('Vence amanhã','Due tomorrow'):
    bi(`Vence em ${days} dias`,`Due in ${days} days`);
}
function syncReminderIndicator(){
  const trigger=document.querySelector('[data-action="notifications"]');
  if(!trigger||accessSuspended)return;
  const rows=currentReminders(),badge=trigger.querySelector('.reminder-badge');
  const count=rows.length+(guidedNoticeUser===state.user?.id?guidedNoticeCount:0);
  badge.hidden=!count;badge.textContent=count>99?'99+':String(count);
  trigger.setAttribute('aria-label',bi(`Notificações, ${count} avisos`,`Notifications, ${count} notices`));
  void refreshGuidedNoticeCount();
  const checkpoints=rows.filter(row=>row.daysUntil===3||row.daysUntil===1);
  if(!checkpoints.length||document.visibilityState==='hidden')return;
  const key=reminderNoticeKey(state.user?.id,state.spaceId);
  if(shownReminderNotices.has(key))return;
  try{
    if(sessionStorage.getItem(key))return;
    sessionStorage.setItem(key,'shown');
  }catch{}
  shownReminderNotices.add(key);
  toast(bi(`${checkpoints.length} conta(s) com vencimento próximo. Abra as notificações.`,
    `${checkpoints.length} bill(s) due soon. Open notifications.`));
}
async function showReminders(){
  const refreshed=await refreshReminderData();
  const trigger=document.querySelector('[data-action="notifications"]');
  if(!trigger||accessSuspended||document.querySelector('.modal-backdrop'))return;
  const rows=currentReminders();
  const body=html`<p class="reminder-intro">Lembretes de 3 dias e 1 dia antes do vencimento, incluindo contas que vencem hoje.</p>
    ${refreshed?'':html`<p class="reminder-intro" role="status">Não foi possível atualizar os lembretes. Confira sua conexão e tente novamente.</p>`}
    ${rows.length?html`<ul class="reminder-list">${rows.map((row,index)=>html`<li class="reminder-item">
      <div><strong>${esc(row.description)}</strong><small>${reminderTiming(row.daysUntil)} · ${new Intl.DateTimeFormat(uiLocale(),{day:'2-digit',month:'short',year:'numeric'}).format(new Date(row.due_date+'T12:00:00'))}</small>
      <span class="reminder-amount">${money(row.amount)}</span></div>
      ${state.role!=='viewer'?html`<button type="button" class="outline-btn" data-reminder-edit="${index}">Editar</button>`:''}
    </li>`).join('')}</ul>`:'<p class="reminder-empty">'+bi('Nenhum vencimento com lembrete nos próximos 3 dias.','No enabled reminders due in the next 3 days.')+'</p>'}`;
  openModal('Lembretes de vencimento',body,'Fechar',()=>close());
  const backdrop=document.querySelector('.modal-backdrop:last-of-type');
  function close(){backdrop.remove();trigger?.focus()}
  if(supabase&&state.user&&!state.demo){
    backdrop.querySelector('.modal-actions').insertAdjacentHTML('beforebegin',html`<button type="button" class="outline-btn deletion-link" id="open-guided-notices">${bi('Titularidade e avisos','Ownership and notices')}</button>`);
    backdrop.querySelector('#open-guided-notices').onclick=()=>{close();void openGuidedDeletion()};
  }
  backdrop.classList.add('reminder-backdrop');
  backdrop.querySelector('.modal-actions .outline-btn')?.remove();
  backdrop.querySelectorAll('[data-action="close-modal"]').forEach(button=>button.onclick=close);
  backdrop.querySelectorAll('[data-reminder-edit]').forEach(button=>button.onclick=()=>{
    const row=rows[Number(button.dataset.reminderEdit)];if(!row)return;
    close();openExpenseEdit(row.id,row);
  });
  backdrop.addEventListener('keydown',event=>{
    if(event.key==='Escape'){event.preventDefault();close();return}
    if(event.key!=='Tab')return;
    const focusable=[...backdrop.querySelectorAll('button:not([disabled]), [href], input:not([disabled])')];
    if(!focusable.length)return;
    if(event.shiftKey&&document.activeElement===focusable[0]){event.preventDefault();focusable.at(-1).focus()}
    else if(!event.shiftKey&&document.activeElement===focusable.at(-1)){event.preventDefault();focusable[0].focus()}
  });
  backdrop.addEventListener('click',event=>{if(event.target===backdrop)trigger?.focus()});
  backdrop.querySelector('.close-modal')?.focus();
}
function total(rows,key='amount'){return rows.reduce((a,x)=>a+(Number(x[key])||0),0)}
function nav(){return html`<aside class="sidebar"><div class="brand"><img class="brand-mark" src="/brand/icon.svg" alt="" aria-hidden="true"><div><b>Meu Espaço</b><small>Finanças compartilhadas</small></div></div><button type="button" class="space-select" data-action="switch-space"><div class="space-avatar">${esc(state.workspace.slice(0,2).toUpperCase())}</div><div><b>${esc(state.workspace)}</b><small>Espaço compartilhado</small></div><span class="chev">⌄</span></button><div class="nav-label">MENU</div><nav>${[['overview','Visão geral'],['expenses','Contas e despesas'],['income','Receitas'],['insights','Análise de gastos'],['members','Pessoas']].map(([p,l])=>html`<button class="nav-item ${state.page===p?'active':''}" data-page="${p}"><span class="nav-icon">${icons[p]}</span>${t(l)}${p==='expenses'?html`<span class="nav-count">${monthRows().filter(x=>x.status==='pending'&&!x.recurrenceOccurrence).length}</span>`:''}</button>`).join('')}</nav><div class="sidebar-bottom"><div class="tip-card"><div class="tip-icon">✳</div><b>Pequenos passos,<br>mais clareza.</b><p>Seu panorama financeiro está tomando forma.</p></div><button class="profile" data-action="profile"><div class="avatar">${state.user?.email?.slice(0,1).toUpperCase()||'L'}</div><div><b>${esc(state.user?.email?.split('@')[0]||'Minha conta')}</b><small>${state.role==='admin'?t('Administrador'):state.role==='viewer'?t('Visualizador'):t('Editor')}</small></div><span>···</span></button></div></aside>`}
function topbar(){return html`<header class="topbar"><div class="mobile-brand"><img class="brand-mark" src="/brand/icon.svg" alt="" aria-hidden="true"><div><b>Meu Espaço</b><small>Finanças compartilhadas</small></div></div><div class="top-actions">${languagePicker()}<button type="button" class="icon-btn reminder-trigger" aria-label="Notificações de vencimento" data-action="notifications"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 20a2 2 0 0 0 4 0"/></svg><span class="reminder-badge" hidden></span></button><button class="avatar top-avatar" data-action="profile" aria-label="Sua conta">${state.user?.email?.slice(0,1).toUpperCase()||'L'}</button></div></header>`}
function selectMonth(){return html`<label class="month-control"><span>PERÍODO</span><button data-action="prev-month">‹</button><b>${monthName(currentDate())}</b><button data-action="next-month">›</button></label><label class="currency-control"><span>MOEDA</span><select class="currency-select" aria-label="Moeda de exibição"><option value="EUR" ${state.settings.currency==='EUR'?'selected':''}>€ EUR</option><option value="BRL" ${state.settings.currency==='BRL'?'selected':''}>R$ BRL</option><option value="USD" ${state.settings.currency==='USD'?'selected':''}>$ USD</option></select></label>`}
function chartBars(){
  const rows=monthRows(),weeks=weekWindows().map(w=>({...w,rows:rows.filter(x=>weekNo(x.due_date)===w.n)}));
  return renderWeeklyChart(weeks,{total,money,rangeLabel:weekRangeLabel});
}
function categoryChart(){const rows=monthRows(), cats=[...new Set(rows.map(x=>x.category))].map(c=>({name:c,value:total(rows.filter(x=>x.category===c))})).sort((a,b)=>b.value-a.value);const colors=['#708c69','#e2a35a','#6f8796','#c98974','#a49bc3','#d1c5a5'];return html`<div class="category-list">${cats.slice(0,5).map((c,i)=>html`<div class="category-line"><span class="cat-dot" style="background:${colors[i]} "></span><span>${esc(t(c.name))}</span><b>${money(c.value)}</b><div class="cat-track"><i style="width:${Math.max(5,c.value/Math.max(1,total(rows))*100)}%;background:${colors[i]}"></i></div></div>`).join('')}</div>`}
function dashboard(){return renderPlanningDashboard({state,money,esc,selectMonth,calendarRows,monthName,currentDate,total,billRow,incomeRows:incomeMonthRows()})}
document.addEventListener('click',event=>{
  if(!event.target.closest('[data-balance-projection]'))return;
  state.includeExpectedIncome=!state.includeExpectedIncome;
  render();
  document.querySelector('[data-balance-projection]')?.focus();
});
function billRow(x){
  const d=new Date(x.due_date+'T12:00:00'),day=String(d.getDate()).padStart(2,'0'),mon=new Intl.DateTimeFormat(uiLocale(),{month:'short'}).format(d).replace('.','');
  const status=expenseStatusLabels[x.status]?x.status:'pending';
  const actions=[['paid','✓','Marcar como pago'],['awaiting','!','Marcar como aguardando débito'],['pending','×','Marcar como pendente']].map(([value,icon,label])=>html`<button type="button" class="expense-status-button ${value} ${status===value?'selected':''}" data-expense-status="${value}" data-expense-id="${esc(x.id)}" aria-label="${t(label)}: ${esc(x.description)}" title="${t(label)}" aria-pressed="${status===value}" ${state.role==='viewer'?'disabled':''}>${icon}</button>`).join('');
  const frequency={weekly:'semanal',monthly:'mensal',annual:'anual'}[x.recurrence];
  return html`<div class="bill-row"><div class="date-tile"><b>${day}</b><small>${mon}</small></div><div class="bill-icon ${x.essential?'ess':'fun'}">${x.essential?'◈':'✳'}</div><div class="bill-info"><b>${esc(x.description)}</b><small>${esc(t(x.category))} ${frequency?'· '+t('recorrência '+frequency):x.reminder?'· '+t('lembrete ativado'):''}</small></div><b class="bill-amount">${money(x.amount)}</b><span class="status ${status}">${t(expenseStatusLabels[status])}</span><div class="expense-status-actions" aria-label="Alterar situação">${actions}<button type="button" class="expense-status-button edit" data-expense-edit="${esc(x.id)}" aria-label="Editar ${esc(x.description)}" title="Editar despesa" ${state.role==='viewer'?'disabled':''}>✎</button></div></div>`;
}
function expensesPage(){
  const financial=state.expenseView==='financial';
  const rows=financial?monthRows():calendarRows();
  const hasRecurring=rows.some(x=>x.recurring);
  const weeks=financial?weekWindows().map(w=>({...w,rows:rows.filter(x=>weekNo(x.due_date)===w.n)})).filter(w=>w.rows.length):[];
  const content=financial
    ? html`<section class="panel weekly-panel"><div class="panel-head"><div><h2>Contas por semana</h2><p>Períodos de quinta a quarta, alinhados ao pagamento semanal</p></div><span class="legend"><i></i> Valor semanal</span></div><div class="weekly-chart">${chartBars()}</div></section><div class="week-groups">${weeks.map(w=>html`<section class="panel week-card"><div class="week-head"><div class="week-number">0${w.n}</div><div><h2>Semana ${w.n}</h2><p>${weekRangeLabel(w.start,w.end)} • ${w.rows.length} ${w.rows.length===1?t('conta'):t('contas')}</p></div><b>${money(total(w.rows))}</b></div><div class="bill-list">${w.rows.sort((a,b)=>a.due_date.localeCompare(b.due_date)).map(x=>billRow(x)).join('')}</div></section>`).join('')||markup('<div class="empty">Nenhuma despesa neste período financeiro.</div>')}</div>`
    : html`<section class="panel list-panel"><div class="panel-head"><div><h2>Contas do mês</h2><p>Vencimentos de ${monthName(currentDate())}, em ordem de data</p></div></div><div class="bill-list">${rows.slice().sort((a,b)=>a.due_date.localeCompare(b.due_date)).map(x=>billRow(x)).join('')||markup('<div class="empty">Nenhuma despesa neste mês.</div>')}</div></section>`;
  return html`<div class="page-heading"><div><div class="eyebrow">ORGANIZAÇÃO</div><h1>Contas e despesas</h1><p>Acompanhe vencimentos e mantenha tudo em dia.</p></div><div class="heading-right">${selectMonth()}<button class="primary-btn" data-action="quick-add">＋ Nova despesa</button></div></div><div class="expense-view-switch"><span>VISUALIZAR POR</span><div class="expense-view-tabs" role="tablist" aria-label="Organização das despesas"><button role="tab" aria-pressed="${financial}" class="${financial?'active':''}" data-action="expense-view-financial">Ciclos financeiros</button><button role="tab" aria-pressed="${!financial}" class="${!financial?'active':''}" data-action="expense-view-calendar">Mês calendário</button></div></div><p class="recurrence-note">✓ Pago · ! Aguardando débito · × Pendente. Use os botões de cada conta para alterar sua situação.${hasRecurring?t(' Cada ocorrência da série tem situação individual.'):''}</p><div class="summary-strip expense-summary"><div><span>Despesas no período</span><b>${money(total(rows))}</b></div><div><span>Contas</span><b>${rows.length}</b></div><div><span>Pendentes</span><b>${rows.filter(x=>x.status==='pending').length}</b></div><div><span>Aguardando débito</span><b>${rows.filter(x=>x.status==='awaiting').length}</b></div><div><span>Pagas</span><b>${rows.filter(x=>x.status==='paid').length}</b></div></div>${content}`
}function incomePage(){const rows=inRows();return html`<div class="page-heading"><div><div class="eyebrow">ENTRADAS</div><h1>Receitas</h1><p>Veja o que está previsto e o que já entrou.</p></div><div class="heading-right">${selectMonth()}<button class="primary-btn" data-action="add-income">＋ Nova receita</button></div></div><section class="metric-grid income-metrics"><article class="metric-card"><div class="metric-head"><span>Previsão salarial mínima</span><span class="metric-symbol green">◎</span></div><div class="metric-value">${money(state.settings.salary_min)}</div><div class="metric-foot">Recebimento ${state.settings.pay_frequency==='weekly'?'semanal':'mensal'} • dia ${state.settings.pay_day}</div><button class="mini-edit" data-action="settings">Editar previsão ↗</button></article><article class="metric-card"><div class="metric-head"><span>Recebido no período</span><span class="metric-symbol green">↗</span></div><div class="metric-value">${money(total(rows.filter(x=>x.status==='received'),'received_amount'))}</div><div class="metric-foot">${rows.filter(x=>x.status==='received').length} ${t('fontes confirmadas')}</div></article><article class="metric-card"><div class="metric-head"><span>A receber</span><span class="metric-symbol orange">◷</span></div><div class="metric-value">${money(rows.filter(x=>x.status!=='received').reduce((a,x)=>a+x.expected_amount,0))}</div><div class="metric-foot">${rows.filter(x=>x.status!=='received').length} ${t('receitas previstas')}</div></article></section><section class="panel table-panel"><div class="panel-head"><div><h2>Fontes de receita</h2><p>Previsão e recebimentos de ${monthName(currentDate())}. Valores informados são preservados ao mudar a situação.</p></div></div><div class="table-head"><span>FONTE</span><span>DATA PREVISTA</span><span>PREVISTO</span><span>RECEBIDO</span><span>SITUAÇÃO</span><span></span></div>${rows.map(x=>html`<div class="income-row"><div><span class="income-icon">↗</span><b>${esc(x.source)}<small class="income-destination">${esc(frequencyLabel(x))} · Destino · ${esc(allocationLabel(x))}</small></b></div><span>${new Date(x.expected_date+'T12:00:00').toLocaleDateString(uiLocale())}</span><b>${money(x.expected_amount)}</b><b>${money(x.received_amount)}</b><span class="status ${x.status==='received'?'paid':'pending'}">${x.status==='received'?t('Recebido'):t('Previsto')}</span><div class="income-actions">${x.recurrenceParentId?html`<button type="button" class="expense-status-button" data-income-series="${esc(x.recurrenceParentId)}" title="Configurar série" aria-label="Configurar série" ${state.role==='viewer'?'disabled':''}>↻</button>`:''}<button type="button" class="expense-status-button edit" data-income-edit="${esc(x.id)}" title="Editar receita" aria-label="Editar receita" ${state.role==='viewer'?'disabled':''}>✎</button><button type="button" class="expense-status-button ${x.status==='received'?'pending':'paid'} selected" data-income-status="${x.status==='received'?'expected':'received'}" data-income-id="${esc(x.id)}" title="${x.status==='received'?t('Marcar como previsto'):t('Confirmar recebimento')}" aria-label="${x.status==='received'?t('Marcar como previsto'):t('Confirmar recebimento')}" ${state.role==='viewer'?'disabled':''}>${x.status==='received'?'↶':'✓'}</button></div></div>`).join('')||markup('<div class="empty">Nenhuma receita neste período.</div>')}</section>`}
function insightsPage(){const rows=monthRows().filter(x=>!isInvestment(x)), non=rows.filter(x=>!x.essential), byCat=[...new Set(non.map(x=>x.category))].map(c=>({c,v:total(non.filter(x=>x.category===c))})).sort((a,b)=>b.v-a.v);const top=byCat[0];return html`<div class="page-heading"><div><div class="eyebrow">CLAREZA FINANCEIRA</div><h1>Análise de gastos</h1><p>Pistas sobre gastos de consumo. Investimentos ficam fora desta análise.</p></div><div class="heading-right">${selectMonth()}</div></div><section class="insight-hero"><div class="insight-orb">✳</div><div><div class="eyebrow">UM PONTO DE ATENÇÃO</div><h2>${top?bi(`Você registrou ${money(top.v)} em ${esc(top.c.toLowerCase())}.`,`You recorded ${money(top.v)} in ${esc(t(top.c).toLowerCase())}.`):t('Seus dados estão começando a aparecer.')}</h2><p>${top?bi(`Essa categoria está marcada como não essencial em ${non.filter(x=>x.category===top.c).length} lançamento(s) deste período. Revise assinaturas e compras dessa categoria para identificar algo que não está usando.`,`This category is marked non-essential in ${non.filter(x=>x.category===top.c).length} transactions this period. Review subscriptions and purchases for items you no longer use.`):t('Registre receitas e despesas para receber uma análise descritiva das categorias.')}</p><small>${bi(`Esta observação usa apenas ${rows.length} lançamento(s) de ${monthName(currentDate())} e não é aconselhamento financeiro profissional.`,`This observation uses only ${rows.length} transactions from ${monthName(currentDate())} and is not professional financial advice.`)}</small></div></section><div class="insight-grid"><article class="panel"><div class="panel-head"><div><h2>Não essenciais</h2><p>Marcadas como opcionais nos lançamentos</p></div><span class="big-insight">${money(total(non))}</span></div>${non.map(x=>html`<div class="insight-row"><span class="insight-dot"></span><div><b>${esc(x.description)}</b><small>${esc(t(x.category))}</small></div><strong>${money(x.amount)}</strong></div>`).join('')||markup('<div class="empty">Nenhum lançamento não essencial.</div>')}</article><article class="panel"><div class="panel-head"><div><h2>Composição do mês</h2><p>Essenciais e não essenciais</p></div></div><div class="composition"><div class="composition-number">${Math.round(total(non)/Math.max(total(rows),1)*100)}<small>%</small></div><p>das despesas estão marcadas como não essenciais</p><div class="composition-bar"><i style="width:${total(non)/Math.max(total(rows),1)*100}%"></i></div><div class="composition-legend"><span><i></i> Essenciais ${money(total(rows.filter(x=>x.essential)))}</span><span><i></i> Opcionais ${money(total(non))}</span></div></div></article></div>`}
const {refreshMembers,inviteModal,handleMemberAction}=createMembersActions({getState:()=>state,supabase,openModal,esc,render,toast});
function membersPage(){return renderMembersPage(state,esc)}
function spaceSwitchModal(){
  if(!state.spaces?.length){toast('Nenhum espaço disponível.');return}
  openModal('Escolher espaço',html`<form id="space-switch-form" class="form-grid"><label class="full">Espaço
    <select name="space">${state.spaces.map(m=>html`<option value="${esc(m.space_id)}" ${m.space_id===state.spaceId?'selected':''}>${esc(m.spaces?.name||'Meu espaço')}</option>`).join('')}</select>
    </label></form>`,'Abrir espaço',()=>{
    const id=document.querySelector('#space-switch-form').elements.space.value;
    if(!state.spaces.some(m=>m.space_id===id))return;
    rememberSpace(state.user.id,id);location.reload();
  });
}
function navigatePage(page){state.page=page;render();if(page==='members')refreshMembers()}
function render(){renderVersion++;const pages={overview:dashboard,expenses:expensesPage,income:incomePage,insights:insightsPage,members:membersPage};document.querySelector('#app').innerHTML=html`${nav()}<main class="main-area">${topbar()}<div class="page-content">${pages[state.page]()}<footer><button class="privacy-link" data-action="privacy">Privacidade e dados</button> · Feito para trazer mais clareza ao dia a dia <span>✳</span> <small>${state.demo?t('Modo demonstração'):t('Conectado com segurança')}</small></footer></div></main><nav class="mobile-nav">${[['overview','Início'],['expenses','Contas'],['income','Receitas'],['insights','Análise'],['members','Pessoas']].map(([p,l])=>html`<button data-page="${p}" class="${state.page===p?'active':''}"><span>${icons[p]}</span>${t(l)}</button>`).join('')}</nav><div class="toast" role="status" aria-live="polite"></div>`;bind();syncReminderIndicator()}
function openModal(title,body,save='Salvar',onSave=saveModal){title=t(title);save=t(save);document.body.insertAdjacentHTML('beforeend',html`<div class="modal-backdrop" data-action="close-modal"><section class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>${title}</h2><button class="close-modal" data-action="close-modal">×</button></div>${body}<div class="modal-actions"><button class="outline-btn" data-action="close-modal">Cancelar</button><button class="primary-btn" data-action="modal-save">${save}</button></div></section></div>`);const backdrop=document.querySelector('.modal-backdrop:last-of-type');backdrop.querySelector('[data-action="modal-save"]').onclick=onSave;backdrop.querySelectorAll('[data-action="close-modal"]').forEach(button=>button.onclick=()=>backdrop.remove());backdrop.addEventListener('click',e=>{if(e.target===backdrop)backdrop.remove()})}
function expenseModal(){openModal('Adicionar despesa',html`<form id="expense-form" class="form-grid"><label class="full">Descrição<input required name="description" placeholder="Ex.: Poupança, ações ou corretora" /></label><label>Valor<input required name="amount" inputmode="decimal" placeholder="0,00" /></label><label>Categoria<select name="category"><option>Alimentação</option><option>Mercado</option><option>Moradia</option><option>Contas básicas</option><option>Financiamentos</option><option>Transporte</option><option>Saúde</option><option>Assinaturas</option><option value="${investmentCategory}">${t(investmentCategory)}</option><option>Lojas</option><option>Outros</option></select></label><label class="due-date-field">Vencimento<input required type="date" name="due_date" value="${iso(today.getDate())}" /></label><label>Recorrência<select name="recurrence"><option value="once">Pontual</option><option value="monthly">Mensal</option><option value="weekly">Semanal — a cada 7 dias</option><option value="annual">Anual</option></select></label><label class="check-label"><input type="checkbox" name="essential" checked /> Despesa essencial</label><label class="check-label"><input type="checkbox" name="reminder" /> Lembrar 3 dias e 1 dia antes</label><label class="check-label"><input type="checkbox" name="paid" /> Já foi paga</label><label>Data do pagamento, se paga<input type="date" name="paid_date" value="${localDate()}" /></label></form><p class="modal-hint">Para investimentos, informe o tipo e o destino na descrição. A recorrência mensal usa o dia deste vencimento. Em meses curtos, usa o último dia. Você pode editar uma ocorrência ou as próximas pelo lápis.</p>`)}
function incomeModal(income=null,desiredStatus=null){
  if(state.role==='viewer')return;
  const amountText=value=>value==null?'':(Number(value)/100).toFixed(2).replace('.',',');
  const status=desiredStatus||income?.status||'expected';
  openModal(income?'Editar receita':'Adicionar receita',html`<form id="income-form" class="form-grid">
    <label class="full">Fonte de renda<input required maxlength="160" name="source" value="${esc(income?.source||'')}" placeholder="Ex.: Salário, freelance" ${income?.recurrenceParentId?'readonly':''}></label>
    <label>Valor previsto<input required name="expected_amount" inputmode="decimal" value="${amountText(income?.expected_amount)}" placeholder="0,00"></label>
    <label>Valor recebido<input name="received_amount" inputmode="decimal" value="${amountText(income?.received_amount)}" placeholder="0,00"></label>
    <label>Data prevista<input required type="date" name="expected_date" value="${income?.expected_date||state.month+'-20'}"></label>
    ${incomeFrequencyFields(income)}
    ${incomePlanningFields(income,state.month+"-20")}
    <label class="check-label"><input type="checkbox" name="received" ${status==='received'?'checked':''}> Recebimento confirmado</label>
  </form><p class="modal-hint">O valor recebido é mantido ao mudar a situação. Ele entra no total quando o recebimento está confirmado.</p>`,
  income?'Salvar alterações':'Salvar',()=>saveIncome(income));
  const form=document.querySelector('#income-form');
  if(desiredStatus==='received'&&!form.elements.received_date.value)form.elements.received_date.value=localDate();
  bindIncomePlanning(form);
  bindIncomeFrequency(form,!income);
}
function parseIncomeAmount(value){
  let text=String(value??'').trim().replace(/\s/g,'');
  if(!text)return null;
  if(!/^\d+(?:[.,]\d+)*$/.test(text))return null;
  const last=Math.max(text.lastIndexOf(','),text.lastIndexOf('.'));
  let whole=text,decimal='';
  if(last>=0){
    const tail=text.length-last-1;
    if(tail===1||tail===2){whole=text.slice(0,last);decimal=text.slice(last+1)}
    else if(tail!==3)return null;
  }
  if(!/^\d+(?:[.,]\d{3})*$/.test(whole))return null;
  const amount=Number(whole.replace(/[.,]/g,'')+decimal.padEnd(2,'0'));
  return Number.isSafeInteger(amount)?amount:null;
}
const {saveIncome,setIncomeStatus,incomeSeriesModal,loadIncomeOverrides}=createIncomeActions({getState:()=>state,supabase,persist,parseIncomeAmount,incomeModal,findIncomeRow,openModal,esc,saveDemo,render,toast});
function settingsModal(){openModal('Configurar espaço',html`<form id="settings-form" class="form-grid"><label class="full">Nome do espaço<input required maxlength="80" name="space_name" value="${esc(state.workspace)}"></label><label>Previsão salarial mínima<input name="salary_min" inputmode="decimal" value="${(state.settings.salary_min/100).toFixed(2).replace('.',',')}" /></label><label>Frequência<select name="pay_frequency"><option value="monthly" ${state.settings.pay_frequency==='monthly'?'selected':''}>Mensal</option><option value="weekly" ${state.settings.pay_frequency==='weekly'?'selected':''}>Semanal</option></select></label><label>Dia do recebimento<input type="number" min="1" max="28" name="pay_day" value="${state.settings.pay_day}" /></label><label>Moeda<select name="currency"><option value="EUR" ${state.settings.currency==='EUR'?'selected':''}>EUR — Euro</option><option value="BRL" ${state.settings.currency==='BRL'?'selected':''}>BRL — Real</option><option value="USD" ${state.settings.currency==='USD'?'selected':''}>USD — Dólar</option></select></label></form><p class="modal-hint">A moeda atualiza todos os valores apresentados no espaço. As semanas usam o dia de recebimento como âncora.</p>`)}

function cents(v){return Math.round(Number(String(v||'0').replace(/\./g,'').replace(',','.'))*100)||0}
async function persist(table,row){if(!supabase||state.demo)return {error:null};return await supabase.from(table).insert({...row,space_id:state.spaceId})}
async function loadOccurrenceStatuses(){
  if(!supabase||!state.spaceId)return;
  const [occurrences,revisions]=await Promise.all([
    supabase.from('expense_occurrences').select('*,expenses!inner(space_id)').eq('expenses.space_id',state.spaceId),
    supabase.from('expense_revisions').select('*,expenses!inner(space_id)').eq('expenses.space_id',state.spaceId)
  ]);
  if(occurrences.error||revisions.error)throw occurrences.error||revisions.error;
  state.occurrenceStatuses=Object.fromEntries((occurrences.data||[]).map(row=>[`${row.expense_id}:${row.occurrence_date}`,row]));
  state.expenseRevisions={};
  for(const row of revisions.data||[])(state.expenseRevisions[row.expense_id]??=[]).push(row);
}
const savingExpenseStatuses=new Set();
function occurrencePayload(expense,date,status,extra={}){
  return {expense_id:expense.id,occurrence_date:date,status,updated_at:new Date().toISOString(),...(state.user?{updated_by:state.user.id}:{}),...extra};
}
function expenseFields(row){return {description:row.description,amount:row.amount,category:row.category,essential:row.essential,reminder:row.reminder}}
async function setExpenseStatus(id,status,paidDate=null){
  if(!Object.prototype.hasOwnProperty.call(expenseStatusLabels,status)||state.role==='viewer'||savingExpenseStatuses.has(id))return;
  const [expenseId,occurrenceDate]=id.split('::');
  const expense=state.expenses.find(row=>row.id===expenseId);
  if(!expense)return;
  const resolved=occurrenceDate?resolveExpenseOccurrence(expense,occurrenceDate,state.occurrenceStatuses,state.expenseRevisions):null;
  const payload=occurrenceDate?occurrencePayload(expense,occurrenceDate,status,{...expenseFields(resolved),paid_date:status==='paid'?paidDate:null}):null;
  savingExpenseStatuses.add(id);
  try{
    if(supabase&&!state.demo){
      const result=occurrenceDate
        ? await supabase.from('expense_occurrences').upsert(payload,{onConflict:'expense_id,occurrence_date'}).select('status').single()
        : await supabase.from('expenses').update({status,paid_date:status==='paid'?paidDate:null}).eq('id',expenseId).eq('space_id',state.spaceId).select('id').single();
      if(result.error)throw result.error;
    }
    if(occurrenceDate){
      const key=`${expenseId}:${occurrenceDate}`,previous=state.occurrenceStatuses[key];
      state.occurrenceStatuses[key]={...(typeof previous==='object'?previous:{}),...payload};
    }
    else {expense.status=status;expense.paid_date=status==='paid'?paidDate:null;}
    saveDemo();render();toast(`Situação atualizada para ${t(expenseStatusLabels[status])}`);return true;
  }catch{toast('Não foi possível atualizar a situação. Confira sua conexão e permissão.');return false}
  finally{savingExpenseStatuses.delete(id)}
}
function requestExpenseStatus(id,status){
  if(status!=='paid'){setExpenseStatus(id,status);return}
  const row=[...monthRows(),...calendarRows()].find(r=>r.id===id);
  openModal('Confirmar pagamento',html`<form id="payment-date-form" class="form-grid"><label class="full">Data do pagamento<input type="date" name="paid_date" required value="${row?.paid_date||localDate()}"></label></form><p class="modal-hint">Esta data será usada no fluxo de caixa.</p>`,'Confirmar',async()=>{
    const form=document.querySelector('#payment-date-form');
    if(!form.reportValidity())return;
    if(await setExpenseStatus(id,status,form.elements.paid_date.value))document.querySelector('.modal-backdrop')?.remove();
  });
}
function openExpenseEdit(id,reminderRow=null){
  if(state.role==='viewer')return;
  const row=reminderRow||[...monthRows(),...calendarRows()].find(item=>item.id===id);
  if(!row)return;
  const source=state.expenses.find(item=>item.id===(row.recurrenceParentId||row.id));
  if(!source)return;
  const categories=['Alimentação','Mercado','Moradia','Contas básicas','Financiamentos','Transporte','Saúde','Assinaturas',investmentCategory,'Lojas','Outros'];
  if(!categories.includes(row.category))categories.push(row.category);
  openModal('Editar despesa',html`<form id="edit-expense-form" class="form-grid">
    ${row.recurring?html`<label class="full">Aplicar a<select name="scope"><option value="one">Somente esta ocorrência</option><option value="future">Esta e as próximas</option><option value="end">Encerrar após esta ocorrência</option>${source.recurrence_end_date?markup('<option value="resume">Retomar recorrência</option>'):''}</select></label>`:''}
    <label class="full">Descrição<input required maxlength="160" name="description" value="${esc(row.description)}"></label>
    <label>Valor<input required inputmode="decimal" name="amount" value="${(row.amount/100).toFixed(2).replace('.',',')}"></label>
    <label>Categoria<select name="category">${categories.map(c=>html`<option ${c===row.category?'selected':''}>${esc(c)}</option>`).join('')}</select></label>
    <label class="due-date-field">Vencimento<input required type="date" name="due_date" value="${row.due_date}"></label>
    <label class="check-label"><input type="checkbox" name="essential" ${row.essential?'checked':''}> Despesa essencial</label>
    <label class="check-label"><input type="checkbox" name="reminder" ${row.reminder?'checked':''}> Lembrar 3 dias e 1 dia antes</label>
  </form><p class="modal-hint">Alterações nas próximas ocorrências mantêm o dia da série. Para mudar uma data específica, escolha somente esta ocorrência. Pagamentos já registrados são preservados.</p>`,
  'Salvar',()=>saveExpenseEdit(row,source));
  const form=document.querySelector('#edit-expense-form');
  form.elements.scope?.addEventListener('change',()=>{
    const scope=form.elements.scope.value;
    form.elements.due_date.disabled=scope!=='one';
    for(const name of ['description','amount','category','essential','reminder'])form.elements[name].disabled=['end','resume'].includes(scope);
  });
}
async function saveExpenseEdit(row,source){
  const form=document.querySelector('#edit-expense-form');
  if(!form||!form.reportValidity())return;
  const data=Object.fromEntries(new FormData(form)),scope=data.scope||'one';
  const fields={description:data.description?.trim(),amount:cents(data.amount),category:data.category,essential:form.elements.essential.checked,reminder:form.elements.reminder.checked};
  if(!['end','resume'].includes(scope)&&(!fields.description||fields.amount<=0)){toast('Informe descrição e valor válidos');return}
  const button=document.querySelector('.modal [data-action="modal-save"]');
  if(button.disabled)return;
  button.disabled=true;
  const remote=async (request)=>{const result=await request;if(result.error)throw result.error;return result.data};
  try{
    if(scope==='end'||scope==='resume'){
      const end=scope==='end'?row.scheduledDate:null;
      if(supabase&&!state.demo)await remote(supabase.from('expenses').update({recurrence_end_date:end}).eq('id',source.id).eq('space_id',state.spaceId).select('id').single());
      source.recurrence_end_date=end;
    }else if(!row.recurring){
      const update={...fields,due_date:data.due_date};
      if(supabase&&!state.demo)await remote(supabase.from('expenses').update(update).eq('id',source.id).eq('space_id',state.spaceId).select('id').single());
      Object.assign(source,update);
    }else if(scope==='one'){
      const payload=occurrencePayload(source,row.scheduledDate,row.status,{...fields,paid_date:row.paid_date||null,due_date_override:data.due_date===row.scheduledDate?null:data.due_date});
      if(supabase&&!state.demo)await remote(supabase.from('expense_occurrences').upsert(payload,{onConflict:'expense_id,occurrence_date'}).select('expense_id').single());
      state.occurrenceStatuses[`${source.id}:${row.scheduledDate}`]=payload;
    }else{
      // Snapshot paid occurrences before changing the series.
      const paidDates=new Set();
      if(source.status==='paid'&&source.due_date>=row.scheduledDate)paidDates.add(source.due_date);
      for(const [key,value] of Object.entries(state.occurrenceStatuses)){
        const record=typeof value==='string'?{status:value}:value;
        if(key.startsWith(source.id+':')&&record.status==='paid'){
          const date=key.slice(source.id.length+1);
          if(date>=row.scheduledDate)paidDates.add(date);
        }
      }
      const snapshots=[...paidDates].map(date=>{
        const resolved=resolveExpenseOccurrence(source,date,state.occurrenceStatuses,state.expenseRevisions);
        if(resolved.status!=='paid')return null;
        return occurrencePayload(source,date,'paid',{...expenseFields(resolved),paid_date:resolved.paid_date||null,due_date_override:resolved.due_date===date?null:resolved.due_date});
      }).filter(Boolean);
      let revision={expense_id:source.id,effective_date:row.scheduledDate,updated_at:new Date().toISOString(),...fields};
      if(supabase&&!state.demo)revision=await remote(supabase.rpc('save_expense_future',{
        p_expense:source.id,p_effective:row.scheduledDate,p_description:fields.description,p_amount:fields.amount,
        p_category:fields.category,p_essential:fields.essential,p_reminder:fields.reminder
      }));
      for(const record of snapshots)state.occurrenceStatuses[`${source.id}:${record.occurrence_date}`]=record;
      for(const [key,record] of Object.entries(state.occurrenceStatuses)){
        if(!key.startsWith(source.id+':')||key.slice(source.id.length+1)<row.scheduledDate||!record||typeof record!=='object'||record.status==='paid')continue;
        state.occurrenceStatuses[key]={...record,description:null,amount:null,category:null,essential:null,reminder:null,updated_at:revision.updated_at};
      }
      const revisions=state.expenseRevisions[source.id]||[];
      state.expenseRevisions[source.id]=[...revisions.filter(r=>r.effective_date!==row.scheduledDate),revision];
    }
    saveDemo();document.querySelector('.modal-backdrop')?.remove();render();toast(scope==='end'?'Recorrência encerrada':scope==='resume'?'Recorrência retomada':'Despesa atualizada');
  }catch{toast('Não foi possível salvar. Confira sua conexão e permissão.')}
  finally{button.disabled=false}
}
document.addEventListener('click',event=>{
  const memberAction=event.target.closest('[data-member-action]');
  if(memberAction){handleMemberAction(memberAction.dataset.memberAction,memberAction.dataset.memberId);return}
  const series=event.target.closest('[data-income-series]');
  if(series&&!series.disabled){incomeSeriesModal(series.dataset.incomeSeries);return}
  const incomeEdit=event.target.closest('[data-income-edit]');
  if(incomeEdit&&!incomeEdit.disabled){
    const income=findIncomeRow(incomeEdit.dataset.incomeEdit);
    if(income)incomeModal(income);
    return;
  }
  const incomeStatus=event.target.closest('[data-income-status]');
  if(incomeStatus&&!incomeStatus.disabled){
    setIncomeStatus(incomeStatus.dataset.incomeId,incomeStatus.dataset.incomeStatus);
    return;
  }
  const edit=event.target.closest('[data-expense-edit]');
  if(edit&&!edit.disabled){openExpenseEdit(edit.dataset.expenseEdit);return}
  const button=event.target.closest('[data-expense-status]');
  if(button&&!button.disabled)requestExpenseStatus(button.dataset.expenseId,button.dataset.expenseStatus);
});
function bind(){document.querySelectorAll('[data-action^="dashboard-"]').forEach(x=>x.onclick=()=>{state.dashboardView=x.dataset.action==='dashboard-cash'?'cash':'plan';render()});document.querySelectorAll('[data-page]').forEach(x=>x.onclick=()=>navigatePage(x.dataset.page));document.querySelectorAll('[data-action]').forEach(x=>x.onclick=async()=>{const a=x.dataset.action;if(a==='dashboard-plan'||a==='dashboard-cash'){state.dashboardView=a==='dashboard-cash'?'cash':'plan';render();return}if(a==='prev-month'||a==='next-month'){const d=currentDate();d.setMonth(d.getMonth()+(a==='next-month'?1:-1));state.month=monthKey(d);render()}if(a==='switch-space')spaceSwitchModal();if(a==='quick-add')expenseModal();if(a==='expense-view-financial'){state.expenseView='financial';render()}if(a==='expense-view-calendar'){state.expenseView='calendar';render()}if(a==='add-income')incomeModal();if(a==='settings')settingsModal();if(a==='invite')inviteModal();if(a==='close-modal')document.querySelector('.modal-backdrop')?.remove();if(a==='modal-save')saveModal();if(a==='toggle-paid'){const bill=state.expenses.find(y=>y.id===x.dataset.id);bill.status=bill.status==='paid'?'pending':'paid';saveDemo();render();toast(bill.status==='paid'?'Conta marcada como paga':'Conta marcada como pendente')}if(a==='notifications')showReminders();if(a==='profile')profileModal();if(a==='privacy')privacyModal();if(a==='role-menu')toast('Gestão de papéis disponível para admins')});document.querySelectorAll('.month-control button').forEach(x=>x.onclick=()=>{const d=currentDate();d.setMonth(d.getMonth()+(x.dataset.action==='next-month'?1:-1));state.month=monthKey(d);render()});document.querySelector('.currency-select')?.addEventListener('change',async e=>{const previous=state.settings.currency,next=e.target.value;if(supabase&&!state.demo&&state.spaceId){const result=await supabase.from('spaces').update({currency:next}).eq('id',state.spaceId);if(result.error){toast('Não foi possível alterar a moeda.');e.target.value=previous;return}}state.settings.currency=next;saveDemo();render();toast(`Moeda alterada para ${next}`)})}
async function saveModal(){const modal=document.querySelector('.modal');const form=modal?.querySelector('form');if(!form)return;const data=Object.fromEntries(new FormData(form));if(form.id==='expense-form'){const row={id:crypto.randomUUID(),description:data.description.trim(),amount:cents(data.amount),category:data.category,due_date:data.due_date,status:data.paid?'paid':'pending',paid_date:data.paid?(data.paid_date||localDate()):null,essential:form.elements.essential.checked,recurrence:data.recurrence,reminder:form.elements.reminder.checked};if(!row.amount){toast('Informe um valor válido');return}const result=await persist('expenses',row);if(result.error){toast('Não foi possível salvar. Confira a migração e o acesso.');return}state.expenses.unshift(row);state.page='expenses'}else if(form.id==='income-form'){await saveIncome(null);return}else if(form.id==='settings-form'){
  const name=String(data.space_name||'').trim();
  if(!name||name.length>80){toast('Informe um nome de até 80 caracteres.');return}
  if(supabase&&!state.demo&&state.spaceId){
    if(state.role!=='admin'){toast('Somente administradores podem configurar o espaço.');return}
    const space=await supabase.from('spaces').update({name,currency:data.currency}).eq('id',state.spaceId).select('id,name').single();
    if(space.error){toast('Não foi possível salvar o nome e a moeda.');return}
    state.workspace=space.data.name;
    const membership=state.spaces?.find(m=>m.space_id===state.spaceId);
    if(membership?.spaces)membership.spaces.name=space.data.name;
    const pref=await supabase.from('space_settings').upsert({space_id:state.spaceId,salary_min:cents(data.salary_min),pay_frequency:data.pay_frequency,pay_day:Number(data.pay_day)});
    if(pref.error){toast('Nome e moeda salvos. As demais preferências não foram salvas.');return}
  }
  state.workspace=name;
  state.settings={...state.settings,salary_min:cents(data.salary_min),pay_frequency:data.pay_frequency,pay_day:Number(data.pay_day),currency:data.currency};
  toast('Preferências atualizadas')
}else if(form.id==='invite-form'){if(state.demo){toast('No modo demonstração, convites não são enviados');return}const result=await supabase.from('space_invites').upsert({space_id:state.spaceId,email:data.email.toLowerCase(),role:data.role},{onConflict:'space_id,email'});if(result.error){toast('Convite não foi salvo. Confira se você é admin.');return}toast('Acesso preparado. A pessoa poderá entrar com esse email após confirmação.');document.querySelector('.modal-backdrop')?.remove();render();return}saveDemo();document.querySelector('.modal-backdrop')?.remove();render();if(form.id!=='settings-form')toast('Lançamento salvo')}
function privacyModal(){
  if(!state.user){
    openModal('Privacidade e dados',privacyInformation,'Fechar',()=>document.querySelector('.modal-backdrop')?.remove());
    return;
  }
  openModal('Privacidade e dados',html`${privacyInformation}<button type="button" class="outline-btn deletion-link" id="open-deletion-request">${bi('Exclusão e titularidade','Deletion and ownership')}</button>`,'Baixar dados da conta',()=>{
    try{
      downloadAccountExport(state.user,state.spaces||[]);
      document.querySelector('.modal-backdrop')?.remove();
      toast('Arquivo preparado para download.');
    }catch{toast('Não foi possível preparar o arquivo.')}
  });
  document.querySelector('#open-deletion-request').onclick=()=>openGuidedDeletion();
}
let guidedNoticeCount=0,guidedNoticeUser=null,guidedNoticeAt=0,guidedNoticeBusy=false;
async function refreshGuidedNoticeCount(force=false){
  const user=state.user?.id;
  if(!supabase||state.demo||!user||guidedNoticeBusy)return;
  if(!force&&guidedNoticeUser===user&&Date.now()-guidedNoticeAt<60000)return;
  guidedNoticeBusy=true;
  try{
    const result=await guidedDeletion(supabase,'notice_count');
    if(state.user?.id===user){guidedNoticeUser=user;guidedNoticeCount=result.count;guidedNoticeAt=Date.now();syncReminderIndicator()}
  }catch{}finally{guidedNoticeBusy=false}
}
async function openGuidedDeletion(){
  if(!supabase||state.demo||!state.user)return;
  document.querySelector('.modal-backdrop')?.remove();
  const user=state.user.id;
  try{
    const data=await guidedDeletion(supabase);
    if(state.user?.id===user&&!document.querySelector('.modal-backdrop'))showGuidedDeletion(data);
  }catch{toast(bi('Não foi possível consultar a titularidade.','Could not load ownership information.'))}
}
function showGuidedDeletion(data){
  document.querySelector('.modal-backdrop')?.remove();
  openModal(bi('Exclusão e titularidade','Deletion and ownership'),guidedDeletionContent(data,esc),bi('Fechar','Close'),()=>{});
  const backdrop=document.querySelector('.modal-backdrop:last-of-type');
  backdrop.classList.add('guided-backdrop');
  backdrop.querySelector('.modal-actions [data-action="modal-save"]')?.remove();
  let busy=false;
  backdrop.querySelectorAll('[data-guide-action]').forEach(button=>button.onclick=async()=>{
    if(busy)return;
    const action=button.dataset.guideAction,space=button.dataset.space||null,card=button.closest('.guide-card');
    const target=card?.querySelector('[data-guide-target]')?.value||null;
    const confirmation=card?.querySelector('[data-guide-confirm]')?.value||null;
    if(action==='offer'&&!target){toast(bi('Selecione um sucessor.','Select a successor.'));return}
    if(action==='start'&&!window.confirm(bi('Iniciar o pedido de exclusão da conta?','Start an account deletion request?')))return;
    if(action==='cancel_request'&&!window.confirm(bi('Cancelar o pedido? Transferências já aceitas permanecem válidas.','Cancel the request? Accepted transfers remain in effect.')))return;
    if(action==='request_close'&&!window.confirm(bi('Os membros serão avisados. A aprovação administrativa poderá excluir todos os dados deste espaço. Continuar?','Members will be notified. Administrative approval can delete all data in this space. Continue?')))return;
    if(action==='accept'&&!window.confirm(bi('Aceitar a titularidade e tornar-se administrador deste espaço?','Accept ownership and become administrator of this space?')))return;
    if(action==='approve_close'&&(!confirmation||!window.confirm(bi('Excluir definitivamente este espaço e seus lançamentos?','Permanently delete this space and its entries?'))))return;
    busy=true;backdrop.querySelectorAll('button').forEach(b=>b.disabled=true);
    try{
      let next;
      if(action==='start'||action==='cancel_request'){
        await deletionRequest(supabase,action==='start'?'request':'cancel');
        next=await guidedDeletion(supabase);
      }else next=await guidedDeletion(supabase,action,space,target,confirmation);
      if(action==='accept'||action==='approve_close'){location.reload();return}
      if(backdrop.isConnected)showGuidedDeletion(next);
      void refreshGuidedNoticeCount(true);
    }catch{toast(bi('Não foi possível concluir. Confira os dados e tente novamente.','Could not complete the action. Check the details and try again.'));busy=false;backdrop.querySelectorAll('button').forEach(b=>b.disabled=false)}
  });
}
function profileModal(){
  if(!supabase||state.demo){privacyModal();return}
  let busy=false;
  openModal('Sua conta',html`<p>Conectado como <b>${esc(state.user?.email||'')}</b>.</p>
    <p>Ao sair, esta sessão será encerrada neste navegador.</p>`,'Sair da conta',async()=>{
    if(busy)return;
    busy=true;
    try{
      let storage;try{storage=window.localStorage}catch{}
      await signOutCurrentSession(supabase,storage,state.user?.id,clearLocalAuth);
      location.replace(location.origin);
    }catch{toast('Não foi possível encerrar a sessão. Tente novamente.');busy=false}
  });
}
async function authScreen(){
  renderAuthScreen({supabase,onSignedIn:async user=>{state.user=user;await boot()},onPrivacy:privacyModal});
  if(new URLSearchParams(location.search).get('passwordUpdated')==='1'){
    const feedback=document.querySelector('#auth-feedback');
    if(feedback)feedback.textContent=t('Senha alterada. Entre com a nova senha.');
    history.replaceState(null,'',location.origin);
  }
}
async function loadSpace(){
  if(!supabase||!state.user)return;
  const memberships=await loadUserSpaces(supabase,state.user);
  state.spaces=memberships;
  const preferred=preferredSpace(state.user.id);
  const member=memberships.find(m=>m.space_id===preferred)||memberships[0];
  if(!member){state.workspace='Crie seu espaço';state.role='admin';return}
  state.workspace=member.spaces?.name||'Meu espaço';
  state.role=member.role;state.spaceId=member.space_id;
  state.settings={...state.settings,currency:member.spaces?.currency||'BRL',locale:member.spaces?.locale||'pt-BR'};
  const [expenses,income,settings]=await Promise.all([
    supabase.from('expenses').select('*').eq('space_id',state.spaceId),
    supabase.from('income').select('*').eq('space_id',state.spaceId),
    supabase.from('space_settings').select('*').eq('space_id',state.spaceId).maybeSingle()
  ]);
  if(expenses.error||income.error||settings.error)throw expenses.error||income.error||settings.error;
  state.expenses=expenses.data||[];state.income=income.data||[];
  if(settings.data)state.settings={...state.settings,...settings.data};
  state.demo=false;
}
async function createSpace(){const form=document.querySelector('#create-space');if(!form?.reportValidity())return;const data=Object.fromEntries(new FormData(form));const {data:space,error}=await supabase.from('spaces').insert({name:data.name,currency:data.currency,locale:data.locale,created_by:state.user.id}).select().single();if(error){toast(error.message);return}const membership=await supabase.from('space_members').insert({space_id:space.id,user_id:state.user.id,role:'admin'});if(membership.error){toast(membership.error.message);return}const pref=await supabase.from('space_settings').insert({space_id:space.id});if(pref.error){toast(pref.error.message);return}state.spaceId=space.id;state.role='admin';state.spaces=[...(state.spaces||[]),{space_id:space.id,role:'admin',spaces:{name:space.name,currency:data.currency,locale:data.locale}}];rememberSpace(state.user.id,space.id);state.workspace=space.name;state.demo=false;state.settings.currency=data.currency;state.settings.locale=data.locale;document.querySelector('.modal-backdrop')?.remove();render()}
function showStartup(message,canRetry=false){const app=document.querySelector('#app');if(!app)return;app.innerHTML=html`<main style="min-height:100vh;display:grid;place-items:center;padding:24px;background:#f6f7f4;color:#26352a;font-family:Manrope,Arial,sans-serif"><section style="text-align:center;max-width:360px"><img class="brand-mark" src="/brand/icon.svg" alt="" style="margin:0 auto 20px"><h1 style="font-size:22px;margin:0 0 10px">Meu Espaço</h1><p style="color:#718072;line-height:1.6">${esc(t(message))}</p>${canRetry?markup('<button id="startup-retry" class="primary-btn" style="margin-top:12px">Tentar novamente</button>'):''}</section></main>`;if(canRetry)document.querySelector('#startup-retry').onclick=()=>boot()}
function showInviteAccountHelp(){
  showStartup('Não foi possível aceitar o convite com esta conta. Entre com o email convidado e confirmado. O convite pode ter sido cancelado.');
  const section=document.querySelector('#app section');
  section.insertAdjacentHTML('beforeend',markup('<button id="invite-switch" class="primary-btn">Entrar com outra conta</button> <button id="invite-skip" class="outline-btn">Ir ao aplicativo</button>'));
  document.querySelector('#invite-switch').onclick=async()=>{const {error}=await supabase.auth.signOut();if(!error)location.reload()};
  document.querySelector('#invite-skip').onclick=()=>location.replace(withoutInvitation(location.href));
}
async function findInvitedSpace(id,user){
  if(!user?.email||!user.email_confirmed_at)return null;
  const {data,error}=await supabase.from('space_invites').select('space_id,email').eq('id',id).eq('email',user.email.trim().toLowerCase()).maybeSingle();
  if(error)throw error;
  return data?.space_id||null;
}
async function boot(){
  if(bootPromise)return bootPromise;
  bootPromise=(async()=>{
    if(!supabase){render();return}
    if(recoveryLinkPending&&!recoveryUserId){
      showStartup('Verificando o link de recuperação…');
      try{await supabase.auth.getSession()}catch{}
      await new Promise(resolve=>setTimeout(resolve,0));
      recoveryLinkPending=false;
      if(!recoveryUserId){
        removeRecoveryUrl();
        await authScreen();
        const feedback=document.querySelector('#auth-feedback');
        if(feedback)feedback.textContent=t('Link inválido ou expirado. Solicite um novo link de recuperação.');
        return;
      }
    }
    if(showRecovery())return;
    const inviteId=invitationId(location.search);
    if(!state.user){
      await authScreen();
      if(!document.querySelector('.toast'))document.querySelector('#app')?.insertAdjacentHTML('beforeend',markup('<div class="toast" role="status" aria-live="polite"></div>'));
      return;
    }
    let invitedSpace=null;
    if(inviteId){
      try { invitedSpace=await findInvitedSpace(inviteId,state.user); }
      catch { showStartup('Não foi possível consultar o convite. Verifique a conexão e tente novamente.',true);return; }
      if(!invitedSpace){showInviteAccountHelp();return}
      rememberSpace(state.user.id,invitedSpace);
    }
    showStartup('Carregando seu espaço financeiro…');
    try{await loadSpace();await loadOccurrenceStatuses();await loadIncomeOverrides()}catch{if(showRecovery())return;showStartup('Não foi possível carregar as despesas. Verifique a conexão e tente novamente.',true);return}
    if(showRecovery())return;
    if(!state.spaces?.length){
      const session=await verifyEmptyMembership(supabase,state.user.id);
      if(session==='expired'){
        state.user=null;
        if(!clearLocalAuth()){showStartup('Sessão expirada. Limpe os dados do site no navegador e entre novamente.',true);return}
        location.replace(location.origin);return;
      }
      if(session==='unavailable'){showStartup('Não foi possível verificar sua sessão. Confira a conexão e tente novamente.',true);return}
      // Re-read after refreshing the session before offering space creation.
      try{await loadSpace();await loadOccurrenceStatuses();await loadIncomeOverrides()}
      catch{showStartup('Não foi possível consultar seu espaço. Tente novamente.',true);return}
      if(!state.spaces?.length){
        const owned=await supabase.from('spaces').select('id').eq('created_by',state.user.id).limit(1);
        if(owned.error){showStartup('Não foi possível verificar seus espaços existentes.',true);return}
        if(owned.data?.length){
          showStartup('Existe um espaço vinculado à sua conta, mas não foi possível carregar o acesso. Tente novamente.',true);
          return;
        }
      }
    }
    if(inviteId){
      if(!state.spaces?.some(s=>s.space_id===invitedSpace)){showInviteAccountHelp();return}
      history.replaceState(null,'',withoutInvitation(location.href));
    }
    if(state.spaceId){render();return}
    state.workspace='Crie seu espaço';
    state.role='admin';
    render();
    if(document.querySelector('#create-space'))return;
    openModal('Criar espaço financeiro',html`<form id="create-space" class="form-grid"><label class="full">Nome do espaço<input name="name" required value="Minha casa" /></label><label>Moeda<select name="currency"><option value="EUR" selected>Euro — EUR</option><option value="BRL">Real — BRL</option><option value="USD">Dólar — USD</option></select></label><label>Localidade<input name="locale" value="pt-BR" /></label></form>`,'Criar espaço',createSpace);
  })();
  try{await bootPromise}finally{bootPromise=null}
}
let accessCheckPending=false,accessSuspended=false;
function clearSessionView(){
  recoveryUserId=null;recoveryMarker(null);
  state.user=null;state.spaceId=null;state.spaces=[];state.expenses=[];state.income=[];
  state.incomeOverrides={};state.occurrenceStatuses={};state.expenseRevisions={};
  document.querySelectorAll('.modal-backdrop').forEach(el=>el.remove());
  showStartup('Sessão ou acesso atualizado. Recarregando…');
  location.replace(location.origin);
}
async function recheckSpaceAccess(){
  if(!supabase||!state.user?.id||!state.spaceId||accessCheckPending)return;
  const userId=state.user.id,spaceId=state.spaceId,role=state.role;
  accessCheckPending=true;
  try{
    const result=await checkSpaceAccess(supabase,userId,spaceId,role);
    if(state.user?.id!==userId||state.spaceId!==spaceId)return;
    if(result==='revoked'||result==='changed'){clearSessionView();return}
    if(result==='unavailable'){
      accessSuspended=true;
      document.querySelectorAll('.modal-backdrop').forEach(el=>el.remove());
      showStartup('Não foi possível verificar seu acesso. Confira a conexão e tente novamente.',true);
      accessCheckPending=false;
      document.querySelector('#startup-retry').onclick=async()=>{
        await recheckSpaceAccess();
      };
    }else if(accessSuspended){
      accessSuspended=false;
      render();
    }
  }catch{
    accessSuspended=true;
    document.querySelectorAll('.modal-backdrop').forEach(el=>el.remove());
    showStartup('Não foi possível verificar seu acesso. Confira a conexão e tente novamente.',true);
    document.querySelector('#startup-retry').onclick=()=>recheckSpaceAccess();
  }finally{accessCheckPending=false}
}
if(supabase){
  window.addEventListener('storage',event=>{
    if(event.key===sessionStorageKey&&event.newValue===null&&state.user)clearSessionView();
  });
  supabase.auth.onAuthStateChange((event,session)=>{
    if(event==='PASSWORD_RECOVERY'&&session?.user?.id){
      recoveryUserId=session.user.id;recoveryMarker(recoveryUserId);
      recoveryLinkPending=false;state.user=session.user;removeRecoveryUrl();
      setTimeout(()=>showRecovery(),0);return;
    }
    const action=authTransition(event,session,state.user?.id);
    if(action==='clear'){clearSessionView();return}
    if(action==='boot'){state.user=session.user;setTimeout(()=>boot(),0)}
  });
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void recheckSpaceAccess()});
  window.addEventListener('focus',()=>void recheckSpaceAccess());
  setInterval(()=>{if(document.visibilityState==='visible')void recheckSpaceAccess()},60000);
}
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible'){
    syncReminderIndicator();void refreshReminderData();
  }
});
setInterval(()=>{if(document.visibilityState==='visible')syncReminderIndicator()},60000);
setInterval(()=>{if(document.visibilityState==='visible')void refreshReminderData()},300000);
boot();




