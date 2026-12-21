/* ===== Interfaz: héroe del resumen, íconos de navegación, botón flotante y animaciones ===== */
const NAVI={
  home:'<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  accounts:'<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20"/>',
  moves:'<path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  payroll:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  stats:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  goals:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  more:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>'
};
const UI={last:null};
/* Héroe del Resumen: patrimonio, lo disponible, deudas, cambio del mes y accesos rápidos */
UI.hero=()=>{
  const D=totals('DOP'),U=totals('USD');
  const hasData=db.accounts.length||db.cards.length||db.certs.length||db.loans.length||db.funds.length||db.payslips.length;
  const quick=`<div class="chips">${btn('＋ Gasto','move','gasto','chip')}${btn('＋ Ingreso','move','ingreso','chip')}${btn('⇄ Transferir','move','transfer','chip')}</div>`;
  if(!hasData)return `<div class="hero"><div class="hero-lab">Bienvenido</div><div class="hero-big">Empecemos</div><div class="hero-sub">Crea tu primera cuenta o tu efectivo en la pestaña Cuentas. Después podrás anotar gastos e ingresos desde aquí.</div><div class="chips">${btn('Ir a Cuentas','tab','accounts','chip')}${btn('Ver tutorial','tour','','chip')}</div></div>`;
  const debts=D.cards+D.loans+D.coopLoan,hist=db.hist||{},ym=today().slice(0,7),prev=Object.keys(hist).filter(k=>k<ym).sort().pop();
  const delta=prev?D.net-hist[prev].dop:null;
  return `<div class="hero"><div class="hero-lab">Patrimonio neto</div><div class="hero-big">${fmt(D.net,'DOP')}</div>
  <div class="hero-sub">Disponible ${fmt(D.cash-D.goals,'DOP')} · Deudas ${fmt(debts,'DOP')}${Math.abs(U.net)>.004||U.cash?`<br>En dólares ${fmt(U.net,'USD')}`:''}${db.rate&&Math.abs(U.net)>.004?` · Total estimado ${fmt(D.net+U.net*db.rate,'DOP')}`:''}</div>
  ${delta!==null&&Math.abs(delta)>=.005?`<span class="hero-up">${delta>=0?'▲':'▼'} ${fmt(Math.abs(delta),'DOP')} frente al mes pasado</span>`:''}${quick}</div>`;
};
const homeBase5=views.home;
views.home=()=>UI.hero()+homeBase5();
/* Botón flotante: hoja con los tipos de movimiento */
actions.fab=()=>{
  const items=[['gasto','🧾','Gasto'],['ingreso','💰','Ingreso'],['transfer','🔁','Transferencia'],['pagoTarjeta','💳','Pago de tarjeta'],['pagoPrestamo','🏦','Pago de préstamo']];
  dlg.innerHTML=`<form novalidate><h2>¿Qué quieres anotar?</h2><div class="sheet">${items.map(([k,i,t])=>`<button type="button" data-act="move" data-arg="${k}"><span>${i}</span>${t}</button>`).join('')}</div><div class="acts" style="justify-content:center">${btn('Cancelar','close','','sec')}</div></form>`;
  if(!dlg.open)dlg.showModal();
};
{const f=document.createElement('button');f.id='fab';f.type='button';f.dataset.act='fab';f.setAttribute('aria-label','Anotar un movimiento');f.textContent='+';document.body.appendChild(f)}
/* Íconos en la navegación, animación al cambiar de pestaña y botón flotante visible solo desbloqueado */
const renderU=render;
render=function(){
  renderU();
  const locked=typeof secLocked==='function'&&secLocked();
  document.querySelectorAll('#nav button').forEach(b=>{
    if(b.querySelector('.ni'))return;const k=b.dataset.arg,l=b.textContent;
    b.innerHTML=`<span class="ni"><svg viewBox="0 0 24 24" aria-hidden="true">${NAVI[k]||''}</svg></span><span class="nl">${l}</span>`;
    b.setAttribute('aria-label',l);if(b.classList.contains('on'))b.setAttribute('aria-current','page');
  });
  const fab=document.getElementById('fab');if(fab)fab.hidden=locked||!(db.accounts.length||db.cards.length);
  if(UI.last!==null&&UI.last!==tab){const m=document.getElementById('main');m.classList.remove('enter');void m.offsetWidth;m.classList.add('enter');setTimeout(()=>m.classList.remove('enter'),900);scrollTo({top:0,behavior:'smooth'})}
  UI.last=tab;
};
