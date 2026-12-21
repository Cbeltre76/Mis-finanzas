/* ===== Mejoras de uso: compartir respaldo, ocultar montos, accesos rápidos, instalación ===== */
const APP_VERSION='13';
/* Compartir (Drive, WhatsApp, correo...) o descargar. Devuelve true si el archivo salió de la app. */
async function shareOrDownload(name,text,mime='application/json'){
  try{
    const file=new File([text],name,{type:mime});
    if(navigator.canShare&&navigator.canShare({files:[file]})){
      try{await navigator.share({files:[file],title:'Respaldo de Mis Finanzas'});return true}
      catch(e){if(e&&e.name==='AbortError')return false}
    }
  }catch(e){}
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:mime}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  return true;
}
/* ---- Ocultar montos ---- */
const HKEY='misFinanzas.hide';
const hidden=()=>{try{return localStorage.getItem(HKEY)==='1'}catch(e){return false}};
function paintHidden(){
  const main=document.getElementById('main'),on=hidden();
  const eye=document.getElementById('eye');if(eye){eye.textContent=on?'🙈':'👁';eye.setAttribute('aria-label',on?'Mostrar montos':'Ocultar montos');eye.setAttribute('aria-pressed',on)}
  if(!on||!main)return;
  const re=/((?:RD\$|US\$)[\s ]*-?[\d,]+(?:\.\d+)?)/g,nodes=[],w=document.createTreeWalker(main,NodeFilter.SHOW_TEXT);
  for(let n;(n=w.nextNode());){if(n.parentElement.closest('svg,.amt,script,style,textarea,select,option'))continue;re.lastIndex=0;if(re.test(n.nodeValue))nodes.push(n)}
  for(const n of nodes){
    const f=document.createDocumentFragment();let last=0;const t=n.nodeValue;re.lastIndex=0;let m;
    while((m=re.exec(t))){f.append(t.slice(last,m.index));const s=document.createElement('span');s.className='amt';s.textContent=m[1];f.append(s);last=m.index+m[0].length}
    f.append(t.slice(last));n.replaceWith(f);
  }
}
Object.assign(actions,{eye:()=>{try{localStorage.setItem(HKEY,hidden()?'0':'1')}catch(e){}render()}});
{const h=document.querySelector('header');if(h){h.style.display='flex';h.style.justifyContent='space-between';h.style.alignItems='center';
  const b=document.createElement('button');b.id='eye';b.type='button';b.className='eye';b.dataset.act='eye';b.textContent='👁';h.appendChild(b)}}
/* ---- Instalación ---- */
let installEv=null;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEv=e;if(tab==='more')render()});
addEventListener('appinstalled',()=>{installEv=null;render()});
actions.install=async()=>{if(installEv){installEv.prompt();try{await installEv.userChoice}catch(e){}installEv=null;render()}};
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const moreBase4=views.more;
views.more=()=>{
  const inst=standalone()?'':`<h2>Instalar en tu teléfono</h2><div class="card"><div class="mu">Instálala para abrirla como una app, con su ícono y sin la barra del navegador.</div>${installEv?`<div class="acts">${btn('Instalar ahora','install')}</div>`:`<div class="mu" style="margin-top:6px"><b>Android (Chrome):</b> menú ⋮ → “Instalar app” o “Añadir a pantalla de inicio”.<br><b>iPhone (Safari):</b> botón Compartir → “Añadir a pantalla de inicio”.</div>`}</div>`;
  return inst+moreBase4()+`<p class="mu" style="text-align:center;margin-top:16px">Mis Finanzas · versión ${APP_VERSION}<br>Tus datos están solo en este teléfono.</p>`;
};
/* ---- Accesos rápidos del ícono (mantener pulsado) ---- */
let pendiente=new URLSearchParams(location.search).get('nuevo');
const render5=render;
render=function(){
  render5();paintHidden();
  if(pendiente&&!(typeof secLocked==='function'&&secLocked())){
    const t=pendiente;pendiente=null;try{history.replaceState(null,'',location.pathname)}catch(e){}
    if(['gasto','ingreso'].includes(t)&&db.accounts.length&&tourState().seen)setTimeout(()=>{if(!dlg.open)actions.move(t)},350);
  }
};
