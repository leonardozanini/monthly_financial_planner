import {html,markup,t} from './i18n.js';
import {missingSession} from './session-recovery.js';

export const privacyInformation = html`<div class="privacy-information">
  <p>O aplicativo usa seu email para identificar a conta e controlar o acesso aos espaços. A senha é gerenciada pelo Supabase Auth.</p>
  <p>Os lançamentos financeiros, configurações e permissões são compartilhados com os membros autorizados do mesmo espaço. Convites incluem o email convidado e podem ser copiados para envio fora do aplicativo.</p>
  <p>O Supabase fornece autenticação e banco de dados. A Vercel hospeda o aplicativo.</p>
  <p>Para solicitar exclusão da conta, use a opção abaixo quando estiver conectado. A solicitação passa por análise antes da exclusão. Para acesso ou correção, procure o administrador do espaço.</p>
  <p>Quando conectado, você pode baixar os dados básicos da sua conta e suas associações a espaços. O arquivo não inclui os lançamentos financeiros compartilhados.</p>
</div>`;

export function buildAccountExport(user,spaces=[]){
  if(!user?.id)throw new Error('Sessão necessária');
  return {
    conta:{
      id:user.id,
      email:user.email||null,
      criada_em:user.created_at||null,
      email_confirmado_em:user.email_confirmed_at||null
    },
    espacos:spaces.map(m=>({
      id:m.space_id,
      nome:m.spaces?.name||null,
      papel:m.role,
      associado_em:m.created_at||null
    }))
  };
}

export function downloadAccountExport(user,spaces){
  const data=buildAccountExport(user,spaces);
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;link.download='meus-dados-conta.json';
  document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}

export async function signOutCurrentSession(supabase, storage, userId, clearLocalAuth) {
  const {error}=await supabase.auth.signOut({scope:'local'});
  if(error){
    if(missingSession(error)&&clearLocalAuth?.()){
      // The server already rejected this session. Remove its local copy too.
    }else{
      const {data,error:sessionError}=await supabase.auth.getSession();
      if(sessionError||data?.session)throw error;
    }
  }
  try { if(userId)storage?.removeItem('selected-space:'+userId); } catch {}
}
