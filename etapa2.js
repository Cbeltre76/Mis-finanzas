'use strict';
/* ---- Etapa 2: tarjetas (estados de cuenta), fondos y certificados, préstamos ---- */
const dayDiff=(a,b)=>Math.round((new Date(b+'T12:00')-new Date(a+'T12:00'))/864e5);
const num=v=>typeof v==='number'&&Number.isFinite(v);
const optClean=(o,keys)=>keys.forEach(k=>{if(o[k]===''||o[k]===undefined)delete o[k]});
const optF=(k,l)=>F(k,l,'money',{optional:true});
const accOpts=cur=>db.accounts.filter(a=>a.cur===cur).map(a=>['a:'+a.id,a.name]);
function chartC(title,points,cur){
  const list=points.filter(x=>num(x[1])).slice(-12);
  if(list.length<2)return '';
  const max=Math.max(...list.map(x=>Math.abs(x[1])),1);
  return `<div class="card"><b>${title}</b>`+list.map(([d,v])=>`<div class="pt"><div class="row mu"><span>${dm(d)}</span><span>${fmt(v,cur)}</span></div><div class="bar"><i style="width:${Math.abs(v)/max*100}%"></i></div></div>`).join('')+'</div>';
}

/* ===== Tarjetas: estados de cuenta ===== */
const stmtsOf=id=>db.stmts.filter(s=>s.cardId===id).sort((a,b)=>a.to.localeCompare(b.to));
const latestStmt=id=>{const l=stmtsOf(id);return l[l.length-1]};
function stmtStatus(st){
  const paid=cents(sum(db.moves.filter(m=>m.type==='pagoTarjeta'&&m.to===`c:${st.cardId}:${st.cur}`&&m.date>st.to).map(m=>m.received)));
  return {paid,remaining:Math.max(0,cents(st.balance-paid)),minLeft:Math.max(0,cents(st.minPay-paid))};
}
function stmtError(s,id){
  if(!(s.from<=s.to))return 'La fecha de corte debe ser posterior al inicio del período.';
  if(!(s.due>s.to))return 'La fecha límite de pago debe ser posterior al corte.';
  if(db.stmts.some(x=>x.id!==id&&x.cardId===s.cardId&&x.cur===s.cur&&x.from<=s.to&&s.from<=x.to))return 'Ya hay un estado que cubre ese período.';
  const calc=cents(s.prev+s.purchases+s.interest+s.fees-s.payments);
  if(Math.abs(calc-s.balance)>.02)return `No cuadra: balance anterior + compras + intereses + cargos − pagos da ${fmt(calc,s.cur)} y escribiste ${fmt(s.balance,s.cur)}. Revisa los montos.`;
  if(s.minPay>s.balance+.004)return 'El pago mínimo no puede superar el balance.';
  return '';
}
const STMT_KEYS=['cur','from','to','due','prev','purchases','payments','interest','fees','balance','minPay','limit','avg','finance','rate','cashback'];
function stmtForm(cardId,id){
  const card=find('cards',cardId);if(!card)return;
  const old=id?find('stmts',id):null,prev=stmtsOf(cardId).pop();
  let values=old?{...old}:{cur:'DOP',interest:0,fees:0,payments:0,purchases:0};
  if(!old&&prev)values={...values,cur:prev.cur,from:addDays(prev.to,1),prev:prev.balance,limit:prev.limit,rate:prev.rate};
  ask(old?'Editar estado de cuenta':'Estado de cuenta · '+card.name,[
    F('from','Inicio del período','date'),F('to','Fecha de corte','date'),F('due','Fecha límite de pago','date'),CUR,
    F('prev','Balance al corte anterior','money'),F('purchases','Compras y retiros','money'),F('payments','Pagos realizados en el período','money'),
    F('interest','Intereses cobrados','money'),F('fees','Cargos y comisiones','money'),F('balance','Balance al corte','money'),F('minPay','Monto mínimo a pagar','money'),
    optF('limit','Límite aprobado (opcional)'),optF('avg','Balance promedio diario (opcional)'),optF('finance','Interés si financias este mes, según el banco (opcional)'),
    optF('rate','Tasa anual % (opcional)'),optF('cashback','Cashback del período (opcional, ya viene dentro de los pagos)')
  ],values,v=>{
    optClean(v,['limit','avg','finance','rate','cashback']);
    const err=stmtError({...v,cardId},id);if(err)return err;
    const rec={id:old?old.id:uid(),cardId,...v};
    db.stmts=db.stmts.filter(x=>x.id!==rec.id).concat(rec);
  });
}
function cardExtra(c){
  const list=stmtsOf(c.id),st=list[list.length-1];
  let h='';
  if(st){
    const r=stmtStatus(st),d=daysTo(st.due),late=d<0&&r.remaining>.004;
    h+=`<div style="margin-top:10px;border-top:1px solid var(--bd);padding-top:8px"><b>Último estado: corte del ${dm(st.to)}</b>
<div class="row"><span>Balance al corte</span><b>${fmt(st.balance,st.cur)}</b></div>
<div class="row"><span>Pago mínimo</span><span>${fmt(st.minPay,st.cur)}</span></div>
<div class="row"><span>Fecha límite</span><span class="${late?'bad':''}">${dm(st.due)} ${r.remaining>.004?(d<0?'· venció hace '+(-d)+' días':d===0?'· hoy':'· en '+d+' días'):''}</span></div>
<div class="row"><span>Pagado desde el corte (tus registros)</span><span>${fmt(r.paid,st.cur)}</span></div>
<div class="row"><b>Falta para evitar intereses</b><b class="${r.remaining>.004&&d<=3?'bad':'ok'}">${fmt(r.remaining,st.cur)}</b></div>
<div class="row"><span>Falta para el mínimo</span><span>${fmt(r.minLeft,st.cur)}</span></div>
<div class="mu">El banco indica que pagar el balance al corte evita intereses. Si pagas menos, cobra intereses${num(st.finance)?` (informó ${fmt(st.finance,st.cur)} para este mes)`:num(st.rate)?` (tasa ${st.rate}% anual)`:''}. Los pagos fuera de la app no aparecen aquí.</div></div>`;
    h+=`<details><summary>Historial de estados (${list.length})</summary>`
      +chartC('Balance al corte',list.map(s=>[s.to,s.balance]),st.cur)+chartC('Compras y retiros',list.map(s=>[s.to,s.purchases]),st.cur)+chartC('Intereses y cargos',list.map(s=>[s.to,cents(s.interest+s.fees)]),st.cur)
      +`<div class="card mu">Intereses y cargos registrados: ${fmt(sum(list.map(s=>s.interest+s.fees)),st.cur)} en ${list.length} estados</div>`
      +[...list].reverse().map(s=>`<div class="pt"><div class="row"><b>Corte ${dm(s.to)}</b><span>${fmt(s.balance,s.cur)}</span></div><div class="mu">Compras ${fmt(s.purchases,s.cur)} · Pagos ${fmt(s.payments,s.cur)} · Intereses ${fmt(s.interest,s.cur)} · Cargos ${fmt(s.fees,s.cur)}</div><div class="acts">${btn('Editar','stmt',c.id+'|'+s.id)}${btn('Eliminar','delStmt',s.id)}</div></div>`).join('')+'</details>';
  }
  return h+`<div class="acts">${btn('+ Estado de cuenta','stmt',c.id+'|','sm')}</div>`;
}
const baseUp=upcoming;
upcoming=function(){
  const withSt=db.cards.filter(c=>latestStmt(c.id));
  const out=baseUp().filter(x=>!withSt.some(c=>x.name==='Tarjeta '+c.name));
  withSt.forEach(c=>{const st=latestStmt(c.id),r=stmtStatus(st);
    if(r.remaining>.004&&daysTo(st.due)<=30)out.push({date:st.due,name:'Tarjeta '+c.name+' · evitar intereses',detail:`Falta ${fmt(r.remaining,st.cur)} · mínimo pendiente ${fmt(r.minLeft,st.cur)}`})});
  return out.sort((a,b)=>a.date.localeCompare(b.date));
};

/* ===== Fondos de inversión ===== */
const fundSnaps=id=>db.fundSnaps.filter(s=>s.fundId===id).sort((a,b)=>a.to.localeCompare(b.to));
function fundValue(f){
  const last=fundSnaps(f.id).pop(),k='i:'+f.id;
  const flow=m=>m.type==='aporteInv'&&m.to===k?m.amount:m.type==='rescateInv'&&m.from===k?-m.amount:0;
  return cents((last?last.balance:0)+sum(db.moves.filter(m=>!last||m.date>last.to).map(flow)));
}
function snapStats(s){
  const days=dayDiff(s.from,s.to)+1;let r=null;
  if(num(s.unitStart)&&num(s.unitEnd)&&s.unitStart>0)r=s.unitEnd/s.unitStart-1;
  else if(s.prev>0)r=s.yield/s.prev;
  return {days,r,annual:r===null?null:r*365/days*100};
}
function snapError(s,id){
  const f=find('funds',s.fundId),cur=f?f.cur:'DOP';
  if(!(s.from<=s.to))return 'La fecha final del período debe ser posterior a la inicial.';
  if(db.fundSnaps.some(x=>x.id!==id&&x.fundId===s.fundId&&x.from<=s.to&&s.from<=x.to))return 'Ya hay un estado que cubre ese período.';
  const calc=cents(s.prev+s.contrib-s.redeem+s.yield-s.tax);
  if(Math.abs(calc-s.balance)>.02)return `No cuadra: saldo anterior + aportes − rescates + rendimiento − retención da ${fmt(calc,cur)} y escribiste ${fmt(s.balance,cur)}.`;
  if(num(s.units)&&num(s.unitEnd)&&Math.abs(s.units*s.unitEnd-s.balance)>Math.max(.05,s.balance*1e-5))return 'Las cuotas por el valor de la cuota no coinciden con el saldo final.';
  return '';
}
const SNAP_KEYS=['from','to','prev','contrib','redeem','yield','tax','balance','unitStart','unitEnd','units'];
function snapForm(fundId,id){
  const f=find('funds',fundId);if(!f)return;
  const old=id?find('fundSnaps',id):null,prev=fundSnaps(fundId).pop();
  let values=old?{...old}:{contrib:0,redeem:0,yield:0,tax:0};
  if(!old&&prev)values={...values,from:addDays(prev.to,1),prev:prev.balance,unitStart:prev.unitEnd};
  ask(old?'Editar estado del fondo':'Estado mensual · '+f.name,[
    F('from','Inicio del período','date'),F('to','Fecha de corte','date'),
    F('prev','Saldo anterior','money'),F('contrib','Aportes','money'),F('redeem','Rescates','money'),F('yield','Rendimiento neto (negativo si perdió)','signed'),F('tax','Retención sobre rendimientos','money'),F('balance','Saldo final','money'),
    optF('unitStart','Valor de la cuota al inicio (opcional)'),optF('unitEnd','Valor de la cuota al corte (opcional)'),optF('units','Cuotas al corte (opcional)')
  ],values,v=>{
    optClean(v,['unitStart','unitEnd','units']);
    const err=snapError({...v,fundId},id);if(err)return err;
    const rec={id:old?old.id:uid(),fundId,...v};
    db.fundSnaps=db.fundSnaps.filter(x=>x.id!==rec.id).concat(rec);
  });
}
function fundCard(f){
  const sn=fundSnaps(f.id),last=sn[sn.length-1],val=fundValue(f);
  let h='';
  if(last){
    const st=snapStats(last);
    h+=`<div class="mu">Saldo según el estado al ${dm(last.to)}: ${fmt(last.balance,f.cur)}</div>
<div>Rendimiento del período: <b class="${last.yield<0?'bad':'ok'}">${last.yield>=0?'+':''}${fmt(last.yield,f.cur)}</b>${st.r!==null?` (${(st.r*100).toFixed(2)}% en ${st.days} días; equivale a ${st.annual.toFixed(2)}% anual)`:''}</div>
<div class="mu">Rendimiento acumulado registrado: ${fmt(sum(sn.map(s=>s.yield)),f.cur)} en ${sn.length} estado${sn.length===1?'':'s'}</div>`;
  }else h+='<div class="mu">Aún no hay estados. Añade el de tu último mes.</div>';
  if(num(f.annual)&&f.annual>0&&val>0)h+=`<div class="mu">Referencia: si mantuviera ${f.annual}% anual (la rentabilidad a 365 días de la ficha), en 12 meses serían unos ${fmt(val*(1+f.annual/100),f.cur)}. No está garantizado: el valor puede subir o bajar.</div>`;
  if(num(f.minHold)&&f.minHold>0)h+=`<div class="mu">Saldo mínimo de permanencia: ${fmt(f.minHold,f.cur)}</div>`;
  h+=`<div class="mu">Valor estimado = último estado + aportes y rescates registrados después.</div>`;
  if(sn.length)h+=`<details><summary>Historial (${sn.length})</summary>${chartC('Saldo al corte',sn.map(s=>[s.to,s.balance]),f.cur)}${chartC('Rendimiento neto',sn.map(s=>[s.to,s.yield]),f.cur)}`
    +[...sn].reverse().map(s=>{const t=snapStats(s);return `<div class="pt"><div class="row"><b>Corte ${dm(s.to)}</b><span>${fmt(s.balance,f.cur)}</span></div><div class="mu">Rendimiento ${fmt(s.yield,f.cur)}${t.r!==null?` · ${(t.r*100).toFixed(2)}% (${t.annual.toFixed(2)}% anual)`:''} · Aportes ${fmt(s.contrib,f.cur)} · Rescates ${fmt(s.redeem,f.cur)}</div><div class="acts">${btn('Editar','snap',f.id+'|'+s.id)}${btn('Eliminar','delSnap',s.id)}</div></div>`}).join('')+'</details>';
  h+=`<div class="acts">${btn('+ Estado mensual','snap',f.id+'|','sm')}${btn('Aportar desde una cuenta','fundIn',f.id)}${btn('Rescatar a una cuenta','fundOut',f.id)}${editBtns('funds',f.id)}</div>`;
  return item(f.name,[f.bank,'Valor variable, no garantizado'].filter(Boolean).join(' · '),`<div class="mu">Valor estimado</div><b>${fmt(val,f.cur)}</b>`,h);
}
function fundsSection(){return head('Fondos de inversión','funds')+(db.funds.map(fundCard).join('')||empty('Si inviertes en un fondo mutuo, regístralo y añade sus estados mensuales.'))}
forms.funds=['Fondo',[F('name','Nombre'),F('bank','Administradora','text',{optional:true}),CUR,optF('annual','Rentabilidad a 365 días % (opcional)'),optF('fee','Comisión de administración % (opcional)'),optF('minHold','Saldo mínimo de permanencia (opcional)')]];
function invMove(f,type){
  if(!accOpts(f.cur).length)return alert('Primero añade una cuenta en '+sym[f.cur]+'.');
  const out=type==='rescateInv';
  ask((out?'Rescatar de ':'Aportar a ')+f.name,[F('acc',out?'Cuenta que recibe':'Cuenta de origen','select',{options:accOpts(f.cur)}),F('amount','Monto','positive'),F('date','Fecha','date')],{date:today()},v=>{
    if(v.date>today())return 'La fecha no puede ser futura.';
    if(out&&v.amount>fundValue(f)+.004)return 'No puedes rescatar más que el valor estimado del fondo.';
    db.moves.push({id:uid(),type,date:v.date,amount:v.amount,note:(out?'Rescate de ':'Aporte a ')+f.name,...(out?{from:'i:'+f.id,to:v.acc}:{from:v.acc,to:'i:'+f.id})});
  });
}

/* ===== Certificados ===== */
forms.certs[1].push(F('pay','Cómo pagan los intereses','select',{optional:true,options:[['','No indicado'],['Mensual','Cada mes'],['Al vencimiento','Al vencimiento'],['Capitaliza','Se suman al certificado']]}));
function certExtra(c){
  const d=c.end?daysTo(c.end):null;
  return `${c.pay?`<div class="mu">Intereses: ${esc(c.pay.toLowerCase())}</div>`:''}${c.end?`<div class="${d!==null&&d<0?'bad':'mu'}">${d<0?'Venció hace '+(-d)+' días':d===0?'Vence hoy':'Vence en '+d+' días'}</div>`:''}<div class="acts">${btn('Cobrar intereses','certInt',c.id)}${btn('Renovar','certRenew',c.id)}${btn('Cancelar o cobrar','certClose',c.id)}</div>`;
}
function certForm(){
  ask('Añadir certificado',forms.certs[1].concat(F('acc','Tomar el dinero de una cuenta (opcional)','select',{optional:true,options:[['','No: ya lo descontaste o no aplica']].concat(db.accounts.map(a=>['a:'+a.id,a.name+' ('+sym[a.cur]+')']))})),{},v=>{
    const {acc,...c}=v;
    if(acc&&wallet(acc).cur!==c.cur)return 'La cuenta debe estar en la misma moneda del certificado.';
    const rec={id:uid(),...c};db.certs.push(rec);
    if(acc)db.moves.push({id:uid(),type:'aporteInv',date:today(),amount:c.amount,from:acc,to:'i:'+rec.id,note:'Apertura de '+c.name});
  });
}
const certActs={
  certInt:id=>{const c=find('certs',id);if(!accOpts(c.cur).length)return alert('Primero añade una cuenta en '+sym[c.cur]+'.');
    ask('Cobrar intereses · '+c.name,[F('acc','Cuenta que recibe','select',{options:accOpts(c.cur)}),F('amount','Monto recibido','positive'),F('date','Fecha','date')],{amount:cents(certInterest(c)),date:today()},v=>{
      if(v.date>today())return 'La fecha no puede ser futura.';
      const note='Intereses de '+c.name;
      if(db.moves.some(m=>m.note===note&&m.date.slice(0,7)===v.date.slice(0,7)))return 'Ya registraste intereses de este certificado en ese mes.';
      db.moves.push({id:uid(),type:'ingreso',date:v.date,amount:v.amount,to:v.acc,note});c.lastPaid=v.date;
    })},
  certRenew:id=>{const c=find('certs',id);
    ask('Renovar · '+c.name,[F('end','Nueva fecha de vencimiento','date'),optF('rate','Nueva tasa anual % (si cambió)'),optF('add','Intereses que se suman al certificado (si aplica)')],{end:c.end||today()},v=>{
      if(v.end<=today())return 'La nueva fecha debe ser futura.';
      c.end=v.end;if(v.rate!=='')c.rate=Number(v.rate);if(v.add!==''&&Number(v.add)>0)c.amount=cents(c.amount+Number(v.add));
    })},
  certClose:id=>{const c=find('certs',id);if(!accOpts(c.cur).length)return alert('Primero añade una cuenta en '+sym[c.cur]+'.');
    ask('Cancelar o cobrar · '+c.name,[F('n','Se elimina el certificado y el dinero que recibes entra a la cuenta elegida.','note'),F('acc','Cuenta que recibe','select',{options:accOpts(c.cur)}),F('amount','Monto recibido (capital + intereses − penalidad)','positive'),F('date','Fecha','date')],{amount:c.amount,date:today()},v=>{
      if(v.date>today())return 'La fecha no puede ser futura.';
      db.moves.push({id:uid(),type:'rescateInv',date:v.date,amount:v.amount,from:'i:'+c.id,to:v.acc,note:'Cobro de '+c.name});
      db.certs=db.certs.filter(x=>x.id!==c.id);
    })}
};

/* ===== Préstamos: historial ===== */
function loanExtra(l){
  const pays=db.moves.filter(m=>m.type==='pagoPrestamo'&&m.to==='l:'+l.id).sort((a,b)=>a.date.localeCompare(b.date));
  if(!pays.length)return '';
  const tot=sum(pays.map(m=>m.amount)),cap=sum(pays.map(m=>m.capital||0)),ins=sum(pays.map(m=>m.insurance||0)),late=sum(pays.map(m=>m.late||0)),int=cents(tot-cap-ins-late);
  let bal=l.initial;const points=pays.map(m=>{bal=cents(bal-(m.capital||0));return [m.date,bal]});
  return `<div class="mu" style="margin-top:8px">Pagado en total ${fmt(tot,l.cur)} · Capital ${fmt(cap,l.cur)} · Interés y otros cargos ${fmt(int,l.cur)}${ins?` · Seguros ${fmt(ins,l.cur)}`:''}${late?` · Mora ${fmt(late,l.cur)}`:''}</div>`
   +`<details><summary>Historial de pagos (${pays.length})</summary>${chartC('Capital pendiente',[[addDays(pays[0].date,-1),l.initial]].concat(points),l.cur)}`
   +[...pays].reverse().map(m=>{const o=cents(m.amount-(m.capital||0)-(m.insurance||0)-(m.late||0));return `<div class="pt"><div class="row"><b>${dm(m.date)}</b><span>${fmt(m.amount,l.cur)}</span></div><div class="mu">Capital ${fmt(m.capital||0,l.cur)} · Interés y otros ${fmt(o,l.cur)}${m.insurance?` · Seguro ${fmt(m.insurance,l.cur)}`:''}${m.late?` · Mora ${fmt(m.late,l.cur)}`:''}</div></div>`}).join('')+'</details>';
}
let simExtra='';
function simulate(extra){
  const f=forecast();if(f.why||f.done)return null;
  let bal=f.last.loanBal,k=0,interest=0,period={to:f.last.to};
  while(bal>.004&&k<600){k++;const q=cents(f.last.dLoan+f.delta*k+extra),i=cents(bal*f.rate),cap=Math.min(cents(q-i),bal);if(cap<=0)return null;bal=cents(bal-cap);interest=cents(interest+i);period=nextPeriod(period.to)}
  return {n:k,end:period,interest,saved:cents(f.interest-interest),fewer:f.n-k};
}
function simCard(){
  const f=forecast();if(f.why||f.done)return '';
  const x=Number(String(simExtra).replace(/,/g,''));let res='';
  if(simExtra!==''&&x>0){const s=simulate(x);
    res=s?`<p>Con ${rd(x)} extra por quincena terminarías en la quincena del ${dm(s.end.from)} al ${dm(s.end.to)}: ${s.fewer} pago${s.fewer===1?'':'s'} menos y unos ${rd(s.saved)} menos de interés (estimado).</p>`:'<p class="bad">No se pudo calcular con esos datos.</p>';
  }
  return `<h2>¿Y si pago extra?</h2><div class="card"><label for="simExtra">Extra por quincena (RD$)</label><input id="simExtra" inputmode="decimal" value="${esc(simExtra)}"><div class="acts">${btn('Calcular','sim','','sm')}</div>${res}<div class="mu">Estimación con la misma tasa. Confirma con la cooperativa si acepta abonos extra y cómo los aplica.</div></div>`;
}
const payBase=views.payroll;
views.payroll=function(){
  const h=payBase(),mark='<h2>Pagos del préstamo</h2>',s=simCard();
  return h.includes(mark)?h.replace(mark,s+mark):h+s;
};

/* ===== Importar estados desde un archivo ===== */
const nonneg=v=>num(v)&&v>=0;
function validStmt(s){return !!s&&['DOP','USD'].includes(s.cur)&&[s.from,s.to,s.due].every(isDate)&&['prev','purchases','payments','interest','fees','balance','minPay'].every(k=>nonneg(s[k]))&&['limit','avg','finance','rate','cashback'].every(k=>s[k]===undefined||nonneg(s[k]))}
function validSnap(s){return !!s&&[s.from,s.to].every(isDate)&&['prev','contrib','redeem','tax','balance'].every(k=>nonneg(s[k]))&&num(s.yield)&&['unitStart','unitEnd','units'].every(k=>s[k]===undefined||nonneg(s[k]))}
const pick=(o,keys)=>Object.fromEntries(keys.filter(k=>o[k]!==undefined).map(k=>[k,o[k]]));
async function importEstados(file){
  try{
    const d=JSON.parse(await file.text());
    const cs=d&&d.cardStatements||[],fs=d&&d.fundSnapshots||[];
    if(!d||d.kind!=='estados'||!Array.isArray(cs)||!Array.isArray(fs)||!cs.every(validStmt)||!fs.every(validSnap))throw 0;
    const need=[];
    if(cs.length){if(!db.cards.length)return alert('Primero crea la tarjeta en Cuentas y vuelve a importar.');need.push(F('card','Tarjeta de estos estados','select',{options:db.cards.map(c=>[c.id,c.name])}))}
    if(fs.length){if(!db.funds.length)return alert('Primero crea el fondo en Cuentas y vuelve a importar.');need.push(F('fund','Fondo de estos estados','select',{options:db.funds.map(f=>[f.id,f.name])}))}
    ask('Importar estados',[F('n','Se añaden los estados que no estén repetidos. No se modifica ningún saldo de tus cuentas ni de tus tarjetas.','note'),...need],{},v=>{
      let added=0,skipped=0;
      cs.forEach(s=>{const rec={id:uid(),cardId:v.card,...pick(s,STMT_KEYS)};if(stmtError(rec,null))skipped++;else{db.stmts.push(rec);added++}});
      fs.forEach(s=>{const rec={id:uid(),fundId:v.fund,...pick(s,SNAP_KEYS)};if(snapError(rec,null))skipped++;else{db.fundSnaps.push(rec);added++}});
      setTimeout(()=>alert(`Estados añadidos: ${added}. Omitidos por repetidos o porque no cuadran: ${skipped}.`),200);
    });
  }catch(e){alert('El archivo no es una importación de estados válida.')}
}
const accBase=views.accounts;
views.accounts=()=>`<div class="acts">${btn('Importar estados','importEst')}</div><input type="file" id="estFile" accept=".json,application/json" hidden>`+accBase();
document.addEventListener('change',e=>{if(e.target.id==='estFile'&&e.target.files[0]){importEstados(e.target.files[0]);e.target.value=''}});

const newBase=actions.new;
Object.assign(actions,{
  new:l=>l==='certs'?certForm():newBase(l),
  stmt:a=>{const [cid,id]=a.split('|');stmtForm(cid,id||undefined)},
  delStmt:id=>{if(!confirm('¿Eliminar este estado de cuenta?'))return;db.stmts=db.stmts.filter(s=>s.id!==id);save();render()},
  snap:a=>{const [fid,id]=a.split('|');snapForm(fid,id||undefined)},
  delSnap:id=>{if(!confirm('¿Eliminar este estado del fondo?'))return;db.fundSnaps=db.fundSnaps.filter(s=>s.id!==id);save();render()},
  fundIn:id=>invMove(find('funds',id),'aporteInv'),
  fundOut:id=>invMove(find('funds',id),'rescateInv'),
  importEst:()=>document.getElementById('estFile').click(),
  sim:()=>{const i=document.getElementById('simExtra');simExtra=i?i.value.trim():'';render()},
  ...certActs
});
