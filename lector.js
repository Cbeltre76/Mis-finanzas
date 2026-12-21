/* ===== Etapa 4: leer PDF y fotos (volantes y estados) en el teléfono, con revisión ===== */
/* Todo se procesa en el dispositivo: ningún archivo sale del teléfono. */
const LEC={};
LEC.MES={ene:1,feb:2,mar:3,abr:4,may:5,jun:6,jul:7,ago:8,sep:9,set:9,oct:10,nov:11,dic:12,
  enero:1,febrero:2,marzo:3,abril:4,mayo:5,junio:6,julio:7,agosto:8,septiembre:9,setiembre:9,octubre:10,noviembre:11,diciembre:12};
LEC.iso=(y,m,d)=>`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
LEC.dmy=s=>{const m=/(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s||'');return m?LEC.iso(m[3],+m[2],+m[1]):''};
LEC.txtDate=s=>{const m=/(\d{1,2})\s*(?:de)?\s*([a-záéíóú]+?)\.?\s*(?:de)?\s*(\d{4})/i.exec(s||'');if(!m)return '';const mes=LEC.MES[m[2].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')];return mes?LEC.iso(m[3],mes,+m[1]):''};
LEC.r2=n=>Math.round(n*100)/100;
/* Número de dinero; si el OCR perdió el punto decimal (4,67376 -> 4,673.76) lo restituye. */
LEC.money=t=>{
  t=String(t).replace(/[^\d,.]/g,'');if(!t)return NaN;
  if(!t.includes('.')){const d=t.replace(/,/g,'');return d.length>=3?Number(d.slice(0,-2)+'.'+d.slice(-2)):Number(d)}
  return Number(t.replace(/,/g,''));
};
LEC.NUM='(?:\\d{1,3}(?:,\\d{3})*\\.\\d{2}|\\d{1,3}(?:,\\d{3})+\\d{2}|\\d{3,})';
LEC.amounts=s=>[...String(s).matchAll(/(?:RD\$|US\$|\$)?\s*(\d{1,3}(?:,\d{3})*(?:\.\d+)?|\d+\.\d+)/g)].map(m=>Number(m[1].replace(/,/g,'')));

/* ---------- Volante de pago (texto OCR) ---------- */
LEC.parseVolante=(main,band)=>{
  const w=[],text=String(main||''),extra=String(band||'');
  const all=text+'\n'+extra;
  const d={salary:0,otHours:0,overtime:0,otherIncome:0,dLoan:0,dCap:0,dCur:0,ars:0,afp:0,isr:0,otherDed:0};
  const i0=text.search(/Descripci[oó]n/i);let body=i0>=0?text.slice(i0):text;
  const iE=body.search(/\n\s*\[?\s*[-—]*\s*Periodo|\nDesde/i);if(iE>0)body=body.slice(0,iE);
  const re=new RegExp('(^|\\s)([+\\-—–])\\s*([A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ0-9 %./]*?)\\s+('+LEC.NUM+'(?![\\d%])(?:\\s+'+LEC.NUM+'(?![\\d%]))*)','g');
  let m;
  while((m=re.exec(body))){
    const plus=m[2]==='+',desc=m[3].trim().toUpperCase(),nums=m[4].trim().split(/\s+/).map(LEC.money);
    if(plus){
      if(/HORAS?\s+EXTRA/.test(desc)){d.overtime=LEC.r2(d.overtime+nums[nums.length-1]);if(nums.length>1)d.otHours=nums[0]}
      else if(/SALARIO|SUELDO/.test(desc))d.salary=LEC.r2(d.salary+nums[nums.length-1]);
      else d.otherIncome=LEC.r2(d.otherIncome+nums[nums.length-1]);
    }else{
      const val=nums[0],bal=nums.length>1?nums[nums.length-1]:undefined;
      if(/PR[EÉ]STAMO/.test(desc)){d.dLoan=LEC.r2(d.dLoan+val);if(bal!==undefined)d.loanBal=bal}
      else if(/AHORRO\s+CAPITAL/.test(desc)){d.dCap=LEC.r2(d.dCap+val);if(bal!==undefined)d.capBal=bal}
      else if(/AHORRO\s+CORRIENTE/.test(desc)){d.dCur=LEC.r2(d.dCur+val);if(bal!==undefined)d.curBal=bal}
      else if(/\bARS\b|SEGURO\s+DE\s+SALUD|SFS/.test(desc))d.ars=LEC.r2(d.ars+val);
      else if(/\bAFP\b|PENSI/.test(desc))d.afp=LEC.r2(d.afp+val);
      else if(/RENTA|ISR/.test(desc))d.isr=LEC.r2(d.isr+val);
      else d.otherDed=LEC.r2(d.otherDed+val);
    }
  }
  if(!d.salary&&!d.overtime)w.push('No pude leer los ingresos. Escribe los montos a mano.');
  // fechas
  const fp=/Fecha:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i.exec(all);d.date=fp?LEC.dmy(fp[1]):'';
  const des=/Desde\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i.exec(all),has_=/Hasta\s*:?\s*(\d{1,2}\/\d{1,2}\/\d{4})/i.exec(all);
  if(des&&has_){d.from=LEC.dmy(des[1]);d.to=LEC.dmy(has_[1])}
  else if(d.date){ // quincenas: pago No. 1 = 1–15, pago No. 2 = 16–fin de mes
    const pn=/Pago\s+No\.?\s*(\d)/i.exec(all),[y,mo]=d.date.split('-').map(Number);
    const last=new Date(y,mo,0).getDate();
    if(pn&&pn[1]==='1'){d.from=LEC.iso(y,mo,1);d.to=LEC.iso(y,mo,15)}else{d.from=LEC.iso(y,mo,16);d.to=LEC.iso(y,mo,last)}
    w.push('No pude leer el período del volante: lo deduje de la fecha de pago. Verifícalo.');
  }
  // neto y totales
  const calc=LEC.r2(d.salary+d.overtime+d.otherIncome-d.dLoan-d.dCap-d.dCur-d.ars-d.afp-d.isr-d.otherDed);
  const nm=/Neto\s+a\s+cobrar[^\d\n]{0,8}(\d[\d,.]*)/i.exec(all);
  d.netStated=nm?LEC.money(nm[1]):calc;
  if(!nm)w.push('No pude leer el neto a cobrar: puse el que resulta de los montos. Compáralo con tu volante.');
  const ti=/Ingresos\s+(\d[\d,]*\.?\d*)/.exec(extra),td=/Deducciones\s+(\d[\d,]*\.?\d*)/.exec(extra);
  if(ti){const v=LEC.money(ti[1]),mine=LEC.r2(d.salary+d.overtime+d.otherIncome);if(Math.abs(v-mine)>.011)w.push(`El total de ingresos del volante (${v.toFixed(2)}) no coincide con la suma leída (${mine.toFixed(2)}). Algún monto se leyó mal.`)}
  if(td){const v=LEC.money(td[1]),mine=LEC.r2(d.dLoan+d.dCap+d.dCur+d.ars+d.afp+d.isr+d.otherDed);if(Math.abs(v-mine)>.011)w.push(`El total de deducciones del volante (${v.toFixed(2)}) no coincide con la suma leída (${mine.toFixed(2)}). Algún monto se leyó mal.`)}
  if(Math.abs(calc-d.netStated)>.011)w.push(`Ingresos menos descuentos da ${calc.toFixed(2)} pero el neto leído es ${d.netStated.toFixed(2)}.`);
  return {type:'volante',data:d,warnings:w};
};

/* ---------- Estado de tarjeta (líneas con texto; pdf.js puede perder los espacios, por eso se compara sin ellos) ---------- */
LEC.S=s=>String(s).replace(/\s+/g,'').toLowerCase();
LEC.parseTarjeta=lines=>{
  const w=[],L=lines.map(s=>String(s).trim()).filter(Boolean),N=L.map(LEC.S),all=N.join('\n');
  const d={cur:/us\$/.test(N.slice(0,12).join(' '))&&!/rd\$/.test(N.slice(0,12).join(' '))?'USD':'DOP'};
  const to=/fechadecorte:?(\d{1,2}[a-záéíóú]+\d{4})/.exec(all);d.to=to?LEC.txtDate(to[1]):'';
  const per=/per[ií]odo:?(\d{1,2})([a-záéíóú]+)-(\d{1,2})([a-záéíóú]+)(\d{4})/.exec(all);
  if(per){const m1=LEC.MES[per[2]],y=+per[5],m2=LEC.MES[per[4]];d.from=m1&&m2?LEC.iso(m1>m2?y-1:y,m1,+per[1]):''}else d.from='';
  const lim=/l[ií]miteaprobado:?(?:rd\$|us\$)?([\d,.]+)/.exec(all);if(lim)d.limit=LEC.money(lim[1]);
  const last4=/\*{4,}(\d{4})/.exec(all);d.last4=last4?last4[1]:'';
  const idx=re=>N.findIndex(s=>re.test(s));
  const next=(i,pred)=>{for(let k=i+1;k<L.length&&k<i+8;k++){const a=LEC.amounts(L[k]);if(pred(a))return a}return null};
  let i=idx(/balancealcorte.*montom[ií]nimo/);
  if(i>=0){
    const a=next(i,a=>a.length>=3);if(a){[d.balance,d.minPay,d.prev]=a}
    for(let k=i+1;k<Math.min(L.length,i+8);k++){if(/^\d{1,2}[a-záéíóú]{3,}\d{4}$/.test(N[k])){d.due=LEC.txtDate(N[k]);break}}
  }
  i=idx(/comprasyretiros/);
  if(i>=0){const a=next(i,a=>a.length>=3);if(a){d.purchases=a[0];d.payments=a[1];d.cashback=a[2]}}
  i=idx(/balancepromediodiario/);
  if(i>=0){const a=next(i,a=>a.length>=2);if(a){d.avg=a[0];d.finance=a[1]}}
  const tasa=/tasadeinter[eé]sanualesde([\d.]+)%/.exec(all);if(tasa)d.rate=Number(tasa[1]);
  d.interest=0;d.fees=0;
  const need=['to','from','due','balance','minPay','prev','purchases','payments'].filter(k=>d[k]===undefined||d[k]==='');
  if(need.length)w.push('No pude leer: '+need.join(', ')+'. Complétalos a mano. (El lector está calibrado para el estado de Qik.)');
  else{
    const diff=LEC.r2(d.balance-(d.prev+d.purchases-d.payments));
    if(Math.abs(diff)>.011)w.push(`Balance anterior + compras − pagos da ${LEC.r2(d.prev+d.purchases-d.payments).toFixed(2)}, pero el balance al corte es ${d.balance.toFixed(2)}. La diferencia (${diff.toFixed(2)}) puede ser intereses o cargos: anótala en esos campos.`);
  }
  return {type:'tarjeta',data:d,warnings:w};
};

/* ---------- Ficha del fondo de inversión ---------- */
LEC.parseFondo=lines=>{
  const w=[],L=lines.map(s=>String(s).trim()).filter(Boolean),N=L.map(LEC.S),all=N.join('\n');
  const d={};
  const to=/fechadecorte:?(\d{1,2}de[a-záéíóú]+de\d{4})/.exec(all);d.to=to?LEC.txtDate(to[1]):'';
  if(d.to){const [y,m]=d.to.split('-').map(Number);d.from=LEC.iso(y,m,1)}
  const i=N.findIndex(s=>/valorcuotaacierre/.test(s));
  if(i>=0)for(let k=i+1;k<Math.min(L.length,i+5);k++){const a=[...L[k].matchAll(/(\d{1,3}(?:,\d{3})*\.\d{4,6})/g)].map(m=>Number(m[1].replace(/,/g,'')));if(a.length>=2){d.unitEnd=a[0];d.unitStart=a[1];break}}
  const fl=L.find(x=>/fondomutuo/.test(LEC.S(x)));
  d.name=fl&&/-/.test(fl)?fl.split(/\s*-\s*/).pop().replace(/([a-záéíóúñ])([A-ZÁÉÍÓÚ])/g,'$1 $2').replace(/([A-Z]{2,})([A-Z][a-záéíóú])/g,'$1 $2').trim():'';
  d.cur=/us\$/.test(N.slice(0,6).join(' '))&&!/rd\$/.test(N.slice(0,6).join(' '))?'USD':'DOP';
  if(!d.to||d.unitEnd===undefined)w.push('No pude leer la fecha o el valor de la cuota. Complétalos a mano.');
  return {type:'fondo',data:d,warnings:w};
};

LEC.detect=text=>{
  const t=LEC.S(text);
  if(/comprobantedepago|deducciones/.test(t)&&/descripci/.test(t))return 'volante';
  if(/valorcuota|fondomutuo|fondodeinversi/.test(t))return 'fondo';
  if(/estadodecuenta|balancealcorte|fechadecorte/.test(t))return 'tarjeta';
  return '';
};

if(typeof module!=='undefined')module.exports=LEC;

/* ====================== Parte con pantalla (solo navegador) ====================== */
if(typeof document!=='undefined'){
const abs=p=>new URL(p,location.href).href;
const loadScript=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>no(new Error('No se pudo cargar '+src));document.head.appendChild(s)});
let pdfjs=null,ocr=null;
async function getPdf(){
  if(!pdfjs){pdfjs=await import(abs('lib/pdf.min.mjs'));pdfjs.GlobalWorkerOptions.workerSrc=abs('lib/pdf.worker.min.mjs')}
  return pdfjs;
}
async function getOcr(){
  if(!ocr){
    if(!window.Tesseract)await loadScript(abs('lib/tesseract.min.js'));
    ocr=await Tesseract.createWorker('spa',1,{workerPath:abs('lib/worker.min.js'),corePath:abs('lib/'),langPath:abs('lib/'),workerBlobURL:false,gzip:true,cacheMethod:'none'});
  }
  return ocr;
}
function say(msg){
  const dlg=document.getElementById('dlg');
  dlg.innerHTML=`<form novalidate><h2>Leyendo documento</h2><p class="mu" id="lecMsg">${esc(msg)}</p><div class="acts">${btn('Cancelar','lecCancel','','sec')}</div></form>`;
  if(!dlg.open)dlg.showModal();
}
const prog=msg=>{const e=document.getElementById('lecMsg');if(e)e.textContent=msg;else say(msg)};
let cancelled=false;
const turn=(cv,deg)=>{if(!deg)return cv;const o=document.createElement('canvas');const sw=deg!==180;o.width=sw?cv.height:cv.width;o.height=sw?cv.width:cv.height;const x=o.getContext('2d');x.translate(o.width/2,o.height/2);x.rotate(deg*Math.PI/180);x.drawImage(cv,-cv.width/2,-cv.height/2);return o};
const crop=(cv,y0)=>{const o=document.createElement('canvas');o.width=cv.width;o.height=Math.round(cv.height*(1-y0));o.getContext('2d').drawImage(cv,0,-Math.round(cv.height*y0));return o};
const score=t=>(t.match(/[A-Za-zÁÉÍÓÚáéíóúñÑ]{4,}/g)||[]).length;
async function ocrCanvas(cv){
  const w=await getOcr();let best=null;
  for(const deg of [0,90,270]){
    if(cancelled)throw new Error('cancelado');
    prog(deg?`Enderezando la imagen (${deg}°)…`:'Leyendo con OCR (puede tardar un poco)…');
    const r=turn(cv,deg),t=(await w.recognize(r)).data.text;
    const kind=LEC.detect(t);
    if(kind)return {text:t,kind,canvas:r};
    const s=score(t);if(!best||s>best.s)best={s,text:t,canvas:r};
  }
  return {text:best.text,kind:'',canvas:best.canvas};
}
async function pdfToPages(file,p){
  const lib=await getPdf(),doc=await lib.getDocument({data:await file.arrayBuffer()}).promise;
  const pages=[];
  for(let n=1;n<=doc.numPages;n++){
    prog(`Leyendo página ${n} de ${doc.numPages}…`);
    const pg=await doc.getPage(n),tc=await pg.getTextContent(),rows=[];
    for(const it of tc.content?tc.content.items:tc.items){
      if(!it.str||!it.str.trim())continue;
      const y=Math.round(it.transform[5]),x=it.transform[4];
      let r=rows.find(q=>Math.abs(q.y-y)<=3);if(!r){r={y,items:[]};rows.push(r)}
      r.items.push({x,w:it.width||0,s:it.str});
    }
    rows.sort((a,b)=>b.y-a.y);
    const lines=rows.map(r=>{r.items.sort((a,b)=>a.x-b.x);let out='',end=null;for(const i of r.items){out+=(end!==null&&i.x-end>6?'  ':'')+i.s;end=i.x+i.w}return out});
    pages.push({lines,scanned:lines.join(' ').replace(/\s/g,'').length<60,pg});
  }
  return pages;
}
async function renderPage(pg){
  const v1=pg.getViewport({scale:1}),scale=Math.min(4,3000/Math.max(v1.width,v1.height)),v=pg.getViewport({scale});
  const cv=document.createElement('canvas');cv.width=Math.round(v.width);cv.height=Math.round(v.height);
  await pg.render({canvasContext:cv.getContext('2d'),viewport:v}).promise;return cv;
}
async function imageToCanvas(file){
  const bmp=await createImageBitmap(file),s=Math.min(1,3200/Math.max(bmp.width,bmp.height)),cv=document.createElement('canvas');
  cv.width=Math.round(bmp.width*s);cv.height=Math.round(bmp.height*s);cv.getContext('2d').drawImage(bmp,0,0,cv.width,cv.height);return cv;
}
async function readFile(file){
  if(file.type.startsWith('image/')||/\.(jpe?g|png|webp)$/i.test(file.name)){
    const r=await ocrCanvas(await imageToCanvas(file));return finishOcr(r);
  }
  const pages=await pdfToPages(file);
  const lines=pages.flatMap(p=>p.lines),text=lines.join('\n');
  if(!pages.every(p=>p.scanned)){
    const kind=LEC.detect(text);
    if(kind==='tarjeta')return LEC.parseTarjeta(lines);
    if(kind==='fondo')return LEC.parseFondo(lines);
    if(kind==='volante')return LEC.parseVolante(text,'');
  }
  const r=await ocrCanvas(await renderPage(pages[0].pg));return finishOcr(r);
}
async function finishOcr(r){
  if(r.kind==='volante'){
    const w=await getOcr();prog('Leyendo el cuadro inferior del volante…');
    const band=(await w.recognize(crop(r.canvas,.45))).data.text;
    return LEC.parseVolante(r.text,band);
  }
  if(r.kind==='tarjeta')return LEC.parseTarjeta(r.text.split('\n'));
  if(r.kind==='fondo')return LEC.parseFondo(r.text.split('\n'));
  return {type:'',data:{},warnings:['No reconocí este documento. Para cargarlo, usa el formulario manual.']};
}

/* ---------- Revisión y guardado ---------- */
const queue=[];let report=[];
const wnote=w=>w.length?F('n','<b>Revisa antes de guardar:</b><br>'+w.map(x=>'• '+esc(x)).join('<br>'),'note'):null;
function reviewNext(){
  const it=queue.shift();
  if(!it){const dlg=document.getElementById('dlg');if(report.length){const r=report.join('<br>');report=[];dlg.innerHTML=`<form novalidate><h2>Resultado</h2><p class="mu">${r}</p><div class="acts">${btn('Cerrar','close','','sec')}</div></form>`;if(!dlg.open)dlg.showModal()}else if(dlg.open)dlg.close();render();return}
  if(it.type==='volante')reviewSlip(it);else if(it.type==='tarjeta')reviewStmt(it);else if(it.type==='fondo')reviewFund(it);
}
function reviewSlip(it){
  const d={...it.data};
  const dup=db.payslips.some(x=>d.from&&d.to&&x.from<=d.to&&d.from<=x.to);
  if(dup){report.push(`Volante ${esc(it.name)}: ya tenías uno que cubre ${esc(d.from)} a ${esc(d.to)}. Se omitió.`);return reviewNext()}
  const bal=(k,n)=>F(k,n+' (según volante)','money',{optional:true});
  ask('Revisar volante: '+it.name,[F('n','Leído de: '+esc(it.name)+'. Compara cada cifra con tu volante. No se modifica ninguna cuenta.','note'),wnote(it.warnings),
    F('from','Período desde','date'),F('to','Período hasta','date'),F('date','Fecha de pago','date'),
    F('salary','Salario de la quincena','money'),F('otHours','Cantidad de horas extras','money'),F('overtime','Pago por horas extras','money'),F('otherIncome','Otros ingresos','money'),
    ...PAY_DED.map(([k,n])=>F(k,n,'money')),F('netStated','Neto a cobrar según volante','money'),
    ...PAY_BAL.map(([k,n])=>bal(k,n))].filter(Boolean),d,v=>{
    const p=Object.fromEntries(Object.entries(v).filter(([k,x])=>x!==''));
    const e=slipError(p,null);if(e)return e;
    db.payslips=db.payslips.concat({id:uid(),...p});report.push(`Volante ${esc(it.name)}: añadido.`);setTimeout(reviewNext,250);
  });
}
const NEW='__new__';
const dayOf=iso=>iso?Number(iso.slice(8,10)):'';
function reviewStmt(it){
  const d={...it.data},match=d.last4&&db.cards.find(c=>c.last4===d.last4);
  d.card=match?match.id:(db.cards.length&&!d.last4?db.cards[0].id:NEW);
  d.newName=d.last4?'Tarjeta •••• '+d.last4:'Tarjeta nueva';d.newBank='';
  const m=k=>F(k,{prev:'Balance al corte anterior',purchases:'Compras y retiros',payments:'Pagos realizados',interest:'Intereses',fees:'Cargos',balance:'Balance al corte',minPay:'Pago mínimo'}[k],'money');
  const crea=d.card===NEW?F('n2','<b>Esta tarjeta aún no existe en la app.</b> Se creará sola con los datos del estado: límite, día de corte, día de pago y como deuda inicial el balance al corte. Solo ponle un nombre.','note'):null;
  ask('Revisar estado: '+it.name,[F('n','Leído de: '+esc(it.name)+'. Compara cada cifra con tu estado.','note'),crea,wnote(it.warnings),
    F('card','Tarjeta','select',{options:db.cards.map(c=>[c.id,c.name]).concat([[NEW,'➕ Crear tarjeta nueva con estos datos']])}),
    F('newName','Nombre si es tarjeta nueva','text',{optional:true}),F('newBank','Banco si es tarjeta nueva (opcional)','text',{optional:true}),
    F('cur','Moneda','select',{options:[['DOP','RD$'],['USD','US$']]}),
    F('from','Período desde','date'),F('to','Fecha de corte','date'),F('due','Fecha límite de pago','date'),
    m('prev'),m('purchases'),m('payments'),m('interest'),m('fees'),m('balance'),m('minPay'),
    F('limit','Límite aprobado','money',{optional:true}),F('avg','Balance promedio diario','money',{optional:true}),F('finance','Interés si financia este mes','money',{optional:true}),F('rate','Tasa anual (%)','money',{optional:true}),F('cashback','Cashback','money',{optional:true})].filter(Boolean),d,v=>{
    let card=null;
    if(v.card===NEW){
      const k=v.cur==='USD'?'USD':'DOP',nm=(v.newName||'').trim()||'Tarjeta nueva';
      card={id:uid(),name:nm,bank:(v.newBank||'').trim(),last4:d.last4||'',limitDOP:0,debtDOP:0,limitUSD:0,debtUSD:0,cut:dayOf(v.to)||1,due:dayOf(v.due)||1};
      card['limit'+k]=Number(v.limit)||0;card['debt'+k]=Number(v.balance)||0;
      if(!card.last4)delete card.last4;if(!card.bank)delete card.bank;
      db.cards.push(card);
    }
    const rec={id:uid(),cardId:card?card.id:v.card,...pick(v,STMT_KEYS)};
    Object.keys(rec).forEach(k=>{if(rec[k]==='')delete rec[k]});
    const e=stmtError(rec,null);if(e){if(card)db.cards.pop();return e}
    db.stmts.push(rec);report.push(`Estado ${esc(it.name)}: añadido${card?` y creé la tarjeta “${esc(card.name)}”`:''}.`);setTimeout(reviewNext,250);
  });
}
function reviewFund(it){
  const d={...it.data},match=d.name&&db.funds.find(f=>LEC.S(f.name).includes(LEC.S(d.name))||LEC.S(d.name).includes(LEC.S(f.name)));
  const fund=match||(!d.name&&db.funds[0])||null;
  const prev=fund&&db.fundSnaps.filter(s=>s.fundId===fund.id).sort((a,b)=>a.to<b.to?-1:1).pop();
  const vals={fund:fund?fund.id:NEW,newName:d.name||'Fondo nuevo',from:d.from,to:d.to,prev:prev?prev.balance:0,contrib:0,redeem:0,tax:0,units:prev&&prev.units!==undefined?prev.units:'',unitStart:d.unitStart,unitEnd:d.unitEnd};
  const nuevo=vals.fund===NEW;
  ask('Revisar ficha del fondo: '+it.name,[F('n','Esta ficha trae el valor de la cuota del mes, no tu saldo personal. Pon las cuotas que tienes al cierre (de tu estado del fondo) y el saldo y el rendimiento se calculan solos.','note'),
    nuevo?F('n2','<b>Este fondo aún no existe en la app.</b> Se creará solo con el nombre de la ficha. Si es tu primer estado, pon tu saldo anterior (o 0) y tus aportes del mes.','note'):null,wnote(it.warnings),
    F('fund','Fondo','select',{options:db.funds.map(f=>[f.id,f.name]).concat([[NEW,'➕ Crear fondo nuevo con esta ficha']])}),
    F('newName','Nombre si es fondo nuevo','text',{optional:true}),
    F('from','Período desde','date'),F('to','Fecha de corte','date'),
    F('prev','Saldo anterior','money'),F('contrib','Aportes del mes','money'),F('redeem','Rescates del mes','money'),F('tax','Retención / impuestos','money'),
    F('units','Cuotas que tienes al cierre','positive'),F('unitStart','Valor de la cuota al inicio','positive'),F('unitEnd','Valor de la cuota al cierre','positive')].filter(Boolean),vals,v=>{
    let nf=null;
    if(v.fund===NEW){nf={id:uid(),name:(v.newName||'').trim()||'Fondo nuevo',cur:d.cur||'DOP'};db.funds.push(nf)}
    const fid=nf?nf.id:v.fund,fcur=(nf||db.funds.find(f=>f.id===fid)||{}).cur;
    const balance=LEC.r2(v.units*v.unitEnd),yld=LEC.r2(balance-v.prev-v.contrib+v.redeem+v.tax);
    const rec={id:uid(),fundId:fid,from:v.from,to:v.to,prev:v.prev,contrib:v.contrib,redeem:v.redeem,yield:yld,tax:v.tax,balance,unitStart:v.unitStart,unitEnd:v.unitEnd,units:v.units};
    const e=snapError(rec,null);if(e){if(nf)db.funds.pop();return e}
    db.fundSnaps.push(rec);report.push(`Ficha ${esc(it.name)}: añadida${nf?` y creé el fondo “${esc(nf.name)}”`:''} (rendimiento calculado ${fmt(yld,fcur)}).`);setTimeout(reviewNext,250);
  });
}
async function readFiles(files){
  cancelled=false;queue.length=0;report=[];
  const dlg=document.getElementById('dlg');
  try{
    for(const f of files){
      say('Preparando '+f.name+'…');
      try{const r=await readFile(f);if(!r.type)report.push(`${esc(f.name)}: ${esc(r.warnings[0])}`);else queue.push({...r,name:f.name})}
      catch(e){if(cancelled)break;report.push(`${esc(f.name)}: no se pudo leer (${esc(e.message||e)}).`)}
    }
  }finally{if(ocr&&!queue.length){try{await ocr.terminate()}catch(e){}ocr=null}}
  if(dlg.open)dlg.close();
  if(cancelled){queue.length=0;report=[];return}
  reviewNext();
}
Object.assign(actions,{
  readPdf:()=>document.getElementById('pdfFile').click(),
  lecCancel:()=>{cancelled=true;const d=document.getElementById('dlg');if(d.open)d.close()}
});
document.addEventListener('change',e=>{if(e.target.id==='pdfFile'&&e.target.files.length){const fs=[...e.target.files];e.target.value='';readFiles(fs)}});
const pdfBtn=`<div class="acts">${btn('Leer PDF o foto','readPdf')}</div><p class="mu">Volantes, estados de tarjeta y fichas del fondo. Se leen en tu teléfono y siempre los revisas antes de guardar.</p><input type="file" id="pdfFile" accept="application/pdf,image/*" multiple hidden>`;
const payBase=views.payroll;views.payroll=()=>pdfBtn+payBase();
const accBase2=views.accounts;views.accounts=()=>pdfBtn+accBase2();
}
