/* ===== Tutorial de primer uso y lista de primeros pasos ===== */
const TOUR=[
  {t:'Bienvenido a Mis Finanzas',i:'👋',p:['Aquí llevas tus cuentas, tarjetas, préstamos, ahorros e inversiones en un solo lugar.','<b>Tus datos viven solo en este teléfono.</b> No hay cuenta, no hay servidor y no hace falta internet para usarla.','Este recorrido dura un minuto. Puedes repetirlo cuando quieras desde “Más”.']},
  {t:'Cómo moverte',i:'🧭',p:['Abajo tienes las secciones:','<b>Resumen</b>: tu patrimonio y lo que viene.<br><b>Cuentas</b>: cuentas, tarjetas, certificados, fondos y préstamos.<br><b>Movim.</b>: ingresos, gastos y transferencias.<br><b>Nómina</b>: tus volantes y la cooperativa.<br><b>Gráficas</b>: gastos, ingresos y deudas.<br><b>Metas</b>: ahorros, presupuestos y pagos fijos.<br><b>Más</b>: seguridad, respaldos y ayuda.']},
  {t:'Empieza por tus cuentas',i:'🏦',p:['Primero crea lo que tienes en <b>Cuentas</b>: tus cuentas bancarias, el efectivo, tus tarjetas y tus préstamos. Escribe el saldo de hoy como punto de partida.','Después registra tus movimientos en <b>Movim.</b>. Las transferencias y los pagos de tarjeta o préstamo <b>no cuentan como gasto</b>, para no contar dos veces.','Puedes usar pesos (RD$) y dólares (US$).']},
  {t:'Tarjetas y préstamos',i:'💳',p:['En cada tarjeta puedes cargar su <b>estado de cuenta</b>: la app te dice cuánto falta para no pagar intereses y compara lo que anotaste con lo que dice el banco.','En los préstamos ves cuánto de cada cuota va a capital y cuánto a interés, y un simulador te muestra qué pasa si pagas de más.']},
  {t:'Nómina y cooperativa',i:'🧾',p:['Añade tus <b>volantes de pago</b>: la app suma lo que ahorras en la cooperativa, sigue el préstamo y calcula cuándo lo terminas.','Si registras el neto en una cuenta, queda como ingreso una sola vez.']},
  {t:'Leer PDF o foto',i:'📄',p:['En <b>Cuentas</b> y <b>Nómina</b> está el botón <b>Leer PDF o foto</b>. Elige un volante, un estado de tarjeta o la ficha de tu fondo.','La app lo lee en tu teléfono y te muestra los datos para que los <b>revises antes de guardar</b>. Si una cifra salió mal, la corriges ahí mismo.','La primera vez necesita internet para preparar el lector.']},
  {t:'Gráficas',i:'📊',p:['En <b>Gráficas</b> ves tus gastos por categoría y por mes, tus ingresos contra tus gastos y cuánto te cuestan los intereses de tus deudas.','Puedes cambiar la moneda y el período.']},
  {t:'Protege tus datos',i:'🔒',p:['En <b>Más</b> activa el <b>PIN de 6 dígitos</b> (y la huella si tu teléfono lo permite). Tus datos quedan cifrados.','<b>No hay forma de recuperar un PIN olvidado.</b> Por eso haz un <b>respaldo</b> cada semana y guárdalo fuera del teléfono (por ejemplo en tu correo o en la nube).','El respaldo también te sirve para pasar tus datos a otro teléfono.']},
  {t:'¡Listo!',i:'✅',p:['En el Resumen verás una lista de <b>primeros pasos</b> para ir marcando.','Recuerda: la app te ayuda a organizarte, pero los datos son los que tú escribes. Si algo no cuadra con tu banco, gana el banco.']}
];
const TKEY='misFinanzas.tour';
const tourState=()=>{try{return JSON.parse(localStorage.getItem(TKEY))||{}}catch(e){return {}}};
const tourSet=o=>{try{localStorage.setItem(TKEY,JSON.stringify({...tourState(),...o}))}catch(e){}};
let tourN=0;
function tourShow(n){
  tourN=Math.max(0,Math.min(TOUR.length-1,n));const s=TOUR[tourN],last=tourN===TOUR.length-1,dlg=document.getElementById('dlg');
  dlg.innerHTML=`<form novalidate class="tour"><div class="tour-i" aria-hidden="true">${s.i}</div><h2>${s.t}</h2>${s.p.map(x=>`<p>${x}</p>`).join('')}
  <div class="dots" aria-label="Paso ${tourN+1} de ${TOUR.length}">${TOUR.map((_,k)=>`<i class="${k===tourN?'on':''}"></i>`).join('')}</div>
  <div class="acts">${tourN?btn('Atrás','tourPrev','','sec'):''}${btn(last?'Empezar':'Siguiente','tourNext','','')}${last?'':btn('Saltar','tourEnd','','sec')}</div></form>`;
  if(!dlg.open)dlg.showModal();
}
function tourEnd(){tourSet({seen:1});const d=document.getElementById('dlg');if(d.open)d.close();render()}
Object.assign(actions,{
  tour:()=>tourShow(0),
  tourNext:()=>tourN>=TOUR.length-1?tourEnd():tourShow(tourN+1),
  tourPrev:()=>tourShow(tourN-1),
  tourEnd:tourEnd,
  stepsHide:()=>{tourSet({hideList:1});render()},
  stepsShow:()=>{tourSet({hideList:0});tab='home';render()}
});
/* Lista de primeros pasos en el Resumen */
function tourSteps(){
  return [
    ['Crea tu primera cuenta o tu efectivo',db.accounts.length>0,'accounts'],
    ['Registra tu primer movimiento',db.moves.length>0,'moves'],
    ['Añade tu tarjeta de crédito (si tienes)',db.cards.length>0,'accounts'],
    ['Activa el PIN en “Más”',typeof secEnabled==='function'&&secEnabled(),'more'],
    ['Haz tu primer respaldo en “Más”',!!db.lastBackup,'more']
  ];
}
const homeBase=views.home;
views.home=()=>{
  const st=tourState(),s=tourSteps(),done=s.filter(x=>x[1]).length;
  if(st.hideList||done===s.length)return homeBase();
  return `<div class="card"><div class="row"><b>Primeros pasos</b><span class="mu">${done} de ${s.length}</span></div>
  <div class="bar"><i style="width:${done/s.length*100}%"></i></div>
  ${s.map(([t,ok,to])=>`<div class="row step ${ok?'ok':''}"><span>${ok?'✓':'○'} ${ok?`<s>${t}</s>`:t}</span>${ok?'':btn('Ir','tab',to)}</div>`).join('')}
  <div class="acts">${btn('Ver tutorial','tour')}${btn('Ocultar lista','stepsHide')}</div></div>`+homeBase();
};
const moreBase2=views.more;
views.more=()=>`<h2>Ayuda</h2><div class="card"><div class="mu">Un recorrido corto por la app y la lista de primeros pasos.</div><div class="acts">${btn('Ver tutorial','tour','','sm')}${btn('Mostrar primeros pasos','stepsShow')}</div></div>`+moreBase2();
/* Primera vez: abre el tutorial cuando la app ya está desbloqueada */
const renderBase=render;let tourAsked=false;
render=function(){
  renderBase();
  if(tourAsked||tourState().seen)return;
  if(typeof secLocked==='function'&&secLocked())return;
  tourAsked=true;setTimeout(()=>{if(!document.getElementById('dlg').open)tourShow(0)},300);
};
