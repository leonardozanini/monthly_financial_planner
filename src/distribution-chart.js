import {html,markup,t} from './i18n.js';
const escapeText=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function renderDistributionChart(bins,money){
  if(!bins.length)return markup('<p class="weekly-empty">Sem faixas neste período.</p>');
  const max=Math.max(1,...bins.map(b=>Number(b.value)||0));
  return html`<ul class="weekly-columns distribution-columns" style="--week-count:${bins.length}" aria-label="Despesas por faixa de dias">${bins.map(b=>{
    const value=Math.max(0,Number(b.value)||0);
    const height=value/max*82;
    const days=b.start===b.end?`Dia ${b.start}`:`Dias ${b.start}–${b.end}`;
    return html`<li class="weekly-column">
      <div class="weekly-plot"><span class="weekly-value">${escapeText(money(value))}</span>
        <i class="weekly-bar" style="--bar-height:${height}%" aria-hidden="true"></i></div>
      <div class="weekly-caption"><strong>${escapeText(t(days.replace(/^Dias /,"Dias ").replace(/^Dia /,"Dia ")))}</strong></div>
    </li>`;
  }).join('')}</ul>`;
}
