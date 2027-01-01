import {bi,html} from './i18n.js';

export async function guidedDeletion(client,action='state',space=null,target=null,confirmation=null){
  const {data,error}=await client.rpc('guided_account_deletion',{
    p_action:action,p_space:space,p_target:target,p_confirmation:confirmation
  });
  if(error)throw error;
  if(action==='notice_count'){
    if(!Number.isInteger(data?.count)||data.count<0)throw new Error('Invalid count');
  }else if(!data||typeof data.pending!=='boolean'||!Array.isArray(data.spaces)||
    !Array.isArray(data.offers)||!Array.isArray(data.closures)||!Array.isArray(data.notices))throw new Error('Invalid state');
  return data;
}

const noticeLabels={
  transfer_offer:['Oferta de titularidade','Ownership offer'],
  transfer_accepted:['Titularidade aceita','Ownership accepted'],
  transfer_declined:['Titularidade recusada','Ownership declined'],
  transfer_cancelled:['Oferta cancelada','Offer cancelled'],
  closure_requested:['Encerramento solicitado','Closure requested'],
  closure_rejected:['Encerramento cancelado ou recusado','Closure cancelled or declined'],
  space_closed:['Espaço encerrado','Space closed']
};
const choiceLabels={
  transfer_pending:['Aguardando aceite','Awaiting acceptance'],
  transfer_declined:['Transferência recusada','Transfer declined'],
  closure_pending:['Encerramento em análise','Closure under review'],
  closure_declined:['Encerramento recusado','Closure declined'],
  cancelled:['Escolha cancelada','Choice cancelled']
};
const label=pair=>pair?bi(...pair):'';

export function guidedDeletionContent(data,esc){
  return html`<div class="guided-deletion">
    ${data.pending?html`<p>${bi('Seu pedido está pendente. Resolva cada espaço que você possui. A exclusão da conta continua sob revisão administrativa.','Your request is pending. Resolve each space you own. Account deletion still requires administrative review.')}</p>
      ${data.spaces.length?data.spaces.map(s=>html`<section class="guide-card"><h3>${esc(s.name)}</h3>
        ${s.choice?html`<p>${label(choiceLabels[s.choice])||bi('Escolha registrada','Choice recorded')}</p>`:''}
        ${s.members.length?html`<label>${bi('Escolha o sucessor','Choose a successor')}<select data-guide-target>
          <option value="">${bi('Selecione uma pessoa','Select a person')}</option>
          ${s.members.map(m=>html`<option value="${esc(m.id)}" ${m.id===s.successor_id?'selected':''}>${esc(m.email)}</option>`).join('')}
        </select></label><button class="outline-btn" data-guide-action="offer" data-space="${esc(s.id)}">${bi('Enviar oferta de titularidade','Send ownership offer')}</button>`:html`<p>${bi('Convide um membro confirmado para transferir a titularidade.','Invite a confirmed member to transfer ownership.')}</p>`}
        <button class="outline-btn danger-btn" data-guide-action="request_close" data-space="${esc(s.id)}">${bi('Solicitar encerramento','Request closure')}</button>
        ${s.choice?html`<button class="outline-btn" data-guide-action="clear_choice" data-space="${esc(s.id)}">${bi('Cancelar escolha','Cancel choice')}</button>`:''}
      </section>`).join(''):html`<p>${bi('Nenhum espaço sob sua titularidade. Seu pedido pode seguir para revisão.','You own no spaces. Your request can proceed to review.')}</p>`}
      <button class="outline-btn" data-guide-action="cancel_request">${bi('Cancelar pedido de exclusão','Cancel deletion request')}</button>`
      :html`<p>${bi('Você não tem um pedido de exclusão ativo.','You have no active deletion request.')}</p>
      <button class="primary-btn" data-guide-action="start">${bi('Iniciar pedido de exclusão','Start deletion request')}</button>`}
    ${data.offers.length?html`<h3>${bi('Ofertas recebidas','Incoming offers')}</h3>${data.offers.map(o=>html`<section class="guide-card"><b>${esc(o.name)}</b>
      <p>${bi('Aceitar torna você proprietário e administrador. O titular anterior passa a editor até a exclusão da conta. Os dados permanecem compartilhados.','Accepting makes you the owner and administrator. The previous owner becomes an editor until account deletion. Shared data is retained.')}</p>
      <button class="primary-btn" data-guide-action="accept" data-space="${esc(o.space_id)}">${bi('Aceitar titularidade','Accept ownership')}</button>
      <button class="outline-btn" data-guide-action="decline" data-space="${esc(o.space_id)}">${bi('Recusar','Decline')}</button></section>`).join('')}` :''}
    ${data.is_system_admin&&data.closures.length?html`<h3>${bi('Revisão administrativa','Administrative review')}</h3>
      ${data.closures.map(c=>html`<section class="guide-card"><b>${esc(c.name)}</b>
        <p>${bi('A aprovação exclui o espaço e todos os lançamentos de forma definitiva. Digite o nome exato para confirmar.','Approval permanently deletes the space and all its entries. Type its exact name to confirm.')}</p>
        <label>${bi('Nome do espaço','Space name')}<input data-guide-confirm autocomplete="off"></label>
        <button class="outline-btn danger-btn" data-guide-action="approve_close" data-space="${esc(c.space_id)}">${bi('Aprovar e excluir espaço','Approve and delete space')}</button>
        <button class="outline-btn" data-guide-action="reject_close" data-space="${esc(c.space_id)}">${bi('Recusar encerramento','Decline closure')}</button>
      </section>`).join('')}` :''}
    ${data.notices.length?html`<h3>${bi('Avisos','Notices')}</h3><ul>${data.notices.map(n=>html`<li>${esc(n.name)} · ${label(noticeLabels[n.kind])}</li>`).join('')}</ul>
      <button class="outline-btn" data-guide-action="read_notices">${bi('Marcar avisos como lidos','Mark notices as read')}</button>`:''}
  </div>`;
}
