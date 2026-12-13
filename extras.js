/* ===== Conciliar con el banco, alertas de presupuesto y exportar a Excel (CSV) ===== */
const XL={};
/* ---- Aviso breve que se quita solo ---- */
XL.toast=(msg,cls='')=>{
  let t=document.getElementById('toast');
  if(!t){t=document.createElement('div');t.id='toast';t.setAttribute('role','status');document.body.appendChild(t)}
  t.className='toast '+cls;t.textContent=msg;t.hidden=false;clearTimeout(XL.tt);XL.tt=setTimeout(()=>{t.hidden=true},7000);
};
XL.info=(title,html)=>{dlg.innerHTML=`<form novalidate><h2>${esc(title)}</h2><p>${html}</p><div class="acts">${btn('Entendido','close')}</div></form>`;if(!dlg.open)dlg.showModal()};

/* ---- Conciliación ---- */
const r2x=n=>Math.round(n*100)/100;
XL.recon=id=>{
  const a=db.accounts.find(x=>x.id===id);if(!a)return;
  const app=r2x(accBal(a));
  ask('Conciliar: '+a.name,[
    F('n',`La app calcula <b>${esc(fmt(app,a.cur))}</b>${a.reconciled?` (última conciliación: ${esc(a.reconciled)})`:''}. Escribe el saldo que muestra tu banco (o el efectivo que realmente tienes) ahora mismo.`,'note'),
    F('real','Saldo real','signed'),
    F('how','Si hay diferencia','select',{options:[['init','Ajustar el saldo inicial (no cuenta como ingreso ni gasto)'],['mov','Registrar un movimiento de ajuste']]})
  ],{real:app,how:'init'},v=>{
    const cur=db.accounts.find(x=>x.id===id),diff=r2x(v.real-accBal(cur));
    if(Math.abs(diff)<.005){cur.reconciled=today();setTimeout(()=>XL.info('Conciliada',`Tu saldo coincide con el banco. Todo cuadra.`),250);return}
    if(v.how==='mov')db.moves.push({id:uid(),type:diff>0?'ingreso':'gasto',date:today(),amount:Math.abs(diff),category:'Otros',note:'Ajuste de conciliación',[diff>0?'to':'from']:'a:'+id});
    else cur.initial=r2x(cur.initial+diff);
    cur.reconciled=today();
    setTimeout(()=>XL.info('Conciliada',`La diferencia era de <b>${esc(fmt(diff,cur.cur))}</b>. ${v.how==='mov'?'Registré un movimiento de ajuste con la nota “Ajuste de conciliación”.':'Ajusté el saldo inicial de la cuenta.'}<br><span class="mu">Si la diferencia es grande, busca un movimiento sin anotar: puede ser un gasto, un ingreso o una comisión.</span>`),250);
  });
};
actions.recon=XL.recon;

/* ---- Alertas de presupuesto ---- */
XL.budgets=()=>{
  const ym=today().slice(0,7);
  return db.budgets.map(b=>{
    const spent=sum(db.moves.filter(m=>m.type==='gasto'&&m.date.startsWith(ym)&&m.category===b.category).map(m=>{const v=conv(m.amount,wallet(m.from).cur,b.cur);return v===null?0:v}));
    return {b,spent:r2x(spent),pct:b.amount>0?spent/b.amount*100:0};
  });
};
const BKEY='misFinanzas.bud';
XL.check=()=>{
  if(typeof secLocked==='function'&&secLocked())return;if(loadError)return;
  const ym=today().slice(0,7);let st;try{st=JSON.parse(localStorage.getItem(BKEY))||{}}catch(e){st={}}
  const rows=XL.budgets(),first=!st[ym];if(first)st={[ym]:{}};
  const msgs=[];
  rows.forEach(r=>{
    const lvl=r.pct>=100?2:r.pct>=80?1:0,old=st[ym][r.b.id]||0;
    if(!first&&lvl>old)msgs.push(lvl===2?`Pasaste el presupuesto de ${r.b.category}: ${fmt(r.spent,r.b.cur)} de ${fmt(r.b.amount,r.b.cur)}.`:`Vas al ${r.pct.toFixed(0)}% del presupuesto de ${r.b.category}.`);
    st[ym][r.b.id]=Math.max(lvl,old);
  });
  try{localStorage.setItem(BKEY,JSON.stringify(st))}catch(e){}
  if(msgs.length)XL.toast('⚠ '+msgs.join(' '),'warn');
};
const homeBase4=views.home;
views.home=()=>{
  const near=XL.budgets().filter(r=>r.pct>=80).sort((a,b)=>b.pct-a.pct);
  const card=near.length?`<div class="card tip" style="border-left-color:var(--bad)"><b>⚠ Presupuestos al límite</b>${near.map(r=>`<div class="row pt"><span>${esc(r.b.category)}<div class="mu">${fmt(r.spent,r.b.cur)} de ${fmt(r.b.amount,r.b.cur)}</div></span><b class="${r.pct>=100?'bad':''}">${r.pct.toFixed(0)}%${r.pct>=100?' · pasado':''}</b></div>`).join('')}</div>`:'';
  return card+homeBase4();
};

/* ---- Exportar a Excel (CSV) ---- */
XL.cell=v=>{let s=v===undefined||v===null?'':String(v);if(/^[=+\-@\t\r]/.test(s)&&!/^-?\d+(\.\d+)?$/.test(s))s="'"+s;return /[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
XL.csv=rows=>'﻿'+rows.map(r=>r.map(XL.cell).join(',')).join('\r\n')+'\r\n';
XL.movs=()=>{
  const rows=[['Fecha','Tipo','Categoría','Nota','Desde','Hacia','Monto','Moneda']];
  db.moves.slice().sort((a,b)=>a.date.localeCompare(b.date)).forEach(m=>rows.push([m.date,(ALLN[m.type]||m.type),m.category||'',m.note||'',m.from?wallet(m.from).name:'',m.to?wallet(m.to).name:'',Number(m.amount).toFixed(2),movCur(m)]));
  return rows;
};
XL.monthly=()=>{
  const keep=aCur,miss=aMissing;aCur='DOP';
  try{
    const {inc,exp}=aData(),ms=[...new Set([...inc.map(x=>x.ym),...exp.map(x=>x.ym)])].sort();
    return [['Mes','Ingresos RD$','Gastos RD$','Queda RD$','Tasa de ahorro %'],...ms.map(m=>{const i=byMonth(inc,m),e=byMonth(exp,m);return [m,i.toFixed(2),e.toFixed(2),(i-e).toFixed(2),i>0?((i-e)/i*100).toFixed(1):'']})];
  }finally{aCur=keep;aMissing=miss}
};
XL.patrimonio=()=>{
  const rows=[['Concepto','Moneda','Monto']];
  ['DOP','USD'].forEach(c=>{const t=totals(c);[['Cuentas y efectivo',t.cash],['Certificados',t.certs],['Fondos',t.funds],['Ahorro en cooperativa',t.coopSave],['Tarjetas (deuda)',-t.cards],['Préstamos (deuda)',-t.loans],['Préstamo cooperativa (deuda)',-t.coopLoan],['Patrimonio neto',t.net]].forEach(([n,v])=>{if(Math.abs(v)>.004||n==='Patrimonio neto'&&c==='DOP')rows.push([n,c,v.toFixed(2)])})});
  return rows;
};
XL.export=async kind=>{
  const rows=kind==='movs'?XL.movs():kind==='mes'?XL.monthly():XL.patrimonio();
  if(rows.length<2){XL.toast('No hay datos para exportar todavía.');return}
  const name={movs:'movimientos',mes:'resumen-mensual',pat:'patrimonio'}[kind]+`-${today()}.csv`;
  await shareOrDownload(name,XL.csv(rows),'text/csv');
};
actions.export=XL.export;
const moreBase5=views.more;
views.more=()=>`<h2>Exportar a Excel</h2><div class="card"><div class="mu">Archivos CSV que abres en Excel o Google Sheets. <b>No van cifrados:</b> guárdalos en un lugar seguro.</div><div class="acts">${btn('Movimientos','export','movs','sm')}${btn('Resumen mensual','export','mes','sm')}${btn('Patrimonio','export','pat','sm')}</div></div>`+moreBase5();
/* Botón Conciliar en Cuentas */
const accBase3=views.accounts;
views.accounts=()=>{
  const list=db.accounts.length?`<details class="card"><summary><b>Conciliar con el banco</b></summary><div class="mu">Compara el saldo de la app con el real y corrige la diferencia.</div>${db.accounts.map(a=>`<div class="row pt"><span>${esc(a.name)}<div class="mu">${esc(fmt(accBal(a),a.cur))}${a.reconciled?' · conciliada '+esc(a.reconciled):' · sin conciliar'}</div></span>${btn('Conciliar','recon',a.id,'sm')}</div>`).join('')}</details>`:'';
  return list+accBase3();
};
const renderX=render;
render=function(){renderX();try{XL.check()}catch(e){}};
