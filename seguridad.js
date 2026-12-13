'use strict';
/* ---- Seguridad: PIN, cifrado AES-GCM, huella (WebAuthn PRF) y respaldos cifrados ----
   Una clave de datos aleatoria cifra todo. Esa clave se guarda envuelta con el PIN (PBKDF2) y,
   si se activa, también con la huella. Sin recuperación: sin PIN ni respaldo no hay forma de abrir los datos. */
const ENC='misFinanzas.enc.v1',FAILS='misFinanzas.fails',ITER=600000,LOCK_MS=60000;
const te=new TextEncoder(),td=new TextDecoder();
const b64=u=>{u=new Uint8Array(u);let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s)};
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const rnd=n=>crypto.getRandomValues(new Uint8Array(n));
const S={on:false,locked:false,corrupt:false,key:null,meta:null,queue:Promise.resolve(),warned:false};
function secEnabled(){return S.on}
function secLocked(){return S.locked}
const hasCrypto=()=>!!(window.crypto&&crypto.subtle);
const aes=(k,iv,data,enc)=>crypto.subtle[enc?'encrypt':'decrypt']({name:'AES-GCM',iv},k,data);
async function pinKey(pin,salt,iter){
  const base=await crypto.subtle.importKey('raw',te.encode(pin),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:iter,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt','wrapKey','unwrapKey']);
}
async function wrapDk(dk,kek){const iv=rnd(12);const ct=await crypto.subtle.wrapKey('raw',dk,kek,{name:'AES-GCM',iv});return {iv:b64(iv),ct:b64(ct)}}
const unwrapDk=(w,kek)=>crypto.subtle.unwrapKey('raw',unb64(w.ct),kek,{name:'AES-GCM',iv:unb64(w.iv)},{name:'AES-GCM'},true,['encrypt','decrypt']);
const download=(name,text)=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)};

/* ---- guardado cifrado ---- */
function persist(){
  const json=JSON.stringify(db);
  const p=S.queue.then(async()=>{
    const iv=rnd(12),ct=await aes(S.key,iv,te.encode(json),true);
    const m={...S.meta,data:{iv:b64(iv),ct:b64(ct)}};
    localStorage.setItem(ENC,JSON.stringify(m));S.meta=m;
  });
  S.queue=p.catch(()=>{});return p;
}
function secSave(){
  if(!S.key)return false;
  persist().catch(()=>{if(!S.warned){S.warned=true;alert('No se pudieron guardar los datos cifrados. Revisa el espacio del teléfono y exporta un respaldo.')}});
  return true;
}

/* ---- intentos fallidos ---- */
const getF=()=>{try{return JSON.parse(localStorage.getItem(FAILS))||{n:0,until:0}}catch(e){return {n:0,until:0}}};
const setF=f=>{try{localStorage.setItem(FAILS,JSON.stringify(f))}catch(e){}};
function failed(){const f=getF();f.n++;if(f.n>=5)f.until=Date.now()+Math.min(900,30*2**(f.n-5))*1000;setF(f);return f}

/* ---- desbloqueo ---- */
async function openWith(dk){
  try{const pt=await aes(dk,unb64(S.meta.data.iv),unb64(S.meta.data.ct),false);db={...blank(),...JSON.parse(td.decode(pt))}}
  catch(e){return 'No se pudieron leer los datos guardados. Restaura un respaldo.'}
  S.key=dk;S.locked=false;loadError=false;setF({n:0,until:0});
  try{localStorage.removeItem(KEY)}catch(e){}
  render();return '';
}
async function tryUnlock(pin){
  const f=getF(),wait=Math.ceil((f.until-Date.now())/1000);
  if(wait>0)return `Demasiados intentos. Espera ${wait} segundos.`;
  let dk;
  try{dk=await unwrapDk(S.meta.wrap,await pinKey(pin,unb64(S.meta.salt),S.meta.iter))}
  catch(e){const g=failed();const w=Math.ceil((g.until-Date.now())/1000);return w>0?`PIN incorrecto. Espera ${w} segundos.`:`PIN incorrecto. Intento ${g.n} de 5 antes de una espera.`}
  return openWith(dk);
}
let unlocking=false;
const lockErr=t=>{const e=document.getElementById('lockErr');if(e)e.textContent=t};
async function doUnlock(){
  if(unlocking)return;
  const p=document.getElementById('pin');if(!p)return;
  if(!/^\d{6}$/.test(p.value))return lockErr('Escribe los 6 dígitos.');
  unlocking=true;lockErr('Verificando…');
  const msg=await tryUnlock(p.value);unlocking=false;
  if(msg){lockErr(msg);const q=document.getElementById('pin');if(q)q.value=''}
}
function secShowLock(){
  if(dlg.open)dlg.close();
  document.getElementById('nav').innerHTML='';
  document.getElementById('title').textContent='Mis Finanzas';
  const bio=!!(S.meta&&S.meta.bio&&S.meta.bio.wrap&&navigator.credentials);
  const main=document.getElementById('main');
  if(S.corrupt){main.innerHTML=`<h2>Datos cifrados dañados</h2><div class="card"><div class="mu">No se pueden abrir. Puedes borrarlos de este teléfono y restaurar un respaldo.</div><div class="acts">${btn('Borrar datos de este teléfono','wipe')}</div></div>`;return}
  const wait=Math.ceil((getF().until-Date.now())/1000);
  main.innerHTML=`<h2>Desbloquear</h2><form id="lockForm" class="card" autocomplete="off"><label for="pin">PIN de 6 dígitos</label><input id="pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off"><p id="lockErr" class="bad">${wait>0?`Espera ${wait} segundos para volver a intentar.`:''}</p><div class="acts"><button>Abrir</button>${bio?btn('Usar huella','bio','','sec'):''}</div></form>
<details class="card"><summary>Olvidé mi PIN</summary><p class="mu">No existe forma de recuperarlo. Puedes borrar los datos de este teléfono y restaurar un respaldo guardado.</p>${btn('Borrar datos de este teléfono','wipe')}</details>`;
  setTimeout(()=>{const p=document.getElementById('pin');if(p)p.focus()},50);
}
document.addEventListener('submit',e=>{if(e.target.id==='lockForm'){e.preventDefault();doUnlock()}});
document.addEventListener('input',e=>{if(e.target.id==='pin'){e.target.value=e.target.value.replace(/\D/g,'');if(e.target.value.length===6)doUnlock()}});

async function lockNow(){
  if(!S.on||S.locked)return;
  try{await S.queue}catch(e){}
  S.key=null;S.locked=true;db=blank();render();
}
let hiddenAt=0,hideTimer=0;
document.addEventListener('visibilitychange',()=>{
  if(!S.on||S.locked)return;
  if(document.hidden){hiddenAt=Date.now();hideTimer=setTimeout(lockNow,LOCK_MS)}
  else{clearTimeout(hideTimer);if(Date.now()-hiddenAt>LOCK_MS)lockNow()}
});

/* ---- huella (WebAuthn con extensión PRF) ---- */
async function bioKey(){
  const b=S.meta.bio;
  const cred=await navigator.credentials.get({publicKey:{challenge:rnd(32),allowCredentials:[{id:unb64(b.id),type:'public-key'}],userVerification:'required',timeout:60000,extensions:{prf:{eval:{first:unb64(b.salt)}}}}});
  const r=cred&&cred.getClientExtensionResults().prf;
  if(!r||!r.results||!r.results.first)throw new Error('prf');
  return crypto.subtle.importKey('raw',r.results.first,'AES-GCM',false,['wrapKey','unwrapKey']);
}
async function bioEnable(){
  if(!hasCrypto()||!window.PublicKeyCredential||!navigator.credentials)throw new Error('unsupported');
  const cred=await navigator.credentials.create({publicKey:{rp:{name:'Mis Finanzas'},user:{id:rnd(16),name:'mis-finanzas',displayName:'Mis Finanzas'},challenge:rnd(32),
    pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],authenticatorSelection:{authenticatorAttachment:'platform',userVerification:'required',residentKey:'discouraged'},timeout:60000,extensions:{prf:{}}}});
  const ext=cred.getClientExtensionResults();
  if(!ext.prf||!ext.prf.enabled)throw new Error('unsupported');
  const prev=S.meta;
  S.meta={...S.meta,bio:{id:b64(cred.rawId),salt:b64(rnd(32)),wrap:null}};
  try{
    const kek=await bioKey();
    S.meta={...S.meta,bio:{...S.meta.bio,wrap:await wrapDk(S.key,kek)}};
    await persist();
  }catch(e){S.meta=prev;throw e}
}

/* ---- pantallas de ajustes ---- */
const weak=p=>/^(\d)\1{5}$/.test(p)||'01234567890123456789'.includes(p)||'98765432109876543210'.includes(p);
async function verifyPin(pin){try{return await unwrapDk(S.meta.wrap,await pinKey(pin,unb64(S.meta.salt),S.meta.iter))}catch(e){return null}}
const NOTE_PIN='Un PIN de 6 dígitos protege contra curiosos, no contra alguien que copie los archivos del teléfono y pruebe millones de combinaciones. Una contraseña larga sería más fuerte.';
Object.assign(actions,{
  secOn:()=>ask('Activar PIN',[F('n1','Si olvidas el PIN no hay recuperación: solo te salva un respaldo. '+NOTE_PIN,'note'),F('pin','PIN de 6 dígitos','pin'),F('pin2','Repite el PIN','pin')],{},async v=>{
    if(!hasCrypto())return 'Este navegador no permite cifrar. Abre la app desde su enlace https.';
    if(v.pin!==v.pin2)return 'Los PIN no coinciden.';
    if(weak(v.pin))return 'Elige un PIN menos obvio (no repetido ni en secuencia).';
    if(loadError)return 'No se pudieron leer los datos actuales. Restaura un respaldo antes de activar el PIN.';
    const salt=rnd(16);
    const dk=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
    const wrap=await wrapDk(dk,await pinKey(v.pin,salt,ITER));
    const prev={on:S.on,key:S.key,meta:S.meta};
    S.meta={v:2,iter:ITER,salt:b64(salt),wrap,bio:null,data:null};S.key=dk;S.on=true;
    try{
      await persist();
      const m=JSON.parse(localStorage.getItem(ENC));
      await aes(dk,unb64(m.data.iv),unb64(m.data.ct),false);
      localStorage.removeItem(KEY);
    }catch(e){
      S.on=prev.on;S.key=prev.key;S.meta=prev.meta;try{localStorage.removeItem(ENC)}catch(x){}
      return 'No se pudo cifrar y guardar. Tus datos siguen como estaban.';
    }
  }),
  secChange:()=>ask('Cambiar PIN',[F('old','PIN actual','pin'),F('pin','PIN nuevo','pin'),F('pin2','Repite el PIN nuevo','pin')],{},async v=>{
    if(!(await verifyPin(v.old)))return 'El PIN actual no es correcto.';
    if(v.pin!==v.pin2)return 'Los PIN nuevos no coinciden.';
    if(weak(v.pin))return 'Elige un PIN menos obvio.';
    const salt=rnd(16),wrap=await wrapDk(S.key,await pinKey(v.pin,salt,ITER));
    const prev=S.meta;S.meta={...S.meta,iter:ITER,salt:b64(salt),wrap};
    try{await persist()}catch(e){S.meta=prev;return 'No se pudo guardar el cambio.'}
  }),
  secOff:()=>ask('Quitar PIN',[F('n1','Los datos se guardarán en este teléfono sin cifrar. Los respaldos cifrados anteriores seguirán necesitando su PIN.','note'),F('old','PIN actual','pin')],{},async v=>{
    if(!(await verifyPin(v.old)))return 'El PIN actual no es correcto.';
    try{localStorage.setItem(KEY,JSON.stringify(db))}catch(e){return 'No se pudo guardar sin cifrar.'}
    try{localStorage.removeItem(ENC);localStorage.removeItem(FAILS)}catch(e){}
    S.on=false;S.key=null;S.meta=null;
  }),
  lock:()=>lockNow(),
  bio:async()=>{
    try{const kek=await bioKey();const dk=await unwrapDk(S.meta.bio.wrap,kek);const m=await openWith(dk);if(m)lockErr(m)}
    catch(e){lockErr('No se pudo usar la huella. Usa el PIN.')}
  },
  bioOn:async()=>{
    try{await bioEnable();render();alert('Huella activada. Seguirás pudiendo abrir con el PIN.')}
    catch(e){alert(e&&e.message==='unsupported'?'Este teléfono o navegador no permite usar la huella para abrir tus datos. Seguirás con el PIN.':'No se activó la huella.')}
  },
  bioOff:()=>{S.meta={...S.meta,bio:null};secSave();render()},
  wipe:()=>{
    if(!confirm('¿Borrar TODOS los datos de este teléfono? Solo podrás recuperarlos con un respaldo.'))return;
    if(!confirm('Última confirmación: esto no se puede deshacer.'))return;
    try{localStorage.removeItem(ENC);localStorage.removeItem(KEY);localStorage.removeItem(FAILS)}catch(e){}
    S.on=false;S.locked=false;S.corrupt=false;S.key=null;S.meta=null;db=blank();loadError=false;render();
  }
});

/* ---- respaldos cifrados ---- */
function secBackup(){
  ask('Respaldo cifrado',[F('n1','El respaldo se cifra con tu PIN actual. Para abrirlo necesitarás ese mismo PIN.','note'),F('pin','Tu PIN','pin')],{},async v=>{
    if(!(await verifyPin(v.pin)))return 'El PIN no es correcto.';
    const salt=rnd(16),iv=rnd(12),kek=await pinKey(v.pin,salt,ITER);
    const snap={...db,lastBackup:today()};
    const ct=await aes(kek,iv,te.encode(JSON.stringify(snap)),true);
    const ok=await shareOrDownload(`respaldo-cifrado-finanzas-${today()}.json`,JSON.stringify({kind:'respaldo-cifrado',v:1,iter:ITER,salt:b64(salt),iv:b64(iv),ct:b64(ct)}));
    if(!ok)return 'No se compartió el respaldo. Inténtalo de nuevo.';
    db.lastBackup=today();
  });
}
function secDecryptBackup(raw){
  return new Promise((res,rej)=>{
    if(!hasCrypto()||!Number.isInteger(raw.iter)||raw.iter<100000||raw.iter>2000000||typeof raw.salt!=='string'||typeof raw.iv!=='string'||typeof raw.ct!=='string')return rej(new Error('bad'));
    dlg.addEventListener('close',()=>rej(new Error('cancel')),{once:true});
    ask('Respaldo cifrado',[F('n1','Escribe el PIN que tenía la app cuando creaste este respaldo.','note'),F('pin','PIN del respaldo','pin')],{},async v=>{
      try{const kek=await pinKey(v.pin,unb64(raw.salt),raw.iter);res(JSON.parse(td.decode(await aes(kek,unb64(raw.iv),unb64(raw.ct),false))))}
      catch(e){return 'PIN incorrecto o archivo dañado.'}
    });
  });
}

/* ---- tarjeta de Seguridad en Más ---- */
function secCard(){
  let h='<h2>Seguridad</h2><div class="card">';
  if(!S.on)h+=`<b>Sin PIN</b><div class="mu">Tus datos están guardados en este teléfono sin cifrar. Con un PIN se cifran y se piden al abrir la app.</div><div class="acts">${btn('Activar PIN','secOn','','sm')}</div>`;
  else{const bio=!!(S.meta.bio&&S.meta.bio.wrap);
    h+=`<b class="ok">PIN activo · datos cifrados</b><div class="mu">Se bloquea tras 1 minuto fuera de la app. Sin recuperación: si lo olvidas, solo sirve un respaldo.</div><div class="acts">${btn('Bloquear ahora','lock','','sm')}${btn('Cambiar PIN','secChange')}${btn('Quitar PIN','secOff')}</div>
<div class="mu" style="margin-top:10px">Huella: ${bio?'activa':'no activa'} (función de prueba; depende del teléfono)</div><div class="acts">${bio?btn('Quitar huella','bioOff'):btn('Activar huella','bioOn')}</div>`}
  return h+'</div>';
}
const moreBase=views.more;views.more=()=>secCard()+moreBase();

/* ---- arranque ---- */
(function boot(){
  let raw=null;try{raw=localStorage.getItem(ENC)}catch(e){}
  if(raw){
    try{S.meta=JSON.parse(raw);if(S.meta.v!==2||!S.meta.wrap||!S.meta.data)throw 0}catch(e){S.meta=null;S.corrupt=true}
    S.on=true;S.locked=true;db=blank();
  }
  render();
})();
