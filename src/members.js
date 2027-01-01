import {html,markup,t} from './i18n.js';
import {invitationUrl} from './invitation-links.js';
const roles={admin:'Administrador',editor:'Editor',viewer:'Visualizador'};
const roleOptions=selected=>Object.entries(roles).map(([v,label])=>html`<option value="${v}" ${v===selected?'selected':''}>${t(label)}</option>`).join('');

export function renderMembersPage(state,esc) {
  const admin=state.role==='admin', me=state.user?.id;
  const members=state.members||[], invites=state.memberInvites||[];
  const list=members.map(member=>{
    const self=member.user_id===me, locked=self||member.is_creator;
    return html`<div class="member-row"><div class="avatar">${esc((member.email||'?').slice(0,1).toUpperCase())}</div>
      <div class="member-info"><b>${esc(member.email||'Conta sem email')}</b><small>${member.is_creator?t('Fundador do espaço'):t('Membro do espaço')}</small></div>
      <span class="member-role ${member.role==='admin'?'admin-role':member.role==='editor'?'editor-role':'viewer-role'}">${esc(t(roles[member.role]||member.role))}</span>
      ${self?markup('<span class="member-tag">Você</span>'):''}
      ${admin&&!locked?html`<div class="member-actions"><button class="outline-btn" data-member-action="role" data-member-id="${esc(member.user_id)}">Alterar acesso</button><button class="outline-btn danger-btn" data-member-action="remove" data-member-id="${esc(member.user_id)}">Remover</button></div>`:''}</div>`;
  }).join('');
  const pending=invites.map(inv=>html`<div class="member-row"><div class="avatar">✉</div><div class="member-info"><b>${esc(inv.email)}</b><small>Convite pendente</small></div>
    <span class="member-role viewer-role">${esc(t(roles[inv.role]||inv.role))}</span>
    <details class="invite-menu"><summary aria-label="Opções do convite de ${esc(inv.email)}">⋯</summary>
      <div class="invite-menu-items">
        <button data-member-action="message" data-member-id="${esc(inv.id)}">Copiar mensagem</button>
        <button data-member-action="copy" data-member-id="${esc(inv.id)}">Copiar link</button>
        <button class="danger-btn" data-member-action="cancel" data-member-id="${esc(inv.id)}">Cancelar convite</button>
      </div>
    </details></div>`).join('');
  return html`<div class="page-heading"><div><div class="eyebrow">ESPAÇO COMPARTILHADO</div><h1>Pessoas</h1><p>Gerencie quem pode consultar e editar os dados do espaço.</p></div>
    <div class="heading-right">${(state.spaces?.length||0)>1?markup('<button class="outline-btn" data-action="switch-space">Trocar espaço</button>'):''}
    ${admin?markup('<button class="primary-btn" data-action="invite">＋ Convidar pessoa</button>'):''}</div></div>
    <section class="panel access-banner"><div class="access-icon">♧</div><div><b>Acesso ao espaço</b><p>Somente membros autorizados podem consultar os dados financeiros.</p></div></section>
    <section class="panel members-panel"><div class="panel-head"><div><h2>Membros do espaço</h2><p>Contas com acesso ao espaço atual</p></div></div>
      ${state.membersLoading?markup('<div class="empty">Carregando membros…</div>'):state.membersError?markup('<div class="empty">Não foi possível carregar os membros. <button class="outline-btn" data-member-action="retry">Tentar novamente</button></div>'):list||markup('<div class="empty">Nenhum membro encontrado.</div>')}
      <div class="roles-info"><b>Níveis de acesso</b><div><span class="member-role admin-role">Administrador</span> gerencia membros e lançamentos</div><div><span class="member-role editor-role">Editor</span> consulta e altera lançamentos</div><div><span class="member-role viewer-role">Visualizador</span> consulta os dados</div></div>
    </section>
    ${admin?html`<section class="panel members-panel planning-receipts"><div class="panel-head"><div><h2>Convites pendentes</h2><p>A pessoa precisa entrar com o email confirmado.</p></div></div>${pending||markup('<div class="empty">Nenhum convite pendente.</div>')}</section>
    <section class="panel admin-panel"><div class="admin-mark">⚙</div><div><b>Administração do espaço</b><p>Configurações e moeda deste espaço.</p></div><button class="outline-btn" data-action="settings">Configurar espaço ↗</button></section>`:''}`;
}

export function createMembersActions({getState,supabase,openModal,esc,render,toast}) {
  document.addEventListener('click',event=>{
    document.querySelectorAll('.invite-menu[open]').forEach(menu=>{
      if(!menu.contains(event.target)||event.target.closest('button'))menu.open=false;
    });
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape')document.querySelectorAll('.invite-menu[open]').forEach(menu=>menu.open=false);
  });
  async function refreshMembers() {
    const state=getState(), space=state.spaceId;
    if(!space||!supabase){state.members=[];state.memberInvites=[];state.membersLoading=false;return}
    state.membersLoading=true;state.membersError=false;
    if(state.page==='members')render();
    try {
      const [members,invites]=await Promise.all([
        supabase.rpc('list_space_members',{target_space:space}),
        state.role==='admin'?supabase.from('space_invites').select('id,email,role,message_text').eq('space_id',space):Promise.resolve({data:[],error:null})
      ]);
      if(members.error||invites.error)throw members.error||invites.error;
      if(state.spaceId!==space)return;
      state.members=members.data||[];state.memberInvites=invites.data||[];
    }catch{state.members=[];state.memberInvites=[];state.membersError=true}
    finally{state.membersLoading=false;if(state.page==='members')render()}
  }
  async function finish(message) {
    document.querySelector('.modal-backdrop')?.remove();
    await refreshMembers();toast(message);
  }
  function showInviteLink(id) {
    const url=invitationUrl(id,window.location.origin);
    openModal('Compartilhar convite',html`<p>Copie o link e envie à pessoa pelo seu aplicativo de mensagens ou email.</p>
      <label class="full">Link do convite<input id="invite-link" readonly value="${esc(url)}"></label>
      <p class="modal-hint">A pessoa deve entrar com o email convidado e confirmar sua identidade. O link sozinho não libera acesso.</p>`,'Copiar link',async()=>{
      const input=document.querySelector('#invite-link');
      try { await navigator.clipboard.writeText(url); toast('Link copiado'); document.querySelector('.modal-backdrop')?.remove(); }
      catch { input.focus(); input.select(); toast('Selecione e copie o link manualmente.'); }
    });
  }
  async function copyInviteMessage(message) {
    if(!message){toast('Mensagem indisponível. Atualize os convites.');return}
    document.querySelectorAll('.invite-menu[open]').forEach(menu=>menu.open=false);
    try { await navigator.clipboard.writeText(message);toast('Mensagem copiada'); }
    catch {
      openModal('Mensagem do convite',html`<p>Copie a mensagem e envie por onde preferir.</p>
        <label class="full">Mensagem<textarea id="invite-message" rows="8">${esc(message)}</textarea></label>`,'Copiar mensagem',async()=>{
        const input=document.querySelector('#invite-message');
        try { await navigator.clipboard.writeText(input.value);toast('Mensagem copiada');document.querySelector('.modal-backdrop')?.remove(); }
        catch { input.focus();input.select();toast('Selecione e copie a mensagem manualmente.'); }
      });
    }
  }
  function inviteModal() {
    const state=getState();
    if(state.role!=='admin'||!supabase||state.demo){toast('Convites disponíveis para administradores do espaço conectado.');return}
    openModal('Convidar pessoa',html`<form id="member-invite-form" class="form-grid">
      <label class="full">Email<input required type="email" name="email" placeholder="pessoa@email.com"></label>
      <label class="full">Nível de acesso<select name="role"><option value="editor">Editor</option><option value="viewer">Visualizador</option></select></label>
      </form><p class="modal-hint">Depois de criar, use o menu do convite para copiar a mensagem e enviá-la por onde preferir.</p>`,'Criar convite',async()=>{
      const form=document.querySelector('#member-invite-form');
      if(!form.reportValidity())return;
      const data=Object.fromEntries(new FormData(form)), email=data.email.trim().toLowerCase();
      if((state.members||[]).some(m=>m.email?.toLowerCase()===email)){toast('Essa pessoa já faz parte do espaço.');return}
      const result=await supabase.from('space_invites').insert({space_id:state.spaceId,email,role:data.role}).select('id').single();
      if(result.error){toast(result.error.code==='23505'?'Já existe um convite para esse email.':'Não foi possível criar o convite.');return}
      await finish('Convite criado');
    });
  }
  function handleMemberAction(action,id) {
    const state=getState();
    if(action==='retry'){refreshMembers();return}
    if(state.role!=='admin'||!supabase||state.demo)return;
    const member=(state.members||[]).find(m=>m.user_id===id);
    const invite=(state.memberInvites||[]).find(i=>i.id===id);
    if(action==='role'&&member&&!member.is_creator&&member.user_id!==state.user?.id){
      openModal('Alterar acesso',html`<form id="member-role-form" class="form-grid"><p class="full">${esc(member.email)}</p>
        <label class="full">Nível de acesso<select name="role">${roleOptions(member.role)}</select></label></form>`,'Salvar',async()=>{
        const role=document.querySelector('#member-role-form').elements.role.value;
        const result=await supabase.from('space_members').update({role}).eq('space_id',state.spaceId).eq('user_id',id).select('user_id').single();
        if(result.error){toast('Não foi possível alterar o acesso.');return}
        await finish('Acesso atualizado');
      });
    }else if(action==='remove'&&member&&!member.is_creator&&member.user_id!==state.user?.id){
      openModal('Remover acesso',html`<p>Remover o acesso de <b>${esc(member.email)}</b> a este espaço?</p>`,'Remover acesso',async()=>{
        const result=await supabase.from('space_members').delete().eq('space_id',state.spaceId).eq('user_id',id).select('user_id').single();
        if(result.error){toast('Não foi possível remover o acesso.');return}
        await finish('Acesso removido');
      });
    }else if(action==='message'&&invite){
      copyInviteMessage(invite.message_text);
    }else if(action==='copy'&&invite){
      showInviteLink(invite.id);
    }else if(action==='cancel'&&invite){
      openModal('Cancelar convite',html`<p>Cancelar o convite para <b>${esc(invite.email)}</b>?</p>`,'Cancelar convite',async()=>{
        const result=await supabase.from('space_invites').delete().eq('space_id',state.spaceId).eq('id',id).select('id').single();
        if(result.error){toast('Não foi possível cancelar o convite.');return}
        await finish('Convite cancelado');
      });
    }
  }
  return {refreshMembers,inviteModal,handleMemberAction};
}
