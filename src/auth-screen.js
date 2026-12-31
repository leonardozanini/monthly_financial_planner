import {invitationId,invitationUrl} from './invitation-links.js';
import {passwordRequirements} from './password-policy.js';

export function renderAuthScreen({supabase,onSignedIn,onPrivacy}) {
  const invite=invitationId(location.search);
  let mode=invite?'signup':'login';
  const app=document.querySelector('#app');
  app.innerHTML=`<main class="auth-screen"><div class="auth-card">
    <div class="brand"><div class="brand-mark">m<span>.</span></div><div><b>meu espaço</b><small>finanças da casa</small></div></div>
    <div class="eyebrow" id="auth-eyebrow"></div><h1 id="auth-title"></h1><p id="auth-description"></p>
    <form id="auth-form"><label>Email<input required type="email" name="email" autocomplete="email" placeholder="voce@email.com"></label>
      <label>Senha<input required type="password" name="password" minlength="6" placeholder="Mínimo de 6 caracteres"></label>
      <ul id="password-requirements" hidden aria-label="Requisitos da senha"></ul>
      <p id="auth-feedback" role="status"></p><button class="primary-btn" type="submit" id="auth-submit"></button>
      <button class="auth-signup" type="button" id="auth-toggle"></button></form>
    <small class="auth-privacy">Seus dados financeiros ficam protegidos por políticas de acesso do espaço.</small>
    <button class="auth-signup" type="button" id="auth-privacy">Privacidade e dados</button></div>
    <div class="auth-art"><span class="auth-sun">✳</span><div class="auth-art-copy"><b>Um plano mais leve<br>começa com clareza.</b><span>Receitas, contas e metas num só lugar.</span></div></div>
    </main>`;
  const form=document.querySelector('#auth-form'), feedback=document.querySelector('#auth-feedback');
  const submit=document.querySelector('#auth-submit'), toggle=document.querySelector('#auth-toggle');
  const requirements=document.querySelector('#password-requirements');
  function showRequirements(){
    requirements.hidden=mode!=='signup';
    if(requirements.hidden)return;
    requirements.replaceChildren(...passwordRequirements(form.elements.password.value).map(rule=>{
      const item=document.createElement('li');
      item.textContent=(rule.met?'✓ ':'○ ')+rule.label;
      return item;
    }));
  }
  form.elements.password.addEventListener('input',showRequirements);
  document.querySelector('#auth-privacy').onclick=()=>onPrivacy?.();
  function update(){
    const signup=mode==='signup';
    document.querySelector('#auth-eyebrow').textContent=invite?'CONVITE':'ACESSO SEGURO';
    document.querySelector('#auth-title').textContent=signup?'Crie sua conta':'Entre no seu espaço';
    document.querySelector('#auth-description').textContent=invite
      ?'Use o email para o qual o convite foi criado.'
      :signup?'Cadastre seu email e uma senha para continuar.':'Entre para acompanhar as finanças compartilhadas do seu espaço.';
    form.elements.password.autocomplete=signup?'new-password':'current-password';
    submit.textContent=signup?'Criar conta':'Entrar no meu espaço ↗';
    toggle.textContent=signup?'Já tenho conta. Entrar':'Ainda não tenho conta. Criar conta';
    feedback.textContent='';
    showRequirements();
  }
  toggle.onclick=()=>{mode=mode==='signup'?'login':'signup';form.elements.password.value='';update()};
  form.onsubmit=async event=>{
    event.preventDefault();
    const email=form.elements.email.value.trim(),password=form.elements.password.value;
    if(mode==='signup'&&passwordRequirements(password).some(rule=>!rule.met)){
      feedback.textContent='A senha precisa cumprir os requisitos indicados.';
      return;
    }
    submit.disabled=true;feedback.textContent='';
    try {
      if(mode==='signup'){
        const {data,error}=await supabase.auth.signUp({email,password,options:{
          emailRedirectTo:invite?invitationUrl(invite,location.origin):location.origin
        }});
        if(error){feedback.textContent=error.code==='weak_password'?'A senha não atende à política de segurança. Escolha outra.':'Não foi possível criar a conta. Confira o email e tente novamente.';return}
        if(data.session&&data.user){await onSignedIn(data.user);return}
        feedback.textContent='Confira seu email e confirme o cadastro para continuar. Se já tiver conta, entre com sua senha.';
      }else{
        const {data,error}=await supabase.auth.signInWithPassword({email,password});
        if(error||!data.user){feedback.textContent='Não foi possível entrar. Confira o email e a senha.';return}
        await onSignedIn(data.user);
      }
    }catch{feedback.textContent='Verifique sua conexão e tente novamente.'}
    finally{submit.disabled=false}
  };
  update();
}
