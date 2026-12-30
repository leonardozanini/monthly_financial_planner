import './style.css';
import { supabase } from './supabase.js';
import { expandExpenses, resolveExpenseOccurrence } from './expense-recurrence.js';

const today = new Date();
const money = n => new Intl.NumberFormat(state.settings.locale || 'pt-BR', { style: 'currency', currency: state.settings.currency || 'BRL' }).format((Number(n) || 0) / 100);
const monthKey = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
const monthName = d => new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric'}).format(d);
const iso = (day, offset=0) => { const d = new Date(today.getFullYear(),today.getMonth()+offset,day); return d.toISOString().slice(0,10); };
const sample = {expenses:[],income:[],settings:{salary_min:0,pay_frequency:'monthly',pay_day:5,currency:'EUR',locale:'pt-BR'}};
const demoStorageKey='meu-espaco-financeiro-demo-v2';
let state={...sample, expenses:[],income:[],occurrenceStatuses:{},expenseRevisions:{},settings:{...sample.settings}, page:'overview', month:monthKey(today), expenseView:'financial', user:null, workspace:'Meu espaço', role:'admin', demo:!supabase};
let bootPromise=null;
if(!supabase){try{const saved=JSON.parse(localStorage.getItem(demoStorageKey)||'null');if(saved){state={...state,...saved,settings:{...state.settings,...saved.settings},demo:true}}}catch{}}
function saveDemo(){if(supabase)return;try{localStorage.setItem(demoStorageKey,JSON.stringify({expenses:state.expenses,income:state.income,occurrenceStatuses:state.occurrenceStatuses,expenseRevisions:state.expenseRevisions,settings:state.settings}))}catch{}}
let toastTimer;
const icons={overview:'◫',expenses:'▤',income:'↗',insights:'◌',members:'♧'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function currentDate(){const [y,m]=state.month.split('-').map(Number);return new Date(y,m-1,1)}
function inRows(){return state.income.filter(x=>(x.expected_date||'').startsWith(state.month))}
function addDays(date,days){return new Date(date.getFullYear(),date.getMonth(),date.getDate()+days)}
function monthRows(){const weeks=weekWindows();if(!weeks.length)return[];const start=weeks[0].start,end=addDays(weeks.at(-1).start,7);return expandExpenses(state.expenses,start,end,state.occurrenceStatuses,state.expenseRevisions).filter(x=>expenseMonth(x.due_date)===state.month)}
function calendarRows(){const start=currentDate(),end=new Date(start.getFullYear(),start.getMonth()+1,1);return expandExpenses(state.expenses,start,end,state.occurrenceStatuses,state.expenseRevisions)}
function weekStartForDate(date){return addDays(date,-((date.getDay()-4+7)%7))}
function expenseMonth(dateString){const date=new Date(dateString+'T12:00:00');return monthKey(addDays(weekStartForDate(date),3))}
function weekRangeLabel(start,end){const fmt=d=>`${String(d.getDate()).padStart(2,'0')} ${new Intl.DateTimeFormat('pt-BR',{month:'short'}).format(d).replace('.','')}`;const sameYear=start.getFullYear()===end.getFullYear();return `${fmt(start)}${sameYear?'':' '+start.getFullYear()} – ${fmt(end)}${sameYear?'':' '+end.getFullYear()}`}
function weekWindows(){const first=currentDate(),last=new Date(first.getFullYear(),first.getMonth()+1,0),daysFromThursday=(first.getDay()-4+7)%7;let start=addDays(first,-daysFromThursday);const weeks=[];while(start<=last){if(monthKey(addDays(start,3))===state.month)weeks.push({n:weeks.length+1,start,end:addDays(start,6)});start=addDays(start,7)}return weeks}
function weekNo(d){const date=new Date(d+'T12:00:00');return weekWindows().find(w=>date>=w.start&&date<addDays(w.start,7))?.n||0}
function toast(s){const el=document.querySelector('.toast');if(!el)return;el.textContent=s;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2500)}
function total(rows,key='amount'){return rows.reduce((a,x)=>a+(Number(x[key])||0),0)}
function nav(){return `<aside class="sidebar"><div class="brand"><div class="brand-mark">m<span>.</span></div><div><b>meu espaço</b><small>finanças da casa</small></div></div><div class="space-select"><div class="space-avatar">CZ</div><div><b>${esc(state.workspace)}</b><small>Espaço compartilhado</small></div><span class="chev">⌄</span></div><div class="nav-label">MENU</div><nav>${[['overview','Visão geral'],['expenses','Contas e despesas'],['income','Receitas'],['insights','Análise de gastos'],['members','Pessoas']].map(([p,l])=>`<button class="nav-item ${state.page===p?'active':''}" data-page="${p}"><span class="nav-icon">${icons[p]}</span>${l}${p==='expenses'?`<span class="nav-count">${monthRows().filter(x=>x.status==='pending'&&!x.recurrenceOccurrence).length}</span>`:''}</button>`).join('')}</nav><div class="sidebar-bottom"><div class="tip-card"><div class="tip-icon">✳</div><b>Pequenos passos,<br>mais clareza.</b><p>Seu panorama financeiro está tomando forma.</p></div><button class="profile" data-action="profile"><div class="avatar">${state.user?.email?.slice(0,1).toUpperCase()||'L'}</div><div><b>${esc(state.user?.email?.split('@')[0]||'Leonardo')}</b><small>${state.role==='admin'?'Administrador':'Editor'}</small></div><span>···</span></button></div></aside>`}
function topbar(){return `<header class="topbar"><div class="mobile-brand"><div class="brand-mark">m<span>.</span></div><b>meu espaço</b></div><div class="top-actions"><button class="icon-btn" aria-label="Notificações" data-action="notifications">♧<i></i></button><button class="avatar top-avatar" data-page="members">${state.user?.email?.slice(0,1).toUpperCase()||'L'}</button></div></header>`}
function selectMonth(){return `<label class="month-control"><span>PERÍODO</span><button data-action="prev-month">‹</button><b>${monthName(currentDate())}</b><button data-action="next-month">›</button></label><label class="currency-control"><span>MOEDA</span><select class="currency-select" aria-label="Moeda de exibição"><option value="EUR" ${state.settings.currency==='EUR'?'selected':''}>€ EUR</option><option value="BRL" ${state.settings.currency==='BRL'?'selected':''}>R$ BRL</option><option value="USD" ${state.settings.currency==='USD'?'selected':''}>$ USD</option></select></label>`}
function chartBars(){const rows=monthRows(),weeks=weekWindows().map(w=>({...w,rows:rows.filter(x=>weekNo(x.due_date)===w.n)}));const max=Math.max(...weeks.map(w=>total(w.rows)),1);return `<div class="bars">${weeks.map(w=>`<div class="bar-wrap"><b>${money(total(w.rows)).replace(',00','')}</b><div class="bar ${w.n===Math.ceil(weeks.length/2)?'bar-current':''}" style="height:${Math.max(7,total(w.rows)/max*100)}%"></div><small>Sem ${w.n}<br>${weekRangeLabel(w.start,w.end)}</small></div>`).join('')}</div>`}
function categoryChart(){const rows=monthRows(), cats=[...new Set(rows.map(x=>x.category))].map(c=>({name:c,value:total(rows.filter(x=>x.category===c))})).sort((a,b)=>b.value-a.value);const colors=['#708c69','#e2a35a','#6f8796','#c98974','#a49bc3','#d1c5a5'];return `<div class="category-list">${cats.slice(0,5).map((c,i)=>`<div class="category-line"><span class="cat-dot" style="background:${colors[i]} "></span><span>${esc(c.name)}</span><b>${money(c.value)}</b><div class="cat-track"><i style="width:${Math.max(5,c.value/Math.max(1,total(rows))*100)}%;background:${colors[i]}"></i></div></div>`).join('')}</div>`}
function dashboard(){const er=monthRows(), ir=inRows(), received=total(ir.filter(x=>x.status==='received'),'received_amount'), planned=total(ir,'expected_amount')+(state.settings.salary_min||0), spent=total(er), balance=received-spent, essential=total(er.filter(x=>x.essential)), punctual=er.filter(x=>x.recurrence==='once').length;const weekly=Object.groupBy?Object.groupBy(er,x=>weekNo(x.due_date)):er.reduce((o,x)=>(o[weekNo(x.due_date)]??=[]).push(x),{});return `<div class="page-heading"><div><div class="eyebrow">SEU PANORAMA</div><h1>Bom dia, Leonardo <span>✦</span></h1><p>Aqui está o resumo das finanças da sua casa.</p></div><div class="heading-right">${selectMonth()}<button class="primary-btn" data-action="quick-add"><span>＋</span> Adicionar gasto</button></div></div>
<section class="metric-grid"><article class="metric-card balance-card"><div class="metric-head"><span>Saldo do período</span><span class="metric-symbol">↗</span></div><div class="metric-value">${money(balance)}</div><div class="metric-foot"><span class="positive">●</span> Receitas recebidas menos despesas</div><div class="balance-spark"><svg viewBox="0 0 220 54" preserveAspectRatio="none"><path d="M0 42 C23 44 25 30 48 34 S80 42 100 25 S135 33 155 18 S188 26 220 4" fill="none" stroke="#85a27d" stroke-width="2"/><path d="M0 42 C23 44 25 30 48 34 S80 42 100 25 S135 33 155 18 S188 26 220 4 V54 H0Z" fill="url(#fade)"/><defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#85a27d" stop-opacity=".2"/><stop offset="1" stop-color="#85a27d" stop-opacity="0"/></linearGradient></defs></svg></div></article>
<article class="metric-card"><div class="metric-head"><span>Receitas recebidas</span><span class="metric-symbol green">↗</span></div><div class="metric-value">${money(received)}</div><div class="metric-foot"><span class="trend">↗ ${Math.round(received/Math.max(planned,1)*100)}%</span> da previsão mínima</div><div class="mini-progress"><i style="width:${Math.min(100,received/Math.max(planned,1)*100)}%"></i></div></article>
<article class="metric-card"><div class="metric-head"><span>Despesas do período</span><span class="metric-symbol orange">↘</span></div><div class="metric-value">${money(spent)}</div><div class="metric-foot"><span class="muted">${er.length} lançamentos</span><span class="small-pill">${Math.round(essential/Math.max(spent,1)*100)}% essenciais</span></div><div class="metric-line"><i style="width:${Math.min(100,spent/Math.max(received,1)*100)}%"></i></div></article></section>
<section class="content-grid"><article class="panel trend-panel"><div class="panel-head"><div><h2>Ritmo das despesas</h2><p>Quanto saiu em cada semana do mês</p></div><button class="subtle-btn" data-page="expenses">Ver contas <span>↗</span></button></div><div class="chart-summary"><b>${money(spent)}</b><span class="legend"><i></i> Despesas</span></div>${chartBars()}</article><article class="panel split-panel"><div class="panel-head"><div><h2>Para onde vai</h2><p>Distribuição por categoria</p></div><button class="dots-btn">•••</button></div>${categoryChart()}<div class="panel-bottom-note"><span>Essenciais</span><b>${money(essential)}</b><span class="note-divider"></span><span>Não essenciais</span><b>${money(spent-essential)}</b></div></article></section>
<section class="lower-grid"><article class="panel list-panel"><div class="panel-head"><div><h2>Próximas contas</h2><p>O que vem pela frente</p></div><button class="text-link" data-page="expenses">Ver todas <span>→</span></button></div><div class="bill-list">${er.filter(x=>x.status!=='paid').sort((a,b)=>a.due_date.localeCompare(b.due_date)).slice(0,4).map(x=>billRow(x)).join('')||'<div class="empty">Tudo pago por aqui ✨</div>'}</div></article><article class="panel income-panel"><div class="panel-head"><div><h2>Receitas do período</h2><p>Previsto e recebido</p></div><button class="dots-btn">•••</button></div><div class="income-compare"><div><span>Recebido</span><b>${money(received)}</b><div class="compare-track"><i></i></div></div><div><span>Previsto mínimo</span><b>${money(planned)}</b><div class="compare-track planned"><i style="width:${Math.min(100,received/Math.max(planned,1)*100)}%"></i></div></div></div><button class="outline-wide" data-page="income">Ver receitas <span>↗</span></button></article></section>
<div class="quick-note"><span class="spark">✳</span><div><b>Um olhar rápido</b><span>${punctual} despesa${punctual===1?' pontual':'s pontuais'} neste período • ${er.filter(x=>x.reminder&&x.status==='pending').length} lembretes ativos</span></div><button data-page="insights">Ver análise →</button></div>`}
const expenseStatusLabels={pending:'Pendente',awaiting:'Aguardando débito',paid:'Pago'};
function billRow(x){
  const d=new Date(x.due_date+'T12:00:00'),day=String(d.getDate()).padStart(2,'0'),mon=new Intl.DateTimeFormat('pt-BR',{month:'short'}).format(d).replace('.','');
  const status=expenseStatusLabels[x.status]?x.status:'pending';
  const actions=[['paid','✓','Marcar como pago'],['awaiting','!','Marcar como aguardando débito'],['pending','×','Marcar como pendente']].map(([value,icon,label])=>`<button type="button" class="expense-status-button ${value} ${status===value?'selected':''}" data-expense-status="${value}" data-expense-id="${esc(x.id)}" aria-label="${label}: ${esc(x.description)}" title="${label}" aria-pressed="${status===value}" ${state.role==='viewer'?'disabled':''}>${icon}</button>`).join('');
  const frequency={weekly:'semanal',monthly:'mensal',annual:'anual'}[x.recurrence];
  return `<div class="bill-row"><div class="date-tile"><b>${day}</b><small>${mon}</small></div><div class="bill-icon ${x.essential?'ess':'fun'}">${x.essential?'◈':'✳'}</div><div class="bill-info"><b>${esc(x.description)}</b><small>${esc(x.category)} ${frequency?'· recorrência '+frequency:x.reminder?'· lembrete ativado':''}</small></div><b class="bill-amount">${money(x.amount)}</b><span class="status ${status}">${expenseStatusLabels[status]}</span><div class="expense-status-actions" aria-label="Alterar situação">${actions}<button type="button" class="expense-status-button edit" data-expense-edit="${esc(x.id)}" aria-label="Editar ${esc(x.description)}" title="Editar despesa" ${state.role==='viewer'?'disabled':''}>✎</button></div></div>`;
}
function expensesPage(){
  const financial=state.expenseView==='financial';
  const rows=financial?monthRows():calendarRows();
  const hasRecurring=rows.some(x=>x.recurring);
  const weeks=financial?weekWindows().map(w=>({...w,rows:rows.filter(x=>weekNo(x.due_date)===w.n)})).filter(w=>w.rows.length):[];
  const content=financial
    ? `<section class="panel weekly-panel"><div class="panel-head"><div><h2>Contas por semana</h2><p>Períodos de quinta a quarta, alinhados ao pagamento semanal</p></div><span class="legend"><i></i> Valor semanal</span></div><div class="weekly-chart">${chartBars()}</div></section><div class="week-groups">${weeks.map(w=>`<section class="panel week-card"><div class="week-head"><div class="week-number">0${w.n}</div><div><h2>Semana ${w.n}</h2><p>${weekRangeLabel(w.start,w.end)} • ${w.rows.length} ${w.rows.length===1?'conta':'contas'}</p></div><b>${money(total(w.rows))}</b></div><div class="bill-list">${w.rows.sort((a,b)=>a.due_date.localeCompare(b.due_date)).map(x=>billRow(x)).join('')}</div></section>`).join('')||'<div class="empty">Nenhuma despesa neste período financeiro.</div>'}</div>`
    : `<section class="panel list-panel"><div class="panel-head"><div><h2>Contas do mês</h2><p>Vencimentos de ${monthName(currentDate())}, em ordem de data</p></div></div><div class="bill-list">${rows.slice().sort((a,b)=>a.due_date.localeCompare(b.due_date)).map(x=>billRow(x)).join('')||'<div class="empty">Nenhuma despesa neste mês.</div>'}</div></section>`;
  return `<div class="page-heading"><div><div class="eyebrow">ORGANIZAÇÃO</div><h1>Contas e despesas</h1><p>Acompanhe vencimentos e mantenha tudo em dia.</p></div><div class="heading-right">${selectMonth()}<button class="primary-btn" data-action="quick-add">＋ Nova despesa</button></div></div><div class="expense-view-switch"><span>VISUALIZAR POR</span><div class="expense-view-tabs" role="tablist" aria-label="Organização das despesas"><button role="tab" aria-pressed="${financial}" class="${financial?'active':''}" data-action="expense-view-financial">Ciclos financeiros</button><button role="tab" aria-pressed="${!financial}" class="${!financial?'active':''}" data-action="expense-view-calendar">Mês calendário</button></div></div><p class="recurrence-note">✓ Pago · ! Aguardando débito · × Pendente. Use os botões de cada conta para alterar sua situação.${hasRecurring?' Cada ocorrência da série tem situação individual.':''}</p><div class="summary-strip expense-summary"><div><span>Despesas no período</span><b>${money(total(rows))}</b></div><div><span>Contas</span><b>${rows.length}</b></div><div><span>Pendentes</span><b>${rows.filter(x=>x.status==='pending').length}</b></div><div><span>Aguardando débito</span><b>${rows.filter(x=>x.status==='awaiting').length}</b></div><div><span>Pagas</span><b>${rows.filter(x=>x.status==='paid').length}</b></div></div>${content}`
}function incomePage(){const rows=inRows();return `<div class="page-heading"><div><div class="eyebrow">ENTRADAS</div><h1>Receitas</h1><p>Veja o que está previsto e o que já entrou.</p></div><div class="heading-right">${selectMonth()}<button class="primary-btn" data-action="add-income">＋ Nova receita</button></div></div><section class="metric-grid income-metrics"><article class="metric-card"><div class="metric-head"><span>Previsão salarial mínima</span><span class="metric-symbol green">◎</span></div><div class="metric-value">${money(state.settings.salary_min)}</div><div class="metric-foot">Recebimento ${state.settings.pay_frequency==='weekly'?'semanal':'mensal'} • dia ${state.settings.pay_day}</div><button class="mini-edit" data-action="settings">Editar previsão ↗</button></article><article class="metric-card"><div class="metric-head"><span>Recebido no período</span><span class="metric-symbol green">↗</span></div><div class="metric-value">${money(total(rows.filter(x=>x.status==='received'),'received_amount'))}</div><div class="metric-foot">${rows.filter(x=>x.status==='received').length} fontes confirmadas</div></article><article class="metric-card"><div class="metric-head"><span>A receber</span><span class="metric-symbol orange">◷</span></div><div class="metric-value">${money(rows.filter(x=>x.status!=='received').reduce((a,x)=>a+x.expected_amount,0))}</div><div class="metric-foot">${rows.filter(x=>x.status!=='received').length} receitas previstas</div></article></section><section class="panel table-panel"><div class="panel-head"><div><h2>Fontes de receita</h2><p>Previsão e recebimentos de ${monthName(currentDate())}. Valores informados são preservados ao mudar a situação.</p></div></div><div class="table-head"><span>FONTE</span><span>DATA PREVISTA</span><span>PREVISTO</span><span>RECEBIDO</span><span>SITUAÇÃO</span><span></span></div>${rows.map(x=>`<div class="income-row"><div><span class="income-icon">↗</span><b>${esc(x.source)}</b></div><span>${new Date(x.expected_date+'T12:00:00').toLocaleDateString('pt-BR')}</span><b>${money(x.expected_amount)}</b><b>${money(x.received_amount)}</b><span class="status ${x.status==='received'?'paid':'pending'}">${x.status==='received'?'Recebido':'Previsto'}</span><div class="income-actions"><button type="button" class="expense-status-button edit" data-income-edit="${esc(x.id)}" title="Editar receita" aria-label="Editar receita" ${state.role==='viewer'?'disabled':''}>✎</button><button type="button" class="expense-status-button ${x.status==='received'?'pending':'paid'} selected" data-income-status="${x.status==='received'?'expected':'received'}" data-income-id="${esc(x.id)}" title="${x.status==='received'?'Marcar como previsto':'Confirmar recebimento'}" aria-label="${x.status==='received'?'Marcar como previsto':'Confirmar recebimento'}" ${state.role==='viewer'?'disabled':''}>${x.status==='received'?'↶':'✓'}</button></div></div>`).join('')||'<div class="empty">Nenhuma receita neste período.</div>'}</section>`}
function insightsPage(){const rows=monthRows(), non=rows.filter(x=>!x.essential), byCat=[...new Set(non.map(x=>x.category))].map(c=>({c,v:total(non.filter(x=>x.category===c))})).sort((a,b)=>b.v-a.v);const top=byCat[0];return `<div class="page-heading"><div><div class="eyebrow">CLAREZA FINANCEIRA</div><h1>Análise de gastos</h1><p>Pistas baseadas nos seus próprios lançamentos.</p></div><div class="heading-right">${selectMonth()}</div></div><section class="insight-hero"><div class="insight-orb">✳</div><div><div class="eyebrow">UM PONTO DE ATENÇÃO</div><h2>${top?`Você registrou ${money(top.v)} em ${esc(top.c.toLowerCase())}.`:'Seus dados estão começando a aparecer.'}</h2><p>${top?`Essa categoria está marcada como não essencial em ${non.filter(x=>x.category===top.c).length} lançamento(s) deste período. Revise assinaturas e compras dessa categoria para identificar algo que não está usando.`:'Registre receitas e despesas para receber uma análise descritiva das categorias.'}</p><small>Esta observação usa apenas ${rows.length} lançamento(s) de ${monthName(currentDate())} e não é aconselhamento financeiro profissional.</small></div></section><div class="insight-grid"><article class="panel"><div class="panel-head"><div><h2>Não essenciais</h2><p>Marcadas como opcionais nos lançamentos</p></div><span class="big-insight">${money(total(non))}</span></div>${non.map(x=>`<div class="insight-row"><span class="insight-dot"></span><div><b>${esc(x.description)}</b><small>${esc(x.category)}</small></div><strong>${money(x.amount)}</strong></div>`).join('')||'<div class="empty">Nenhum lançamento não essencial.</div>'}</article><article class="panel"><div class="panel-head"><div><h2>Composição do mês</h2><p>Essenciais e não essenciais</p></div></div><div class="composition"><div class="composition-number">${Math.round(total(non)/Math.max(total(rows),1)*100)}<small>%</small></div><p>das despesas estão marcadas como não essenciais</p><div class="composition-bar"><i style="width:${total(non)/Math.max(total(rows),1)*100}%"></i></div><div class="composition-legend"><span><i></i> Essenciais ${money(total(rows.filter(x=>x.essential)))}</span><span><i></i> Opcionais ${money(total(non))}</span></div></div></article></div>`}
function membersPage(){return `<div class="page-heading"><div><div class="eyebrow">ESPAÇO COMPARTILHADO</div><h1>Pessoas</h1><p>Cuide de quem pode consultar e editar os dados da casa.</p></div><button class="primary-btn" data-action="invite">＋ Convidar pessoa</button></div><section class="panel access-banner"><div class="access-icon">♧</div><div><b>Seus dados, só com quem você escolheu.</b><p>O banco aplica políticas de acesso por espaço. Cada pessoa tem um nível de permissão definido.</p></div><span class="secure-pill">● Protegido por RLS</span></section><section class="panel members-panel"><div class="panel-head"><div><h2>Membros do espaço</h2><p>${state.demo?'2 pessoas':'Membros com acesso a este espaço'}</p></div></div><div class="member-row"><div class="avatar">L</div><div class="member-info"><b>${esc(state.user?.email||founder)}</b><small>Fundador do espaço</small></div><span class="member-role admin-role">Administrador</span><span class="member-tag">Você</span></div><div class="member-row"><div class="avatar member-second">A</div><div class="member-info"><b>Ana Zanini</b><small>ana.zanini@email.com</small></div><span class="member-role editor-role">Editor</span><button class="row-more" data-action="role-menu">···</button></div><div class="roles-info"><b>Níveis de acesso</b><div><span class="member-role admin-role">Administrador</span> gerencia espaço e membros</div><div><span class="member-role editor-role">Editor</span> consulta e altera lançamentos</div><div><span class="member-role viewer-role">Visualizador</span> consulta sem alterar</div></div></section><section class="panel admin-panel"><div class="admin-mark">⚙</div><div><b>Administração do espaço</b><p>Configurações, calendário de recebimento e moeda deste espaço.</p></div><button class="outline-btn" data-action="settings">Configurar espaço ↗</button></section>`}
function render(){const pages={overview:dashboard,expenses:expensesPage,income:incomePage,insights:insightsPage,members:membersPage};document.querySelector('#app').innerHTML=`${nav()}<main class="main-area">${topbar()}<div class="page-content">${pages[state.page]()}<footer>Feito para trazer mais clareza ao dia a dia <span>✳</span> <small>${state.demo?'Modo demonstração':'Conectado com segurança'}</small></footer></div></main><nav class="mobile-nav">${[['overview','Início'],['expenses','Contas'],['income','Receitas'],['insights','Análise'],['members','Pessoas']].map(([p,l])=>`<button data-page="${p}" class="${state.page===p?'active':''}"><span>${icons[p]}</span>${l}</button>`).join('')}</nav><div class="toast"></div>`;bind()}
function openModal(title,body,save='Salvar',onSave=saveModal){document.body.insertAdjacentHTML('beforeend',`<div class="modal-backdrop" data-action="close-modal"><section class="modal" role="dialog" aria-modal="true"><div class="modal-head"><h2>${title}</h2><button class="close-modal" data-action="close-modal">×</button></div>${body}<div class="modal-actions"><button class="outline-btn" data-action="close-modal">Cancelar</button><button class="primary-btn" data-action="modal-save">${save}</button></div></section></div>`);const backdrop=document.querySelector('.modal-backdrop:last-of-type');backdrop.querySelector('[data-action="modal-save"]').onclick=onSave;backdrop.querySelectorAll('[data-action="close-modal"]').forEach(button=>button.onclick=()=>backdrop.remove());backdrop.addEventListener('click',e=>{if(e.target===backdrop)backdrop.remove()})}
function expenseModal(){openModal('Adicionar despesa',`<form id="expense-form" class="form-grid"><label class="full">Descrição<input required name="description" placeholder="Ex.: Café, mercado, aluguel" /></label><label>Valor<input required name="amount" inputmode="decimal" placeholder="0,00" /></label><label>Categoria<select name="category"><option>Alimentação</option><option>Mercado</option><option>Moradia</option><option>Contas básicas</option><option>Financiamentos</option><option>Transporte</option><option>Saúde</option><option>Assinaturas</option><option>Lojas</option><option>Outros</option></select></label><label>Vencimento<input required type="date" name="due_date" value="${iso(today.getDate())}" /></label><label>Recorrência<select name="recurrence"><option value="once">Pontual</option><option value="monthly">Mensal</option><option value="weekly">Semanal — a cada 7 dias</option><option value="annual">Anual</option></select></label><label class="check-label"><input type="checkbox" name="essential" checked /> Despesa essencial</label><label class="check-label"><input type="checkbox" name="reminder" /> Lembrar antes do vencimento</label><label class="check-label"><input type="checkbox" name="paid" /> Já foi paga</label></form><p class="modal-hint">A recorrência mensal usa o dia deste vencimento. Em meses curtos, usa o último dia. Você pode editar uma ocorrência ou as próximas pelo lápis.</p>`)}
function incomeModal(income=null,desiredStatus=null){
  if(state.role==='viewer')return;
  const amountText=value=>value==null?'':(Number(value)/100).toFixed(2).replace('.',',');
  const status=desiredStatus||income?.status||'expected';
  openModal(income?'Editar receita':'Adicionar receita',`<form id="income-form" class="form-grid">
    <label class="full">Fonte de renda<input required maxlength="160" name="source" value="${esc(income?.source||'')}" placeholder="Ex.: Salário, freelance"></label>
    <label>Valor previsto<input required name="expected_amount" inputmode="decimal" value="${amountText(income?.expected_amount)}" placeholder="0,00"></label>
    <label>Valor recebido<input name="received_amount" inputmode="decimal" value="${amountText(income?.received_amount)}" placeholder="0,00"></label>
    <label>Data prevista<input required type="date" name="expected_date" value="${income?.expected_date||iso(20)}"></label>
    <label class="check-label"><input type="checkbox" name="received" ${status==='received'?'checked':''}> Recebimento confirmado</label>
  </form><p class="modal-hint">O valor recebido é mantido ao mudar a situação. Ele entra no total quando o recebimento está confirmado.</p>`,
  income?'Salvar alterações':'Salvar',()=>saveIncome(income));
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
async function saveIncome(income){
  const form=document.querySelector('#income-form');
  if(!form||!form.reportValidity())return;
  const data=Object.fromEntries(new FormData(form)),expected=parseIncomeAmount(data.expected_amount);
  const received=form.elements.received.checked,actual=parseIncomeAmount(data.received_amount);
  if(expected===null||((data.received_amount||received)&&actual===null)){toast('Informe valores monetários válidos.');return}
  const fields={source:data.source.trim(),expected_amount:expected,received_amount:actual??0,expected_date:data.expected_date,status:received?'received':'expected'};
  if(!fields.source){toast('Informe a fonte de renda.');return}
  const button=document.querySelector('.modal [data-action="modal-save"]');
  if(button.disabled)return;
  button.disabled=true;
  try{
    if(income){
      if(supabase&&!state.demo){
        const result=await supabase.from('income').update(fields).eq('id',income.id).eq('space_id',state.spaceId).select('id').single();
        if(result.error)throw result.error;
      }
      Object.assign(income,fields);
    }else{
      const row={id:crypto.randomUUID(),...fields,recurrence:'once'};
      const result=await persist('income',row);
      if(result.error)throw result.error;
      state.income.unshift(row);
    }
    state.page='income';saveDemo();document.querySelector('.modal-backdrop')?.remove();render();toast('Receita salva');
  }catch{toast('Não foi possível salvar a receita. Confira a conexão e o acesso.')}
  finally{button.disabled=false}
}
async function setIncomeStatus(id,status){
  if(state.role==='viewer'||!['expected','received'].includes(status))return;
  const income=state.income.find(row=>row.id===id);
  if(!income||income.status===status)return;
  if(status==='received'&&!Number(income.received_amount)){incomeModal(income,'received');return}
  try{
    if(supabase&&!state.demo){
      const result=await supabase.from('income').update({status}).eq('id',id).eq('space_id',state.spaceId).select('id').single();
      if(result.error)throw result.error;
    }
    income.status=status;saveDemo();render();toast(status==='received'?'Recebimento confirmado':'Receita marcada como prevista');
  }catch{toast('Não foi possível alterar a situação da receita.')}
}
function settingsModal(){openModal('Configurar espaço',`<form id="settings-form" class="form-grid"><label>Previsão salarial mínima<input name="salary_min" inputmode="decimal" value="${(state.settings.salary_min/100).toFixed(2).replace('.',',')}" /></label><label>Frequência<select name="pay_frequency"><option value="monthly" ${state.settings.pay_frequency==='monthly'?'selected':''}>Mensal</option><option value="weekly" ${state.settings.pay_frequency==='weekly'?'selected':''}>Semanal</option></select></label><label>Dia do recebimento<input type="number" min="1" max="28" name="pay_day" value="${state.settings.pay_day}" /></label><label>Moeda<select name="currency"><option value="EUR" ${state.settings.currency==='EUR'?'selected':''}>EUR — Euro</option><option value="BRL" ${state.settings.currency==='BRL'?'selected':''}>BRL — Real</option><option value="USD" ${state.settings.currency==='USD'?'selected':''}>USD — Dólar</option></select></label></form><p class="modal-hint">A moeda atualiza todos os valores apresentados no espaço. As semanas usam o dia de recebimento como âncora.</p>`)}
function inviteModal(){openModal('Convidar pessoa',`<form id="invite-form" class="form-grid"><label class="full">Email<input required type="email" name="email" placeholder="pessoa@email.com" /></label><label class="full">Nível de acesso<select name="role"><option value="editor">Editor — pode editar lançamentos</option><option value="viewer">Visualizador — apenas consulta</option></select></label></form><p class="modal-hint">O acesso fica pendente para esse email e é aceito ao entrar com email confirmado. Configure SMTP para enviar uma mensagem de convite.</p>`,'Adicionar pessoa')}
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
async function setExpenseStatus(id,status){
  if(!Object.prototype.hasOwnProperty.call(expenseStatusLabels,status)||state.role==='viewer'||savingExpenseStatuses.has(id))return;
  const [expenseId,occurrenceDate]=id.split('::');
  const expense=state.expenses.find(row=>row.id===expenseId);
  if(!expense)return;
  const resolved=occurrenceDate?resolveExpenseOccurrence(expense,occurrenceDate,state.occurrenceStatuses,state.expenseRevisions):null;
  const payload=occurrenceDate?occurrencePayload(expense,occurrenceDate,status,status==='paid'?expenseFields(resolved):{}):null;
  savingExpenseStatuses.add(id);
  try{
    if(supabase&&!state.demo){
      const result=occurrenceDate
        ? await supabase.from('expense_occurrences').upsert(payload,{onConflict:'expense_id,occurrence_date'}).select('status').single()
        : await supabase.from('expenses').update({status}).eq('id',expenseId).eq('space_id',state.spaceId).select('id').single();
      if(result.error)throw result.error;
    }
    if(occurrenceDate){
      const key=`${expenseId}:${occurrenceDate}`,previous=state.occurrenceStatuses[key];
      state.occurrenceStatuses[key]={...(typeof previous==='object'?previous:{}),...payload};
    }
    else expense.status=status;
    saveDemo();render();toast(`Situação atualizada para ${expenseStatusLabels[status]}`);
  }catch{toast('Não foi possível atualizar a situação. Confira sua conexão e permissão.')}
  finally{savingExpenseStatuses.delete(id)}
}
function openExpenseEdit(id){
  if(state.role==='viewer')return;
  const row=[...monthRows(),...calendarRows()].find(item=>item.id===id);
  if(!row)return;
  const source=state.expenses.find(item=>item.id===(row.recurrenceParentId||row.id));
  if(!source)return;
  const categories=['Alimentação','Mercado','Moradia','Contas básicas','Financiamentos','Transporte','Saúde','Assinaturas','Lojas','Outros'];
  if(!categories.includes(row.category))categories.push(row.category);
  openModal('Editar despesa',`<form id="edit-expense-form" class="form-grid">
    ${row.recurring?`<label class="full">Aplicar a<select name="scope"><option value="one">Somente esta ocorrência</option><option value="future">Esta e as próximas</option><option value="end">Encerrar após esta ocorrência</option>${source.recurrence_end_date?'<option value="resume">Retomar recorrência</option>':''}</select></label>`:''}
    <label class="full">Descrição<input required maxlength="160" name="description" value="${esc(row.description)}"></label>
    <label>Valor<input required inputmode="decimal" name="amount" value="${(row.amount/100).toFixed(2).replace('.',',')}"></label>
    <label>Categoria<select name="category">${categories.map(c=>`<option ${c===row.category?'selected':''}>${esc(c)}</option>`).join('')}</select></label>
    <label>Vencimento<input required type="date" name="due_date" value="${row.due_date}"></label>
    <label class="check-label"><input type="checkbox" name="essential" ${row.essential?'checked':''}> Despesa essencial</label>
    <label class="check-label"><input type="checkbox" name="reminder" ${row.reminder?'checked':''}> Lembrar antes do vencimento</label>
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
      const payload=occurrencePayload(source,row.scheduledDate,row.status,{...fields,due_date_override:data.due_date===row.scheduledDate?null:data.due_date});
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
        return occurrencePayload(source,date,'paid',{...expenseFields(resolved),due_date_override:resolved.due_date===date?null:resolved.due_date});
      }).filter(Boolean);
      if(snapshots.length&&supabase&&!state.demo)await remote(supabase.from('expense_occurrences').upsert(snapshots,{onConflict:'expense_id,occurrence_date'}));
      for(const record of snapshots)state.occurrenceStatuses[`${source.id}:${record.occurrence_date}`]=record;
      const revision={expense_id:source.id,effective_date:row.scheduledDate,updated_at:new Date().toISOString(),...fields};
      if(supabase&&!state.demo)await remote(supabase.from('expense_revisions').upsert(revision,{onConflict:'expense_id,effective_date'}).select('expense_id').single());
      const revisions=state.expenseRevisions[source.id]||[];
      state.expenseRevisions[source.id]=[...revisions.filter(r=>r.effective_date!==row.scheduledDate),revision];
    }
    saveDemo();document.querySelector('.modal-backdrop')?.remove();render();toast(scope==='end'?'Recorrência encerrada':scope==='resume'?'Recorrência retomada':'Despesa atualizada');
  }catch{toast('Não foi possível salvar. Confira sua conexão e permissão.')}
  finally{button.disabled=false}
}
document.addEventListener('click',event=>{
  const incomeEdit=event.target.closest('[data-income-edit]');
  if(incomeEdit&&!incomeEdit.disabled){
    const income=state.income.find(row=>row.id===incomeEdit.dataset.incomeEdit);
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
  if(button&&!button.disabled)setExpenseStatus(button.dataset.expenseId,button.dataset.expenseStatus);
});
function bind(){document.querySelectorAll('[data-page]').forEach(x=>x.onclick=()=>{state.page=x.dataset.page;render()});document.querySelectorAll('[data-action]').forEach(x=>x.onclick=async()=>{const a=x.dataset.action;if(a==='prev-month'||a==='next-month'){const d=currentDate();d.setMonth(d.getMonth()+(a==='next-month'?1:-1));state.month=monthKey(d);render()}if(a==='quick-add')expenseModal();if(a==='expense-view-financial'){state.expenseView='financial';render()}if(a==='expense-view-calendar'){state.expenseView='calendar';render()}if(a==='add-income')incomeModal();if(a==='settings')settingsModal();if(a==='invite')inviteModal();if(a==='close-modal')document.querySelector('.modal-backdrop')?.remove();if(a==='modal-save')saveModal();if(a==='toggle-paid'){const bill=state.expenses.find(y=>y.id===x.dataset.id);bill.status=bill.status==='paid'?'pending':'paid';saveDemo();render();toast(bill.status==='paid'?'Conta marcada como paga':'Conta marcada como pendente')}if(a==='notifications')toast(`${monthRows().filter(y=>y.reminder&&y.status==='pending').length} lembretes de contas próximos`);if(a==='profile')toast('Sessão do espaço financeiro');if(a==='role-menu')toast('Gestão de papéis disponível para admins')});document.querySelectorAll('.month-control button').forEach(x=>x.onclick=()=>{const d=currentDate();d.setMonth(d.getMonth()+(x.dataset.action==='next-month'?1:-1));state.month=monthKey(d);render()});document.querySelector('.currency-select')?.addEventListener('change',async e=>{const previous=state.settings.currency,next=e.target.value;if(supabase&&!state.demo&&state.spaceId){const result=await supabase.from('spaces').update({currency:next}).eq('id',state.spaceId);if(result.error){toast('Não foi possível alterar a moeda.');e.target.value=previous;return}}state.settings.currency=next;saveDemo();render();toast(`Moeda alterada para ${next}`)})}
async function saveModal(){const modal=document.querySelector('.modal');const form=modal?.querySelector('form');if(!form)return;const data=Object.fromEntries(new FormData(form));if(form.id==='expense-form'){const row={id:crypto.randomUUID(),description:data.description.trim(),amount:cents(data.amount),category:data.category,due_date:data.due_date,status:data.paid?'paid':'pending',essential:form.elements.essential.checked,recurrence:data.recurrence,reminder:form.elements.reminder.checked};if(!row.amount){toast('Informe um valor válido');return}const result=await persist('expenses',row);if(result.error){toast('Não foi possível salvar. Confira a migração e o acesso.');return}state.expenses.unshift(row);state.page='expenses'}else if(form.id==='income-form'){await saveIncome(null);return}else if(form.id==='settings-form'){state.settings={...state.settings,salary_min:cents(data.salary_min),pay_frequency:data.pay_frequency,pay_day:Number(data.pay_day),currency:data.currency};if(supabase&&!state.demo&&state.spaceId){const space=await supabase.from('spaces').update({currency:data.currency}).eq('id',state.spaceId);const pref=await supabase.from('space_settings').upsert({space_id:state.spaceId,salary_min:state.settings.salary_min,pay_frequency:state.settings.pay_frequency,pay_day:state.settings.pay_day});if(space.error||pref.error){toast('Preferências não foram salvas. Confirme se você é admin.');return}}toast('Preferências atualizadas')}else if(form.id==='invite-form'){if(state.demo){toast('No modo demonstração, convites não são enviados');return}const result=await supabase.from('space_invites').upsert({space_id:state.spaceId,email:data.email.toLowerCase(),role:data.role},{onConflict:'space_id,email'});if(result.error){toast('Convite não foi salvo. Confira se você é admin.');return}toast('Acesso preparado. A pessoa poderá entrar com esse email após confirmação.');document.querySelector('.modal-backdrop')?.remove();render();return}saveDemo();document.querySelector('.modal-backdrop')?.remove();render();if(form.id!=='settings-form')toast('Lançamento salvo')}
async function authScreen(){document.querySelector('#app').innerHTML=`<main class="auth-screen"><div class="auth-card"><div class="brand"><div class="brand-mark">m<span>.</span></div><div><b>meu espaço</b><small>finanças da casa</small></div></div><div class="eyebrow">ACESSO SEGURO</div><h1>Mais clareza<br>para o seu dinheiro.</h1><p>Entre para acompanhar as finanças compartilhadas do seu espaço.</p><form id="auth-form"><label>Email<input required type="email" name="email" autocomplete="email" placeholder="voce@email.com"></label><label>Senha<input required type="password" name="password" autocomplete="current-password" minlength="6" placeholder="Mínimo de 6 caracteres"></label><button class="primary-btn" type="submit">Entrar no meu espaço ↗</button><button class="auth-signup" type="button" id="signup">Ainda não tem conta? <b>Criar conta</b></button></form><small class="auth-privacy">Seus dados financeiros ficam protegidos por políticas de acesso do espaço.</small></div><div class="auth-art"><span class="auth-sun">✳</span><div class="auth-art-copy"><b>Um plano mais leve<br>começa com clareza.</b><span>Receitas, contas e metas num só lugar.</span></div><div class="fake-card"><small>SALDO DO MÊS</small><b>R$ 4.280,50</b><span>↗ panorama financeiro</span></div></div></main>`;const f=document.querySelector('#auth-form');f.onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(f));const r=await supabase.auth.signInWithPassword({email:d.email,password:d.password});if(r.error){toast(r.error.message);return}state.user=r.data.user;await boot()};document.querySelector('#signup').onclick=async()=>{const d=Object.fromEntries(new FormData(f));if(!d.email||!d.password){toast('Preencha email e senha para criar a conta');return}const r=await supabase.auth.signUp({email:d.email,password:d.password,options:{emailRedirectTo:window.location.origin}});if(r.error)toast(r.error.message);else toast('Confira seu email para confirmar o cadastro')};}
async function loadSpace(){if(!supabase||!state.user)return;let {data:members}=await supabase.from('space_members').select('space_id,role,spaces(name,currency,locale)').limit(1);if(!members?.length){const {data:invites}=await supabase.from('space_invites').select('space_id,role').eq('email',state.user.email.toLowerCase());for(const invite of invites||[]){const accepted=await supabase.from('space_members').upsert({space_id:invite.space_id,user_id:state.user.id,role:invite.role});if(!accepted.error){await supabase.from('space_invites').delete().eq('space_id',invite.space_id).eq('email',state.user.email.toLowerCase());break}}({data:members}=await supabase.from('space_members').select('space_id,role,spaces(name,currency,locale)').limit(1))}const member=members?.[0];if(!member){state.workspace='Crie seu espaço';state.role='admin';return}state.workspace=member.spaces?.name||'Meu espaço';state.role=member.role;state.spaceId=member.space_id;state.settings={...state.settings,currency:member.spaces?.currency||'BRL',locale:member.spaces?.locale||'pt-BR'};const [e,i,s]=await Promise.all([supabase.from('expenses').select('*').eq('space_id',state.spaceId),supabase.from('income').select('*').eq('space_id',state.spaceId),supabase.from('space_settings').select('*').eq('space_id',state.spaceId).maybeSingle()]);if(!e.error)state.expenses=e.data;if(!i.error)state.income=i.data;if(s.data)state.settings={...state.settings,...s.data};state.demo=false}
async function createSpace(){const form=document.querySelector('#create-space');if(!form?.reportValidity())return;const data=Object.fromEntries(new FormData(form));const {data:space,error}=await supabase.from('spaces').insert({name:data.name,currency:data.currency,locale:data.locale,created_by:state.user.id}).select().single();if(error){toast(error.message);return}const membership=await supabase.from('space_members').insert({space_id:space.id,user_id:state.user.id,role:'admin'});if(membership.error){toast(membership.error.message);return}const pref=await supabase.from('space_settings').insert({space_id:space.id});if(pref.error){toast(pref.error.message);return}state.spaceId=space.id;state.workspace=space.name;state.demo=false;state.settings.currency=data.currency;state.settings.locale=data.locale;document.querySelector('.modal-backdrop')?.remove();render()}
function showStartup(message,canRetry=false){const app=document.querySelector('#app');if(!app)return;app.innerHTML=`<main style="min-height:100vh;display:grid;place-items:center;padding:24px;background:#f6f7f4;color:#26352a;font-family:Manrope,Arial,sans-serif"><section style="text-align:center;max-width:360px"><div class="brand-mark" style="margin:0 auto 20px">m<span>.</span></div><h1 style="font-size:22px;margin:0 0 10px">Meu Espaço</h1><p style="color:#718072;line-height:1.6">${esc(message)}</p>${canRetry?'<button id="startup-retry" class="primary-btn" style="margin-top:12px">Tentar novamente</button>':''}</section></main>`;if(canRetry)document.querySelector('#startup-retry').onclick=()=>boot()}
async function boot(){
  if(bootPromise)return bootPromise;
  bootPromise=(async()=>{
    if(!supabase){render();return}
    if(!state.user){await authScreen();return}
    showStartup('Carregando seu espaço financeiro…');
    try{await loadSpace();await loadOccurrenceStatuses()}catch{showStartup('Não foi possível carregar as despesas. Verifique a conexão e tente novamente.',true);return}
    if(state.spaceId){render();return}
    state.workspace='Crie seu espaço';
    state.role='admin';
    render();
    if(document.querySelector('#create-space'))return;
    openModal('Criar espaço financeiro',`<form id="create-space" class="form-grid"><label class="full">Nome do espaço<input name="name" required value="Minha casa" /></label><label>Moeda<select name="currency"><option value="EUR" selected>Euro — EUR</option><option value="BRL">Real — BRL</option><option value="USD">Dólar — USD</option></select></label><label>Localidade<input name="locale" value="pt-BR" /></label></form>`,'Criar espaço',createSpace);
  })();
  try{await bootPromise}finally{bootPromise=null}
}
if(supabase)supabase.auth.onAuthStateChange((_event,session)=>{if(session&&!state.user){state.user=session.user;setTimeout(()=>boot(),0)}});
boot();





