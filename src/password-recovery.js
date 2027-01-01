import {html,markup,t,languagePicker} from './i18n.js';
import {passwordRequirements} from './password-policy.js';

export async function requestPasswordRecovery(client,email,origin){
  return client.auth.resetPasswordForEmail(email.trim(),{
    redirectTo:new URL('/?recovery=1',origin).href
  });
}

export async function saveRecoveredPassword(client,password,confirmation){
  if(password.length<6||passwordRequirements(password).some(rule=>!rule.met))
    return 'A senha precisa cumprir os requisitos indicados.';
  if(password!==confirmation)return 'As senhas precisam ser iguais.';
  const {error}=await client.auth.updateUser({password});
  return error?'Não foi possível salvar a senha. Solicite outro link se ele tiver expirado.':null;
}

export function recoveryMarker(value){
  try{
    if(value===undefined)return sessionStorage.getItem('password-recovery');
    if(value)sessionStorage.setItem('password-recovery',value);
    else sessionStorage.removeItem('password-recovery');
  }catch{}
  return null;
}

export function renderPasswordRecovery({client,onComplete,onCancel}){
  const app=document.querySelector('#app');
  app.innerHTML=html`<main class="auth-screen"><div class="auth-card">${languagePicker()}
    <div class="brand"><img class="brand-mark" src="/brand/icon.svg" alt="" aria-hidden="true"><div><b>Meu Espaço</b><small>Finanças compartilhadas</small></div></div>
    <div class="eyebrow">ACESSO SEGURO</div><h1>Defina uma nova senha</h1>
    <p>Escolha uma senha para sua conta.</p>
    <form id="recovery-form">
      <label>Nova senha<input name="password" type="password" autocomplete="new-password" minlength="6" required></label>
      <ul id="recovery-rules" aria-label="Requisitos da senha"></ul>
      <label>Confirme a senha<input name="confirmation" type="password" autocomplete="new-password" required></label>
      <p id="recovery-feedback" role="status"></p>
      <button class="primary-btn" type="submit">Salvar nova senha</button>
      <button class="auth-signup" type="button" id="recovery-cancel">Cancelar e sair</button>
    </form></div></main>`;
  const form=document.querySelector('#recovery-form'), rules=document.querySelector('#recovery-rules');
  const feedback=document.querySelector('#recovery-feedback'),submit=form.querySelector('button[type="submit"]');
  const showRules=()=>rules.replaceChildren(...passwordRequirements(form.elements.password.value).map(rule=>{
    const item=document.createElement('li');
    item.textContent=(rule.met?'✓ ':'○ ')+t(rule.label);
    return item;
  }));
  form.elements.password.addEventListener('input',showRules);
  showRules();
  document.querySelector('#recovery-cancel').onclick=onCancel;
  form.onsubmit=async event=>{
    event.preventDefault();submit.disabled=true;
    try{
      const error=await saveRecoveredPassword(client,form.elements.password.value,form.elements.confirmation.value);
      if(error){feedback.textContent=t(error);return}
      form.reset();await onComplete();
    }catch{feedback.textContent=t('Verifique sua conexão e tente novamente.')}
    finally{submit.disabled=false}
  };
}
