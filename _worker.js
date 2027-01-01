// Pages advanced-mode backend. Public allowlist first; unverified sessions fail closed.
const ORIGIN='https://brelvann-mc.net';
const publicAssets=new Set(['/','/index.html','/style.css','/script.js','/site-header.css','/site-header.js','/server-icon.png','/emblema.png','/valle.webp','/refugio.webp','/lobby.webp','/account.css','/account-auth.mjs','/auth-client.mjs','/security-client.mjs','/security-ui.mjs','/security-validation.mjs','/player-skin.mjs','/skinview3d-3.4.2.js',...['valle.webp','refugio.webp','server-icon.png','emblema.png'].map(name=>'/assets/'+name)]);
const publicFlows=new Set(['/login','/login/','/login/index.html','/recovery','/recovery/','/recovery/index.html','/recovery/restablecer','/recovery/restablecer/','/recovery/restablecer/index.html','/email/confirm','/email/confirm/','/email/confirm/index.html','/cuenta/email/verificar','/cuenta/email/verificar/','/cuenta/email/verificar/index.html']);
const privateViews=new Set(['/cuenta','/cuenta/','/cuenta/index.html','/cuenta/password','/cuenta/password/','/cuenta/password/index.html','/cuenta/email','/cuenta/email/','/cuenta/email/index.html']);
const apiPaths=new Set(['/api/v1/auth/context','/api/v1/auth/login','/api/v1/auth/logout','/api/v1/me','/api/v1/me/skin','/api/status','/api/v1/email/start','/api/v1/email/confirm','/api/v1/recovery/request','/api/v1/recovery/exchange','/api/v1/recovery/context','/api/v1/recovery/complete','/api/v1/password/change']);
function safe(response){const headers=new Headers(response.headers);headers.set('Cache-Control','no-store');headers.set('Referrer-Policy','no-referrer');headers.set('X-Content-Type-Options','nosniff');headers.delete('ETag');headers.delete('Last-Modified');headers.delete('Content-Length');return new Response(response.body,{status:response.status,headers});}
function apiUnavailable(){return new Response(JSON.stringify({ok:false,error:{code:'SERVICE_UNAVAILABLE'},capabilities:{authmeLogin:false,profile:false,emailEnrollment:false,recovery:false,passwordChange:false,mapPrivate:false}}),{status:503,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});}
function unavailable(request,status=503){
 const body=`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Acceso a Brelvann</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#101d22;color:#eef2e7;font:18px/1.6 system-ui}main{max-width:38rem;padding:2rem}a{color:#acd965}h1{line-height:1.15}</style><main><h1>${status===403?'Acceso restringido.':'El acceso está en preparación.'}</h1><p>${status===403?'Esta área requiere una sesión válida y los permisos correspondientes.':'Esta área necesita una sesión verificada. Todavía no está disponible.'}</p><a href="https://brelvann-mc.net/">Volver a Inicio</a></main></html>`;
 return new Response(request.method==='HEAD'?null:body,{status,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}});
}
async function decision(request,env){
 if(env.ACCESS_READY!=='true'||!env.AUTH_GATE?.fetch)return {state:'unavailable'};
 try{
  const headers=new Headers();const cookie=request.headers.get('Cookie');if(cookie)headers.set('Cookie',cookie);
  const source=request.headers.get('CF-Connecting-IP');if(source)headers.set('CF-Connecting-IP',source);
  const response=await env.AUTH_GATE.fetch(new Request(ORIGIN+'/api/v1/me',{headers}));
  if(response.status===401)return {state:'anonymous'};
  if(response.status===403)return {state:'denied'};
  if(response.status!==200||!response.headers.get('Content-Type')?.startsWith('application/json'))return {state:'unavailable'};
  const text=await response.text();if(text.length>16384)return {state:'unavailable'};const data=JSON.parse(text);
  return data?.ok===true&&typeof data.user?.subjectId==='string'&&data.user.subjectId&&data.capabilities?.profile===true?{state:'verified',data}:{state:'unavailable'};
 }catch{return {state:'unavailable'};}
}
function createPagesGuard(shopHTML){
 return {async fetch(request,env){
  const url=new URL(request.url),path=url.pathname;
  if(url.origin==='https://www.brelvann-mc.net'&&['GET','HEAD'].includes(request.method))return Response.redirect(ORIGIN+path+url.search,308);
  if(path.includes('%')||path.includes('\\'))return unavailable(request,403);
  const api=apiPaths.has(path)||/^\/api\/v1\/operations\/[a-f0-9-]{36}$/.test(path);
  if(api){
   if(url.origin!==ORIGIN||env.ACCESS_READY!=='true'||!env.AUTH_GATE?.fetch)return apiUnavailable();
   try{return safe(await env.AUTH_GATE.fetch(request));}catch{return apiUnavailable();}
  }
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD','Cache-Control':'no-store'}});
  if(publicAssets.has(path)||publicFlows.has(path)){
   // Fragment tokens never reach this server. Query tokens are not accepted.
   if(publicFlows.has(path)&&url.search)return unavailable(request,403);
   try{return await env.ASSETS.fetch(request);}catch{return unavailable(request);}
  }
  // Alternate Pages domains/previews never accept canonical-domain cookies.
  if(url.origin!==ORIGIN)return unavailable(request,403);
  const result=await decision(request,env);
  if(result.state==='anonymous')return safe(Response.redirect(ORIGIN+'/login/',303));
  if(result.state!=='verified')return unavailable(request,result.state==='denied'?403:503);
  const own=result.data;
  if(path==='/shop'||path==='/shop/'||path==='/shop/index.html')return safe(new Response(request.method==='HEAD'?null:shopHTML,{headers:{'Content-Type':'text/html; charset=utf-8'}}));
  if(path==='/player'||path==='/player/'||path==='/player/index.html')return Response.redirect(ORIGIN+'/cuenta/',308);
  if(path==='/map'||path.startsWith('/map/')){
   if(env.MAP_ORIGIN_CLOSED!=='true'||own.capabilities?.map!==true)return unavailable(request,403);
   try{return safe(await env.AUTH_GATE.fetch(request));}catch{return unavailable(request);}
  }
  if(privateViews.has(path)){try{return safe(await env.ASSETS.fetch(request));}catch{return unavailable(request);}}
  // No generic assets fallback for unknown business pages, backups or source files.
  return unavailable(request,403);
 }};
}

const PRIVATE_SHOP="<!doctype html>\n<html lang=\"es\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"><meta name=\"theme-color\" content=\"#101d22\"><title>Tienda | Brelvann MC</title><link rel=\"canonical\" href=\"https://brelvann-mc.net/shop/\"><link rel=\"icon\" href=\"/server-icon.png\"><link rel=\"stylesheet\" href=\"/site-header.css?v=4\"><script src=\"/site-header.js?v=7\" defer=\"\"></script><style>html,body{margin:0;min-height:100%;background:#101d22;color:#f4f3e9}body{min-height:100dvh}.shop-notice{width:min(920px,calc(100% - 48px));margin:190px auto 80px;font:400 18px/1.7 system-ui,sans-serif}.shop-notice .eyebrow{font-size:12px;font-weight:800;letter-spacing:2px;color:#acd965}.shop-notice h1{font-size:clamp(38px,6vw,72px);line-height:1.08;letter-spacing:-2px;margin:20px 0 26px;max-width:850px}.shop-notice h1 span{color:#acd965}.shop-notice .lead{max-width:620px;color:#b1c2c0}@media(max-width:680px){.shop-notice{margin:165px auto 48px;font-size:16px}}</style><script type=\"module\" src=\"/account-auth.mjs?v=1\"></script></head><body><header class=\"brelvann-header\" id=\"brelvann-header\"><div class=\"bv-wrap\"><a class=\"bv-brand\" href=\"/#inicio\" aria-label=\"Brelvann MC, inicio\"><img src=\"/server-icon.png\" width=\"40\" height=\"40\" alt=\"\"><span>BRELVANN<span class=\"bv-mc\">MC</span></span><span class=\"bv-version\">JAVA <strong>1.13–1.21.8</strong></span></a><nav aria-label=\"Navegación principal\"><a href=\"/#inicio\"><svg class=\"bv-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"m3 10 9-7 9 7M5 9v12h14V9M9 21v-8h6v8\"/></svg><span>Inicio</span></a><a href=\"/map/\"><svg class=\"bv-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16M15 5v16\"/></svg><span>Mapa</span></a><a href=\"/shop/\"><svg class=\"bv-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M3 9h18l-2-6H5ZM5 9v12h14V9M9 21v-7h6v7\"/></svg><span>Tienda</span></a></nav><div class=\"bv-actions\"><button class=\"bv-play\" type=\"button\" data-bv-login aria-haspopup=\"dialog\" aria-controls=\"bv-login-dialog\"><svg class=\"bv-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M14 3h7v18h-7M3 12h13m-5-5 5 5-5 5\"/></svg><span>Entrar</span></button></div></div><dialog class=\"bv-dialog\" id=\"bv-login-dialog\" aria-labelledby=\"bv-login-title\" aria-describedby=\"bv-login-state\"><div class=\"bv-login-grid\"><div class=\"bv-login-scene\" aria-hidden=\"true\"><p>Nos vemos al otro<br><span>lado del lobby.</span></p></div><div class=\"bv-login-panel\"><button class=\"bv-login-close\" type=\"button\" data-bv-close aria-label=\"Cerrar ventana de acceso\" autofocus>×</button><h2 id=\"bv-login-title\">Entra en Brelvann.</h2><p>Tu cuenta de Minecraft, también en la web.</p><form data-auth-login><fieldset disabled><label for=\"bv-login-nick\">Nick de Minecraft</label><input id=\"bv-login-nick\" name=\"nickName\" autocomplete=\"username\" required disabled><label for=\"bv-login-password\">Contraseña del servidor</label><input id=\"bv-login-password\" name=\"password\" type=\"password\" autocomplete=\"current-password\" required disabled><button class=\"bv-login-submit\" type=\"submit\" disabled>Iniciar sesión</button></fieldset></form><p class=\"bv-login-note\" id=\"bv-login-state\">El acceso con la cuenta del servidor está en preparación. Por ahora no puedes introducir ni enviar credenciales.</p><a class=\"bv-login-help\" href=\"/#como-entrar\">Consultar cómo entrar al servidor</a></div></div></dialog></header><main id=\"contenido\" class=\"shop-notice\" aria-labelledby=\"shop-title\"><p class=\"eyebrow\">TIENDA DE BRELVANN</p><h1 id=\"shop-title\">De momento,<br><span>nada de pago.</span></h1><p class=\"lead\">Actualmente no hay nada de pago en el servidor.</p></main>\n</body></html>\n";
export default createPagesGuard(PRIVATE_SHOP);
