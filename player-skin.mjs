import './skinview3d-3.4.2.js';
import {client,initialReady,invalidateAccount} from './account-auth.mjs?v=1';

const scene=document.querySelector('[data-player-scene]');
const profile=document.querySelector('[data-account-profile]');
let viewer=null,abort=null,generation=0,subject=null,observer=null,resize=null;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let targetX=0,targetY=0,inView=true;
function node(tag,text,className){const element=document.createElement(tag);if(text)element.textContent=text;if(className)element.className=className;return element;}
function dispose(){
  generation++;abort?.abort();abort=null;observer?.disconnect();resize?.disconnect();observer=resize=null;
  viewer?.dispose();viewer=null;targetX=targetY=0;subject=null;
  scene?.replaceChildren();scene?.classList.remove('has-player-skin');
}
function unavailable(text){const stage=scene?.querySelector('.player-skin-stage');stage?.classList.add('is-unavailable');const retry=scene?.querySelector('[data-skin-retry]');if(retry)retry.hidden=false;status(text);}
function status(text){const label=scene?.querySelector('[data-skin-status]');if(label)label.textContent=text;}
function pause(){if(viewer)viewer.renderPaused=document.hidden||!inView;}
function framePortrait(){
  if(!viewer)return;
  viewer.resetCameraPose();viewer.zoom=1.7;
  const distance=viewer.camera.position.length();
  viewer.controls.target.set(0,8,0);viewer.camera.position.set(0,8,distance);
  viewer.camera.lookAt(0,8,0);viewer.controls.update();
  viewer.playerObject.rotation.y=-.22;targetX=targetY=0;
}
function pointer(event){
  if(!viewer||reduced.matches||event.pointerType==='touch'||event.buttons)return;
  const box=viewer.canvas.getBoundingClientRect();
  targetY=Math.max(-.65,Math.min(.65,(event.clientX-(box.left+box.width/2))/Math.max(box.width,320)));
  targetX=Math.max(-.35,Math.min(.35,(event.clientY-(box.top+box.height*.28))/Math.max(box.height,400)));
}
document.addEventListener('pointermove',pointer,{passive:true});
document.addEventListener('pointerleave',()=>{targetX=targetY=0;});
document.addEventListener('visibilitychange',pause);
window.addEventListener('pagehide',dispose);
reduced.addEventListener('change',()=>{targetX=targetY=0;});

async function load(data){
  dispose();const own=generation;subject=data.user.subjectId;
  scene.classList.add('has-player-skin');scene.setAttribute('aria-label','Skin de tu jugador');
  const stage=node('div',null,'player-skin-stage');
  const canvas=node('canvas');canvas.setAttribute('aria-label','Skin 3D de '+data.user.nickName);canvas.tabIndex=0;
  stage.append(canvas);
  const caption=node('div',null,'player-skin-caption');
  caption.append(node('h2',data.user.nickName));
  if(data.user.rankState==='confirmed')caption.prepend(node('span',data.user.globalRank,'player-skin-rank'));
  const note=node('div','Cargando tu skin del servidor\u2026','player-skin-status');note.dataset.skinStatus='';note.setAttribute('role','status');
  const actions=node('div',null,'player-skin-actions');actions.hidden=true;
  for(const [text,angle] of [['Girar a la izquierda',-.45],['Girar a la derecha',.45],['Restablecer vista',0]]){
    const button=node('button',angle===0?'\u21ba':angle<0?'\u2190':'\u2192');button.type='button';button.setAttribute('aria-label',text);button.title=text;button.addEventListener('click',()=>{
      if(!viewer)return;
      if(angle===0){framePortrait();}
      else viewer.playerObject.rotation.y+=angle;
    });actions.append(button);
  }
  const retry=node('button','Volver a comprobar skin','player-skin-retry');retry.type='button';retry.dataset.skinRetry='';retry.hidden=true;retry.addEventListener('click',()=>{subject=null;sync();});
  scene.append(stage,caption,note,actions,retry);
  abort=new AbortController();const timeout=setTimeout(()=>abort?.abort(),10000);
  let bitmap;
  try{
    const response=await fetch('/api/v1/me/skin',{credentials:'same-origin',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:abort.signal,headers:{Accept:'image/png'}});
    if(own!==generation)return;
    if(response.status===401){invalidateAccount();dispose();return;}
    if(response.status===404){unavailable('La skin del servidor todav\u00eda no est\u00e1 disponible.');return;}
    if(!response.ok||response.headers.get('Content-Type')?.split(';')[0]!=='image/png')throw Error('UNAVAILABLE');
    const model=response.headers.get('X-Brelvann-Skin-Model');
    const source=response.headers.get('X-Brelvann-Skin-Source');
    if(!['applied-profile','stored-assignment'].includes(source))throw Error('UNAVAILABLE');
    if(!['classic','slim'].includes(model))throw Error('UNAVAILABLE');
    if(Number(response.headers.get('Content-Length'))>65536)throw Error('UNAVAILABLE');
    const reader=response.body.getReader(),chunks=[];let total=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>65536)throw Error('UNAVAILABLE');chunks.push(value);}}
    finally{await reader.cancel();}
    const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    const signature=[137,80,78,71,13,10,26,10];
    if(total<33||!signature.every((value,index)=>bytes[index]===value)||String.fromCharCode(...bytes.slice(12,16))!=='IHDR')throw Error('UNAVAILABLE');
    const header=new DataView(bytes.buffer);if(header.getUint32(16)!==64||![32,64].includes(header.getUint32(20))||(header.getUint32(20)===32&&model!=='classic'))throw Error('UNAVAILABLE');
    bitmap=await createImageBitmap(new Blob([bytes],{type:'image/png'}));
    if(bitmap.width!==64||![32,64].includes(bitmap.height))throw Error('UNAVAILABLE');
    if(own!==generation)return;
    const texture=document.createElement('canvas');texture.width=bitmap.width;texture.height=bitmap.height;
    texture.getContext('2d').drawImage(bitmap,0,0);bitmap.close();bitmap=null;
    const {SkinViewer,PlayerAnimation}=globalThis.skinview3d;
    const current=new SkinViewer({canvas,width:Math.max(stage.clientWidth,240),height:Math.max(stage.clientHeight,240),pixelRatio:Math.min(devicePixelRatio,2),zoom:1.7});
    viewer=current;
    await current.loadSkin(texture,{model:model==='classic'?'default':'slim'});
    texture.width=texture.height=0;
    if(own!==generation){current.dispose();return;}
    viewer.controls.enablePan=false;viewer.controls.enableZoom=false;viewer.controls.enableRotate=true;
    viewer.controls.minPolarAngle=Math.PI*.4;viewer.controls.maxPolarAngle=Math.PI*.6;
    viewer.animation=new class extends PlayerAnimation{
      animate(player,delta){
        const head=player.skin.head.rotation,blend=1-Math.exp(-Math.min(delta,.1)*12);
        head.x+=(targetX-head.x)*blend;head.y+=(targetY-head.y)*blend;
      }
    };
    framePortrait();
    canvas.addEventListener('keydown',event=>{
      if(!viewer||!['ArrowLeft','ArrowRight','Home'].includes(event.key))return;
      event.preventDefault();if(event.key==='Home'){framePortrait();}
      else viewer.playerObject.rotation.y+=event.key==='ArrowLeft'?-.2:.2;
    });
    resize=new ResizeObserver(()=>{if(viewer)viewer.setSize(Math.max(stage.clientWidth,240),Math.max(stage.clientHeight,240));});resize.observe(stage);
    observer=new IntersectionObserver(entries=>{inView=entries[0].isIntersecting;pause();});observer.observe(stage);
    caption.append(node('span',source==='applied-profile'?'Skin aplicada':'\u00daltima skin asignada','player-skin-source'));
    actions.hidden=false;status(reduced.matches?'Arrastra o usa los botones para girar tu skin.':'Mueve el cursor: tu personaje te sigue. Arrastra para girar.');
  }catch{if(own===generation){viewer?.dispose();viewer=null;unavailable('No se puede mostrar tu skin ahora. Tus datos de cuenta siguen disponibles.');}}
  finally{clearTimeout(timeout);bitmap?.close();}
}
async function sync(){
  if(!scene||!profile)return;
  if(profile.hidden||client.context?.authenticated!==true){dispose();return;}
  try{
    const data=await client.me();
    if(profile.hidden||client.context?.authenticated!==true)return;
    if(subject!==data.user.subjectId)await load(data);
  }catch{if(client.context?.authenticated!==true)invalidateAccount();dispose();}
}
if(scene&&profile){
  new MutationObserver(sync).observe(profile,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('bv:session-updated',sync);
  initialReady.then(sync);
}
