/* ===== Consejos y recordatorios (aparecen de vez en cuando, nunca todo el tiempo) ===== */
const TIPS=[
  ['Págate primero','Cuando cobres, aparta tu ahorro antes de gastar. Lo que sobra se gasta; lo que apartas se queda.','Si ahorras “lo que sobre”, casi siempre sobra poco, porque el gasto tiende a crecer hasta ocupar todo el dinero disponible. Apartarlo primero convierte el ahorro en una decisión y no en un resto.'],
  ['Regla 50/30/20','Una guía sencilla: 50% para necesidades, 30% para gustos y 20% para ahorro o deudas. Ajústala a tu realidad, pero ten un número.','Tener un porcentaje de referencia te permite saber si estás gastando de más en algo. Sin una meta, es difícil notar el exceso. No es una ley: es un punto de partida que puedes cambiar.'],
  ['Fondo de emergencia','Procura juntar entre 3 y 6 meses de tus gastos básicos en un lugar donde puedas sacarlos rápido.','Los imprevistos (una reparación, una enfermedad, quedarte sin ingreso) llegan sin avisar. Sin un colchón terminas usando la tarjeta o un préstamo, y los intereses convierten un problema pequeño en uno grande.'],
  ['Paga antes del corte','Si puedes pagar tu tarjeta completa antes de la fecha límite, no pagas intereses.','Mientras pagues el total a tiempo, la tarjeta funciona como un préstamo gratis por unas semanas. Si dejas saldo, el banco cobra interés sobre ese saldo y sobre las compras nuevas, y ese interés suele ser muy alto.'],
  ['No pagues solo el mínimo','Cada peso por encima del mínimo va directo a reducir lo que debes.','El mínimo está pensado para que sigas debiendo. Si la tasa es, por ejemplo, 5% mensual y el interés del mes es mayor que el mínimo, tu deuda crece aunque estés pagando. Lo que pagas de más es lo que de verdad baja el capital.'],
  ['Anota el mismo día','Registrar un gasto toma 10 segundos si lo haces al momento, y una hora si lo dejas para fin de mes.','La memoria falla: a los pocos días olvidas gastos pequeños y en efectivo, y tus números dejan de cuadrar. Un registro incompleto te da una idea falsa de cuánto gastas.'],
  ['Regla de las 24 horas','Para compras que no planeaste, espera un día antes de comprar.','Muchas compras impulsivas nacen de una emoción del momento. Con un día de espera, el impulso baja y decides con la cabeza fría: si la compra sigue valiendo la pena, la haces sin culpa.'],
  ['Revisa tus suscripciones','Mira tus pagos fijos: ¿hay algo que ya no usas?','Los cobros automáticos pasan desapercibidos porque no los “sientes”. Cancelar lo que no usas es la forma más fácil de ahorrar: no pide ningún sacrificio.'],
  ['Una meta con nombre','Ponle nombre y fecha a tus metas: “viaje en julio” en vez de “algo”.','Una meta concreta te dice cuánto necesitas ahorrar por mes y te da una razón para no gastarlo. Una meta vaga es fácil de abandonar.'],
  ['Primero las deudas caras','Si tienes varias deudas, adelanta primero la de mayor tasa de interés.','Cada deuda cuesta distinto. Quitar primero la que tiene la tasa más alta reduce el total de intereses que pagarás, así que te sale más barato terminar de pagar todo.'],
  ['Ahorro automático','Programa tu ahorro el mismo día que cobras.','Depender de la fuerza de voluntad cada mes es cansado. Si el ahorro sale solo, no tienes que decidir cada vez, y lo que no ves en tu cuenta no lo gastas.'],
  ['Gastos hormiga','Los gastos pequeños y diarios suman. Mira en Gráficas cuánto se va en cada categoría.','Un gasto de RD$ 150 al día son unos RD$ 4,500 al mes. Cada uno parece insignificante, pero juntos pesan como un gasto grande.'],
  ['Compara antes de invertir','Antes de poner dinero en un certificado o fondo, compara tasa, plazo y si puedes sacarlo antes.','Dos productos con tasas parecidas pueden ser muy distintos: uno te bloquea el dinero meses y otro no. Comparar te evita inmovilizar dinero que quizá necesites.'],
  ['Cuenta lo que no ves','Anota también los pagos pequeños y el efectivo.','Lo que no se anota no se puede mejorar. Si te faltan datos, las gráficas y los totales te mostrarán una imagen incompleta de tu situación.'],
  ['Revisa tu mes','Una vez al mes mira tus Gráficas y compara con el mes anterior.','Revisar con calma te muestra patrones que no ves día a día (por ejemplo, una categoría que crece cada mes). Así corriges a tiempo, no cuando el dinero ya se fue.'],
  ['Presupuesto realista','Mejor un presupuesto que puedas cumplir y ajustar cada mes que uno perfecto que abandonas.','Un presupuesto demasiado estricto genera frustración y se deja a las pocas semanas. Uno realista, que revisas y ajustas, es el que se mantiene en el tiempo.'],
  ['Los ingresos extra','Cuando recibas un bono o ingreso extra, decide antes de gastarlo: una parte a ahorro, una parte a deudas, una parte para ti.','Si no tiene un destino, el dinero extra se diluye en el gasto diario y no deja nada permanente. Repartirlo con anticipación te permite disfrutarlo y a la vez avanzar.']
];
const KEY2='misFinanzas.tips';
const tipSt=()=>{try{return JSON.parse(localStorage.getItem(KEY2))||{}}catch(e){return {}}};
const tipSet=o=>{try{localStorage.setItem(KEY2,JSON.stringify({...tipSt(),...o}))}catch(e){}};
const FREQ=[['3','Cada 3 días'],['1','Cada día'],['7','Cada semana'],['0','No mostrar']];
const daysAgo=d=>-daysTo(d);
function tipContext(){
  const out=[],last=db.moves.map(m=>m.date).sort().pop();
  if(!db.moves.length)out.push(['Empieza a registrar','Aún no has anotado ningún movimiento. Empieza con el de hoy: así la app puede mostrarte en qué se va tu dinero.','Sin movimientos registrados, las gráficas y los totales no tienen con qué trabajar. Cuantos más datos reales tengas, más útil se vuelve la app.']);
  else if(daysAgo(last)>=3)out.push(['Hace '+daysAgo(last)+' días que no registras','Tu último movimiento es del '+last+'. ¿Tienes gastos o ingresos pendientes de anotar? Mientras más reciente, más fácil de recordar.','Los gastos se olvidan rápido, sobre todo los pequeños y en efectivo. Si pasan muchos días, tus saldos dejan de coincidir con la realidad.']);
  if(db.lastBackup&&daysAgo(db.lastBackup)>=14)out.push(['Haz un respaldo','Tu último respaldo fue hace '+daysAgo(db.lastBackup)+' días. Si pierdes o cambias el teléfono, solo podrás recuperar hasta esa fecha.','Tus datos están solo en este teléfono. Si se daña, se pierde o lo cambias, el respaldo es lo único que los puede recuperar.']);
  else if(!db.lastBackup&&db.moves.length>5)out.push(['Haz tu primer respaldo','Ya tienes datos guardados. Ve a “Más” y exporta un respaldo: es tu única copia fuera del teléfono.','Tus datos solo existen en este teléfono. Un respaldo a tiempo evita perder meses de registros.']);
  if(!db.goals.length&&db.accounts.length)out.push(['Crea una meta de ahorro','Aún no tienes metas. Una meta con nombre y fecha te ayuda a ahorrar con propósito.','Ahorrar con un objetivo concreto es mucho más fácil que ahorrar “por si acaso”: sabes cuánto, para qué y para cuándo.']);
  return out;
}
/* Elige a lo más una vez por periodo; el mismo consejo se queda visible ese día hasta que lo cierres. */
function tipToday(){
  const st=tipSt(),f=st.freq===undefined?3:Number(st.freq);
  if(f===0)return null;
  const hoy=today();
  if(st.curDate===hoy)return st.closed?null:st.cur;
  if(st.last&&daysAgo(st.last)<f)return null;
  const ctx=tipContext(),n=st.n||0,cur=ctx.length?ctx[0]:TIPS[n%TIPS.length];
  tipSet({cur,curDate:hoy,last:hoy,closed:false,n:ctx.length?n:n+1});
  return cur;
}
Object.assign(actions,{
  tipClose:()=>{tipSet({closed:true});render()},
  tipMore:()=>{const n=tipSt().n||0;tipSet({cur:TIPS[n%TIPS.length],n:n+1,closed:false});render()}
});
const homeBase3=views.home;
views.home=()=>{
  let c=null;try{c=tipToday()}catch(e){}
  const card=c?`<div class="card tip"><div class="row"><b>💡 ${esc(c[0])}</b></div><p>${esc(c[1])}</p>${c[2]?`<p class="why"><b>¿Por qué?</b> ${esc(c[2])}</p>`:''}<div class="acts">${btn('Entendido','tipClose','','sm')}${btn('Otro consejo','tipMore','','sec sm')}</div></div>`:'';
  return card+homeBase3();
};
const moreBase3=views.more;
views.more=()=>{
  const f=String(tipSt().freq===undefined?3:tipSt().freq);
  return `<h2>Consejos y recordatorios</h2><div class="card"><div class="mu">De vez en cuando verás un consejo de ahorro o un recordatorio para registrar tus finanzas en el Resumen. Solo aparecen al abrir la app.</div><label for="tipFreq">Frecuencia</label><select id="tipFreq">${FREQ.map(([v,t])=>`<option value="${v}"${v===f?' selected':''}>${t}</option>`).join('')}</select></div>`+moreBase3();
};
document.addEventListener('change',e=>{if(e.target.id==='tipFreq'){tipSet({freq:Number(e.target.value),curDate:'',last:''});render()}});
