import {html,markup,t} from './i18n.js';
const escapeText=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function renderWeeklyChart(weeks,{total,money,rangeLabel}){
  if(!weeks.length)return markup('<p class="weekly-empty">Nenhuma semana neste período.</p>');
  const amounts=weeks.map(w=>Math.max(0,Number(total(w.rows))||0));
  const max=Math.max(...amounts,1);
  return html`<ul class="weekly-columns" style="--week-count:${weeks.length}">${weeks.map((w,index)=>{
    const amount=amounts[index], ratio=Math.max(7,amount/max*100)*0.82;
    const dates=rangeLabel(w.start,w.end).split(' – ');
    const value=money(amount).replace(',00','');
    return html`<li class="weekly-column">
      <div class="weekly-plot"><span class="weekly-value">${escapeText(value)}</span>
        <i class="weekly-bar ${w.n===Math.ceil(weeks.length/2)?'weekly-bar-current':''}" style="--bar-height:${ratio}%" aria-hidden="true"></i>
      </div>
      <div class="weekly-caption"><strong>${t('Semana')} ${w.n}</strong>
        <span class="weekly-dates"><span>${escapeText(dates[0])}</span><span class="weekly-separator">–</span><span>${escapeText(dates[1]||'')}</span></span>
      </div>
    </li>`;
  }).join('')}</ul>`;
}
