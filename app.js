'use strict';
const KEY='misFinanzas.v1';
const LISTS=['accounts','cards','certs','loans','moves','goals','budgets','fixed','payslips','stmts','funds','fundSnaps'];
const blank=()=>({version:1,rate:0,lastBackup:'',coop:null,hist:{},...Object.fromEntries(LISTS.map(k=>[k,[]]))});
let db=blank(),loadError=false;
try{const s=localStorage.getItem(KEY);if(s)db={...blank(),...JSON.parse(s)}}catch(e){loadError=true}
let tab='home',month=today().slice(0,7);

function today(d=new Date()){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function save(){
  if(typeof secEnabled==='function'&&secEnabled())return secSave();
  if(loadError){alert('No se pudieron leer los datos guardados. No se sobrescribirán.');return false}
  try{localStorage.setItem(KEY,JSON.stringify(db));return true}catch(e){alert('No se pudo guardar. Revisa el espacio y los permisos del navegador.');return false}
}
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sym={DOP:'RD$',USD:'US$'};
const fmt=(n,c)=>`${n<-0.004?'-':''}${sym[c]} ${Math.abs(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
const sum=a=>a.reduce((x,y)=>x+y,0);
const find=(l,id)=>db[l].find(x=>x.id===id);

/* ---- cálculos ---- */
// Una "billetera" es a:<id> (cuenta), c:<id>:<moneda> (tarjeta) o l:<id> (préstamo)
function wallet(key){
  const [t,id,cur]=key.split(':');
  const o=t==='i'?(find('funds',id)||find('certs',id)):find(t==='a'?'accounts':t==='c'?'cards':'loans',id);
  if(!o)return {name:'(eliminado)',cur:'DOP'};
  return {o,t,cur:t==='c'?cur:o.cur,name:o.name+(t==='c'?` ${sym[cur]}`:'')};
}
function accBal(a){const k='a:'+a.id;return a.initial+sum(db.moves.map(m=>
  (m.type==='ingreso'||m.type==='rescateInv')&&m.to===k?m.amount:
  (m.from===k?-m.amount:0)+(m.type==='transfer'&&m.to===k?m.received:0)))}
function cardDebt(c,cur){const k=`c:${c.id}:${cur}`;return (cur==='DOP'?c.debtDOP:c.debtUSD)+sum(db.moves.map(m=>
  (m.type==='gasto'&&m.from===k?m.amount:0)-(m.type==='pagoTarjeta'&&m.to===k?m.received:0)))}
function loanBal(l){return l.initial-sum(db.moves.filter(m=>m.type==='pagoPrestamo'&&m.to==='l:'+l.id).map(m=>m.capital))}
function goalSaved(g){return sum(g.deposits.map(d=>d.amount))}
function totals(cur){
  const cash=sum(db.accounts.filter(a=>a.cur===cur).map(accBal));
  const certs=sum(db.certs.filter(a=>a.cur===cur).map(a=>a.amount));
  const funds=typeof fundValue==='function'?sum(db.funds.filter(a=>a.cur===cur).map(fundValue)):0;
  const cards=sum(db.cards.map(c=>cardDebt(c,cur)));
  const loans=sum(db.loans.filter(a=>a.cur===cur).map(loanBal));
  const goals=sum(db.goals.filter(a=>a.cur===cur).map(goalSaved));
  const k=cur==='DOP'?coopTotals():{cap:0,cur:0,loan:0};
  const coopSave=k.cap+k.cur,coopLoan=k.loan;
  return {cash,certs,funds,cards,loans,goals,coopSave,coopLoan,net:cash+certs+funds+coopSave-cards-loans-coopLoan};
}
const conv=(n,from,to)=>from===to?n:!db.rate?null:from==='USD'?n*db.rate:n/db.rate;
function certInterest(c){const gross=c.amount*c.rate/100/12;return gross*(1-(c.tax||0)/100)}
function dayIn(ym,day){const [y,m]=ym.split('-').map(Number);return `${ym}-${String(Math.min(day,new Date(y,m,0).getDate())).padStart(2,'0')}`}
function nextMonth(ym){const [y,m]=ym.split('-').map(Number);return today(new Date(y,m,1)).slice(0,7)}
const daysTo=d=>Math.round((new Date(d+'T12:00')-new Date(today()+'T12:00'))/864e5);
function monthsLeft(date){const a=today().split('-').map(Number),b=date.split('-').map(Number);return Math.max(1,(b[0]-a[0])*12+b[1]-a[1]+(b[2]>a[2]?1:0))}
function upcoming(){
  const now=today(),ym=now.slice(0,7),out=[];
  db.cards.forEach(c=>{
    const debts=['DOP','USD'].filter(k=>cardDebt(c,k)>0.004);
    if(!debts.length)return;
    let d=dayIn(ym,c.due);if(d<now)d=dayIn(nextMonth(ym),c.due);
    out.push({date:d,name:'Tarjeta '+c.name,detail:'Balance actual: '+debts.map(k=>fmt(cardDebt(c,k),k)).join(' + ')});
  });
  db.fixed.forEach(f=>{
    const m=f.paid===ym?nextMonth(ym):ym;
    out.push({date:dayIn(m,f.day),name:f.name,detail:fmt(f.amount,f.cur)});
  });
  db.loans.filter(l=>loanBal(l)>0.004).forEach(l=>{
    const paid=db.moves.some(m=>m.type==='pagoPrestamo'&&m.to==='l:'+l.id&&m.date.startsWith(ym));
    out.push({date:dayIn(paid?nextMonth(ym):ym,l.day),name:'Préstamo '+l.name,detail:'Cuota: '+fmt(l.payment,l.cur)});
  });
  db.certs.filter(c=>c.end).forEach(c=>out.push({date:c.end,name:'Vence certificado '+c.name,detail:fmt(c.amount,c.cur)}));
  return out.filter(x=>daysTo(x.date)<=30).sort((a,b)=>a.date.localeCompare(b.date));
}

/* ---- vistas ---- */
const btn=(label,act,arg='',cls='sm sec')=>`<button type="button" class="${cls}" data-act="${act}" data-arg="${esc(arg)}">${label}</button>`;
const empty=t=>`<div class="card mu">${t}</div>`;
const head=(t,list)=>`<h2>${t}${btn('+ Añadir','new',list,'sm')}</h2>`;
const editBtns=(l,id)=>btn('Editar','edit',l+'|'+id)+btn('Eliminar','del',l+'|'+id);
const bar=(v,max,warn)=>{const p=max>0?v/max*100:0;return `<div class="bar"><i class="${warn&&p>warn?'over':''}" style="width:${Math.max(0,Math.min(100,p))}%"></i></div>`};
const ICONS={'Cuenta de ahorro':'🏦','Cuenta corriente':'🏛️','Efectivo':'💵','Otra':'👛','Alimentación':'🍽️','Vivienda':'🏠','Servicios':'💡','Transporte':'🚌','Combustible':'⛽','Salud':'🩺','Educación':'🎓','Familia':'👨‍👩‍👧','Entretenimiento':'🎬','Compras':'🛍️','Intereses y cargos':'🧾','Otros':'🧩',ingreso:'💰',gasto:'🧾',transfer:'🔁',pagoTarjeta:'💳',pagoPrestamo:'🏦',aporteInv:'📈',rescateInv:'📉',fijo:'🗓️',meta:'🎯'};
const ic=k=>`<div class="ic" aria-hidden="true">${ICONS[k]||'💠'}</div>`;
const item=(title,sub,right,extra='',icon='')=>`<div class="card item"><div class="row">${icon}<div class="grow"><b>${esc(title)}</b><div class="mu">${esc(sub)}</div></div><div class="r">${right}</div></div>${extra}</div>`;

const views={
home(){
  const D=totals('DOP'),U=totals('USD');
  const rows=[['En cuentas y efectivo','cash'],['Certificados','certs'],['Fondos de inversión','funds'],['Deuda en tarjetas','cards'],['Préstamos','loans'],['Ahorros en cooperativa','coopSave'],['Préstamo cooperativa','coopLoan'],['Apartado para metas','goals']];
  let h='';
  if(db.payslips.length)h+='<div class="card mu">El patrimonio incluye ahorros y préstamo de la cooperativa según tus volantes. Esos ahorros no cuentan como dinero disponible.</div>';
  const stale=!db.lastBackup||daysTo(db.lastBackup)<-7;
  if(stale&&(db.accounts.length||db.moves.length||db.payslips.length))h+=`<div class="card"><b>Haz un respaldo</b><div class="mu">Si se borran los datos del navegador, pierdes tu información.</div><div class="acts">${btn('Respaldar ahora','backup','','sm')}</div></div>`;
  h+='<h2>Detalle</h2>'+rows.map(([n,k])=>`<div class="card row"><span>${n}</span><div class="r">${fmt(D[k],'DOP')}<br>${fmt(U[k],'USD')}</div></div>`).join('');
  h+='<h2>Disponible sin tocar metas</h2><div class="card">'+['DOP','USD'].map(c=>{const t=totals(c),v=t.cash-t.goals;return `<div class="${v<0?'bad':''}">${fmt(v,c)}</div>`}).join('')+'<div class="mu">Cuentas y efectivo menos lo apartado. No descuenta deudas ni pagos pendientes.</div></div>';
  const up=upcoming();
  h+='<h2>Próximos 30 días</h2>'+(up.length?up.map(u=>{const d=daysTo(u.date);return item(u.name,u.detail,`${u.date}<div class="${d<=3?'bad':'mu'}">${d<0?'Atrasado / vencido':d===0?'Hoy':'En '+d+' días'}</div>`)}).join(''):empty('No hay vencimientos registrados.'));
  return h;
},
accounts(){
  return head('Cuentas y efectivo','accounts')+(db.accounts.map(a=>item(a.name,[a.kind,a.bank,a.last4&&'•••• '+a.last4].filter(Boolean).join(' · '),`<b>${fmt(accBal(a),a.cur)}</b>`,`<div class="acts">${editBtns('accounts',a.id)}</div>`,ic(a.kind))).join('')||empty('Empieza añadiendo tus cuentas y tu efectivo.'))
  +head('Tarjetas de crédito','cards')+(db.cards.map(c=>{
    const parts=['DOP','USD'].map(k=>{const lim=k==='DOP'?c.limitDOP:c.limitUSD,d=cardDebt(c,k);if(!lim&&Math.abs(d)<.005)return '';
      return `<div style="margin-top:8px">Debes <b>${fmt(d,k)}</b>${lim?bar(d,lim,30)+`<div class="mu">Usado ${(Math.max(0,d)/lim*100).toFixed(0)}% de ${fmt(lim,k)} · Disponible ${fmt(lim-d,k)}</div>`:''}</div>`}).join('');
    return `<div class="card ccard"><div class="cc-top"><div><b>${esc(c.name)}</b><div class="cc-sub">${esc([c.bank,c.last4&&'•••• '+c.last4].filter(Boolean).join(' · '))}</div></div><div class="cc-chip" aria-hidden="true"></div></div><div class="cc-dates">Corte: día ${c.cut} · Pago: día ${c.due}</div></div><div class="card cc-body">${parts}${typeof cardExtra==='function'?cardExtra(c):''}<div class="acts">${editBtns('cards',c.id)}</div></div>`}).join('')||empty('Sin tarjetas.'))
  +head('Certificados financieros','certs')+(db.certs.map(c=>item(c.name,`${c.bank} · ${c.rate}% anual${c.end?' · vence '+c.end:''}`,`<b>${fmt(c.amount,c.cur)}</b>`,`<div class="mu">Interés mensual estimado${c.tax?' (neto)':''}: ${fmt(certInterest(c),c.cur)}. </div>${typeof certExtra==='function'?certExtra(c):''}<div class="acts">${editBtns('certs',c.id)}</div>`)).join('')||empty('Sin certificados.'))
  +(typeof fundsSection==='function'?fundsSection():'')+head('Préstamos','loans')+(db.loans.map(l=>item(l.name,`Cuota ${fmt(l.payment,l.cur)} · día ${l.day}`,`<div class="mu">Pendiente</div><b>${fmt(loanBal(l),l.cur)}</b>`,(typeof loanExtra==='function'?loanExtra(l):'')+`<div class="acts">${editBtns('loans',l.id)}</div>`)).join('')||empty('Sin préstamos.'));
},
moves(){
  const list=db.moves.filter(m=>m.date.startsWith(month)).sort((a,b)=>b.date.localeCompare(a.date));
  const names={ingreso:'Ingreso',gasto:'Gasto',transfer:'Transferencia',pagoTarjeta:'Pago de tarjeta',pagoPrestamo:'Pago de préstamo'};
  let h=`<div class="acts">${Object.entries(names).map(([k,v])=>btn('+ '+v,'move',k,'sm')).join('')}</div><label for="month">Mes</label><input type="month" id="month" value="${month}">`;
  h+='<h2>Resumen del mes</h2><div class="grid">'+['DOP','USD'].map(c=>{const s=t=>sum(list.filter(m=>m.type===t&&wallet(t==='ingreso'?m.to:m.from).cur===c).map(m=>m.amount));return `<div class="card"><div class="ok">Ingresos<br>${fmt(s('ingreso'),c)}</div><div class="bad">Gastos<br>${fmt(s('gasto'),c)}</div></div>`}).join('')+'</div><h2>Movimientos</h2>';
  return h+(list.map(m=>{const cur=wallet(m.type==='ingreso'?m.to:m.from).cur;
    const path=[m.from&&wallet(m.from).name,m.to&&wallet(m.to).name].filter(Boolean).join(' → ');
    return item(m.note||m.category||names[m.type],`${m.date} · ${names[m.type]} · ${path}`,`<b>${fmt(m.amount,cur)}</b>`,m.payslipId?'<div class="mu">Se edita o elimina desde Nómina.</div>':`<div class="acts">${btn('Eliminar','del','moves|'+m.id)}</div>`)}).join('')||empty('No hay movimientos este mes.'));
},
goals(){
  return head('Metas de ahorro','goals')+(db.goals.map(g=>{const s=goalSaved(g),left=Math.max(0,g.target-s);
    const plan=!left?'¡Meta cumplida!':g.date<today()?`Fecha vencida. Faltan ${fmt(left,g.cur)}`:`Faltan ${fmt(left,g.cur)}. Aparta ${fmt(left/monthsLeft(g.date),g.cur)} al mes.`;
    const pc=Math.max(0,Math.min(100,s/g.target*100));return item(g.name,'Fecha: '+g.date,`<b>${(s/g.target*100).toFixed(0)}%</b>`,bar(s,g.target)+`<div>${fmt(s,g.cur)} de ${fmt(g.target,g.cur)}</div><div class="mu">${plan}</div><div class="acts">${btn('Apartar / retirar','deposit',g.id,'sm')}${editBtns('goals',g.id)}</div>`,`<div class="ring" style="--p:${pc}"><span>${pc.toFixed(0)}%</span></div>`)}).join('')||empty('Crea tu primera meta, por ejemplo un fondo de emergencia.'))
  +'<p class="mu">Apartar no mueve dinero entre cuentas: solo reserva una parte de lo que ya tienes. Si lo transfieres a otra cuenta, registra además la transferencia.</p>';
},
more(){
  const ym=today().slice(0,7);
  return head('Presupuesto de este mes','budgets')+(db.budgets.map(b=>{
    let missing=false;
    const spent=sum(db.moves.filter(m=>m.type==='gasto'&&m.date.startsWith(ym)&&m.category===b.category).map(m=>{const v=conv(m.amount,wallet(m.from).cur,b.cur);if(v===null){missing=true;return 0}return v}));
    return item(b.category,`${fmt(spent,b.cur)} de ${fmt(b.amount,b.cur)}`,`<b class="${spent>b.amount?'bad':''}">${(spent/b.amount*100).toFixed(0)}%</b>`,bar(spent,b.amount,80)+(missing?'<div class="bad">Hay gastos en otra moneda sin contar: configura la tasa.</div>':'')+`<div class="acts">${editBtns('budgets',b.id)}</div>`,ic(b.category))}).join('')||empty('Sin presupuestos.'))
  +head('Pagos fijos','fixed')+(db.fixed.map(f=>item(f.name,`Día ${f.day} de cada mes`,fmt(f.amount,f.cur),`<div class="acts">${f.paid===ym?'<span class="ok">Pagado este mes</span>':btn('Pagar','payFixed',f.id,'sm')}${editBtns('fixed',f.id)}</div>`,ic('fijo'))).join('')||empty('Luz, internet, seguros, suscripciones...'))
  +'<p class="mu">No repitas aquí las cuotas de tus préstamos ni los pagos de tarjetas.</p>'
  +`<h2>Tasa del dólar</h2><div class="card">${db.rate?'RD$ '+db.rate+' por US$ 1':'Sin configurar'}<div class="mu">La escribes tú; se usa para totales y presupuestos estimados.</div><div class="acts">${btn('Cambiar','rate')}</div></div>`
  +`<h2>Respaldo</h2><div class="card"><div class="mu">Último: ${esc(db.lastBackup||'nunca')}. ${typeof secEnabled==='function'&&secEnabled()?'El archivo se cifra con tu PIN.':'El archivo no va cifrado: guárdalo en un lugar privado.'}</div><div class="acts">${btn('Exportar respaldo','backup','','sm')}${btn('Restaurar','restore')}</div><input type="file" id="file" accept=".json,application/json" hidden></div>`;
}};
const TABS={home:'Resumen',accounts:'Cuentas',moves:'Movim.',payroll:'Nómina',goals:'Metas',more:'Más'};
function render(){
  if(typeof secLocked==='function'&&secLocked())return secShowLock();
  document.getElementById('nav').innerHTML=Object.entries(TABS).map(([k,v])=>btn(v,'tab',k,k===tab?'on':'')).join('');
  document.getElementById('title').textContent=tab==='home'?'Mis Finanzas':tab==='moves'?'Movimientos':TABS[tab];
  document.getElementById('main').innerHTML=(loadError?'<div class="card bad">No se pudieron leer los datos guardados. Restaura un respaldo desde “Más”.</div>':'')+views[tab]();
}

/* ---- formularios ---- */
const F=(name,label,type='text',extra={})=>({name,label,type,...extra});
const CUR=F('cur','Moneda','select',{options:[['DOP','Pesos (RD$)'],['USD','Dólares (US$)']]});
const L4=F('last4','Últimos 4 dígitos (opcional)','last4',{optional:true});
const forms={
accounts:['Cuenta',[F('name','Nombre'),F('kind','Tipo','select',{options:['Cuenta de ahorro','Cuenta corriente','Efectivo','Otra'].map(x=>[x,x])}),F('bank','Banco','text',{optional:true}),CUR,F('initial','Saldo inicial (antes de tus registros)','signed'),L4]],
cards:['Tarjeta',[F('name','Nombre'),F('bank','Banco','text',{optional:true}),L4,F('limitDOP','Límite RD$ (0 si no aplica)','money'),F('debtDOP','Deuda inicial RD$','signed'),F('limitUSD','Límite US$ (0 si no aplica)','money'),F('debtUSD','Deuda inicial US$','signed'),F('cut','Día de corte','day'),F('due','Día límite de pago','day')]],
certs:['Certificado',[F('name','Nombre'),F('bank','Institución'),CUR,F('amount','Monto invertido','positive'),F('rate','Tasa anual %','money'),F('tax','Retención sobre intereses % (0 si no aplica)','money'),F('end','Fecha de vencimiento','date',{optional:true})]],
loans:['Préstamo',[F('name','Nombre'),CUR,F('initial','Capital pendiente al registrarlo','positive'),F('payment','Cuota mensual','positive'),F('day','Día de pago','day')]],
goals:['Meta',[F('name','Nombre'),CUR,F('target','Monto objetivo','positive'),F('date','Fecha objetivo','date')]],
budgets:['Presupuesto',[F('category','Categoría','select',{options:[]}),CUR,F('amount','Límite mensual','positive')]],
fixed:['Pago fijo',[F('name','Nombre'),CUR,F('amount','Monto','positive'),F('day','Día de pago','day')]]
};
const CATS=['Alimentación','Vivienda','Servicios','Transporte','Combustible','Salud','Educación','Familia','Entretenimiento','Compras','Intereses y cargos','Otros'];
forms.budgets[1][0].options=CATS.map(x=>[x,x]);
const dlg=document.getElementById('dlg');
function ask(title,fields,values,onSave){
  dlg.innerHTML=`<form novalidate><h2>${esc(title)}</h2>`+fields.map(f=>{
    if(f.type==='note')return `<p class="mu">${f.label}</p>`;
    const v=values[f.name]??(f.type==='date'&&!f.optional?today():['money','signed'].includes(f.type)&&!f.optional&&!f.blank?0:'');
    const opts=f.type==='select'&&v!==''&&!f.options.some(([k])=>k===v)?f.options.concat([[v,'(actual) '+(String(v).includes(':')?wallet(v).name:v)]]):f.options;
    const input=f.type==='select'?`<select id="f_${f.name}" name="${f.name}">${opts.map(([k,t])=>`<option value="${esc(k)}" ${k===v?'selected':''}>${esc(t)}</option>`).join('')}</select>`
    :`<input id="f_${f.name}" name="${f.name}" type="${f.type==='date'?'date':f.type==='pin'?'password':'text'}" value="${esc(v)}" ${['money','positive','signed'].includes(f.type)?'inputmode="decimal"':['day','last4','pin'].includes(f.type)?'inputmode="numeric"':''} ${f.type==='last4'?'maxlength="4"':f.type==='pin'?'maxlength="6" autocomplete="off"':''}>`;
    return `<div><label for="f_${f.name}">${f.label}</label>${input}</div>`}).join('')+`<p class="bad" id="err"></p><div class="acts"><button>Guardar</button>${btn('Cancelar','close','','sec')}</div></form>`;
  dlg.querySelector('form').onsubmit=async e=>{
    e.preventDefault();if(dlg.dataset.busy)return;dlg.dataset.busy='1';const out={};
    try{
      for(const f of fields){
        if(f.type==='note')continue;
        let v=dlg.querySelector(`[name="${f.name}"]`).value.trim();
        const bad=m=>{throw new Error(f.label+': '+m)};
        if(!v&&!f.optional)bad('es obligatorio');
        if(!v&&f.optional){out[f.name]='';continue}
        if(['money','positive','signed'].includes(f.type)){
          const t=v.replace(/,/g,'');if(!/^-?\d+(\.\d{1,6})?$/.test(t))bad('escribe un número, por ejemplo 1500.50');
          v=Number(t);if(f.type!=='signed'&&v<0)bad('no puede ser negativo');if(f.type==='positive'&&v<=0)bad('debe ser mayor que 0');
        }
        if(f.type==='day'){v=Number(v);if(!Number.isInteger(v)||v<1||v>31)bad('usa un día entre 1 y 31')}
        if(f.type==='last4'&&v&&!/^\d{4}$/.test(v))bad('escribe solo 4 dígitos');
        if(f.type==='pin'&&!/^\d{6}$/.test(v))bad('escribe exactamente 6 dígitos');
        out[f.name]=v;
      }
      const msg=await onSave(out);if(msg)throw new Error(msg);
      if(save()){dlg.close();render()}
    }catch(x){dlg.querySelector('#err').textContent=x.message}finally{delete dlg.dataset.busy}
  };
  dlg.showModal();
}
function editForm(list,id){
  const cur=id?find(list,id):null,[title,fields]=forms[list];
  const locked=cur&&used(list,id);
  ask((cur?'Editar ':'Añadir ')+title.toLowerCase(),fields.filter(f=>!(locked&&f.name==='cur')),cur||{},v=>{
    if(list==='budgets'&&db.budgets.some(b=>b.id!==id&&b.category===v.category))return 'Ya existe un presupuesto para esa categoría.';
    if(cur)Object.assign(cur,v);else db[list].push({id:uid(),...v,...(list==='goals'?{deposits:[]}:{})});
  });
}
function used(list,id){
  if(list==='goals')return find(list,id).deposits.length>0;
  if(list==='cards'&&db.stmts.some(s=>s.cardId===id))return true;
  if(list==='funds'&&db.fundSnaps.some(s=>s.fundId===id))return true;
  const p={accounts:'a:',cards:'c:',loans:'l:',certs:'i:',funds:'i:'}[list];
  return !!p&&db.moves.some(m=>[m.from,m.to].some(k=>k&&(k===p+id||k.startsWith(p+id+':'))));
}
function moveForm(type,preset={},after,edit){
  const accs=db.accounts.map(a=>['a:'+a.id,`${a.name} (${sym[a.cur]})`]);
  const cards=db.cards.flatMap(c=>['DOP','USD'].filter(k=>(k==='DOP'?c.limitDOP||c.debtDOP:c.limitUSD||c.debtUSD)).map(k=>[`c:${c.id}:${k}`,`${c.name} (${sym[k]})`]));
  const loans=db.loans.map(l=>['l:'+l.id,`${l.name} (${sym[l.cur]})`]);
  if(!accs.length&&!(type==='gasto'&&cards.length))return alert('Primero añade una cuenta o efectivo.');
  const dest={transfer:accs,pagoTarjeta:cards,pagoPrestamo:loans}[type];
  if(dest&&!dest.length)return alert('Primero añade el destino de este movimiento en Cuentas.');
  const sel=(n,l,o)=>F(n,l,'select',{options:o});
  const fields=[F('date','Fecha','date'),F('amount',type==='pagoTarjeta'||type==='transfer'?'Monto que sale':'Monto','positive')];
  if(type==='ingreso')fields.push(sel('to','Entra en',accs));
  else fields.push(sel('from',type==='gasto'?'Pagado con':'Sale de',type==='gasto'?accs.concat(cards):accs));
  if(dest)fields.push(sel('to',type==='transfer'?'Cuenta destino':'Se paga a',dest));
  if(type==='transfer'||type==='pagoTarjeta')fields.push(F('received','Monto recibido (solo si cambia la moneda)','text',{optional:true}));
  if(type==='pagoPrestamo')fields.push(F('capital','Parte que abona a capital (según tu banco)','money'),F('insurance','Seguro incluido en el pago (opcional)','money',{optional:true}),F('late','Mora o recargo incluido (opcional)','money',{optional:true}));
  if(type==='gasto')fields.push(sel('category','Categoría',CATS.map(x=>[x,x])));
  fields.push(F('note','Descripción (opcional)','text',{optional:true}));
  ask(edit?'Editar '+{ingreso:'ingreso',gasto:'gasto',transfer:'transferencia',pagoTarjeta:'pago de tarjeta',pagoPrestamo:'pago de préstamo'}[type]:{ingreso:'Nuevo ingreso',gasto:'Nuevo gasto',transfer:'Transferencia',pagoTarjeta:'Pagar tarjeta',pagoPrestamo:'Pagar préstamo'}[type],fields,{date:today(),...preset},v=>{
    if(v.date>today())return 'La fecha no puede ser futura.';
    if(type==='transfer'&&v.from===v.to)return 'Elige dos cuentas distintas.';
    if(type==='transfer'||type==='pagoTarjeta'){
      if(wallet(v.from).cur===wallet(v.to).cur)v.received=v.amount;
      else{const n=Number(String(v.received).replace(/,/g,''));if(!(n>0))return 'Las monedas son distintas: escribe el monto recibido.';v.received=n}
    }
    if(type==='pagoPrestamo'){
      const l=wallet(v.to);if(wallet(v.from).cur!==l.cur)return 'Paga desde una cuenta en la misma moneda del préstamo.';
      if(v.capital>v.amount)return 'El capital no puede superar el pago.';
      v.insurance=Number(v.insurance)||0;v.late=Number(v.late)||0;
      if(v.capital+v.insurance+v.late>v.amount+.004)return 'Capital, seguro y mora no pueden superar el pago.';
      if(v.capital>loanBal(l.o)+(edit&&edit.type==='pagoPrestamo'&&edit.to===v.to?edit.capital:0)+.004)return 'El capital supera lo pendiente.';
    }
    const rec={id:edit?edit.id:uid(),type,...v,...(after?{fixedId:after.id,fixedPrev:after.paid||''}:{}),...(edit&&edit.fixedId?{fixedId:edit.fixedId,fixedPrev:edit.fixedPrev}:{})};
    if(edit)db.moves[db.moves.indexOf(edit)]=rec;else db.moves.push(rec);
    if(after)after.paid=today().slice(0,7);
  });
}

/* ---- respaldo ---- */
function validBackup(d){return d&&d.version===1&&LISTS.every(k=>Array.isArray(d[k])&&d[k].every(x=>x&&typeof x.id==='string'))&&d.moves.every(m=>typeof m.date==='string'&&Number.isFinite(m.amount))&&d.goals.every(g=>Array.isArray(g.deposits))}
async function backup(){
  if(typeof secEnabled==='function'&&secEnabled())return secBackup();
  const prev=db.lastBackup;db.lastBackup=today();
  const ok=await shareOrDownload(`respaldo-finanzas-${today()}.json`,JSON.stringify(db,null,2));
  if(!ok||!save())db.lastBackup=prev;render();
}
async function restore(file){
  try{
    let raw=JSON.parse(await file.text());
    if(raw&&raw.kind==='respaldo-cifrado')raw=await secDecryptBackup(raw);
    if(!raw||!Array.isArray(raw.accounts)||!Array.isArray(raw.moves))throw 0;
    const d={...blank(),...raw};if(!validBackup(d)||!d.payslips.every(validSlip))throw 0;
    if(!confirm('Esto reemplazará TODOS los datos actuales. ¿Continuar?'))return;
    const prev=db,prevErr=loadError;db={...blank(),...d};loadError=false;
    if(!save()){db=prev;loadError=prevErr}render();
  }catch(e){if(e&&e.message==='cancel')return;alert('El archivo no es un respaldo válido.')}
}

/* ---- acciones ---- */
const actions={
  tab:k=>{tab=k;render();scrollTo(0,0)},
  close:()=>dlg.close(),
  new:l=>editForm(l),
  edit:a=>editForm(...a.split('|')),
  del:a=>{const [l,id]=a.split('|');
    if(l!=='moves'&&used(l,id)&&l!=='goals')return alert('Tiene movimientos o estados registrados. Elimínalos primero para no descuadrar tus saldos.');
    if(!confirm('¿Eliminar este registro?'))return;
    const x=find(l,id);
    if(l==='moves'&&x.fixedId){const f=find('fixed',x.fixedId);if(f)f.paid=x.fixedPrev}
    db[l]=db[l].filter(y=>y.id!==id);save();render()},
  move:t=>moveForm(t),
  deposit:id=>{const g=find('goals',id);ask('Apartar para '+g.name,[F('amount','Monto (usa signo - para retirar)','signed')],{amount:''},v=>{
    if(!v.amount)return 'El monto no puede ser 0.';
    if(goalSaved(g)+v.amount<-.004)return 'No puedes retirar más de lo apartado.';
    g.deposits.push({date:today(),amount:v.amount})})},
  payFixed:id=>{const f=find('fixed',id);
    const ok=db.accounts.some(a=>a.cur===f.cur)||db.cards.some(c=>f.cur==='DOP'?c.limitDOP:c.limitUSD);
    if(!ok)return alert('Añade una cuenta o tarjeta en la moneda de este pago.');
    moveForm('gasto',{amount:f.amount,note:f.name,category:'Servicios'},f);
    const s=dlg.querySelector('[name="from"]');[...s.options].forEach(o=>{if(wallet(o.value).cur!==f.cur)o.remove()})},
  rate:()=>ask('Tasa del dólar',[F('rate','RD$ por US$ 1 (0 para quitarla)','money')],{rate:db.rate},v=>{db.rate=v.rate}),
  backup,
  restore:()=>document.getElementById('file').click()
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b)actions[b.dataset.act](b.dataset.arg)});
document.addEventListener('change',e=>{
  if(e.target.id==='month'&&e.target.value){month=e.target.value;render()}
  if(e.target.id==='file'&&e.target.files[0]){restore(e.target.files[0]);e.target.value=''}
});
if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});
