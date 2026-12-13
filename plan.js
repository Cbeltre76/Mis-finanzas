'use strict';
/* ===== Plan financiero: dónde rinde tu dinero, estrategia de deudas, salud financiera y patrimonio ===== */
let statsMode='g',planExtra=1000;
const PL={};
const fm=n=>fmt(n,'DOP');
const pct=(n,d=1)=>`${n.toFixed(d)}%`;

/* Promedio mensual de ingresos y gastos (pesos) de los últimos 3 meses completos con datos; si no hay, el mes actual. */
PL.flows=()=>{
  const keep=aCur,miss=aMissing;aCur='DOP';
  try{
    const {inc,exp}=aData(),now=today().slice(0,7);
    let ms=[1,2,3].map(k=>addM(now,-k)).filter(m=>byMonth(inc,m)>0||byMonth(exp,m)>0);
    if(!ms.length)ms=[now].filter(m=>byMonth(inc,m)>0||byMonth(exp,m)>0);
    if(!ms.length)return null;
    const I=cents(sum(ms.map(m=>byMonth(inc,m)))/ms.length),E=cents(sum(ms.map(m=>byMonth(exp,m)))/ms.length);
    return {inc:I,exp:E,n:ms.length};
  }finally{aCur=keep;aMissing=miss}
};
/* Tasas anuales (%) de lo que rinde y de lo que cuesta */
PL.cardRate=c=>{const s=stmtsOf(c.id).filter(x=>num(x.rate)&&x.rate>0).pop();return s?s.rate:null};
PL.cardMin=c=>{const s=stmtsOf(c.id).pop();return s&&num(s.minPay)?s.minPay:null};
PL.invest=()=>{
  const out=[];
  db.certs.filter(c=>c.cur==='DOP').forEach(c=>out.push({name:c.name,kind:'Certificado',amount:c.amount,rate:cents(c.rate*(1-(c.tax||0)/100)),note:'tasa neta de retención'}));
  db.funds.filter(f=>f.cur==='DOP').forEach(f=>{
    const sn=fundSnaps(f.id),st=sn.length?snapStats(sn[sn.length-1]):null;
    const r=st&&st.annual!==null?st.annual:(num(f.annual)?f.annual:null);
    if(r!==null)out.push({name:f.name,kind:'Fondo',amount:fundValue(f),rate:cents(r),note:st&&st.annual!==null?'del último mes, anualizado; no está garantizado':'rentabilidad de la ficha; no está garantizada'});
  });
  return out;
};
PL.debts=()=>{
  const out=[];
  db.cards.forEach(c=>{const b=cardDebt(c,'DOP');if(b>0.004)out.push({name:c.name,kind:'Tarjeta',amount:b,rate:PL.cardRate(c),min:PL.cardMin(c),card:c})});
  const f=forecast();
  const k=coopTotals();
  if(k.loan>0.004){
    let rate=null,pay=null;
    if(f&&f.rate!==undefined){rate=cents(f.rate*24*100);}
    const ls=slips(),last=ls[ls.length-1];if(last&&last.dLoan)pay=cents(last.dLoan*2);
    out.push({name:'Préstamo de la cooperativa',kind:'Cooperativa',amount:k.loan,rate,min:pay,coop:f});
  }
  db.loans.filter(l=>l.cur==='DOP'&&loanBal(l)>0.004).forEach(l=>out.push({name:l.name,kind:'Préstamo',amount:loanBal(l),rate:null,min:l.payment}));
  return out;
};
/* Simulación mensual: devuelve meses, intereses totales o never=true */
PL.sim=(bal,annual,pay)=>{
  const i=annual/100/12;let months=0,tot=0;
  if(pay<=bal*i+0.005)return {never:true};
  while(bal>0.004&&months<1200){const int=bal*i;tot+=int;bal=bal+int-Math.min(pay,bal+int);months++}
  return months>=1200?{never:true}:{months,interest:cents(tot)};
};
PL.payFor=(bal,annual,months)=>{const i=annual/100/12;return i===0?bal/months:bal*i/(1-Math.pow(1+i,-months))};
const mesesTxt=n=>{const a=Math.floor(n/12),m=n%12;return [a?`${a} ${a===1?'año':'años'}`:'',m?`${m} ${m===1?'mes':'meses'}`:''].filter(Boolean).join(' y ')||'menos de 1 mes'};

/* Foto mensual del patrimonio (se guarda dentro de tus datos y viaja en el respaldo) */
PL.snapshot=()=>{
  if(typeof secLocked==='function'&&secLocked())return;
  if(loadError||(!db.accounts.length&&!db.cards.length&&!db.certs.length&&!db.loans.length&&!db.funds.length))return;
  const ym=today().slice(0,7),d=totals('DOP'),u=totals('USD');
  const cur=db.hist&&db.hist[ym];
  const rec={dop:cents(d.net),usd:cents(u.net),t:today()};
  if(cur&&Math.abs(cur.dop-rec.dop)<.005&&Math.abs(cur.usd-rec.usd)<.005)return;
  db.hist={...(db.hist||{}),[ym]:rec};save();
};

/* Indicadores de salud */
const SAL={ok:['✓ Bien','ok'],mid:['! Atención',''],bad:['✕ Alerta','bad']};
PL.health=()=>{
  const fl=PL.flows(),d=totals('DOP'),out=[];
  if(!fl)return {fl:null,out};
  const inc=fl.inc,exp=fl.exp;
  if(inc>0){
    const r=(inc-exp)/inc*100;
    out.push({k:'Tasa de ahorro',v:pct(r,0),s:r>=20?'ok':r>=10?'mid':'bad',txt:`Del promedio de tus ingresos mensuales (${fm(inc)}) te queda ${r>=0?'':'−'}${fm(Math.abs(inc-exp))} después de gastar.`,why:'Se recomienda ahorrar alrededor de 20% o más. Si es negativa, estás gastando más de lo que entra y cubres la diferencia con deuda o ahorros.'});
    const debts=PL.debts(),svc=cents(sum(debts.filter(x=>x.min).map(x=>x.min)));
    if(debts.length)out.push({k:'Peso de tus deudas',v:pct(svc/inc*100,0),s:svc/inc<=.2?'ok':svc/inc<=.36?'mid':'bad',txt:`Tus pagos mínimos de deudas (${fm(svc)} al mes) frente a tus ingresos.`,why:'Cuando las cuotas pasan de 36% de lo que ingresas, queda poco margen para imprevistos y ahorro. Menos de 20% es cómodo.'});
  }
  if(exp>0){
    const liquid=cents(d.cash+d.funds),m=liquid/exp;
    out.push({k:'Fondo de emergencia',v:`${m.toFixed(1)} meses`,s:m>=3?'ok':m>=1?'mid':'bad',txt:`Tienes ${fm(liquid)} en cuentas y fondos, y gastas unos ${fm(exp)} al mes.`,why:'La meta habitual es cubrir de 3 a 6 meses de gastos. Sin ese colchón, un imprevisto se convierte en deuda de tarjeta.'});
  }
  const lim=db.cards.filter(c=>c.limitDOP>0);
  if(lim.length){const used=sum(lim.map(c=>Math.max(0,cardDebt(c,'DOP')))),tot=sum(lim.map(c=>c.limitDOP)),u=used/tot*100;
    out.push({k:'Uso de tu tarjeta',v:pct(u,0),s:u<=30?'ok':u<=50?'mid':'bad',txt:`Usas ${fm(used)} de un límite de ${fm(tot)}.`,why:'Usar menos de 30% del límite es sano. Un uso alto suele significar que dependes de la tarjeta para vivir y que pagas más intereses.'}) }
  return {fl,out};
};

PL.view=function(){
  PL.snapshot();
  const H=PL.health(),inv=PL.invest(),debts=PL.debts(),d=totals('DOP');
  let h='';
  const hasData=db.accounts.length||db.cards.length||db.certs.length||db.funds.length||db.loans.length||db.payslips.length;
  if(!hasData)return h+empty('Registra tus cuentas, tarjetas y movimientos para ver tu plan. Aquí te mostraré dónde conviene poner tu dinero y cómo salir de deudas más rápido.');
  h+='<div class="mu">Todo en pesos (RD$). Son estimaciones con tus propios datos; no son asesoría financiera.</div>';

  /* ---- 1. Lo más importante ---- */
  const tips=[],bestInv=inv.slice().sort((a,b)=>b.rate-a.rate)[0],costly=debts.filter(x=>x.rate).sort((a,b)=>b.rate-a.rate)[0];
  const emer=H.out.find(x=>x.k==='Fondo de emergencia'),sav=H.out.find(x=>x.k==='Tasa de ahorro');
  if(costly&&costly.rate>(bestInv?bestInv.rate:0)){
    tips.push(`<b>${esc(costly.name)} te cuesta cerca de ${pct(costly.rate,0)} al año</b>${bestInv?` y tu mejor inversión rinde ${pct(bestInv.rate,1)}`:''}. Mientras debas ahí, cada peso que usas para pagarla “rinde” más que invertirlo, porque es interés que dejas de pagar.${emer&&emer.s==='bad'?' Eso sí, antes arma un colchón mínimo de emergencia para no volver a endeudarte.':''}`);
  }
  if(sav&&sav.s==='bad')tips.push('<b>Gastas casi todo lo que ingresas.</b> Revisa en Gráficas la categoría que más sube y fija un ahorro automático el día de cobro.');
  if(emer&&emer.s==='bad'&&!tips.some(t=>t.includes('colchón')))tips.push('<b>Tu fondo de emergencia es muy corto.</b> Una meta inicial razonable es cubrir 1 mes de gastos.');
  h+=`<h2>Lo más importante ahora</h2>`+(tips.length?tips.map(t=>`<div class="card tip"><p>${t}</p></div>`).join(''):`<div class="card"><p>No veo alertas fuertes con los datos actuales. Sigue registrando y revisa tus indicadores cada mes.</p></div>`);

  /* ---- 2. Dónde rinde más tu dinero ---- */
  const rows=[...inv.map(x=>({...x,sign:1})),...debts.filter(x=>x.rate).map(x=>({...x,sign:-1}))].sort((a,b)=>b.sign*b.rate-a.sign*a.rate);
  const max=Math.max(1,...rows.map(r=>r.rate));
  h+='<h2>¿Dónde rinde más tu dinero?</h2>';
  if(!rows.length)h+=empty('Añade un fondo con sus estados, un certificado o una tarjeta con su estado de cuenta para compararlos.');
  else{
    h+=`<div class="card">${rows.map(r=>`<div class="pt"><div class="row"><span><b>${esc(r.name)}</b><div class="mu">${r.kind} · ${fm(r.amount)}</div></span><span class="r ${r.sign>0?'ok':'bad'}"><b>${r.sign>0?'+':'−'}${pct(r.rate,1)}</b><div class="mu">${r.sign>0?'rinde al año':'cuesta al año'}</div></span></div><div class="bar"><i class="${r.sign>0?'':'over'}" style="width:${r.rate/max*100}%"></i></div>${r.note?`<div class="mu">${r.note}</div>`:''}</div>`).join('')}
    <div class="mu" style="margin-top:8px">Tasas anuales aproximadas. Lo que rinden las inversiones puede subir o bajar; lo que cuestan las deudas es seguro mientras las mantengas. Pagar una deuda no “gana” dinero: evita el interés que pagarías.</div></div>`;
    if(costly&&costly.rate){const ex=1000,ahorro=cents(ex*costly.rate/100),gan=bestInv?cents(ex*bestInv.rate/100):null;
      h+=`<div class="card"><b>Ejemplo con RD$ 1,000</b><div class="mu">Si los pagas a ${esc(costly.name)}, evitas unos <b class="ok">${fm(ahorro)}</b> de interés al año.${gan!==null?` Si los pones en ${esc(bestInv.name)}, ganarías unos <b>${fm(gan)}</b> al año.`:''}</div></div>`;}
  }

  /* ---- 3. Estrategia de deudas ---- */
  h+='<h2>Estrategia de deudas</h2>';
  if(!debts.length)h+=`<div class="card ok">No tienes deudas registradas. ¡Excelente!</div>`;
  else{
    const ord=debts.slice().sort((a,b)=>(b.rate||-1)-(a.rate||-1));
    h+=`<div class="card"><b>Orden recomendado (método avalancha)</b><div class="mu">Paga el mínimo en todas y todo lo extra a la que tiene la tasa más alta: es la que más intereses te cuesta.</div>${ord.map((x,i)=>`<div class="row pt"><span>${i+1}. <b>${esc(x.name)}</b><div class="mu">${fm(x.amount)}${x.rate?` · ${pct(x.rate,0)} anual · ≈ ${fm(cents(x.amount*x.rate/100/12))} de interés al mes`:' · tasa no registrada'}</div></span></div>`).join('')}</div>`;
    const cardsD=ord.filter(x=>x.card&&x.rate&&x.min);
    cardsD.forEach(x=>{
      const base=PL.sim(x.amount,x.rate,x.min),ext=PL.sim(x.amount,x.rate,x.min+planExtra),p12=cents(PL.payFor(x.amount,x.rate,12));
      h+=`<div class="card"><b>${esc(x.name)}: ¿qué pasa si pagas de más?</b>
      <div class="mu">Supone que dejas de usar la tarjeta y mantienes tu pago mínimo actual (${fm(x.min)}), con una tasa de ${pct(x.rate,0)} anual.</div>
      <div class="row pt"><span>Solo el mínimo</span><span class="r">${base.never?'<b class="bad">Nunca terminas de pagar</b><div class="mu">El mínimo no cubre ni los intereses</div>':`<b>${mesesTxt(base.months)}</b><div class="mu">intereses: ${fm(base.interest)}</div>`}</span></div>
      <label for="planExtra">Pago extra al mes (RD$)</label><input id="planExtra" inputmode="decimal" value="${planExtra}">
      <div class="row pt"><span>Mínimo + ${fm(planExtra)}</span><span class="r">${ext.never?'<b class="bad">No alcanza</b>':`<b class="ok">${mesesTxt(ext.months)}</b><div class="mu">intereses: ${fm(ext.interest)}</div>`}</span></div>
      ${!ext.never&&!base.never?`<div class="row pt"><span>Te ahorras</span><b class="ok">${fm(cents(base.interest-ext.interest))} en intereses</b></div>`:''}
      ${!ext.never&&base.never?`<div class="mu" style="margin-top:6px">Con ese extra sí logras terminar de pagar.</div>`:''}
      <div class="mu pt">Para liquidarla en 12 meses tendrías que pagar unos <b>${fm(p12)}</b> al mes.</div></div>`;
    });
    const co=ord.find(x=>x.coop&&x.coop.plan);
    if(co){const f=co.coop;h+=`<div class="card"><b>Préstamo de la cooperativa</b><div class="mu">Con tus descuentos actuales lo terminas el ${esc(dm(f.end.to))}, pagando unos ${fm(f.interest)} de intereses. Prueba pagos extra en el simulador de la pestaña Nómina.</div></div>`}
    if(!cardsD.length&&ord.some(x=>x.card))h+=`<div class="card"><div class="mu">Para simular tu tarjeta carga su estado de cuenta (tasa y pago mínimo) con “Leer PDF o foto” en Cuentas.</div></div>`;
  }

  /* ---- 4. Salud financiera ---- */
  h+='<h2>Salud financiera</h2>';
  if(!H.out.length)h+=empty('Registra al menos un mes de ingresos y gastos para calcular tus indicadores.');
  else h+=H.out.map(x=>`<div class="card"><div class="row"><b>${x.k}</b><span class="${SAL[x.s][1]}"><b>${x.v}</b> · ${SAL[x.s][0]}</span></div><div class="mu">${x.txt}</div><details><summary>¿Por qué importa?</summary><div class="mu">${x.why}</div></details></div>`).join('')+(H.fl?`<div class="mu">Calculado con el promedio de ${H.fl.n} ${H.fl.n===1?'mes':'meses'} de tus registros.</div>`:'');

  /* ---- 5. Patrimonio ---- */
  const hist=db.hist||{},ks=Object.keys(hist).sort();
  h+=`<h2>Tu patrimonio mes a mes</h2><div class="card"><div class="row"><span>Hoy (RD$)</span><b class="${d.net<0?'bad':'ok'}">${fm(d.net)}</b></div><div class="mu">Cuentas, certificados, fondos y ahorro en cooperativa, menos tarjetas y préstamos.</div></div>`;
  const pts=ks.map(k=>[dayIn(k,28),hist[k].dop]);
  h+=ks.length>=2?chartC('Patrimonio neto',pts,'DOP'):`<div class="card"><div class="mu">La app guarda una foto de tu patrimonio cada mes. Con dos meses verás aquí cómo crece o baja. Por ahora llevas ${ks.length} ${ks.length===1?'foto':'fotos'}.</div></div>`;
  if(ks.length>=2){const a=hist[ks[ks.length-2]].dop,b=hist[ks[ks.length-1]].dop;h+=`<div class="mu">${b>=a?'Subió':'Bajó'} ${fm(Math.abs(b-a))} frente al mes anterior.</div>`}
  return h;
};

/* Selector Gráficas / Plan dentro de la pestaña */
const statsBase=views.stats;
views.stats=function(){
  const seg=`<div class="acts" role="group" aria-label="Vista">${btn('Gráficas','statsMode','g',statsMode==='g'?'':'sec')}${btn('Plan financiero','statsMode','p',statsMode==='p'?'':'sec')}</div>`;
  return seg+(statsMode==='p'?PL.view():statsBase());
};
actions.statsMode=m=>{statsMode=m;render();scrollTo(0,0)};
document.addEventListener('change',e=>{
  if(e.target.id==='planExtra'){const v=Number(String(e.target.value).replace(/,/g,''));planExtra=Number.isFinite(v)&&v>=0&&v<=1e7?v:1000;render()}
});
/* La foto del patrimonio se toma también al abrir la app */
const renderP=render;
render=function(){renderP();try{PL.snapshot()}catch(e){}};
