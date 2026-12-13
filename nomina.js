'use strict';
/* ---- Nómina y cooperativa ----
   Los descuentos del volante NUNCA crean movimientos: ya vienen restados del neto. */
const PAY_IN=[['salary','Salario'],['overtime','Pago por horas extras'],['otherIncome','Otros ingresos']];
const PAY_DED=[['dLoan','Cuota préstamo cooperativa'],['dCap','Cooperativa: ahorro capital'],['dCur','Cooperativa: ahorro corriente'],['ars','ARS'],['afp','AFP'],['isr','Impuesto sobre la renta'],['otherDed','Otros descuentos']];
const PAY_BAL=[['loanBal','Balance del préstamo'],['capBal','Balance ahorro capital'],['curBal','Balance ahorro corriente']];
const cents=n=>Math.round(n*100)/100;
const has=v=>typeof v==='number';
const rd=n=>has(n)?fmt(n,'DOP'):'Sin dato';
const gross=p=>cents(sum(PAY_IN.map(([k])=>p[k]||0)));
const deds=p=>cents(sum(PAY_DED.map(([k])=>p[k]||0)));
const netPay=p=>cents(gross(p)-deds(p));
const slips=()=>[...db.payslips].sort((a,b)=>a.to.localeCompare(b.to));
const lastWith=k=>[...slips()].reverse().find(p=>has(p[k]));
const addDays=(d,n)=>{const x=new Date(d+'T12:00');x.setDate(x.getDate()+n);return today(x)};
function nextPeriod(to){
  const from=addDays(to,1),ym=from.slice(0,7);
  return {from,to:Number(from.slice(8))<=15?ym+'-15':dayIn(ym,31)};
}
function loanRows(){
  const s=slips();
  return s.map((p,i)=>{
    const prev=s[i-1],row={p,type:'',capital:null,other:null,rate:null};
    const follows=prev&&addDays(prev.to,1)===p.from&&has(prev.loanBal)&&has(p.loanBal);
    let cap=null;
    if(has(p.capitalConfirmed)){cap=p.capitalConfirmed;row.type='Confirmado'}
    else if(follows){const d=cents(prev.loanBal-p.loanBal);if(d>0&&d<=p.dLoan+.004){cap=d;row.type='Estimado'}}
    if(cap!==null){row.capital=cap;row.other=cents(p.dLoan-cap);if(follows&&prev.loanBal>0)row.rate=row.other/prev.loanBal}
    return row;
  });
}
function forecast(){
  const s=slips(),last=s[s.length-1];
  if(!last||!has(last.loanBal))return {why:'Registra el balance del préstamo en tu volante más reciente.'};
  if(last.loanBal<=.004)return {done:true,last};
  const rows=loanRows(),r=rows[rows.length-1],prev=s[s.length-2];
  if(r.rate===null)return {why:'Se necesitan dos quincenas seguidas con balance y un desglose válido en la más reciente.'};
  if(!(last.dLoan>0))return {why:'El último volante no tiene cuota del préstamo.'};
  let delta=cents(last.dLoan-prev.dLoan);
  if(Math.abs(delta)>last.dLoan*.01)delta=0;
  let bal=last.loanBal,q=last.dLoan,period={to:last.to},n=0,interest=0;const plan=[];
  while(bal>.004&&n<600){
    q=cents(q+delta);const i=cents(bal*r.rate),cap=Math.min(cents(q-i),bal);
    if(cap<=0)return {why:'Con estos datos la cuota no reduce la deuda. Verifica con la cooperativa.'};
    bal=cents(bal-cap);interest=cents(interest+i);period=nextPeriod(period.to);n++;
    plan.push({...period,pay:cents(cap+i),bal});
  }
  if(bal>.004)return {why:'El plazo calculado es demasiado largo. Verifica los datos.'};
  return {last,plan,n,interest,rate:r.rate,delta,end:plan[n-1]};
}
function coopTotals(){
  const c=lastWith('capBal'),k=lastWith('curBal'),l=lastWith('loanBal');
  return {cap:c?c.capBal:0,cur:k?k.curBal:0,loan:l?l.loanBal:0,capDate:c&&c.to,curDate:k&&k.to,loanDate:l&&l.to};
}
const MONTHS=['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'];
const dm=d=>`${Number(d.slice(8))} ${MONTHS[Number(d.slice(5,7))-1]} ${d.slice(0,4)}`;
function chart(title,points){
  const list=points.filter(x=>has(x[1])).slice(-12);
  if(!list.length)return '';
  const max=Math.max(...list.map(x=>Math.abs(x[1])),1);
  return `<div class="card"><b>${title}</b>`+list.map(([d,v])=>`<div class="pt"><div class="row mu"><span>${dm(d)}</span><span>${rd(v)}</span></div><div class="bar"><i style="width:${Math.abs(v)/max*100}%"></i></div></div>`).join('')+'</div>';
}
function alerts(){
  const s=slips();if(s.length<2)return [];
  const a=s[s.length-2],b=s[s.length-1],out=[];
  PAY_DED.forEach(([k,n])=>{if(Math.abs((b[k]||0)-(a[k]||0))>1)out.push(`${n}: de ${rd(a[k]||0)} a ${rd(b[k]||0)}`)});
  if(addDays(a.to,1)!==b.from)out.push('Los dos últimos volantes no son quincenas seguidas.');
  if(has(a.loanBal)&&has(b.loanBal)&&b.loanBal>a.loanBal+.004)out.push('El balance del préstamo subió.');
  [['capBal','dCap','ahorro capital'],['curBal','dCur','ahorro corriente']].forEach(([bk,dk,n])=>{
    if(addDays(a.to,1)===b.from&&has(a[bk])&&has(b[bk])&&Math.abs(cents(b[bk]-a[bk]-b[dk]))>1)out.push(`El balance de ${n} no cambió igual que el aporte (puede haber retiros, intereses o ajustes).`);
  });
  return out;
}
views.payroll=function(){
  const s=slips(),desc=[...s].reverse();
  let h=`<div class="acts">${btn('+ Volante','payslip','','sm')}${btn('Importar volantes','importSlips')}</div><input type="file" id="slipFile" accept=".json,application/json" hidden>`;
  if(!s.length)return h+empty('Registra tu primer volante. Verás neto, descuentos, cooperativa y préstamo. Con dos quincenas seguidas se calcula la previsión.');
  const al=alerts();
  if(al.length)h+=`<h2>Alertas del último volante</h2><div class="card">${al.map(x=>`<div class="pt">${esc(x)}</div>`).join('')}</div>`;
  const t=coopTotals(),c=db.coop||{};
  h+='<h2>Cooperativa</h2><div class="grid">'+[['Ahorro capital',t.cap,t.capDate],['Ahorro corriente',t.cur,t.curDate]].map(([n,v,d])=>`<div class="card"><div class="mu">${n}</div><b>${d?rd(v):'Sin dato'}</b><div class="mu">${d?'Al '+dm(d):''}</div></div>`).join('')+'</div>';
  h+=`<div class="card" style="margin-top:8px"><div class="mu">Disponible confirmado por la cooperativa</div><div class="big">${has(c.available)?rd(c.available):'Sin confirmar'}</div><div class="mu">${has(c.available)?'Confirmado el '+dm(c.date)+'. Actualízalo si hay retiros o cambios.':'Los volantes no indican cuánto puedes retirar.'}</div><div class="acts">${btn('Actualizar','coop')}${has(c.available)?btn('Quitar','coopClear'):''}</div></div>`;
  const f=forecast();
  h+='<h2>Préstamo de la cooperativa</h2><div class="card">';
  if(f.done)h+='<b class="ok">Saldado según el último volante.</b>';
  else{
    h+=`<div class="mu">Pendiente</div><div class="big">${t.loanDate?rd(t.loan):'Sin dato'}</div>`;
    const first=s.find(p=>has(p.loanBal));
    if(first&&first.loanBal>0&&first.loanBal>=t.loan)h+=bar(first.loanBal-t.loan,first.loanBal)+`<div class="mu">Reducido desde el primer volante registrado: ${rd(first.loanBal-t.loan)}</div>`;
    if(f.why)h+=`<p class="mu">${f.why}</p>`;
    else{
      const end=f.end;
      h+=`<p><b>Saldo previsto (estimado): quincena del ${dm(end.from)} al ${dm(end.to)}</b></p><div class="mu">${f.n} pagos restantes · último de ${rd(end.pay)} · interés u otros cargos: ${rd(f.interest)}<br>Supone ${(f.rate*100).toFixed(3)}% por quincena y cambio de cuota de ${f.delta.toFixed(2)} por pago. Confirma el balance de saldo con la cooperativa.</div>`;
      h+=`<details><summary>Ver calendario estimado</summary>${f.plan.map(x=>`<div class="row pt"><span class="mu">${dm(x.to)}</span><span class="r">${rd(x.pay)}<div class="mu">queda ${rd(x.bal)}</div></span></div>`).join('')}</details>`;
      if(t.capDate===f.last.to&&t.curDate===f.last.to){
        const cap=cents(t.cap+f.n*f.last.dCap),cur=cents(t.cur+f.n*f.last.dCur);
        h+=`<p>Ahorro proyectado al saldar: <b>${rd(cap+cur)}</b></p><div class="mu">Capital ${rd(cap)} · Corriente ${rd(cur)}. Supone aportes iguales, sin retiros ni intereses. No significa que esté disponible.</div>`;
      }
    }
  }
  h+='</div>';
  if(db.loans.length)h+='<p class="mu">No registres este mismo préstamo en Cuentas → Préstamos, porque se contaría dos veces.</p>';
  const rows=loanRows().filter(r=>r.p.dLoan>0).reverse();
  const group=type=>{const g=rows.filter(r=>r.type===type);return g.length?`<div class="card"><b>${type} (${g.length} pagos)</b><div class="mu">A capital ${rd(sum(g.map(r=>r.capital)))} · Interés u otros cargos ${rd(sum(g.map(r=>r.other)))}</div></div>`:''};
  if(rows.length){
    h+=`<h2>Pagos del préstamo</h2><div class="card">Descontado en volantes registrados: <b>${rd(sum(rows.map(r=>r.p.dLoan)))}</b></div>`+group('Confirmado')+group('Estimado');
    h+=rows.map(r=>item('Cuota '+rd(r.p.dLoan),`${dm(r.p.from)} al ${dm(r.p.to)}`,`<span class="mu">${r.type||'Sin desglose'}</span>`,r.capital===null?'':`<div class="mu">Capital ${rd(r.capital)} · Interés u otros ${rd(r.other)}</div>`)).join('');
  }
  h+='<h2>Gráficas por quincena</h2>'+chart('Neto cobrado',s.map(p=>[p.to,netPay(p)]))+chart('Ingresos brutos',s.map(p=>[p.to,gross(p)]))
    +chart('Ahorro total en cooperativa',s.map(p=>[p.to,has(p.capBal)&&has(p.curBal)?cents(p.capBal+p.curBal):null]))+chart('Deuda del préstamo',s.map(p=>[p.to,has(p.loanBal)?p.loanBal:null]));
  h+='<h2>Volantes</h2>'+desc.map(p=>item(`${dm(p.from)} al ${dm(p.to)}`,`Pagado el ${dm(p.date)}${p.otHours?' · '+p.otHours+' horas extras':''}`,`<span class="mu">Neto</span><br><b>${rd(netPay(p))}</b>`,
    `<details><summary>Ver detalle</summary>${PAY_IN.concat(PAY_DED).filter(([k])=>p[k]).map(([k,n])=>`<div class="row pt"><span>${n}</span><span class="r">${PAY_DED.some(d=>d[0]===k)?'−':''}${rd(p[k])}</span></div>`).join('')}</details><div class="acts">${btn('Editar','payslip',p.id)}${btn('Eliminar','delSlip',p.id)}</div>`)).join('');
  return h;
};
function slipError(p,id){
  if(!(p.from<=p.to))return 'La fecha final del período debe ser posterior a la inicial.';
  if(db.payslips.some(x=>x.id!==id&&x.from<=p.to&&p.from<=x.to))return 'Ya hay un volante que cubre ese período.';
  if(netPay(p)<0)return 'Los descuentos superan los ingresos.';
  if(Math.abs(netPay(p)-p.netStated)>.011)return `No cuadra: ingresos menos descuentos da ${rd(netPay(p))}. Revisa los montos.`;
  if(has(p.capitalConfirmed)&&p.capitalConfirmed>p.dLoan+.004)return 'El capital confirmado no puede superar la cuota.';
  return '';
}
function slipForm(id){
  const cur=id?find('payslips',id):null,prev=slips().pop();
  let values=cur?{...cur}:{date:today(),otHours:0,overtime:0,otherIncome:0,otherDed:0};
  if(!cur&&prev){Object.assign(values,nextPeriod(prev.to));['salary','dCap','dCur','ars','afp'].forEach(k=>values[k]=prev[k])}
  const linked=cur&&db.moves.find(m=>m.payslipId===cur.id);
  values.account=linked?linked.to:'';
  const opt=(k,l)=>F(k,l+' (según volante)','money',{optional:true});
  ask(cur?'Editar volante':'Nuevo volante (RD$)',[
    F('from','Período desde','date'),F('to','Período hasta','date'),F('date','Fecha de pago','date'),
    F('salary','Salario de la quincena','money'),F('otHours','Cantidad de horas extras','money'),F('overtime','Pago por horas extras','money'),F('otherIncome','Otros ingresos','money'),
    ...PAY_DED.map(([k,n])=>F(k,n,'money')),
    F('netStated','Neto a cobrar según volante','money'),
    ...PAY_BAL.map(([k,n])=>opt(k,n+', opcional')),
    F('capitalConfirmed','A capital, solo si la cooperativa lo confirmó (opcional)','money',{optional:true}),
    F('account','¿Sumar el neto a una cuenta?','select',{optional:true,options:[['','No: ya está en mi saldo o lo registré'],...db.accounts.filter(a=>a.cur==='DOP').map(a=>['a:'+a.id,'Sí, a '+a.name])]})
  ],values,v=>{
    const {account,...p}=v;
    [...PAY_BAL.map(x=>x[0]),'capitalConfirmed'].forEach(k=>{if(p[k]==='')delete p[k]});
    const err=slipError(p,id);if(err)return err;
    if(account){
      if(p.date>today())return 'No puedes sumar a una cuenta un pago con fecha futura.';
      if(db.moves.some(m=>m.type==='ingreso'&&m.to===account&&m.payslipId!==id&&m.date===p.date&&Math.abs(m.amount-netPay(p))<.011))return 'Ya hay un ingreso igual ese día en esa cuenta. Elige "No" para no duplicarlo.';
    }
    const rec={id:cur?cur.id:uid(),...p};
    db.payslips=db.payslips.filter(x=>x.id!==rec.id).concat(rec);
    db.moves=db.moves.filter(m=>m.payslipId!==rec.id);
    if(account)db.moves.push({id:uid(),type:'ingreso',date:rec.date,amount:netPay(rec),to:account,note:'Nómina (neto)',payslipId:rec.id});
  });
}
const isDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!isNaN(new Date(d+'T12:00'));
function validSlip(p){
  const money=v=>Number.isFinite(v)&&v>=0;
  return !!p&&[p.from,p.to,p.date].every(isDate)&&PAY_IN.concat(PAY_DED).every(([k])=>money(p[k]))&&money(p.netStated)&&money(p.otHours)
    &&PAY_BAL.map(x=>x[0]).concat('capitalConfirmed').every(k=>p[k]===undefined||money(p[k]));
}
async function importSlips(file){
  try{
    const d=JSON.parse(await file.text());
    if(!d||d.kind!=='volantes'||!Array.isArray(d.payslips)||!d.payslips.every(validSlip))throw 0;
    const before=db.payslips;let skipped=0,added=0;
    const keys=['from','to','date','netStated','otHours',...PAY_IN.concat(PAY_DED,PAY_BAL).map(x=>x[0]),'capitalConfirmed'];
    for(const raw of d.payslips){
      const p=Object.fromEntries(keys.filter(k=>raw[k]!==undefined).map(k=>[k,raw[k]]));
      if(slipError(p,null)){skipped++;continue}
      db.payslips=db.payslips.concat({id:uid(),...p});added++;
    }
    if(!save())db.payslips=before;
    else alert(`Volantes añadidos: ${added}. Omitidos por repetidos o porque no cuadran: ${skipped}. No se modificó ningún saldo de tus cuentas.`);
    render();
  }catch(e){alert('El archivo no es una importación de volantes válida.')}
}
Object.assign(actions,{
  payslip:id=>slipForm(id),
  delSlip:id=>{if(!confirm('¿Eliminar este volante? Si sumó su neto a una cuenta, ese ingreso también se eliminará.'))return;
    db.payslips=db.payslips.filter(p=>p.id!==id);db.moves=db.moves.filter(m=>m.payslipId!==id);save();render()},
  coop:()=>ask('Disponible confirmado',[F('available','Monto que la cooperativa confirmó (RD$)','money'),F('date','Fecha de la confirmación','date')],db.coop||{available:''},v=>{
    if(v.date>today())return 'La fecha no puede ser futura.';db.coop={...v}}),
  coopClear:()=>{db.coop=null;save();render()},
  importSlips:()=>document.getElementById('slipFile').click()
});
document.addEventListener('change',e=>{if(e.target.id==='slipFile'&&e.target.files[0])importSlips(e.target.files[0])});

