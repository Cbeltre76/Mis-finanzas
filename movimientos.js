'use strict';
/* ---- Movimientos: búsqueda, filtros y edición ---- */
let mq='',mtype='',mcat='',mall=false;
const MNAMES={ingreso:'Ingreso',gasto:'Gasto',transfer:'Transferencia',pagoTarjeta:'Pago de tarjeta',pagoPrestamo:'Pago de préstamo'};
const ALLN={...MNAMES,aporteInv:'Aporte a inversión',rescateInv:'Rescate de inversión'};
const norm=s=>String(s??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
function movCur(m){return wallet(m.type==='ingreso'||m.type==='rescateInv'?m.to:m.from).cur}
function movFiltered(){
  const toks=norm(mq).split(/\s+/).filter(Boolean);
  return db.moves.filter(m=>(mall||m.date.startsWith(month))&&(!mtype||m.type===mtype)&&(!mcat||m.category===mcat)
    &&toks.every(t=>norm([m.note,m.category,ALLN[m.type],m.from&&wallet(m.from).name,m.to&&wallet(m.to).name,m.date,m.amount,Number(m.amount).toFixed(2)].join(' ')).includes(t)))
    .sort((a,b)=>b.date.localeCompare(a.date));
}
function movList(){
  const list=movFiltered(),shown=list.slice(0,200);
  const sums=['DOP','USD'].map(c=>{const s=t=>sum(list.filter(m=>m.type===t&&movCur(m)===c).map(m=>m.amount));
    return `<div class="card"><div class="ok">Ingresos<br>${fmt(s('ingreso'),c)}</div><div class="bad">Gastos<br>${fmt(s('gasto'),c)}</div></div>`}).join('');
  const rows=shown.map(m=>{
    const path=[m.from&&wallet(m.from).name,m.to&&wallet(m.to).name].filter(Boolean).join(' → ');
    const acts=m.payslipId?'<div class="mu">Se edita o elimina desde Nómina.</div>':!MNAMES[m.type]?`<div class="acts">${btn('Eliminar','del','moves|'+m.id)}</div>`:`<div class="acts">${btn('Editar','editMove',m.id)}${btn('Eliminar','del','moves|'+m.id)}</div>`;
    const sg=m.type==='ingreso'||m.type==='rescateInv'?['ok','+']:m.type==='transfer'?['','']:['bad','−'];return item(m.note||m.category||ALLN[m.type],`${m.date} · ${ALLN[m.type]} · ${path}`,`<b class="${sg[0]}">${sg[1]}${fmt(m.amount,movCur(m))}</b>`,acts,ic(m.category&&ICONS[m.category]?m.category:m.type))}).join('');
  return `<h2>Resumen${mall?'':' del mes'}</h2><div class="grid">${sums}</div><h2>${list.length} movimiento${list.length===1?'':'s'}</h2>`
    +(rows||empty('No hay movimientos con estos filtros.'))+(list.length>shown.length?'<p class="mu">Se muestran los primeros 200. Usa la búsqueda para acotar.</p>':'');
}
views.moves=function(){
  const cats=[...new Set(db.moves.map(m=>m.category).filter(Boolean).concat(CATS))].sort();
  return `<div class="acts">${Object.entries(MNAMES).map(([k,v])=>btn('+ '+v,'move',k,'sm')).join('')}</div>
<label for="mq">Buscar</label><input type="search" id="mq" value="${esc(mq)}" placeholder="Descripción, categoría, cuenta o monto" autocomplete="off">
<div class="grid"><div><label for="mtype">Tipo</label><select id="mtype"><option value="">Todos</option>${Object.entries(ALLN).map(([k,v])=>`<option value="${k}" ${k===mtype?'selected':''}>${v}</option>`).join('')}</select></div>
<div><label for="mcat">Categoría</label><select id="mcat"><option value="">Todas</option>${cats.map(c=>`<option ${c===mcat?'selected':''}>${esc(c)}</option>`).join('')}</select></div></div>
<label for="month">Mes</label><input type="month" id="month" value="${month}" ${mall?'disabled':''}>
<label><input type="checkbox" id="mall" ${mall?'checked':''} style="width:auto"> Todos los meses</label>
<div id="movlist">${movList()}</div>`;
};
document.addEventListener('input',e=>{if(e.target.id==='mq'){mq=e.target.value;const l=document.getElementById('movlist');if(l)l.innerHTML=movList()}});
document.addEventListener('change',e=>{
  if(e.target.id==='mtype'){mtype=e.target.value;render()}
  if(e.target.id==='mcat'){mcat=e.target.value;render()}
  if(e.target.id==='mall'){mall=e.target.checked;render()}
});
Object.assign(actions,{editMove:id=>{const m=find('moves',id);if(m&&!m.payslipId)moveForm(m.type,{...m},null,m)}});
