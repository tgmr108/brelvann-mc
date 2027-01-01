import {client,initialReady,invalidateAccount} from './account-auth.mjs?v=1';
import {SecurityClient} from './security-client.mjs';
import {passwordIssue,securityMessage} from './security-validation.mjs';
const root=document.querySelector('[data-security-view]');
const form=root?.querySelector('form');
const view=root?.dataset.securityView;
const status=root?.querySelector('[data-security-status]');
const exchangeButton=root?.querySelector('[data-security-exchange]');
const operationPanel=root?.querySelector('[data-security-operation]');
const checkButton=root?.querySelector('[data-security-check]');
const security=new SecurityClient(client);
let token=typeof window.__bvConsumeLink === 'function' ? window.__bvConsumeLink() : null;
delete window.__bvConsumeLink;
let busy=false,finished=false,operationId=null;
const capability=({'email-start':'emailEnrollment','email-confirm':'emailEnrollment','recovery-start':'recovery','recovery-complete':'recovery','password-change':'passwordChange'})[view];
const say=text=>{if(status)status.textContent=text;};
const clearPasswords=()=>form?.querySelectorAll('input[type=password]').forEach(input=>{input.value='';});
const rules=()=>client.context?.passwordPolicy;
const rulesReady=()=>Number.isInteger(rules()?.minLength)&&Number.isInteger(rules()?.maxLength)&&rules().minLength>0&&rules().maxLength>=rules().minLength;
function ready(){
  if(busy||finished||operationId||client.context?.capabilities?.[capability]!==true)return false;
  if(['email-start','password-change'].includes(view)&&client.context.authenticated!==true)return false;
  if(view==='password-change'&&!rulesReady())return false;
  if(view==='email-confirm'&&!token)return false;
  if(view==='recovery-complete'&&(!security.resetCSRF||!rulesReady()))return false;
  return true;
}
function controls(){
  form?.querySelectorAll('fieldset,input,button').forEach(node=>{node.disabled=!ready();});
  if(exchangeButton){exchangeButton.hidden=finished||!!security.resetCSRF;exchangeButton.disabled=busy||!token||client.context?.capabilities?.recovery!==true;}
  if(checkButton)checkButton.disabled=busy;
  if(operationPanel)operationPanel.hidden=!operationId||finished;
}
function showError(error){
  const messages={PROOF_REQUIRED:'Falta completar la confirmación privada de Discord para este mismo proceso.',INVALID_CHALLENGE:'El enlace no es válido, ha caducado o ya se ha utilizado. Solicita un nuevo proceso.',UNAUTHENTICATED:'La sesión de este proceso ha terminado. Vuelve a autenticarte o solicita un nuevo enlace.',CSRF_FAILED:'El contexto de seguridad ha cambiado. Recarga la página antes de continuar.',RATE_LIMITED:'Demasiadas solicitudes. Espera unos minutos antes de volver a intentarlo.',INVALID_CREDENTIALS:'No se ha podido verificar la contraseña actual.',NOT_FOUND:'No se puede consultar esta operación con la sesión actual.'};
  say(Object.hasOwn(messages,error.code) ? messages[error.code] : 'El servicio no está disponible. No se ha confirmado ningún cambio.');
}
function handleOperation(result){
  if(result.state==='completed'){
    finished=true;token=null;security.resetCSRF=null;invalidateAccount();
    say('Contraseña cambiada y sesiones revocadas. Vuelve a iniciar sesión con la nueva contraseña.');
  }else if(result.state==='failed'){
    finished=true;say('El cambio no se ha completado. Inicia un nuevo proceso autorizado; no reenvíes esta solicitud.');
  }else say('El resultado sigue pendiente de confirmación. Consulta el estado; no vuelvas a enviar la contraseña.');
}
form?.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!ready()||!form.reportValidity())return;
  if(['password-change','recovery-complete'].includes(view)){
    const first=form.elements.namedItem(view==='password-change'?'new-password':'reset-password').value;
    const repeated=form.elements.namedItem(view==='password-change'?'repeat-password':'reset-repeat').value;
    const issue=passwordIssue(first,repeated,rules());
    if(issue){say(securityMessage(issue));return;}
  }
  busy=true;controls();say('Comprobando solicitud…');
  try{
    if(view==='email-start'){
      await security.startEmail(form.elements.namedItem('recovery-email').value);
      form.elements.namedItem('recovery-email').value='';finished=true;
      say('Solicitud recibida. Completa las confirmaciones de correo y Discord de este mismo proceso. La dirección anterior sigue vigente hasta finalizar.');
    }else if(view==='email-confirm'){
      await security.confirmEmail(token);token=null;finished=true;say('Correo confirmado para este proceso.');
    }else if(view==='recovery-start'){
      await security.requestRecovery(form.elements.namedItem('recovery-nick').value);finished=true;
      say('Si la cuenta cumple los requisitos, recibirás instrucciones en los canales previamente verificados.');
    }else{
      operationId=crypto.randomUUID();
      const request=view==='password-change'
        ?security.changePassword(form.elements.namedItem('current-password').value,form.elements.namedItem('new-password').value,operationId)
        :security.complete(form.elements.namedItem('reset-password').value,operationId);
      clearPasswords();
      // Solo operations confirma resultado final; nunca repetir el POST.
      await request;say('Solicitud enviada. Comprueba el resultado antes de continuar.');
    }
  }catch(error){showError(error);}
  finally{clearPasswords();busy=false;controls();}
});
exchangeButton?.addEventListener('click',async()=>{
  if(busy||!token||client.context?.capabilities?.recovery!==true)return;
  busy=true;controls();
  try{await security.exchange(token);token=null;say('Enlace verificado. Elige la nueva contraseña para completar la recuperación.');}
  catch(error){showError(error);}
  finally{busy=false;controls();}
});
checkButton?.addEventListener('click',async()=>{
  if(busy||!operationId||finished)return;
  busy=true;controls();
  try{handleOperation(await security.operation(operationId));}
  catch(error){showError(error);}
  finally{busy=false;controls();}
});
window.addEventListener('pagehide',clearPasswords);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearPasswords();});
document.addEventListener('bv:session-updated',controls);
await initialReady;
if(view==='recovery-complete'&&client.context?.capabilities?.recovery===true){
  try{await security.resetContext();if(!token)say('Sesión de recuperación verificada. Elige una nueva contraseña.');}
  catch(error){if(!token)showError(error);}
}
if(client.context?.capabilities?.[capability]!==true)say('Esta función todavía no está disponible. No se enviará ningún dato.');
else if(['email-confirm','recovery-complete'].includes(view)&&!token&&!security.resetCSRF)say('No hay un enlace válido ni un proceso de recuperación verificado.');
controls();
