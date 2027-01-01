import {AuthClient} from './auth-client.mjs';
const client = new AuthClient();
const forms = [...document.querySelectorAll('[data-auth-login]')];
const opener = document.querySelector('[data-bv-login]');
const logout = document.querySelector('[data-auth-logout]');
const profile = document.querySelector('[data-account-profile]');
const profileFields = document.querySelector('[data-profile-fields]');
const loginLink = document.querySelector('[data-account-login]');
const dialog = document.getElementById('bv-login-dialog');
const retryButtons = forms.map(form => {
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'bv-login-retry'; button.textContent = 'Volver a comprobar'; button.hidden = true;
  button.addEventListener('click',refresh); form.after(button); return button;
});
let busy = false;
let verified = false;
function message(text) {
  document.querySelectorAll('[data-auth-status],[data-account-status],#bv-login-state').forEach(node => { node.textContent = text; });
}
function clearPasswords() { forms.forEach(form => { const input = form.elements.namedItem('password'); if (input) input.value = ''; }); }
function controls(ready = false) {
  forms.forEach(form => {
    const disabled = busy || !ready || verified;
    form.querySelectorAll('fieldset,input,button').forEach(node => { node.disabled = disabled; });
    form.setAttribute('aria-busy', String(busy));
  });
  if (logout) logout.disabled = busy || !verified;
  retryButtons.forEach(button => { button.disabled = busy; button.hidden = ready || verified; });
}
function clearProfile() {
  verified = false;
  if (profile) profile.hidden = true;
  profileFields?.replaceChildren();
  if (opener) { opener.dataset.accountReady = 'false'; opener.querySelector('span').textContent = 'Login'; }
}
function render(data) {
  verified = true;
  if (opener) { opener.dataset.accountReady = 'true'; opener.querySelector('span').textContent = 'Mi cuenta'; }
  if (loginLink) loginLink.hidden = true;
  if (profile) profile.hidden = false;
  if (profileFields) {
    profileFields.replaceChildren();
    const links={confirmed:'Vinculado',unlinked:'Sin vínculo confirmado',conflict:'Vínculo pendiente de revisión',unavailable:'No disponible'};
    for (const [label,value] of [['Nick de Minecraft',data.user.nickName],['Rango global',data.user.rankState === 'confirmed' ? data.user.globalRank : 'No disponible'],['Estado de acceso',data.user.accessState === 'unknown' ? 'No disponible' : data.user.accessState],['Discord vinculado',links[data.user.linkState]]]) {
      const row = document.createElement('div');
      const term = document.createElement('dt'); term.textContent = label;
      const detail = document.createElement('dd'); detail.textContent = value;
      row.append(term,detail); profileFields.append(row);
    }
    const email=data.email;
    const states={none:'Sin correo verificado',pending:'Pendiente de verificación',verified:'Verificado',unavailable:'No disponible'};
    const row=document.createElement('div'),term=document.createElement('dt'),detail=document.createElement('dd');
    term.textContent='Correo de recuperación';
    const masked=typeof email?.maskedAddress === 'string' && email.maskedAddress.length<=254 && /[*•]/.test(email.maskedAddress) ? email.maskedAddress : null;
    detail.textContent=Object.hasOwn(states,email?.state) ? states[email.state] : states.unavailable;
    if(masked)detail.textContent+=' · '+masked;
    row.append(term,detail);profileFields.append(row);
  }
  const mapLink = document.querySelector('[data-account-map]');
  if (mapLink) mapLink.hidden = data.capabilities.map !== true;
  message('Sesión verificada con el servidor.');
}
const errors = {
  INVALID_CREDENTIALS:'No se ha podido iniciar sesión. Revisa el nick y la contraseña del servidor.',
  UNAUTHENTICATED:'Tu sesión ha terminado. Vuelve a iniciar sesión.',
  CSRF_FAILED:'La sesión del formulario ha cambiado. Revisa el estado y vuelve a intentarlo.',
  RATE_LIMITED:'Demasiados intentos. Espera unos minutos antes de volver a intentarlo.',
  BAD_REQUEST:'Revisa los datos introducidos.',
  BODY_TOO_LARGE:'Los datos introducidos son demasiado largos.'
};
async function failure(error) {
  clearPasswords();
  if (error.code === 'SERVICE_UNAVAILABLE') client.context = null;
  if (error.code === 'CSRF_FAILED' || error.code === 'UNAUTHENTICATED') {
    try { await client.refresh(); } catch { /* No habilitar campos sin contexto. */ }
  }
  message(Object.hasOwn(errors,error.code) ? errors[error.code] : 'El servicio de acceso no está disponible. Inténtalo más tarde.');
}
async function refresh() {
  if (busy) return;
  busy = true; clearProfile(); controls();
  try {
    const context = await client.refresh();
    if (context.authenticated) render(await client.me());
    else {
      message(context.capabilities.authmeLogin ? 'Entra con tu nick y contraseña del servidor.' : 'El servicio de acceso todavía no está disponible.');
      if (loginLink) loginLink.hidden = false;
    }
  } catch(error) { await failure(error); if (loginLink) loginLink.hidden = false; }
  finally { busy = false; controls(client.context?.capabilities?.authmeLogin === true); document.dispatchEvent(new Event('bv:session-updated')); }
}
forms.forEach(form => {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || verified || client.context?.capabilities?.authmeLogin !== true || !form.reportValidity()) return;
    busy = true; controls(); message('Comprobando acceso…');
    // Contraseña sin normalizar. No se conserva en DOM tras iniciar la petición.
    const pending = client.login(form.elements.namedItem('nickName').value,form.elements.namedItem('password').value);
    clearPasswords();
    try {
      const data = await pending; render(data); dialog?.close();
      if (!['/cuenta/','/player/'].includes(location.pathname)) location.assign('/cuenta/');
    } catch(error) { await failure(error); }
    finally { busy = false; controls(client.context?.capabilities?.authmeLogin === true); }
  });
});
logout?.addEventListener('click', async () => {
  if (busy || !verified) return;
  busy = true; controls(); clearPasswords();
  try { await client.logout(); clearProfile(); message('Has cerrado la sesión.'); if (loginLink) loginLink.hidden = false; }
  catch(error) { clearProfile(); await failure(error); }
  finally { busy = false; controls(client.context?.capabilities?.authmeLogin === true); }
});
dialog?.addEventListener('close',clearPasswords);
window.addEventListener('pagehide',clearPasswords);
document.addEventListener('visibilitychange',() => { if (document.hidden) clearPasswords(); else refresh(); });
export {client};
export function invalidateAccount() { client.context = null; clearProfile(); clearPasswords(); controls(false); if (loginLink) loginLink.hidden = false; message('Tu sesi\u00f3n ha terminado. Vuelve a iniciar sesi\u00f3n.'); document.dispatchEvent(new Event('bv:session-updated')); }
export const initialReady = refresh();
