'use strict';
/* ---- Etapa 3: gráficas y análisis ---- */
let aN=6,aCur='DOP',aMonth=today().slice(0,7),aCat='',aMissing=false;
const addM=(ym,k)=>{const [y,m]=ym.split('-').map(Number);const d=new Date(y,m-1+k,1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`};
const monthsBack=n=>{const now=today().slice(0,7),o=[];for(let i=n-1;i>=0;i--)o.push(addM(now,-i));return o};
const monthName=ym=>`${MONTHS[Number(ym.slice(5,7))-1]} ${ym.slice(0,4)}`;
const aShow=n=>fmt(n,aCur==='ALL'?'DOP':aCur);
function aVal(a,cur){
  if(aCur==='ALL'){const v=conv(a,cur,'DOP');if(v===null){aMissing=true;return null}return v}
  return cur===aCur?a:null;
}
function aData(){
  const inc=[],exp=[];
  db.moves.forEach(m=>{
    if(m.type==='ingreso'){const v=aVal(m.amount,movCur(m));if(v!==null)inc.push({ym:m.date.slice(0,7),v})}
    else if(m.type==='gasto'){const v=aVal(m.amount,movCur(m));if(v!==null)exp.push({ym:m.date.slice(0,7),cat:m.category||'Sin categoría',v})}
  });
  db.payslips.filter(p=>!db.moves.some(m=>m.payslipId===p.id)).forEach(p=>{const v=aVal(netPay(p),'DOP');if(v!==null)inc.push({ym:p.date.slice(0,7),v})});
  return {inc,exp};
}
const byMonth=(list,ym)=>cents(sum(list.filter(x=>x.ym===ym).map(x=>x.v)));
function catsFor(exp,ym){const o={};exp.filter(e=>e.ym===ym).forEach(e=>{o[e.cat]=cents((o[e.cat]||0)+e.v)});return o}
function debtCost(){
  const out=[];
  db.stmts.forEach(s=>{const v=aVal(cents(s.interest+s.fees),s.cur);if(v!==null)out.push({ym:s.to.slice(0,7),v})});
  db.moves.filter(m=>m.type==='pagoPrestamo').forEach(m=>{const v=aVal(cents(m.amount-(m.capital||0)),wallet(m.from).cur);if(v!==null)out.push({ym:m.date.slice(0,7),v})});
  loanRows().filter(r=>r.other!==null&&r.type).forEach(r=>{const v=aVal(r.other,'DOP');if(v!==null)out.push({ym:r.p.to.slice(0,7),v})});
  return out;
}
function debtPoints(months){
  const pts={coop:[],cards:[],loans:[]},end=ym=>dayIn(ym,31);
  months.forEach(ym=>{
    const lastSlip=slips().filter(p=>p.to.slice(0,7)===ym&&has(p.loanBal)).pop();
    if(lastSlip){const v=aVal(lastSlip.loanBal,'DOP');if(v!==null)pts.coop.push([end(ym),v])}
    const st=db.stmts.filter(s=>s.to.slice(0,7)===ym);
    if(st.length){const vs=st.map(s=>aVal(s.balance,s.cur));if(vs.every(v=>v!==null))pts.cards.push([end(ym),cents(sum(vs))])}
    const ls=db.loans.filter(l=>db.moves.some(m=>m.type==='pagoPrestamo'&&m.to==='l:'+l.id));
    if(ls.length){
      const vs=ls.map(l=>aVal(cents(loanBal(l)+sum(db.moves.filter(m=>m.type==='pagoPrestamo'&&m.to==='l:'+l.id&&m.date>end(ym)).map(m=>m.capital||0))),l.cur));
      if(vs.every(v=>v!==null))pts.loans.push([end(ym),cents(sum(vs))]);
    }
  });
  return pts;
}
function stmtCheck(){
  const rows=[];
  db.cards.forEach(c=>stmtsOf(c.id).slice(-3).forEach(st=>{
    const reg=cents(sum(db.moves.filter(m=>m.type==='gasto'&&m.from===`c:${c.id}:${st.cur}`&&m.date>=st.from&&m.date<=st.to).map(m=>m.amount)));
    rows.push({c,st,reg,diff:cents(st.purchases-reg)});
  }));
  return rows;
}

/* ---- dibujo ---- */
const niceMax=v=>{if(v<=0)return 1;const e=Math.pow(10,Math.floor(Math.log10(v))),f=v/e;return (f<=1?1:f<=2?2:f<=5?5:10)*e};
const short=n=>n>=1e6?(n/1e6).toFixed(1).replace(/\.0$/,'')+'M':n>=1e3?(n/1e3).toFixed(n>=1e4?0:1).replace(/\.0$/,'')+'k':String(Math.round(n));
function svgBars(labels,series,desc){
  const W=340,H=190,L=38,R=6,T=10,B=22,iw=W-L-R,ih=H-T-B;
  const maxV=niceMax(Math.max(0,...series.flatMap(s=>s.values)));
  const gw=iw/labels.length,bw=Math.min(18,gw*.8/series.length);
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(desc)}" style="width:100%;height:auto;display:block">`;
  for(let i=0;i<=4;i++){const y=T+ih-ih*i/4;s+=`<line x1="${L}" x2="${W-R}" y1="${y}" y2="${y}" style="stroke:var(--bd)" stroke-width="1"/><text x="${L-4}" y="${y+3}" text-anchor="end" font-size="9" style="fill:var(--mu)">${short(maxV*i/4)}</text>`}
  labels.forEach((lb,i)=>{
    const x0=L+i*gw+(gw-bw*series.length)/2;
    series.forEach((se,j)=>{const v=Math.max(0,se.values[i]||0),h=ih*v/maxV;s+=`<rect x="${(x0+j*bw).toFixed(1)}" y="${(T+ih-h).toFixed(1)}" width="${(bw-1).toFixed(1)}" height="${h.toFixed(1)}" rx="1" style="fill:${se.color}"><title>${monthName(lb)} · ${esc(se.name)}: ${aShow(v)}</title></rect>`});
    s+=`<text x="${(L+i*gw+gw/2).toFixed(1)}" y="${H-7}" text-anchor="middle" font-size="9" style="fill:var(--mu)">${MONTHS[Number(lb.slice(5,7))-1]}</text>`;
  });
  return s+'</svg>';
}
const legend=series=>`<div class="mu" style="display:flex;gap:14px;flex-wrap:wrap;margin:4px 0">${series.map(s=>`<span><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${s.color};margin-right:5px"></i>${esc(s.name)}</span>`).join('')}</div>`;
const figures=(months,series)=>`<details><summary>Ver cifras</summary>${months.map((m,i)=>`<div class="row pt"><span>${monthName(m)}</span><span class="r">${series.map(s=>`${esc(s.name)} ${aShow(s.values[i]||0)}`).join('<br>')}</span></div>`).join('')}</details>`;
const delta=(now,prev)=>prev>0?`${now>=prev?'+':'−'}${Math.abs((now-prev)/prev*100).toFixed(0)}% vs mes anterior`:'';

views.stats=function(){
  aMissing=false;
  const months=monthsBack(aN),{inc,exp}=aData(),cost=debtCost();
  const allCats=[...new Set(exp.filter(e=>months.includes(e.ym)).map(e=>e.cat))].sort();
  const curCats=catsFor(exp,aMonth);
  if(!allCats.includes(aCat))aCat=Object.entries(curCats).sort((a,b)=>b[1]-a[1])[0]?.[0]||allCats[0]||'';
  const mi=byMonth(inc,aMonth),me=byMonth(exp,aMonth),pi=byMonth(inc,addM(aMonth,-1)),pe=byMonth(exp,addM(aMonth,-1)),save=cents(mi-me);
  let h=`<label for="aCur">Moneda</label><select id="aCur"><option value="DOP" ${aCur==='DOP'?'selected':''}>Pesos (RD$)</option><option value="USD" ${aCur==='USD'?'selected':''}>Dólares (US$)</option>${db.rate?`<option value="ALL" ${aCur==='ALL'?'selected':''}>Todo en RD$ (con tu tasa)</option>`:''}</select>
<div class="grid"><div><label for="aMonth">Mes</label><input type="month" id="aMonth" value="${aMonth}"></div><div><label for="aN">Comparar</label><select id="aN"><option value="6" ${aN===6?'selected':''}>6 meses</option><option value="12" ${aN===12?'selected':''}>12 meses</option></select></div></div>`;
  if(!db.moves.length&&!db.payslips.length)return h+empty('Registra ingresos y gastos para ver tus gráficas.');
  h+=`<h2>${monthName(aMonth)}</h2><div class="grid"><div class="card"><div class="mu">Ingresos</div><b class="ok">${aShow(mi)}</b><div class="mu">${delta(mi,pi)}</div></div><div class="card"><div class="mu">Gastos</div><b class="bad">${aShow(me)}</b><div class="mu">${delta(me,pe)}</div></div></div>
<div class="card" style="margin-top:8px"><div class="row"><span>Queda del mes (ingresos − gastos)</span><b class="${save<0?'bad':'ok'}">${aShow(save)}</b></div>${mi>0?`<div class="mu">${(save/mi*100).toFixed(0)}% de tus ingresos</div>`:''}<div class="mu">Los gastos son los que registraste. No incluyen pagos de tarjeta ni de préstamos, para no contar dos veces.</div></div>`;
  const series=[{name:'Ingresos',color:'var(--ok)',values:months.map(m=>byMonth(inc,m)),fmt:aShow},{name:'Gastos',color:'var(--bad)',values:months.map(m=>byMonth(exp,m)),fmt:aShow}].map(s=>({...s,fmt:aShow}));
  h+=`<h2>Ingresos y gastos por mes</h2><div class="card">${legend(series)}${svgBars(months,series,'Ingresos y gastos por mes')}${figures(months,series)}<div class="mu">Los ingresos incluyen los netos de volantes que no sumaste a una cuenta. Si ya anotaste ese sueldo a mano, bórralo o suma el volante a la cuenta para no duplicarlo.</div></div>`;
  const rows=Object.entries(curCats).sort((a,b)=>b[1]-a[1]),prevCats=catsFor(exp,addM(aMonth,-1));
  h+=`<h2>Gastos por categoría · ${monthName(aMonth)}</h2>`+(rows.length?`<div class="card">`+rows.map(([c,v])=>{const pc=me>0?v/me*100:0;return `<div class="pt"><div class="row"><span>${esc(c)}</span><span class="r">${aShow(v)} · ${pc.toFixed(0)}%</span></div><div class="bar"><i style="width:${pc}%"></i></div>${prevCats[c]?`<div class="mu">${delta(v,prevCats[c])}</div>`:''}</div>`}).join('')+'</div>':empty('No hay gastos en este mes.'));
  const ups=rows.map(([c,v])=>[c,cents(v-(prevCats[c]||0))]).filter(x=>x[1]>0&&prevCats[x[0]]).sort((a,b)=>b[1]-a[1]).slice(0,3);
  if(ups.length)h+=`<div class="card"><b>Subieron más que el mes anterior</b>${ups.map(([c,d])=>`<div class="row pt"><span>${esc(c)}</span><span class="bad">+${aShow(d)}</span></div>`).join('')}</div>`;
  if(allCats.length){
    const cs=[{name:aCat,color:'var(--ac)',values:months.map(m=>catsFor(exp,m)[aCat]||0),fmt:aShow}];
    h+=`<h2>Tendencia de una categoría</h2><div class="card"><label for="aCat">Categoría</label><select id="aCat">${allCats.map(c=>`<option ${c===aCat?'selected':''}>${esc(c)}</option>`).join('')}</select>${svgBars(months,cs,'Tendencia de '+aCat)}${figures(months,cs)}</div>`;
  }
  const cs2=[{name:'Intereses y cargos',color:'var(--bad)',values:months.map(m=>byMonth(cost,m)),fmt:aShow}];
  h+=`<h2>Costo de tus deudas</h2><div class="card">${svgBars(months,cs2,'Intereses y cargos pagados por mes')}${figures(months,cs2)}<div class="mu">Suma intereses y cargos de tus estados de tarjeta, de pagos de préstamo (pago menos capital) y los intereses estimados o confirmados de tu préstamo de la cooperativa.</div></div>`;
  const pts=debtPoints(months),cur=aCur==='ALL'?'DOP':aCur,dd=chartC('Préstamo de la cooperativa',pts.coop,cur)+chartC('Tarjetas: balance al corte',pts.cards,cur)+chartC('Otros préstamos: capital pendiente',pts.loans,cur);
  h+='<h2>Evolución de deudas</h2>'+(dd||empty('Se necesitan al menos dos meses con volantes, estados de tarjeta o pagos de préstamo.'));
  const chk=stmtCheck();
  if(chk.length)h+='<h2>Registro contra estados de tarjeta</h2>'+chk.map(({c,st,reg,diff})=>{const bad=Math.abs(diff)>1;return `<div class="card"><div class="row"><div><b>${esc(c.name)} · corte ${dm(st.to)}</b><div class="mu">El banco informa compras por ${fmt(st.purchases,st.cur)}. Tú registraste ${fmt(reg,st.cur)}.</div></div><b class="${bad?'bad':'ok'}" style="flex:none;min-width:max-content;text-align:right">${bad?'Dif.<br>'+fmt(diff,st.cur).replace(' ','&nbsp;'):'Cuadra'}</b></div>${bad?`<div class="mu">${diff>0?'Faltan gastos por registrar con esta tarjeta en ese período':'Registraste más de lo que informa el banco'}. También puede deberse a fechas de posteo o a retiros.</div>`:''}</div>`}).join('');
  if(aMissing)h=`<div class="card bad">Hay montos en dólares sin convertir: configura la tasa en Más.</div>`+h;
  return h;
};
(()=>{const c={...TABS,stats:'Gráficas'};Object.keys(TABS).forEach(k=>delete TABS[k]);['home','accounts','moves','payroll','stats','goals','more'].forEach(k=>TABS[k]=c[k])})();
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='aCur'){aCur=t.value;render()}
  else if(t.id==='aMonth'&&t.value){aMonth=t.value;render()}
  else if(t.id==='aN'){aN=Number(t.value);render()}
  else if(t.id==='aCat'){aCat=t.value;render()}
});
