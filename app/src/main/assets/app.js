'use strict';
/* Égida — base. UI en WebView, datos cifrados por el puente nativo (FinanceNative). Sin internet. */
var NB = window.FinanceNative || {};
/* Callbacks que llama la cáscara nativa: definidos para que nunca falle. */
window.financeResume = function(){ render(); };
window.financeLock = function(){};
window.financeImg = function(){}; window.financeOcr = function(){}; window.financeFile = function(){};
window.financeBackup = function(k,ok){ if(window._bkcb) window._bkcb(k,ok); };
window.financeBt = function(){}; window.financeCode = function(){};
window.financeBack = function(){ return goBack(); };
window.egidaEv = function(ok){ if(!ok) alert('No se pudo guardar la foto.'); render(); };
window.egidaPdf = function(ok){ if(!ok) alert('No se encontró un lector de PDF. Instala uno (por ejemplo, el visor de Google) e inténtalo de nuevo.'); };

/* ---------- Estado ---------- */
var DEF = { tema:'noche', contenido:{}, reuniones:[], proyectos:[], onboarded:false, horario:[], planeadores:[], acudientes:[], comunicaciones:[], plantillas:null, calendario:[], grupos:[], notas:{}, asist:{}, clientes:[], pendientes:[], observador:[], perfilNombre:'', colegio:'', perfilTipo:'', pres:{on:false,nivel:'',grados:[],materias:[]}, fondo:'', vista:'cuadricula' };
var PLANTILLAS_DEF = [
 {t:'Citación', m:'Buen día, {acudiente}. Le escribe el/la docente de {estudiante}. Necesito citarlo(a) el {fecha} a las {hora} en el colegio para hablar sobre {estudiante}. Muchas gracias.'},
 {t:'Informe', m:'Buen día, {acudiente}. Le cuento cómo va {estudiante}: {motivo}. Quedo atento(a) a lo que necesite.'},
 {t:'Inasistencia', m:'Buen día, {acudiente}. {estudiante} no asistió hoy a clase. ¿Me cuenta el motivo, por favor? Gracias.'},
 {t:'Felicitación', m:'Buen día, {acudiente}. ¡Felicitaciones! {estudiante} {motivo}. Muy buen trabajo.'},
 {t:'Reunión', m:'Buen día, {acudiente}. Les invito a la reunión de {fecha} a las {hora}. Su asistencia es importante. Gracias.'}
];
var S = DEF;
function loadState(){ try{ var r = NB.load ? NB.load() : ''; S = r ? Object.assign({}, DEF, JSON.parse(r)) : Object.assign({}, DEF); }catch(e){ S = Object.assign({}, DEF); }
  if(!S.plantillas || !S.plantillas.length) S.plantillas = JSON.parse(JSON.stringify(PLANTILLAS_DEF));
  if(!S.comunicaciones) S.comunicaciones=[]; if(!S.acudientes) S.acudientes=[]; if(!S.progreso) S.progreso={}; if(!S.calendario) S.calendario=[]; if(!S.grupos) S.grupos=[]; if(!S.notas) S.notas={}; if(!S.asist) S.asist={}; if(!S.clientes) S.clientes=[]; if(!S.pres) S.pres={on:false,nivel:'',grados:[],materias:[]}; if(!S.contenido) S.contenido={}; if(!S.reuniones) S.reuniones=[]; if(!S.proyectos) S.proyectos=[]; if(!S.pendientes) S.pendientes=[]; if(!S.observador) S.observador=[]; }
function save(){ try{ NB.save && NB.save(JSON.stringify(S)); }catch(e){} }

/* ---------- Navegación ---------- */
var stack = [{v:'inicio'}];
function go(v, arg){ stack.push({v:v, arg:arg}); render(); }
function goBack(){ if(stack.length>1){ stack.pop(); render(); return true; } if(cur().v!=='inicio'){ resetTo('inicio'); return true; } return false; }
function resetTo(v){ stack = [{v:v}]; render(); }
function cur(){ return stack[stack.length-1]; }

/* ---------- Utilidades ---------- */
function el(h){ var d=document.createElement('div'); d.innerHTML=h; return d.firstElementChild; }
function esc(s){ return (s||'').replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
var DIAS = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];

/* Mini-markdown → HTML (encabezados, listas, negrita, cita, código) */
function md(src){
  var lines=(src||'').replace(/\r/g,'').split('\n'), out=[], inList=false;
  function closeList(){ if(inList){ out.push('</ul>'); inList=false; } }
  function inl(t){ t=esc(t);
    t=t.replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/`(.+?)`/g,'<code>$1</code>')
       .replace(/_([^_]+)_/g,'<i>$1</i>')
       .replace(/\[(.+?)\]\((.+?)\)/g,'<b>$1</b>'); return t; }
  for(var i=0;i<lines.length;i++){ var l=lines[i];
    if(/^\s*$/.test(l)){ closeList(); continue; }
    var m;
    if((m=l.match(/^(#{1,4})\s+(.*)/))){ closeList(); var n=m[1].length; out.push('<h'+n+'>'+inl(m[2])+'</h'+n+'>'); continue; }
    if((m=l.match(/^>\s?(.*)/))){ closeList(); out.push('<blockquote>'+inl(m[1])+'</blockquote>'); continue; }
    if((m=l.match(/^[-*]\s+(.*)/))){ if(!inList){ out.push('<ul>'); inList=true; } out.push('<li>'+inl(m[1])+'</li>'); continue; }
    if((m=l.match(/^\d+\.\s+(.*)/))){ if(!inList){ out.push('<ul>'); inList=true; } out.push('<li>'+inl(m[1])+'</li>'); continue; }
    closeList(); out.push('<p>'+inl(l)+'</p>');
  }
  closeList(); return out.join('');
}

/* ---------- Tema ---------- */
function applyTheme(){
  document.documentElement.dataset.tema = 'noche';
  var fs=S.fontScale||1;
  try{ document.documentElement.style.fontSize=(17*fs)+'px'; if(document.body) document.body.style.fontSize=(17*fs)+'px'; }catch(e){}
  document.documentElement.dataset.contraste = S.altoContraste ? 'alto' : '';
  try{ NB.bar && NB.bar(S.altoContraste?'#000000':'#141020', false); }catch(e){}
}
var FONDOS=[['tablero','Pizarra'],['libros','Libros'],['biblioteca','Biblioteca'],['utiles','Útiles'],['lapices','Papelería'],['escuela','Cuaderno'],['escritorio','Escritorio'],['globo','Globo'],['mapa','Mapa']];
var FONDOS_COL=[
  ['col-morado','Morado','linear-gradient(160deg,#2a2060,#0e0b1a)'],
  ['col-azul','Azul noche','linear-gradient(160deg,#12315a,#0b1020)'],
  ['col-indigo','Índigo','linear-gradient(160deg,#241b63,#0b0a1a)'],
  ['col-verde','Verde','linear-gradient(160deg,#124035,#0b1a16)'],
  ['col-teal','Turquesa','linear-gradient(160deg,#0e4747,#08201f)'],
  ['col-vino','Vino','linear-gradient(160deg,#4a1730,#1a0b14)'],
  ['col-ambar','Ámbar','linear-gradient(160deg,#4a3410,#1a1308)'],
  ['col-grafito','Grafito','linear-gradient(160deg,#32323d,#121217)']
];
function fondoCol(k){ for(var i=0;i<FONDOS_COL.length;i++){ if(FONDOS_COL[i][0]===k) return FONDOS_COL[i][2]; } return ''; }
function applyFondo(){
  var el=document.getElementById('bg');
  if(!el){ el=document.createElement('div'); el.id='bg'; document.body.insertBefore(el, document.body.firstChild); }
  var k=S.fondo||'';
  if(!k){ el.style.display='none'; el.style.backgroundImage=''; return; }
  var c=fondoCol(k);
  el.style.display='block';
  el.style.backgroundImage = c ? c : "url('fondos/fondo-"+k+".jpg')";
}
function setFondo(k){ S.fondo=k; save(); applyFondo(); render(); }
function accesosHtml(items){
  // items: [vista, icono, titulo, descripcion?, navFn?]  (navFn por defecto 'resetTo')
  if(S.vista==='lista'){
    return items.map(function(a){ var nav=a[4]||'resetTo'; return '<div class="card tap" onclick="'+nav+'(\''+a[0]+'\')"><div class="row"><div class="ico">'+a[1]+'</div><div class="gro"><b>'+esc(a[2])+'</b>'+(a[3]?'<small>'+esc(a[3])+'</small>':'')+'</div><span class="chev">›</span></div></div>'; }).join('');
  }
  return '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">'+items.map(function(a){ var nav=a[4]||'resetTo'; return '<div class="card tap" style="text-align:center;padding:16px 6px" onclick="'+nav+'(\''+a[0]+'\')"><div class="ico" style="margin:0 auto 6px">'+a[1]+'</div><b style="font-size:.86rem;line-height:1.15">'+esc(a[2])+'</b></div>'; }).join('')+'</div>';
}
function toggleVista(){ S.vista = (S.vista==='lista')?'cuadricula':'lista'; save(); render(); }
/* ---- Accesos rápidos del Inicio (editables) ---- */
var FUNC_REG={
  horario:['🗓️','Horario'], pend:['✅','Pendientes'], planeadores:['📓','Planeadores'],
  evidencias:['📸','Evidencias'], notas:['📊','Mis planillas'], carpeta:['📁','Mi carpeta'],
  calendario:['🗓️','Calendario'], efem:['📅','Efemérides'], reuniones:['👥','Reuniones'],
  acudientes:['👨‍👩‍👧','Acudientes'], observador:['📝','Observador'], docs:['📁','Documentos'],
  proyectos:['📂','Proyectos'], biblioteca:['📚','Biblioteca MEN'], modulos:['📦','Módulos'],
  piar:['🧩','PIAR'], guiaProf:['📘','Guía profesor'], didacticas:['📒','Didácticas'],
  actividades:['🎲','Lúdicas'], licencia:['🔑','Licencia'], tour:['🎓','Guía de la app'],
  clases:['📋','Mis clases'], stats:['📊','Estadística'], demo:['🎬','Modo demo'],
  admin:['🔑','Administración'], pres:['🎥','Presentación']
};
var FUNCS_CLIENTE=['horario','planeadores','notas','pend','evidencias','carpeta','calendario','efem','reuniones','acudientes','observador','docs','proyectos','biblioteca','modulos','piar','guiaProf','didacticas','actividades','licencia','tour'];
var FUNCS_TECNICO=['admin','demo','pres','clases','stats'].concat(FUNCS_CLIENTE);
function funcList(){ return isTech()?FUNCS_TECNICO:FUNCS_CLIENTE; }
function defAccesos(){ return isTech()?['admin','demo','pres','tour','clases','modulos']:['horario','planeadores','notas','piar','guiaProf','tour']; }
function accesosActivos(){ var a=(S.accesos&&S.accesos.length)?S.accesos:defAccesos(); var ok=funcList(); return a.filter(function(k){return ok.indexOf(k)>=0;}); }
function vAccedit(){
  var acs=accesosActivos();
  var body='<div class="note">Marca las funciones que quieres como <b>accesos rápidos</b> en tu Inicio. Puedes cambiarlas cuando quieras.</div>';
  body+='<div class="card"><div class="chks">'+funcList().map(function(k){ var f=FUNC_REG[k]||['•',k]; return '<label class="chk"><input type="checkbox" value="'+k+'"'+(acs.indexOf(k)>=0?' checked':'')+'> '+f[0]+' '+esc(f[1])+'</label>'; }).join('')+'</div><button class="btn" onclick="saveAccesos()">Guardar accesos</button></div>';
  return shell('Accesos rápidos','Personaliza tu Inicio', body, true);
}
function saveAccesos(){ var ks=[].slice.call(document.querySelectorAll('#app .chk input:checked')).map(function(c){return c.value;}); S.accesos=ks; save(); resetTo('inicio'); }
function tileGrid(items){
  return '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:8px 0 4px">'+items.map(function(a){ return '<div class="card tap" style="text-align:center;padding:16px 6px;margin:0" onclick="'+a[2]+'"><div class="ico" style="margin:0 auto 6px">'+a[0]+'</div><b style="font-size:.84rem;line-height:1.15">'+esc(a[1])+'</b></div>'; }).join('')+'</div>';
}
function vConfig(){
  var body=tileGrid([
    ['⭐','Accesos rápidos','go(\'accedit\')'],
    ['🔳',(S.vista==='lista'?'Vista: Lista':'Vista: Cuadrícula'),'toggleVista()'],
    ['🎨','Fondo y colores','go(\'fondo\')'],
    ['✏️','Mis datos','go(\'bienvenida\')'],
    ['🔄','Actualizaciones','go(\'actualizar\')'],
    ['💾','Copia de seguridad','go(\'backup\')'],
    ['🎓','Guía de la app','go(\'tour\')'],
    ['🧩','Accesibilidad','go(\'acces\')'],
    ['📘','DBA del MEN','go(\'dba\')'],
    ['🏛️','Proyecto Égida','go(\'proyEgida\')'],
    ['ℹ️','Acerca de','go(\'acerca\')']
  ]);
  return shell('Configuración','Ajustes y apariencia', body, true);
}
function vAccesibilidad(){
  var fs=S.fontScale||1;
  var opts=[['Pequeña',0.9],['Normal',1],['Grande',1.15],['Muy grande',1.3]];
  var body='<div class="card"><h3 style="margin:0 0 8px">🔠 Tamaño de letra</h3>';
  opts.forEach(function(o){ body+='<button class="btn '+(fs===o[1]?'':'line')+'" onclick="setFontScale('+o[1]+')">'+o[0]+(fs===o[1]?' ✓':'')+'</button>'; });
  body+='</div>';
  body+='<div class="card"><h3 style="margin:0 0 8px">🌓 Alto contraste</h3><p class="muted" style="margin:0 0 8px">Fondo negro y texto más marcado, para leer mejor con luz fuerte o baja visión.</p><button class="btn '+(S.altoContraste?'':'line')+'" onclick="toggleContraste()">'+(S.altoContraste?'Desactivar alto contraste':'Activar alto contraste')+'</button></div>';
  return shell('Accesibilidad','Lectura cómoda para todos', body, true);
}
function setFontScale(v){ S.fontScale=v; save(); applyTheme(); render(); }
function toggleContraste(){ S.altoContraste=!S.altoContraste; save(); applyTheme(); render(); }
function vProyectoEgida(){
  var body='';
  body+='<div class="card center"><img src="logo.png" alt="Égida" style="width:72px;height:72px;border-radius:18px"><b style="font-size:19px;display:block;margin-top:6px">Proyecto Égida</b><div class="muted">El amparo del maestro · herramienta educativa 100% sin conexión</div></div>';
  body+='<div class="card"><h3 style="margin:0 0 6px">🎯 Propósito</h3><p class="muted" style="margin:0">Dotar a cada docente de una herramienta digital que ordene su labor diaria —planeación, evaluación, evidencias e inclusión— y que funcione sin internet, para llegar también a las sedes con menos conectividad.</p></div>';
  body+='<div class="card"><h3 style="margin:0 0 6px">👥 Beneficiarios</h3><p class="muted" style="margin:0 0 4px"><b>Docentes:</b> ahorran tiempo y centralizan su trabajo.</p><p class="muted" style="margin:0 0 4px"><b>Instituciones:</b> estandarizan buenas prácticas y evidencias.</p><p class="muted" style="margin:0"><b>Secretaría de Educación:</b> cobertura en el territorio sin depender de la conexión.</p></div>';
  body+='<div class="card"><h3 style="margin:0 0 6px">🧰 Qué ofrece</h3><p class="muted" style="margin:0">Planeadores por materia y grado, biblioteca y documentos del MEN, Asistente PIAR (inclusión/DUA), evidencias, observador del estudiante, notas y asistencia, calendario y efemérides, y comunicación con acudientes.</p></div>';
  body+='<div class="card"><h3 style="margin:0 0 6px">⚖️ Marco legal</h3><p class="muted" style="margin:0">Ley 115 de 1994; Decreto 1421 de 2017 (PIAR); Leyes 1618 de 2013 y 1346 de 2009; Ley 1098 de 2006; Ley 1620 de 2013; Ley 1581 de 2012 (datos); y Cátedra de la Paz (Ley 1874 de 2017, Decreto 1038 de 2015).</p></div>';
  body+='<div class="card"><h3 style="margin:0 0 6px">📚 En qué se apoya</h3><p class="muted" style="margin:0">Lineamientos del Ministerio de Educación Nacional (MEN) y pruebas Saber 11 (ICFES); Diseño Universal para el Aprendizaje (DUA – CAST); y principios de la ciencia cognitiva del aprendizaje.</p></div>';
  body+='<div class="card"><h3 style="margin:0 0 6px">🔒 Privacidad</h3><p class="muted" style="margin:0">Los datos viven solo en el dispositivo del docente. No se suben sin su permiso; las copias de seguridad las controla él.</p></div>';
  body+='<button class="btn line" onclick="imprimirProyecto()">🖨️ Imprimir / Guardar PDF</button>';
  return shell('Proyecto Égida','Para presentación institucional', body, true);
}
function imprimirProyecto(){ try{ if(NB.printView){ NB.printView(); return; } }catch(e){} try{ window.print&&window.print(); }catch(e){} }
function loadDBA(){ if(window._dba) return window._dba; try{ window._dba=JSON.parse(NB.asset('dba.json')); }catch(e){ window._dba={areas:[],fuente:''}; } return window._dba; }
function vDBA(){
  var d=loadDBA(); var sel=window._dbaSel||(window._dbaSel={area:null,grado:null});
  var body='<div class="note">📘 <b>Alineación curricular (MEN)</b>. Consulta los DBA por grado sin internet y descarga los documentos oficiales de cada materia: DBA, Mallas de Aprendizaje, Estándares, Lineamientos y Currículo Sugerido.</div>';
  if(sel.area===null){
    body+=d.areas.map(function(a,i){ var has=a.grados&&Object.keys(a.grados).length; var n=has?Object.keys(a.grados).reduce(function(s,g){return s+a.grados[g].length;},0):0; var nd=(a.docs||[]).length+((a.pdf&&!(a.docs||[]).length)?1:0); var p=[]; if(has)p.push(n+' DBA'); if(nd)p.push(nd+' documento'+(nd>1?'s':'')); return '<div class="card tap" onclick="dbaArea('+i+')"><div class="row"><div class="ico">'+(has?'📐':'📄')+'</div><div class="gro"><b>'+esc(a.area)+'</b><small>'+(p.join(' · ')||'Documentos oficiales')+'</small></div><span class="chev">›</span></div></div>'; }).join('');
    if(!d.areas.length) body+='<p class="muted">No se pudo cargar el contenido.</p>';
    body+='<p class="muted" style="font-size:.8rem">'+esc(d.fuente||'')+'</p>';
    return shell('Currículo MEN','DBA y documentos oficiales', body, true);
  }
  var a=d.areas[sel.area];
  if(sel.grado===null){
    body+='<button class="btn line" onclick="dbaArea(null)">‹ Áreas</button>';
    body+='<div class="card"><b>'+esc(a.area)+'</b></div>';
    if(a.grados&&Object.keys(a.grados).length){
      var gs=Object.keys(a.grados).map(Number).sort(function(x,y){return x-y;});
      body+='<h3>📘 DBA por grado</h3><p class="muted" style="margin:0 0 6px">Consulta y copia al planeador, sin internet.</p>';
      body+='<div>'+gs.map(function(g){ return '<button class="btn sec" style="width:auto;display:inline-block;margin:4px 6px 0 0" onclick="dbaGrado('+g+')">'+g+'°</button>'; }).join('')+'</div>';
    }
    var docs=(a.docs||[]).slice(); if(a.pdf&&!docs.length) docs.push({t:'PDF oficial del MEN', pdf:a.pdf});
    if(docs.length){
      body+='<h3>📄 Documentos oficiales del MEN</h3>';
      body+=docs.map(function(dd,k){ return '<div class="card tap" onclick="dbaDoc('+sel.area+','+k+')"><div class="row"><div class="ico">📄</div><div class="gro"><b>'+esc(dd.t)+'</b>'+(dd.nota?'<small>'+esc(dd.nota)+'</small>':'')+'</div><span class="chev">⬇</span></div></div>'; }).join('');
      body+='<p class="muted" style="font-size:.78rem">Al abrir un documento se descarga desde la página oficial (requiere internet una sola vez).</p>';
    }
    return shell('Currículo MEN', a.area, body, true);
  }
  var list=a.grados[sel.grado]||[];
  body+='<button class="btn line" onclick="dbaGrado(null)">‹ '+esc(a.area)+'</button>';
  body+='<div class="card"><b>'+esc(a.area)+' · '+sel.grado+'°</b><br><small class="muted">'+list.length+' DBA</small></div>';
  body+=list.map(function(x){ return '<div class="card"><b>DBA '+x.n+'</b><p class="muted" style="margin:4px 0 8px">'+esc(x.txt)+'</p><button class="btn sec" style="width:auto;padding:8px 12px;margin:0" onclick="dbaCopy('+sel.area+','+sel.grado+','+x.n+')">📋 Copiar</button></div>'; }).join('');
  return shell('Currículo MEN', a.area+' · '+sel.grado+'°', body, true);
}
function dbaArea(i){ window._dbaSel={area:i,grado:null}; render(); }
function dbaGrado(g){ if(!window._dbaSel) window._dbaSel={area:null,grado:null}; window._dbaSel.grado=g; render(); }
function dbaCopy(ai,g,n){ var a=loadDBA().areas[ai]; if(!a) return; var it=(a.grados[g]||[]).find(function(x){return x.n===n;}); if(!it) return; var txt='DBA '+n+' · '+a.area+' '+g+'°: '+it.txt; try{ if(NB.copy){ NB.copy(txt); alert('DBA copiado. Pégalo en el planeador.'); return; } }catch(e){} try{ if(NB.share){ NB.share(txt); return; } }catch(e){} alert(txt); }
function dbaDoc(i,k){ var a=loadDBA().areas[i]; if(!a) return; var docs=(a.docs||[]).slice(); if(a.pdf&&!docs.length) docs.push({pdf:a.pdf}); var dd=docs[k]; if(!dd||!dd.pdf) return; try{ if(NB.open){ NB.open(dd.pdf); return; } }catch(e){} try{ if(NB.openExt){ NB.openExt(dd.pdf); return; } }catch(e){} try{ window.open(dd.pdf,'_blank'); }catch(e){} }
function vBackup(){
  var body='<div class="note">💾 Guarda una copia de seguridad <b>cifrada</b> de toda tu información (clases, notas, planeadores, horario, evidencias…). Al crearla, el teléfono te deja guardarla en <b>Google Drive</b> u otra carpeta. La proteges con una contraseña que solo tú conoces.</div>';
  body+='<div class="card"><label>Contraseña de la copia (mín. 6)</label><input id="bk_pw" type="password" placeholder="••••••"><button class="btn" onclick="bkExport()">💾 Crear copia y guardar</button><small class="muted">Al guardar, elige <b>Google Drive</b> para tenerla a salvo.</small></div>';
  body+='<div class="card"><label>Restaurar desde una copia</label><input id="bk_pw2" type="password" placeholder="contraseña de esa copia"><button class="btn line" onclick="bkImport()">↺ Restaurar copia</button><small class="muted">Reemplaza los datos actuales por los de la copia.</small></div>';
  var ub = S.ultimoRespaldo ? ('Último respaldo: '+fmtFecha(S.ultimoRespaldo)+' · hace '+diasDesde(S.ultimoRespaldo)+' día(s). Te avisaremos cada 14 días.') : 'Aún no has hecho una copia. Hazla y repítela cada tanto: así puedes pasar tus datos a otro teléfono o recuperarlos si cambias de equipo.';
  body+='<div class="note">🔁 '+ub+'</div>';
  body+='<div id="bk_msg"></div>';
  return shell('Copia de seguridad','Respaldo cifrado en Drive', body, true);
}
function bkExport(){ var p=(document.getElementById('bk_pw').value||''); if(p.length<6){ alert('La contraseña debe tener al menos 6 caracteres.'); return; } if(NB.exportBackup) NB.exportBackup(p); else alert('Esta versión no permite copias.'); }
function bkImport(){ var p=(document.getElementById('bk_pw2').value||''); if(p.length<6){ alert('Escribe la contraseña de la copia.'); return; } if(confirm('Esto reemplazará tus datos actuales por los de la copia. ¿Continuar?')){ if(NB.importBackup) NB.importBackup(p); } }
function diasDesde(iso){ if(!iso) return 99999; var a=new Date(iso+'T00:00:00'), b=new Date(hoyISO()+'T00:00:00'); return Math.round((b-a)/86400000); }
// Banner en Inicio cuando hace mucho (o nunca) que no se respalda: lleva a Copia de seguridad.
function backupBanner(){ var d=diasDesde(S.ultimoRespaldo); if(d<14) return '';
  var txt = S.ultimoRespaldo ? ('Hace '+d+' días que no haces una copia.') : ('Aún no has hecho una copia de seguridad.');
  return '<div class="card tap" style="border:1px solid var(--danger)" onclick="go(\'backup\')"><div class="row"><div class="ico">💾</div><div class="gro"><b>Respalda tu información</b><small>'+txt+' Guárdala en Google Drive para no perderla.</small></div><span class="chev">›</span></div></div>'; }
window.financeBackup=function(k,ok){ var el=document.getElementById('bk_msg'); if(k==='export'&&ok){ S.ultimoRespaldo=hoyISO(); save(); try{ syncAvisos(); }catch(e){} } if(k==='import'&&ok){ loadState(); try{ syncAvisos(); }catch(e){} } var msg = ok ? (k==='export'?'✅ Copia creada. Guárdala en Google Drive para tenerla a salvo.':'✅ Datos restaurados.') : '⚠️ No se pudo completar. Revisa la contraseña o el archivo.'; if(el) el.innerHTML='<div class="note">'+msg+'</div>'; else if(k==='import'&&ok) resetTo('inicio'); };

/* ---------- Actualizaciones de contenido (canal propio) ---------- */
function vActualizar(){
  var body='<div class="note">🔄 Égida trabaja sin conexión. Cuando tengas <b>internet</b>, aquí puedes <b>buscar y descargar</b> el contenido más reciente: lineamientos del Ministerio de Educación, módulos de clase y guías del PIAR. Tu información personal (notas, planeadores) no se toca ni se sube.</div>';
  body+='<button class="btn" onclick="updBuscar()">🔄 Buscar actualizaciones</button>';
  body+='<button class="btn line" onclick="catBuscar()">📦 Descargar mis paquetes de clase</button>';
  body+='<div id="upd_msg" style="margin-top:12px"></div>';
  return shell('Actualizaciones','Contenido oficial y módulos', body, true);
}
function catBuscar(){ var el=document.getElementById('upd_msg'); if(el) el.innerHTML='<div class="note">⏳ Buscando tus paquetes… (necesita internet)</div>'; if(NB.catalog) NB.catalog(); else if(el) el.innerHTML='<div class="note">Esta versión no permite descargar paquetes.</div>'; }
function catLabel(c){ return c.materia==='*' ? ('Primaria '+c.grado+'° (grado completo)') : (esc(c.materia)+' '+c.grado+'°'); }
window.egidaCatalog=function(payload){
  var el=document.getElementById('upd_msg');
  var cat=null; try{ cat=JSON.parse(payload); }catch(e){}
  if(!cat||!cat.length){ if(el) el.innerHTML='<div class="note">⚠️ No se pudo conectar o aún no hay catálogo. Revisa tu internet e inténtalo de nuevo.</div>'; return; }
  var auth=[]; try{ auth=JSON.parse((NB.entKeys?NB.entKeys():'[]')||'[]'); }catch(e){}
  var mine=cat.filter(function(c){ return auth.indexOf(c.pkg)>=0; });
  if(!mine.length){ if(el) el.innerHTML='<div class="note">Aún no tienes paquetes de contenido activados. Pega tu <b>licencia</b> y tu <b>código de paquetes</b> en <b>Más › Licencia › Activar</b>, y vuelve aquí.</div>'; return; }
  // url RELATIVA ("paquetes/<pkg>.egz"): cada puente (Android/web) la resuelve con su propia base.
  _updPacks=mine.map(function(c){ return { id:c.pkg, version:1, titulo:(c.materia==='*'?('Primaria '+c.grado+'° (completo)'):(c.materia+' '+c.grado+'°')), url:c.url, destino:'modulos' }; });
  var h='<div class="note">Tienes '+mine.length+' paquete(s) de contenido para descargar.</div>';
  h+=mine.map(function(c){ return '<div class="card"><div class="row"><div class="ico">🔒</div><div class="gro"><b>'+catLabel(c)+'</b><small>'+esc(c.pkg)+'</small></div></div></div>'; }).join('');
  h+='<button class="btn" onclick="updDescargar()">⬇️ Descargar e instalar mis paquetes</button>';
  if(el) el.innerHTML=h;
};
var _updPacks=null, _updIdx=0, _updOk=0;
function updBuscar(){ var el=document.getElementById('upd_msg'); if(el) el.innerHTML='<div class="note">⏳ Buscando… (necesita internet)</div>'; if(NB.updCheck) NB.updCheck(); else if(el) el.innerHTML='<div class="note">Esta versión no permite actualizar.</div>'; }
function updDescargar(){ if(!_updPacks||!_updPacks.length) return; _updIdx=0; _updOk=0; _updStart(); }
function _updStart(){
  var el=document.getElementById('upd_msg');
  if(_updIdx>=_updPacks.length){ save(); PIAR=null; if(el) el.innerHTML='<div class="note">✅ Listo. Se actualizó el contenido ('+_updOk+' de '+_updPacks.length+'). Si algo no aparece, cierra y abre la app.</div>'; setTimeout(function(){ resetTo('inicio'); },1400); return; }
  var p=_updPacks[_updIdx];
  if(el) el.innerHTML='<div class="note">⏳ Descargando '+esc(p.titulo||p.id)+' ('+(_updIdx+1)+' de '+_updPacks.length+')… no cierres la app.</div>';
  if(NB.updApply) NB.updApply(p.destino||'contenido', p.url); else { _updIdx=_updPacks.length; _updStart(); }
}
window.egidaUpd=function(kind,payload){
  var el=document.getElementById('upd_msg');
  if(kind==='check'){
    var man=null; try{ man=JSON.parse(payload); }catch(e){}
    if(!man||!man.paquetes){ if(el) el.innerHTML='<div class="note">⚠️ No se pudo conectar. Revisa tu internet e inténtalo de nuevo.</div>'; return; }
    var pend=man.paquetes.filter(function(p){ return (p.version||0) > ((S.contenido||{})[p.id]||0); });
    if(!pend.length){ if(el) el.innerHTML='<div class="note">✅ Ya tienes el contenido más reciente'+(man.fecha?' ('+esc(man.fecha)+')':'')+'.</div>'; return; }
    _updPacks=pend;
    var h='<div class="note">Hay '+pend.length+' actualización(es)'+(man.nota?': '+esc(man.nota):'')+'.</div>';
    h+=pend.map(function(p){ return '<div class="card"><div class="row"><div class="ico">📦</div><div class="gro"><b>'+esc(p.titulo||p.id)+'</b><small>versión '+(p.version||1)+'</small></div></div></div>'; }).join('');
    h+='<button class="btn" onclick="updDescargar()">⬇️ Descargar e instalar</button>';
    if(el) el.innerHTML=h;
  } else if(kind==='apply'){
    var n=parseInt(((payload||'').split('|')[1])||'-1',10);
    var p=_updPacks[_updIdx]; if(p && n>=0){ S.contenido[p.id]=p.version||1; _updOk++; }
    _updIdx++; _updStart();
  }
};
function fthumb(k,label,styleBg,cur,inner){ return '<div style="display:inline-block;margin:5px;text-align:center;vertical-align:top"><div class="fthumb'+(cur===k?' sel':'')+'" style="'+styleBg+'" onclick="setFondo(\''+k+'\')">'+(inner||'')+'</div><small class="muted" style="display:block;max-width:72px">'+esc(label)+'</small></div>'; }
function vFondo(){
  var cur=S.fondo||'';
  var body='<div class="note">🎨 Elige el fondo o color de la app. Se ve <b>tenue</b> para no cansar la vista ni la batería. Puedes apagarlo cuando quieras.</div>';
  body+='<div class="card"><h3 style="margin:0 0 8px">Sin fondo</h3><div style="text-align:center">'+fthumb('','Ninguno','background:var(--accent);display:flex;align-items:center;justify-content:center',cur,'🚫')+'</div></div>';
  body+='<div class="card"><h3 style="margin:0 0 8px">🎨 Colores</h3><div style="text-align:center">'+FONDOS_COL.map(function(f){ return fthumb(f[0],f[1],'background-image:'+f[2],cur,''); }).join('')+'</div></div>';
  body+='<div class="card"><h3 style="margin:0 0 8px">🖼️ Imágenes</h3><div style="text-align:center">'+FONDOS.map(function(f){ return fthumb(f[0],f[1],'background-image:url(\'fondos/fondo-'+f[0]+'.jpg\')',cur,''); }).join('')+'</div></div>';
  return shell('Fondo y colores','Apariencia', body, true);
}

/* ---------- Encabezado + navegación inferior ---------- */
function shell(title, sub, body, backable){
  var hv = HELP[cur().v];
  var help = hv ? '<button class="help" onclick="ayuda()" aria-label="Ayuda" style="position:absolute;top:14px;right:16px;background:rgba(255,255,255,.22);color:#fff;border:none;border-radius:50%;width:34px;height:34px;font-size:17px;font-weight:700;line-height:1">?</button>' : '';
  var top = '<div class="top" style="position:relative">'+(backable?'<button class="back" onclick="goBack()">‹ Atrás</button>':'')+
            '<h1>'+title+'</h1>'+(sub?'<div class="sub">'+sub+'</div>':'')+help+'</div>';
  var tabs=[['inicio','🏠','Inicio'],['piar','🧩','PIAR'],['horario','🗓️','Horario'],['mas','⋯','Más']];
  var active = cur().v;
  var nav='<div class="nav">'+tabs.map(function(t){
    var on = (t[0]===active)||(t[0]==='piar'&&active.indexOf('piar')===0)||(t[0]==='mas'&&['mas','planeadores','planNew','planDet','evidencias','evFolder','acudientes','acuNew','acuSend','acuReg','biblioteca','libGroup','notas','modulos','modDet','progreso','calendario','calNew','docs','clases','grupoNew','grupo','gnotas','gasist','stats','demo','admin','tour','pres','fondo','backup','actualizar','reuniones','reuNew','reuDet','proyectos','proyNew','proyDet','licencia','acerca','guia','pend','observador','obsNew','efem','carpeta'].indexOf(active)>=0);
    return '<button class="'+(on?'on':'')+'" onclick="resetTo(\''+t[0]+'\')"><span class="ni">'+t[1]+'</span>'+t[2]+'</button>';
  }).join('')+'</div>';
  return top+'<div class="wrap">'+body+'</div>'+nav;
}

/* ---------- Vistas ---------- */
function vInicio(){
  var hoy = new Date(), dia = DIAS[hoy.getDay()];
  var clases = (S.horario||[]).filter(function(h){ return h.dia===dia; }).sort(function(a,b){ return (a.hora||'').localeCompare(b.hora||''); });
  var body=presBanner();
  body+=backupBanner();
  var nom=S.perfilNombre||'', h=hoy.getHours(), sal=h<12?'Buenos días':(h<19?'Buenas tardes':'Buenas noches');
  body+='<div class="card"><div class="row"><div class="ico">👋</div><div class="gro"><b>'+sal+(nom?', '+esc(nom):'')+'</b><small>'+(S.colegio?esc(S.colegio)+' · ':'')+dia+' '+hoy.getDate()+'/'+(hoy.getMonth()+1)+'/'+hoy.getFullYear()+'</small></div></div></div>';
  var acs=accesosActivos().map(function(k){ var f=FUNC_REG[k]||['•',k]; return [k, f[0], f[1], '', 'go']; });
  body+='<div style="display:flex;align-items:center;justify-content:space-between;margin-top:14px"><h2 style="margin:0">Accesos rápidos</h2><div style="display:flex;gap:6px"><button class="btn line" style="width:auto;padding:6px 10px;margin:0;font-size:.82rem" onclick="go(\'accedit\')">✏️ Editar</button><button class="btn line" style="width:auto;padding:6px 10px;margin:0;font-size:.82rem" onclick="toggleVista()">'+(S.vista==='lista'?'▦':'☰')+'</button></div></div>';
  body+=acs.length?accesosHtml(acs):'<div class="card empty"><div class="big">⭐</div>Sin accesos rápidos. Toca "Editar" para elegir tus funciones.</div>';
  body+='<h2>Mi día</h2>';
  if(clases.length){ body+=clases.map(function(c){
    return '<div class="card"><div class="row"><div class="ico">⏰</div><div class="gro"><b>'+esc(c.materia)+'</b><small>'+esc(c.hora||'')+(c.grado?' · '+esc(c.grado):'')+'</small></div></div></div>';
  }).join(''); }
  else { body+='<div class="card empty"><div class="big">🗓️</div>No tienes clases registradas para hoy.<br><button class="btn sec" style="margin-top:12px" onclick="resetTo(\'horario\')">Armar mi horario</button></div>'; }
  var hoyi=hoyISO();
  var pend=(S.pendientes||[]).filter(function(t){ return !t.hecho && t.fecha && t.fecha<=hoyi; }).sort(function(a,b){ return (a.fecha||'').localeCompare(b.fecha||''); });
  if(pend.length){ body+='<h2 style="margin-top:18px">Pendientes de hoy</h2>';
    body+=pend.slice(0,4).map(function(t){ var venc=t.fecha<hoyi; return '<div class="card tap" onclick="resetTo(\'pend\')"><div class="row"><div class="ico">✅</div><div class="gro"><b>'+esc(t.txt)+'</b><small style="'+(venc?'color:var(--danger)':'')+'">'+fmtFecha(t.fecha)+' · '+diasA(t.fecha)+'</small></div><span class="chev">›</span></div></div>'; }).join(''); }
  var prox=(S.calendario||[]).filter(function(e){return (e.fecha||'')>=hoyi;}).sort(function(a,b){return (a.fecha||'').localeCompare(b.fecha||'');}).slice(0,3);
  if(prox.length){ body+='<h2 style="margin-top:18px">Próximas fechas</h2>';
    body+=prox.map(function(e){ return '<div class="card tap" onclick="resetTo(\'calendario\')"><div class="row"><div class="ico">'+calIco(e.tipo)+'</div><div class="gro"><b>'+esc(e.titulo||e.tipo)+'</b><small>'+fmtFecha(e.fecha)+' · '+diasA(e.fecha)+'</small></div><span class="chev">›</span></div></div>'; }).join(''); }
  return shell('Égida','El amparo del maestro', body, false);
}

/* ----- Asistente PIAR ----- */
var PIAR=null;
function loadPiar(){ if(PIAR) return PIAR; try{ PIAR=JSON.parse(NB.asset('piar_index.json')||'[]'); }catch(e){ PIAR=[]; } return PIAR; }
function vPiar(){
  var cats=loadPiar();
  var body='<div class="note">⭐ El Asistente PIAR <b>orienta</b> al docente; <b>no diagnostica</b>. El PIAR no es un diagnóstico. Fuentes oficiales.</div>';
  if(!cats.length){ body+='<div class="empty">No se pudo cargar el contenido.</div>'; return shell('Asistente PIAR','',body,false); }
  body+=cats.map(function(c,i){
    var ico={'01_NORMATIVA_COLOMBIA':'⚖️','02_BASES_DUA_Y_DERECHOS':'🧭','03_PERFILES_Y_NECESIDADES':'🧠','04_PIAR_DUA_PLANTILLAS':'📝','05_RUTAS_ESCOLARES_Y_PROTECCION':'🛡️','06_ACTIVIDADES_Y_FICHAS':'🎲','07_AGENTES_Y_BUSQUEDA':'💡','08_BANCO_DE_HERRAMIENTAS':'🧰'}[c.id]||'📘';
    return '<div class="card tap" onclick="go(\'piarCat\','+i+')"><div class="row"><div class="ico">'+ico+'</div><div class="gro"><b>'+esc(c.name)+'</b><small>'+c.items.length+' recursos</small></div><span class="chev">›</span></div></div>';
  }).join('');
  return shell('Asistente PIAR','Inclusión a la mano', body, false);
}
function vPiarCat(){
  var c=loadPiar()[cur().arg]; if(!c) return resetTo('piar');
  window._piarCat=c;
  var body='<input class="search" placeholder="Buscar en '+esc(c.name)+'…" oninput="piarFilter(this.value)">';
  body+='<div id="piarList">'+piarItems(c.items)+'</div>';
  return shell(esc(c.name),'', body, true);
}
function piarItems(items){
  if(!items.length) return '<div class="empty">Sin resultados.</div>';
  return items.map(function(it){
    var idx=window._piarCat.items.indexOf(it);
    return '<div class="card tap" onclick="go(\'piarDoc\',{c:'+cur().arg+',i:'+idx+'})"><div class="row"><div class="gro"><b>'+esc(it.t)+'</b></div><span class="chev">›</span></div></div>';
  }).join('');
}
function piarFilter(q){
  q=(q||'').toLowerCase();
  var items=window._piarCat.items.filter(function(it){ return it.t.toLowerCase().indexOf(q)>=0; });
  var box=document.getElementById('piarList'); if(box) box.innerHTML=piarItems(items);
}
function vPiarDoc(){
  var a=cur().arg, c=loadPiar()[a.c]; if(!c) return resetTo('piar');
  var it=c.items[a.i];
  var txt=''; try{ txt=NB.asset(it.p)||''; }catch(e){}
  var body = txt ? ('<button class="btn line" onclick="pdfPiar()">🖨️ Imprimir / Guardar PDF</button><div class="doc">'+md(txt)+'</div>') : '<div class="empty">No se pudo abrir «'+esc(it.t)+'».</div>';
  return shell(esc(it.t),'', body, true);
}

/* ----- Horario ----- */
function vHorario(){
  var body='';
  // accesos rápidos
  body+='<div class="grid2">'+
    '<div class="card tap" onclick="go(\'calendario\')"><div class="ico">📅</div><b>Calendario</b><small class="muted">Períodos y fechas</small></div>'+
    '<div class="card tap" onclick="go(\'planeadores\')"><div class="ico">📓</div><b>Qué he dado</b><small class="muted">Temas por clase</small></div>'+
  '</div>';
  // próximas fechas del calendario
  var prox=(S.calendario||[]).filter(function(e){ return e.fecha>=hoyISO(); }).sort(function(a,b){ return a.fecha.localeCompare(b.fecha); }).slice(0,3);
  if(prox.length){
    body+='<h3>Próximas fechas</h3>';
    body+=prox.map(function(e){ return '<div class="card"><div class="row"><div class="ico">'+calIco(e.tipo)+'</div><div class="gro"><b>'+esc(e.titulo)+'</b><small>'+esc(fmtFecha(e.fecha))+' · '+diasA(e.fecha)+'</small></div></div></div>'; }).join('');
  }
  // horario semanal agrupado por día
  body+='<h3>Horario semanal</h3>';
  var hs=(S.horario||[]);
  if(!hs.length) body+='<div class="card empty"><div class="big">🗓️</div>Arma tu horario: cuántas horas das, qué días y qué materia.</div>';
  else {
    DIAS.forEach(function(dia){
      var dh=hs.filter(function(h){ return h.dia===dia; }).sort(function(a,b){ return (a.hora||'').localeCompare(b.hora||''); });
      if(!dh.length) return;
      body+='<div class="muted" style="margin:10px 0 2px;font-weight:600">'+esc(dia)+'</div>';
      body+=dh.map(function(h){ var idx=S.horario.indexOf(h);
        return '<div class="card"><div class="row"><div class="ico">⏰</div><div class="gro"><b>'+esc(h.materia)+'</b><small>'+esc(h.hora||'')+(h.grado?' · '+esc(h.grado):'')+(h.salon?' · '+esc(h.salon):'')+'</small></div><button class="back" style="color:var(--danger)" onclick="delHorario('+idx+')">Quitar</button></div></div>';
      }).join('');
    });
  }
  body+='<button class="btn" onclick="go(\'horarioNew\')">+ Agregar clase</button>';
  return shell('Mi horario','Horario, calendario y temas dados', body, false);
}
function vHorarioNew(){
  var opts=DIAS.slice(1).concat(['Domingo']).map(function(d){ return '<option>'+d+'</option>'; }).join('');
  var body='<div class="card"><label>Día</label><select id="h_dia">'+opts+'</select>'+
    '<label>Hora (ej. 7:00 - 8:00)</label><input id="h_hora" placeholder="7:00 - 8:00">'+
    '<label>Materia</label><input id="h_mat" placeholder="Matemáticas">'+
    '<label>Grado (opcional)</label><input id="h_gra" placeholder="3°">'+
    '<label>Salón (opcional)</label><input id="h_sal" placeholder="Aula 204">'+
    '<button class="btn" onclick="addHorario()">Guardar</button></div>';
  return shell('Nueva clase','', body, true);
}
function addHorario(){
  var m=(document.getElementById('h_mat').value||'').trim(); if(!m){ alert('Escribe la materia'); return; }
  S.horario.push({dia:document.getElementById('h_dia').value,hora:(document.getElementById('h_hora').value||'').trim(),materia:m,grado:(document.getElementById('h_gra').value||'').trim(),salon:(document.getElementById('h_sal').value||'').trim()});
  save(); goBack();
}
function delHorario(i){ if(confirm('¿Quitar esta clase?')){ S.horario.splice(i,1); save(); render(); } }

/* ----- Más / Planeadores ----- */
function masTiles(keys){
  return '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:8px 0 4px">'+keys.map(function(k){ var f=FUNC_REG[k]||['•',k]; return '<div class="card tap" style="text-align:center;padding:16px 6px;margin:0" onclick="go(\''+k+'\')"><div class="ico" style="margin:0 auto 6px">'+f[0]+'</div><b style="font-size:.84rem;line-height:1.15">'+esc(f[1])+'</b></div>'; }).join('')+'</div>';
}
function vMas(){
  var body='';
  if(isTech()) body+='<h2 style="margin:4px 0 0">🔧 Técnico</h2>'+masTiles(['admin','demo','pres','clases','stats']);
  body+='<h2 style="margin:14px 0 0">📚 Mi clase</h2>'+masTiles(['horario','planeadores','notas','evidencias','observador','pend']);
  body+='<h2 style="margin:14px 0 0">🏫 Institucional</h2>'+masTiles(['docs','calendario','efem','reuniones','acudientes','proyectos']);
  body+='<h2 style="margin:14px 0 0">📦 Contenido</h2>'+masTiles(['modulos','carpeta','biblioteca','piar','guiaProf','didacticas','actividades','licencia']);
  body+='<div class="card tap" style="margin-top:16px" onclick="go(\'config\')"><div class="row"><div class="ico">⚙️</div><div class="gro"><b>Configuración</b><small>Accesos rápidos, fondo y colores, copia, actualizaciones, guía</small></div><span class="chev">›</span></div></div>';
  return shell('Más','Herramientas por categoría', body, false);
}
function vAcercaDe(){
  var body='';
  body+='<div class="card center"><img src="logo.png" alt="Égida" style="width:84px;height:84px;border-radius:20px"><b style="font-size:20px;display:block;margin-top:8px">Égida</b><div class="muted">El amparo del maestro · Versión 1.9</div><small class="muted">Trabaja sin conexión · se actualiza con internet</small></div>';
  body+='<button class="btn line" onclick="go(\'bienvenida\')">✏️ Editar mis datos</button>';
  body+='<div class="card"><h3 style="margin:0 0 6px">📱 ¿Qué es?</h3><p class="muted" style="margin:0">Reúne en un solo lugar lo que un profesor usa cada día: horario, planeadores, evidencias, mensajes a acudientes, documentos del MEN y un <b>Asistente PIAR</b> para la inclusión. Funciona sin conexión; solo necesita internet para actualizarse.</p></div>';
  body+='<div class="card"><h3 style="margin:0 0 6px">💜 ¿Por qué nace?</h3><p class="muted" style="margin:0">Égida nace del respeto por la labor docente. Enseñar bien exige tiempo, y gran parte de ese tiempo se va en organizar, documentar y buscar recursos. Égida reúne todo eso en una herramienta clara y ordenada, pensada desde la realidad del aula colombiana, para que el profesor dedique su energía a lo que de verdad transforma: acompañar a sus estudiantes.</p></div>';
  body+='<div class="card"><h3 style="margin:0 0 6px">🔒 Privacidad</h3><p class="muted" style="margin:0">Tus datos y los de tus estudiantes <b>viven solo en tu teléfono</b>. Nada se sube sin tu permiso; las copias de seguridad las haces tú.</p></div>';
  body+='<div class="card"><h3 style="margin:0 0 6px">🏛️ Valor institucional</h3><p class="muted" style="margin:0 0 8px">Égida fortalece la gestión pedagógica en el aula y en el territorio.</p><p class="muted" style="margin:0 0 6px"><b>Para el docente:</b> centraliza planeación, evaluación y evidencias, y entrega apoyos listos para la atención a la diversidad (Asistente PIAR).</p><p class="muted" style="margin:0"><b>Para la institución y la Secretaría de Educación:</b> estandariza buenas prácticas, respalda la política de educación inclusiva (Decreto 1421 de 2017) y la protección de datos (Ley 1581 de 2012), y llega a sedes con conectividad limitada porque opera 100% sin internet.</p></div>';
  body+='<div class="card"><h3 style="margin:0 0 6px">📚 Fuentes y marco legal</h3><p class="muted" style="margin:0 0 8px">El contenido se apoya en la normativa colombiana y en referentes pedagógicos reconocidos:</p><p class="muted" style="margin:0 0 6px"><b>Normativa:</b> Ley 115 de 1994 (Ley General de Educación); Decreto 1421 de 2017 (PIAR); Ley 1618 de 2013 y Ley 1346 de 2009 (derechos de las personas con discapacidad); Ley 1098 de 2006 (infancia y adolescencia); Ley 1620 de 2013 (convivencia escolar); Ley 1581 de 2012 (protección de datos); Ley 1996 de 2019; Ley 2216 de 2022; Ley 2460 de 2025 (salud mental); Ley 1874 de 2017 y Decreto 1038 de 2015 (Cátedra de la Paz).</p><p class="muted" style="margin:0 0 6px"><b>Referentes pedagógicos:</b> lineamientos del Ministerio de Educación Nacional (MEN) y preparación Saber 11 (ICFES); Diseño Universal para el Aprendizaje (DUA – CAST); y principios de la ciencia cognitiva del aprendizaje (enseñanza multimodal).</p><p class="muted" style="margin:0">Los textos normativos de referencia se incluyen dentro de la sección PIAR de la app.</p></div>';
  body+='<div class="card"><h3 style="margin:0 0 6px">🏢 Hecha por DREAMHELL Software</h3><p class="muted" style="margin:0 0 8px">Empresa de software que responde a distintas necesidades: <b>ciberseguridad</b>, <b>mantenimiento de computadores</b>, <b>software para psicólogos</b> y <b>software financiero</b>, entre otras.</p><p class="muted" style="margin:0"><b>Desarrollado por A. N.</b></p></div>';
  body+='<div class="card"><h3 style="margin:0 0 6px">✨ Más de DREAMHELL</h3>'+
    '<p class="muted" style="margin:0 0 8px">Otras soluciones que hacemos, todas pensadas para funcionar sin complicaciones:</p>'+
    '<p class="muted" style="margin:0 0 6px">🌱 <b>Amire</b> — bienestar emocional, privado y sin internet.</p>'+
    '<p class="muted" style="margin:0 0 6px">🧠 <b>MindCore</b> — herramienta para profesionales de psicología.</p>'+
    '<p class="muted" style="margin:0 0 6px">💵 <b>Finance</b> — las cuentas de tu negocio sin internet.</p>'+
    '<p class="muted" style="margin:0 0 6px">🛡️ <b>LEVIATHAN</b> — protección de tu celular.</p>'+
    '<p class="muted" style="margin:0 0 6px">🔐 <b>Ciberseguridad</b> — revisamos tu red, Wi-Fi y cámaras y te damos un informe de mejoras.</p>'+
    '<p class="muted" style="margin:0 0 6px">💻 <b>Computadores al día</b> — mantenimiento y puesta a punto.</p>'+
    '<p class="muted" style="margin:0 0 10px">🧩 <b>Software a tu medida</b> — lo construimos para lo que necesitas.</p>'+
    '<p class="muted" style="margin:0"><b>WhatsApp:</b> ＠isaak_182</p></div>';
  body+='<p class="muted" style="text-align:center">© DREAMHELL Software · Égida 1.9</p>';
  return shell('Acerca de','', body, true);
}
function toggleTheme(){ S.tema = S.tema==='noche'?'dia':'noche'; save(); applyTheme(); render(); }

function vCarpeta(){
  var body='<div class="note">📁 Égida guarda y busca tus archivos en una carpeta llamada <b>Égida</b> en la memoria del teléfono, con subcarpetas para cada cosa. Conecta el teléfono al computador, deja cada archivo en su subcarpeta y la app lo carga desde ahí.</div>';
  body+='<div class="card"><b>Subcarpetas</b>'+
    '<div class="note" style="margin-top:6px">• <b>Modulos</b>: paquetes de clase (.zip/.egz)<br>• <b>Documentos</b>: documentos del colegio y del MEN<br>• <b>Notas</b>: tus planillas de Excel/CSV<br>• <b>Evidencias</b>: fotos por grupo<br>• <b>Copias</b>: respaldos (.ebk)</div></div>';
  body+='<button class="btn" onclick="carpetaCrear()">📁 Crear / revisar mis carpetas</button>';
  body+='<div id="carp_msg" style="margin-top:12px"></div>';
  return shell('Mi carpeta Égida','Dónde van tus archivos', body, true);
}
function carpetaCrear(){
  var el=document.getElementById('carp_msg');
  var r={}; try{ r=JSON.parse(NB.egSetup?NB.egSetup():'{}'); }catch(e){}
  if(r.ok){ el.innerHTML='<div class="note">✅ Listo. Tus carpetas están en:<br><span class="mono">'+esc(r.path||'EGIDA')+'</span><br>Conecta el teléfono al computador y deja ahí tus archivos.</div>'; }
  else { el.innerHTML='<div class="note" style="color:var(--danger)">No se pudo crear la carpeta. Dale a Égida el permiso de archivos del teléfono e inténtalo de nuevo.</div>'; }
}

function vPlaneadores(){
  var body='';
  var ps=S.planeadores||[];
  if(!ps.length) body+='<div class="card empty"><div class="big">📓</div>Crea un planeador por materia o grado y marca los temas que ya diste.</div>';
  else body+=ps.map(function(p,i){
    var tot=(p.temas||[]).length, dados=(p.temas||[]).filter(function(t){return t.dado;}).length;
    return '<div class="card tap" onclick="go(\'planDet\','+i+')"><div class="row"><div class="ico">📘</div><div class="gro"><b>'+esc(p.titulo)+'</b><small>'+esc(p.materia||'')+(p.grado?' · '+esc(p.grado):'')+' · '+dados+'/'+tot+' temas dados</small></div><span class="chev">›</span></div></div>';
  }).join('');
  body+='<button class="btn" onclick="go(\'planNew\')">+ Nuevo planeador</button>';
  return shell('Planeadores','', body, true);
}
function vPlanNew(){
  var body='<div class="card"><label>Nombre del planeador</label><input id="p_tit" placeholder="Lengua Castellana 3°">'+
    '<label>Materia</label><input id="p_mat" placeholder="Lengua Castellana">'+
    '<label>Grado (opcional)</label><input id="p_gra" placeholder="3°">'+
    '<label>DBA o estándar (MEN) — opcional</label><textarea id="p_dba" rows="2" placeholder="Ej.: DBA de Lenguaje 5° — produce textos atendiendo a propósito y destinatario"></textarea>'+
    '<button class="btn" onclick="addPlan()">Crear</button></div>';
  return shell('Nuevo planeador','', body, true);
}
function addPlan(){
  var t=(document.getElementById('p_tit').value||'').trim(); if(!t){ alert('Ponle un nombre'); return; }
  S.planeadores.push({titulo:t,materia:(document.getElementById('p_mat').value||'').trim(),grado:(document.getElementById('p_gra').value||'').trim(),dba:(document.getElementById('p_dba').value||'').trim(),temas:[]});
  save(); goBack();
}
function vPlanDet(){
  var i=cur().arg, p=(S.planeadores||[])[i]; if(!p) return resetTo('mas');
  var body='<div class="card"><b>'+esc(p.titulo)+'</b><br><small class="muted">'+esc(p.materia||'')+(p.grado?' · '+esc(p.grado):'')+'</small></div>';
  body+='<button class="btn line" onclick="pdfPlan('+i+')">🖨️ Imprimir / Guardar PDF</button>';
  body+='<div class="card"><label>📎 DBA / estándar (MEN)</label><textarea id="pl_dba_'+i+'" rows="2" placeholder="DBA o estándar que trabaja este planeador">'+esc(p.dba||'')+'</textarea><button class="btn sec" style="margin-top:6px" onclick="savePlanDba('+i+')">Guardar DBA</button><button class="btn line" style="margin-top:6px" onclick="go(\'dba\')">📘 Ver DBA del MEN</button></div>';
  if(p.guia) body+='<button class="btn sec" onclick="openPlanGuia('+i+')">📖 Guía didáctica</button>';
  (p.secciones||[]).forEach(function(s,si){ body+='<button class="btn sec" onclick="openPlanSec('+i+','+si+')">'+esc((s.ic?s.ic+' ':'📄 ')+(s.t||'Sección'))+'</button>'; });
  body+='<h3>Temas</h3>';
  if(!(p.temas||[]).length) body+='<p class="muted">Aún no hay temas. Agrégalos abajo.</p>';
  else body+=p.temas.map(function(t,j){
    return '<div class="card"><div class="row"><div class="gro" style="'+(t.dado?'text-decoration:line-through;opacity:.6':'')+'"><b>'+esc(t.t)+'</b></div><button class="btn '+(t.dado?'sec':'')+'" style="width:auto;padding:8px 12px;margin:0" onclick="toggleTema('+i+','+j+')">'+(t.dado?'✓ Dado':'Marcar')+'</button></div></div>';
  }).join('');
  body+='<div class="card"><label>Nuevo tema</label><input id="t_new" placeholder="Los sustantivos"><button class="btn" onclick="addTema('+i+')">Agregar tema</button></div>';
  return shell('Planeador','', body, true);
}
function savePlanDba(i){ var el=document.getElementById('pl_dba_'+i); if(!el||!S.planeadores[i]) return; S.planeadores[i].dba=(el.value||'').trim(); save(); render(); }
function addTema(i){ var v=(document.getElementById('t_new').value||'').trim(); if(!v) return; S.planeadores[i].temas.push({t:v,dado:false}); save(); render(); }
function toggleTema(i,j){ var t=S.planeadores[i].temas[j]; t.dado=!t.dado; save(); render(); }

/* ----- Evidencias (cámara a carpeta visible) ----- */
function evPerm(){ try{ return NB.inboxState ? NB.inboxState()==='ok' : false; }catch(e){ return false; } }
function vEvidencias(){
  var body='';
  if(!evPerm()){
    body+='<div class="card empty"><div class="big">📸</div><b>Permiso de archivos</b><p class="muted">Para guardar las fotos en una carpeta visible del teléfono, Égida necesita permiso de acceso a archivos.</p><button class="btn" onclick="NB.inboxAsk&&NB.inboxAsk()">Dar permiso</button><button class="btn line" onclick="render()">Ya lo di</button></div>';
    return shell('Evidencias','Para tu evaluación de desempeño', body, true);
  }
  var fold=[]; try{ fold=JSON.parse(NB.evFolders?NB.evFolders():'[]'); }catch(e){}
  var dir=''; try{ dir=NB.evDir?NB.evDir():''; }catch(e){}
  body+='<div class="note">📁 Tus fotos quedan en <b>'+esc(dir||'EGIDA/Evidencias')+'</b>. A fin de periodo conectas el celular al PC y ya están organizadas.</div>';
  if(!fold.length) body+='<div class="card empty"><div class="big">📸</div>Crea una carpeta (por ejemplo "Día del idioma 3°") y toma fotos dentro.</div>';
  else body+=fold.map(function(f){
    return '<div class="card tap" onclick="go(\'evFolder\','+JSON.stringify(f.name).replace(/"/g,'&quot;')+')"><div class="row"><div class="ico">📂</div><div class="gro"><b>'+esc(f.name)+'</b><small>'+f.count+' foto'+(f.count===1?'':'s')+'</small></div><span class="chev">›</span></div></div>';
  }).join('');
  body+='<button class="btn" onclick="newEvFolder()">+ Nueva carpeta</button>';
  return shell('Evidencias','Para tu evaluación de desempeño', body, true);
}
function newEvFolder(){ var n=prompt('Nombre de la carpeta (p. ej. "Izada de bandera 4°")'); if(!n) return; if(NB.evCreateFolder) NB.evCreateFolder(n); render(); }
function vEvFolder(){
  var name=cur().arg;
  var body='<button class="btn" onclick="NB.evCapture&&NB.evCapture('+JSON.stringify(name).replace(/"/g,'&quot;')+')">📷 Tomar foto</button>';
  var fold=[]; try{ fold=JSON.parse(NB.evFolders?NB.evFolders():'[]'); }catch(e){}
  var f=fold.filter(function(x){return x.name===name;})[0];
  var n=f?f.count:0;
  body+='<div class="card center"><div style="font-size:40px">🖼️</div><b>'+n+' foto'+(n===1?'':'s')+'</b><p class="muted">Guardadas en esta carpeta. Ábrelas desde la galería o pásalas al PC.</p></div>';
  return shell(esc(name),'Toca "Tomar foto" para agregar', body, true);
}

/* ----- Acudientes (sin guardarlos en el celular) ----- */
function vAcudientes(){
  var body='<div class="note">🔒 Guardas el número aquí dentro, <b>sin agregarlo a tus contactos</b>: los papás no ven tus estados de WhatsApp.</div>';
  var a=S.acudientes||[];
  if(!a.length) body+='<div class="card empty"><div class="big">👨‍👩‍👧</div>Agrega a los acudientes con los que te comunicas.</div>';
  else body+=a.map(function(x,i){
    return '<div class="card tap" onclick="go(\'acuSend\','+i+')"><div class="row"><div class="ico">👤</div><div class="gro"><b>'+esc(x.est||'(estudiante)')+'</b><small>'+esc(x.acu||'Acudiente')+(x.grado?' · '+esc(x.grado):'')+'</small></div><span class="chev">›</span></div></div>';
  }).join('');
  body+='<button class="btn" onclick="go(\'acuNew\')">+ Agregar acudiente</button>';
  if((S.comunicaciones||[]).length) body+='<button class="btn line" onclick="go(\'acuReg\')">Registro de comunicaciones ('+S.comunicaciones.length+')</button>';
  return shell('Acudientes','Escríbeles sin dar tu WhatsApp', body, true);
}
function vAcuNew(){
  var body='<div class="card"><label>Estudiante</label><input id="a_est" placeholder="Nombre del estudiante">'+
   '<label>Acudiente</label><input id="a_acu" placeholder="Mamá / Papá / nombre">'+
   '<label>Celular (solo números)</label><input id="a_tel" type="tel" inputmode="numeric" placeholder="3001234567">'+
   '<label>Grado (opcional)</label><input id="a_gra" placeholder="3°">'+
   '<button class="btn" onclick="addAcu()">Guardar</button></div>';
  return shell('Nuevo acudiente','', body, true);
}
function addAcu(){
  var tel=(document.getElementById('a_tel').value||'').replace(/\D/g,'');
  var est=(document.getElementById('a_est').value||'').trim();
  if(!est){ alert('Escribe el estudiante'); return; }
  if(tel.length<7){ alert('Revisa el número'); return; }
  S.acudientes.push({est:est,acu:(document.getElementById('a_acu').value||'').trim(),tel:tel,grado:(document.getElementById('a_gra').value||'').trim()});
  save(); goBack();
}
function waNum(tel){ var n=(tel||'').replace(/\D/g,''); if(n.length===10 && n[0]==='3') n='57'+n; return n; }
function fill(tpl,x){ return (tpl||'').replace(/\{estudiante\}/g,x.est||'').replace(/\{acudiente\}/g,x.acu||'acudiente'); }
function vAcuSend(){
  var i=cur().arg, x=(S.acudientes||[])[i]; if(!x) return resetTo('mas');
  window._acuI=i;
  var opts=(S.plantillas||[]).map(function(p,j){ return '<option value="'+j+'">'+esc(p.t)+'</option>'; }).join('');
  var first=fill((S.plantillas[0]||{}).m,x);
  var body='<div class="card"><b>'+esc(x.est)+'</b> <small class="muted">· '+esc(x.acu||'')+'</small>'+
   '<label>Tipo de mensaje</label><select id="a_tpl" onchange="acuTpl()">'+opts+'</select>'+
   '<label>Mensaje (puedes editarlo)</label><textarea id="a_msg" rows="6">'+esc(first)+'</textarea>'+
   '<button class="btn" onclick="acuWa()">Enviar por WhatsApp</button>'+
   '<button class="btn line" onclick="delAcu('+i+')" style="color:var(--danger)">Quitar acudiente</button></div>';
  return shell('Escribir a '+esc(x.acu||'acudiente'),'', body, true);
}
function acuTpl(){ var x=S.acudientes[window._acuI]; var j=+document.getElementById('a_tpl').value; document.getElementById('a_msg').value=fill((S.plantillas[j]||{}).m,x); }
function acuWa(){
  var x=S.acudientes[window._acuI]; var msg=(document.getElementById('a_msg').value||'').trim(); if(!msg) return;
  var tipo=(S.plantillas[+document.getElementById('a_tpl').value]||{}).t||'Mensaje';
  var num=waNum(x.tel);
  try{ NB.open && NB.open('https://wa.me/'+num+'?text='+encodeURIComponent(msg)); }catch(e){}
  S.comunicaciones.unshift({f:new Date().toISOString().slice(0,10), est:x.est, acu:x.acu, tipo:tipo}); save();
}
function delAcu(i){ if(confirm('¿Quitar este acudiente?')){ S.acudientes.splice(i,1); save(); resetTo('mas'); go('acudientes'); } }
function vAcuReg(){
  var body='';
  var c=S.comunicaciones||[];
  if(!c.length) body+='<div class="empty">Aún no has enviado mensajes.</div>';
  else body+=c.map(function(r){ return '<div class="card"><div class="row"><div class="ico">✅</div><div class="gro"><b>'+esc(r.tipo)+' · '+esc(r.est)+'</b><small>'+esc(r.acu||'')+' · '+esc(r.f)+'</small></div></div></div>'; }).join('');
  return shell('Registro de comunicaciones','Queda constancia de a quién y cuándo', body, true);
}

/* ----- Biblioteca MEN (visor de PDF) ----- */
function vBiblioteca(){
  var body='';
  if(!evPerm()){
    body+='<div class="card empty"><div class="big">📚</div><b>Permiso de archivos</b><p class="muted">Para leer los documentos del MEN guardados en tu teléfono, Égida necesita permiso de acceso a archivos.</p><button class="btn" onclick="NB.inboxAsk&&NB.inboxAsk()">Dar permiso</button><button class="btn line" onclick="render()">Ya lo di</button></div>';
    return shell('Biblioteca MEN','Documentos oficiales sin internet', body, true);
  }
  var lib=[]; try{ lib=JSON.parse(NB.libTree?NB.libTree():'[]'); }catch(e){}
  if(!lib.length){
    body+='<div class="card empty"><div class="big">📚</div><b>Aún no hay documentos</b><p class="muted">Copia la carpeta <b>EGIDA/Biblioteca</b> (DBA, mallas, lineamientos y estándares del MEN) a tu teléfono y aparecerán aquí, organizados por área.</p></div>';
    return shell('Biblioteca MEN','Documentos oficiales sin internet', body, true);
  }
  body+='<div class="note">📖 Documentos oficiales del Ministerio de Educación. Tócalos para abrirlos.</div>';
  body+=lib.map(function(g,i){
    var n=g.pdfs.length;
    return '<div class="card tap" onclick="go(\'libGroup\','+i+')"><div class="row"><div class="ico">📁</div><div class="gro"><b>'+esc(g.name)+'</b><small>'+n+' documento'+(n===1?'':'s')+'</small></div><span class="chev">›</span></div></div>';
  }).join('');
  window._lib=lib;
  return shell('Biblioteca MEN','Documentos oficiales sin internet', body, true);
}
function vLibGroup(){
  var g=(window._lib||[])[cur().arg]; if(!g) return resetTo('mas');
  var body='<input class="search" placeholder="Buscar documento…" oninput="libFilter(this.value)"><div id="libList">'+libRows(g.pdfs)+'</div>';
  window._libG=g;
  return shell(esc(g.name),'', body, true);
}
function libRows(pdfs){
  if(!pdfs.length) return '<div class="empty">Sin resultados.</div>';
  return pdfs.map(function(d){
    return '<div class="card tap" onclick="NB.openDoc&&NB.openDoc('+JSON.stringify(d.p).replace(/"/g,'&quot;')+')"><div class="row"><div class="ico">📄</div><div class="gro"><b>'+esc(d.t)+'</b></div><span class="chev">›</span></div></div>';
  }).join('');
}
function libFilter(q){ q=(q||'').toLowerCase(); var r=window._libG.pdfs.filter(function(d){return d.t.toLowerCase().indexOf(q)>=0;}); var b=document.getElementById('libList'); if(b) b.innerHTML=libRows(r); }

/* ----- Mis planillas de notas (Excel del profe) ----- */
function fmtKB(n){ return n>=1048576?(Math.round(n/104857.6)/10)+' MB':Math.max(1,Math.round(n/1024))+' KB'; }
function vNotas(){
  var list=[]; try{ list=JSON.parse(NB.notasList?NB.notasList():'[]'); }catch(e){}
  window._notas=list;
  var body=''; if(window._notasMsg){ body+='<div class="note">'+esc(window._notasMsg)+'</div>'; window._notasMsg=null; }
  body+='<div class="note">📊 Trae tu planilla de Excel una vez. Luego la abres aquí con un toque, la llenas en tu app de Excel y se guarda sola en el mismo archivo. La app deja una copia de respaldo.</div>';
  if(!list.length) body+='<div class="empty">Aún no has traído ninguna planilla.</div>';
  else body+=list.map(function(f,i){ return '<div class="card"><div class="row"><div class="ico">📈</div><div class="gro"><b>'+esc(f.name)+'</b><small>'+fmtKB(f.size)+' · '+new Date(f.modified).toLocaleDateString()+'</small></div></div><div style="margin-top:6px"><button class="btn sec" style="width:auto;padding:8px 12px;margin:6px 8px 0 0" onclick="notasOpen('+i+')">📂 Abrir y llenar</button><button class="btn line" style="width:auto;padding:8px 12px;margin:6px 8px 0 0" onclick="notasBak('+i+')">💾 Respaldar</button><button class="btn line" style="width:auto;padding:8px 12px;margin:6px 0 0" onclick="notasDel('+i+')">🗑️ Quitar</button></div></div>'; }).join('');
  body+='<button class="btn" onclick="notasImport()">➕ Traer mi planilla (Excel)</button>';
  return shell('Mis planillas','Notas, asistencia… lo que uses en tu Excel', body, true);
}
function notasImport(){ try{ if(NB.notasImport){ window._notasMsg='⏳ Importando…'; NB.notasImport(); } else alert('Esta versión no permite traer planillas.'); }catch(e){} }
function notasOpen(i){ var f=(window._notas||[])[i]; if(f&&NB.notasOpen) NB.notasOpen(f.name); }
function notasBak(i){ var f=(window._notas||[])[i]; if(f&&NB.notasBackup){ window._notasMsg=NB.notasBackup(f.name)?'💾 Respaldo guardado en EGIDA/Notas/Copias.':'⚠️ No se pudo respaldar.'; render(); } }
function notasDel(i){ var f=(window._notas||[])[i]; if(f&&NB.notasDelete){ NB.notasDelete(f.name); render(); } }
window.egidaNotas=function(n){ window._notasMsg = n>0?'✅ Planilla guardada en la app. Ábrela para llenarla.':(n===-1?'⚠️ No se pudo traer la planilla.':'⚠️ No se pudo abrir. ¿Tienes una app de Excel instalada?'); render(); };

/* ----- Documentos institucionales ----- */
function docIco(n){ n=(n||'').toLowerCase(); if(/\.pdf$/.test(n))return '📕'; if(/\.docx?$/.test(n))return '📘'; if(/\.xlsx?|\.csv$/.test(n))return '📗'; if(/\.(png|jpe?g)$/.test(n))return '🖼️'; return '📄'; }
function vDocs(){
  var list=[]; try{ list=JSON.parse(NB.docsList?NB.docsList():'[]'); }catch(e){}
  window._docs=list;
  var body=''; if(window._docsMsg){ body+='<div class="note">'+esc(window._docsMsg)+'</div>'; window._docsMsg=null; }
  body+='<div class="note">📁 Guarda aquí los documentos del colegio (PEI, manual de convivencia, SIEE, formatos). Quedan en el equipo y los abres con un toque, sin buscar carpetas.</div>';
  if(!list.length) body+='<div class="empty">Aún no has traído ningún documento.</div>';
  else body+=list.map(function(f,i){ return '<div class="card"><div class="row"><div class="ico">'+docIco(f.name)+'</div><div class="gro"><b>'+esc(f.name)+'</b><small>'+fmtKB(f.size)+' · '+new Date(f.modified).toLocaleDateString()+'</small></div></div><div style="margin-top:6px"><button class="btn sec" style="width:auto;padding:8px 12px;margin:6px 8px 0 0" onclick="docsOpen('+i+')">📂 Abrir</button><button class="btn line" style="width:auto;padding:8px 12px;margin:6px 0 0" onclick="docsDel('+i+')">🗑️ Quitar</button></div></div>'; }).join('');
  body+='<button class="btn" onclick="docsImport()">➕ Traer un documento</button>';
  return shell('Documentos institucionales','PEI, manual, SIEE, formatos…', body, true);
}
function docsImport(){ try{ if(NB.docsImport){ window._docsMsg='⏳ Importando…'; NB.docsImport(); } else alert('Esta versión no permite traer documentos.'); }catch(e){} }
function docsOpen(i){ var f=(window._docs||[])[i]; if(f&&NB.docsOpen) NB.docsOpen(f.name); }
function docsDel(i){ var f=(window._docs||[])[i]; if(f&&NB.docsDelete){ NB.docsDelete(f.name); render(); } }
window.egidaDocs=function(n){ window._docsMsg = n>0?'✅ Documento guardado en la app.':(n===-1?'⚠️ No se pudo traer el documento.':'⚠️ No se pudo abrir. ¿Tienes una app para ese tipo de archivo?'); render(); };

/* ----- Módulos importables ----- */
function loadModulos(){
  var out=[];
  try{ var idx=JSON.parse(NB.asset('modulos/index.json')); idx.forEach(function(e){ try{ var m=JSON.parse(NB.asset('modulos/'+e.f)); m._src='incluido'; out.push(m); }catch(_){} }); }catch(e){}
  try{ var ext=JSON.parse(NB.modFolder?NB.modFolder():'[]'); ext.forEach(function(m){ m._src='teléfono'; out.push(m); }); }catch(e){}
  return out;
}
var NIVELES={ primaria:['Transición','1°','2°','3°','4°','5°'], bachillerato:['6°','7°','8°','9°','10°','11°'] };
var GRADO_ORDEN=NIVELES.primaria.concat(NIVELES.bachillerato);
var _nivel=null, _grado=null;
function setNivel(n){ _nivel=n; _grado=null; render(); }
function setGrado(g){ _grado=g; render(); }
/* icono por materia (según su nombre) */
function matIco(mat){ var m=(mat||'').toLowerCase();
  if(/icfes|saber/.test(m)) return '🎯';
  if(/paz/.test(m)) return '🤝';
  if(/socioemoc|emocional/.test(m)) return '💗';
  if(/educaci[óo]n f[íi]sica|ed\.? *f[íi]sica|deporte/.test(m)) return '⚽';
  if(/lengua|castellan|espa[ñn]ol|lectura/.test(m)) return '📖';
  if(/matem[áa]t/.test(m)) return '🔢';
  if(/qu[íi]mica/.test(m)) return '⚗️';
  if(/f[íi]sica/.test(m)) return '🧲';
  if(/natural|biolog/.test(m)) return '🔬';
  if(/social|historia|geograf/.test(m)) return '🌎';
  if(/ingl[ée]s|english/.test(m)) return '🔤';
  if(/[ée]tica|valores/.test(m)) return '⚖️';
  if(/filosof/.test(m)) return '🧠';
  if(/art[íi]stic|arte|m[úu]sica/.test(m)) return '🎨';
  if(/religi/.test(m)) return '🕊️';
  if(/tecnolog|inform[áa]t|computa/.test(m)) return '💻';
  if(/econ[óo]m|pol[íi]tic/.test(m)) return '🏛️';
  return '📦';
}
var MAT_ORDEN=['lengua','matem','natural','social','ingl','[ée]tica','filosof','qu[íi]mica','f[íi]sica','art','educaci[óo]n f','religi','tecnolog','econ','paz','socioemoc','icfes'];
function matRank(mat){ var m=(mat||'').toLowerCase(); for(var i=0;i<MAT_ORDEN.length;i++){ if(new RegExp(MAT_ORDEN[i]).test(m)) return i; } return 50; }
function importZip(){ try{ if(NB.pickZip){ window._zipMsg='⏳ Importando…'; NB.pickZip(); } else alert('Esta versión no permite importar .zip.'); }catch(e){} }
window.egidaZip=function(n){
  if(n>0) window._zipMsg='✅ '+n+' módulo'+(n===1?'':'s')+' importado'+(n===1?'':'s')+'. Ya aparecen abajo.';
  else if(n===0) window._zipMsg='⚠️ El .zip no tenía módulos (.json) válidos.';
  else window._zipMsg='⚠️ No se pudo importar el .zip.';
  _nivel=null; render();
};
function zipBtn(){ return '<button class="btn" onclick="importZip()">📥 Importar paquete .zip</button>'; }
function zipNote(){ var m=window._zipMsg; window._zipMsg=null; return m?'<div class="note">'+esc(m)+'</div>':''; }
function vModulos(){
  var ms=loadModulos();
  if(!ms.length){ return shell('Módulos','', zipNote()+'<div class="empty">Aún no hay módulos. Toca abajo para importar un paquete .zip (Primaria o un área de Bachillerato).</div>'+zipBtn(), true); }
  window._mods=ms;
  if(!_nivel){
    var b=zipNote()+presBanner()+'<div class="note">📦 Planeadores y guías por grado y área, según los DBA y Mallas del MEN. Elige el nivel:</div>';
    if(presNivel('primaria')) b+='<div class="card tap" onclick="setNivel(\'primaria\')"><div class="row"><div class="ico">🧒</div><div class="gro"><b>Primaria</b><small>Transición a 5°</small></div><span class="chev">›</span></div></div>';
    if(presNivel('bachillerato')) b+='<div class="card tap" onclick="setNivel(\'bachillerato\')"><div class="row"><div class="ico">🎓</div><div class="gro"><b>Bachillerato</b><small>6° a 11° · con preparación ICFES en 10° y 11°</small></div><span class="chev">›</span></div></div>';
    b+='<div class="card tap" onclick="go(\'progreso\')"><div class="row"><div class="ico">🏆</div><div class="gro"><b>Mi progreso</b><small>Medallas y metas logradas por materia</small></div><span class="chev">›</span></div></div>';
    b+=zipBtn();
    return shell('Módulos','Elige primaria o bachillerato', b, true);
  }
  var orden=NIVELES[_nivel]||GRADO_ORDEN;
  var nivTxt=_nivel==='primaria'?'Primaria':'Bachillerato';
  // paso 2: elegir grado
  if(!_grado){
    var body='<div class="card tap" onclick="setNivel(null)"><div class="row"><div class="ico">↩️</div><div class="gro"><b>Cambiar nivel</b><small>'+nivTxt+'</small></div></div></div>';
    body+='<div class="note">Elige el grado para ver sus materias.</div><div class="grid2">';
    body+=orden.filter(function(g){ return presGrado(g); }).map(function(g){
      var n=ms.filter(function(m){ return m.grado===g && presMateria(m.materia); }).length;
      return '<div class="card tap" onclick="setGrado('+JSON.stringify(g).replace(/"/g,'&quot;')+')"><div class="ico">🎓</div><b>'+esc(g)+'</b><small class="muted">'+n+' materia'+(n===1?'':'s')+'</small></div>';
    }).join('')+'</div>';
    return shell('Módulos', nivTxt+' · elige el grado', body, true);
  }
  // paso 3: materias de ese grado
  var body='<div class="card tap" onclick="setGrado(null)"><div class="row"><div class="ico">↩️</div><div class="gro"><b>Cambiar grado</b><small>'+nivTxt+' · '+esc(_grado)+'</small></div></div></div>';
  var lst=[]; ms.forEach(function(m,i){ if(m.grado===_grado && presMateria(m.materia)) lst.push({m:m,i:i}); });
  lst.sort(function(a,b){ return matRank(a.m.materia)-matRank(b.m.materia); });
  if(!lst.length) body+='<div class="empty">Aún no hay materias importadas para '+esc(_grado)+'.</div>';
  body+=lst.map(function(o){ var m=o.m, np=(m.planeadores||[]).length;
    return '<div class="card tap" onclick="go(\'modDet\','+o.i+')"><div class="row"><div class="ico">'+matIco(m.materia)+'</div><div class="gro"><b>'+esc(m.materia||m.titulo)+'</b><small>'+np+' período'+(np===1?'':'s')+(m._src==='teléfono'?' · de tu teléfono':'')+'</small></div><span class="chev">›</span></div></div>';
  }).join('');
  return shell('Módulos', nivTxt+' · '+esc(_grado), body, true);
}
/* ----- Progreso y medallas ----- */
function modKey(m){ return m.id||m.titulo||''; }
function insignia(m){ if((m.id||'').indexOf('in_')===0){ var mt=(m.titulo||'').match(/\(([^\s)]+)/); if(mt) return mt[1]; } return '🏅'; }
function logros(m){ var k=modKey(m), done=0, tot=(m.planeadores||[]).length; (m.planeadores||[]).forEach(function(p,i){ if(S.progreso&&S.progreso[k+':'+i]) done++; }); return {done:done,tot:tot}; }
function toggleLogro(mi,pi){ var m=(window._mods||[])[mi]; if(!m) return; if(!S.progreso) S.progreso={}; var k=modKey(m)+':'+pi; S.progreso[k]=!S.progreso[k]; save(); render(); }
function barra(done,tot){ var pct=tot?Math.round(done*100/tot):0; return '<div style="background:rgba(128,128,128,.25);border-radius:8px;height:10px;overflow:hidden;margin:6px 0"><div style="height:100%;width:'+pct+'%;background:#36b37e;transition:width .3s"></div></div>'; }
function medalla(m){ var l=logros(m); var full=l.tot&&l.done>=l.tot; return '<span style="font-size:1.4em;filter:'+(full?'none':'grayscale(1) opacity(.4)')+'">'+insignia(m)+'</span>'; }

function vModDet(){
  var mi=cur().arg; var m=(window._mods||[])[mi]; if(!m) return resetTo('mas');
  var pls=m.planeadores||[]; var l=logros(m); var full=l.tot&&l.done>=l.tot;
  var body='<div class="card"><div class="row"><div class="ico">'+insignia(m)+'</div><div class="gro"><b>'+esc(m.titulo||'Módulo')+'</b><small>'+esc(m.materia||'')+(m.grado?' · '+esc(m.grado):'')+'</small></div></div>'+(m.fuente?'<p class="muted" style="margin:6px 0 0">'+esc(m.fuente)+'</p>':'')+'</div>';
  body+='<div class="card"><b>Mi progreso</b> · '+l.done+'/'+l.tot+' logros '+(full?'<b style="color:#36b37e">¡Insignia ganada! '+insignia(m)+'</b>':'')+barra(l.done,l.tot)+'<small class="muted">Marca "Ya lo logré" en cada período cuando el estudiante alcance su meta.</small></div>';
  body+='<h3>Períodos y metas</h3>';
  body+=pls.map(function(p,pi){ var nt=(p.temas||[]).length; var done=S.progreso&&S.progreso[modKey(m)+':'+pi];
    var g='';
    if(p.cando) g+='<p class="note" style="margin:8px 0 2px">🎯 <b>Meta:</b> '+esc(p.cando)+'</p>';
    if(p.guia) g+='<button class="btn sec" style="width:auto;padding:8px 8px 0 0;margin:8px 8px 0 0" onclick="openModGuia('+mi+','+pi+')">📖 Ver guía didáctica</button>';
    (p.secciones||[]).forEach(function(s,si){ g+='<button class="btn sec" style="width:auto;padding:8px 12px;margin:8px 8px 0 0" onclick="openModSec('+mi+','+pi+','+si+')">'+esc((s.ic?s.ic+' ':'📄 ')+(s.t||'Sección'))+'</button>'; });
    g+='<button class="btn '+(done?'':'line')+'" style="margin-top:10px" onclick="toggleLogro('+mi+','+pi+')">'+(done?'✅ Logrado (quitar)':'🎯 Ya lo logré')+'</button>';
    return '<div class="card"><div class="row"><div class="ico">'+(done?'✅':'📘')+'</div><div class="gro"><b>'+esc(p.titulo)+'</b><small>'+nt+' tema'+(nt===1?'':'s')+'</small></div></div>'+g+'</div>'; }).join('')||'<p class="muted">Sin planeadores.</p>';
  body+='<button class="btn" onclick="importMod('+mi+')">Importar a mis planeadores</button>';
  return shell('Módulo','', body, true);
}
function vProgreso(){
  var ms=loadModulos(); window._mods=ms;
  if(!ms.length) return shell('Mi progreso','', '<div class="empty">Importa módulos para ver el progreso.</div>', true);
  var groups={}; ms.forEach(function(m,i){ var g=m.grado||'Otros'; (groups[g]=groups[g]||[]).push({m:m,i:i}); });
  var keys=Object.keys(groups).sort(function(a,b){var ia=GRADO_ORDEN.indexOf(a),ib=GRADO_ORDEN.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib);});
  var totD=0,totT=0; ms.forEach(function(m){var l=logros(m);totD+=l.done;totT+=l.tot;});
  var body='<div class="card"><b>🏆 Progreso general</b> · '+totD+'/'+totT+' logros'+barra(totD,totT)+'<small class="muted">Cada materia da una insignia al completar todas sus metas.</small></div>';
  keys.forEach(function(g){ body+='<h3>'+esc(g)+'</h3>';
    body+=groups[g].map(function(o){ var m=o.m,l=logros(m),full=l.tot&&l.done>=l.tot;
      return '<div class="card tap" onclick="go(\'modDet\','+o.i+')"><div class="row"><div class="ico">'+medalla(m)+'</div><div class="gro"><b>'+esc(m.materia||m.titulo)+'</b><small>'+l.done+'/'+l.tot+' logros'+(full?' · ¡completo!':'')+'</small>'+barra(l.done,l.tot)+'</div><span class="chev">›</span></div></div>'; }).join('');
  });
  return shell('Mi progreso','Medallas por materia y grado', body, true);
}

/* ----- Calendario escolar ----- */
var CAL_TIPOS=[['Período','📘'],['Festivo','🎉'],['Entrega','📝'],['Evaluación','✅'],['Reunión','👥'],['Actividad','🎨'],['Otro','📌']];
function calIco(t){ for(var i=0;i<CAL_TIPOS.length;i++) if(CAL_TIPOS[i][0]===t) return CAL_TIPOS[i][1]; return '📌'; }
function fmtFecha(iso){ if(!iso) return ''; var p=(''+iso).split('-'); return p.length===3? p[2]+'/'+p[1]+'/'+p[0] : iso; }
function hoyISO(){ var d=new Date(), m=d.getMonth()+1, da=d.getDate(); return d.getFullYear()+'-'+(m<10?'0':'')+m+'-'+(da<10?'0':'')+da; }
function diasA(iso){ var h=hoyISO(); if(iso===h) return 'Hoy'; var a=new Date(iso+'T00:00:00'), b=new Date(h+'T00:00:00'), d=Math.round((a-b)/86400000); if(d===1) return 'Mañana'; if(d>1) return 'en '+d+' días'; if(d===-1) return 'ayer'; return 'hace '+(-d)+' días'; }
function calRow(e){ var idx=S.calendario.indexOf(e);
  return '<div class="card"><div class="row"><div class="ico">'+calIco(e.tipo)+'</div><div class="gro"><b>'+esc(e.titulo||e.tipo||'Evento')+'</b><small>'+fmtFecha(e.fecha)+' · '+esc(e.tipo||'')+' · '+diasA(e.fecha)+'</small>'+(e.nota?'<p class="muted" style="margin:4px 0 0">'+esc(e.nota)+'</p>':'')+'</div><button class="back" style="color:var(--danger)" onclick="delCal('+idx+')">Quitar</button></div>'+
    '<div class="row" style="gap:8px;margin-top:10px;align-items:center"><span style="font-size:18px">🔔</span><select onchange="setCalAviso('+idx+',this.value)" style="flex:1;margin:0">'+avisoOpts(e.aviso)+'</select></div>'+
    '<button class="btn line" style="margin-top:8px" onclick="calFromCal('+idx+')">📅 Añadir a Google Calendar</button></div>';
}
function vCalendario(){
  var hoy=hoyISO();
  var evs=(S.calendario||[]).slice().sort(function(a,b){ return (a.fecha||'').localeCompare(b.fecha||''); });
  var body='<button class="btn" onclick="go(\'calNew\')">+ Agregar evento</button>';
  if(!evs.length){ body+='<div class="card empty"><div class="big">🗓️</div>Registra las fechas del colegio: períodos, festivos, entregas, reuniones y actividades.</div>'; return shell('Calendario escolar','Fechas importantes del colegio', body, true); }
  var prox=evs.filter(function(e){ return (e.fecha||'')>=hoy; });
  var pas=evs.filter(function(e){ return (e.fecha||'')<hoy; }).reverse();
  body+='<h3>Próximos</h3>'+(prox.length? prox.map(calRow).join('') : '<p class="muted">Sin eventos próximos.</p>');
  if(pas.length) body+='<h3 style="margin-top:14px">Pasados</h3>'+pas.map(calRow).join('');
  return shell('Calendario escolar','Fechas importantes del colegio', body, true);
}
function vCalNew(){
  var opts=CAL_TIPOS.map(function(t){ return '<option>'+t[0]+'</option>'; }).join('');
  var body='<div class="card">'+
    '<label>Fecha</label><input id="c_fec" type="date" value="'+hoyISO()+'">'+
    '<label>Tipo</label><select id="c_tipo">'+opts+'</select>'+
    '<label>Título</label><input id="c_tit" placeholder="Entrega de notas 2° período">'+
    '<label>Nota (opcional)</label><input id="c_nota" placeholder="Detalle o lugar">'+
    '<label>Recordatorio</label><select id="c_av">'+avisoOpts('')+'</select>'+
    '<button class="btn" onclick="addCal()">Guardar</button></div>';
  return shell('Nuevo evento','', body, true);
}
function addCal(){
  var fec=(document.getElementById('c_fec').value||'').trim(), tit=(document.getElementById('c_tit').value||'').trim();
  if(!fec){ alert('Elige la fecha'); return; }
  if(!tit){ alert('Escribe el título'); return; }
  var av=document.getElementById('c_av').value;
  S.calendario.push({fecha:fec, tipo:document.getElementById('c_tipo').value, titulo:tit, nota:(document.getElementById('c_nota').value||'').trim(), aviso:(av===''?null:parseInt(av))});
  save(); syncAvisos(); goBack();
}
function delCal(i){ if(confirm('¿Quitar este evento?')){ S.calendario.splice(i,1); save(); syncAvisos(); render(); } }

/* ---------- Recordatorios (notificaciones locales) + Google Calendar ---------- */
var AVISOS=[['','Sin recordatorio'],['0','El mismo día (7:00 a. m.)'],['1','1 día antes'],['2','2 días antes'],['3','3 días antes'],['7','1 semana antes']];
function avisoOpts(val){ val=(val==null?'':''+val); return AVISOS.map(function(a){ return '<option value="'+a[0]+'"'+(a[0]===val?' selected':'')+'>'+a[1]+'</option>'; }).join(''); }
function restaDias(iso,n){ var d=new Date(iso+'T00:00:00'); d.setDate(d.getDate()-(parseInt(n)||0)); var m=d.getMonth()+1, da=d.getDate(); return d.getFullYear()+'-'+(m<10?'0':'')+m+'-'+(da<10?'0':'')+da; }
// Arma la agenda de avisos (eventos del calendario + reuniones con recordatorio) y la entrega al nativo,
// que la muestra a las 7:00 a. m. del día que toca, aunque la app esté cerrada.
function syncAvisos(){ if(!NB.setAlerts) return; var hoy=hoyISO(), ag=[];
  (S.calendario||[]).forEach(function(e){ if(e.aviso==null||e.aviso===''||!e.fecha) return; var rd=restaDias(e.fecha,e.aviso); if(rd<hoy) return; ag.push({d:rd,h:'07:00',g:'cal',n:'Recordatorios',t:calIco(e.tipo)+' '+(e.titulo||e.tipo||'Evento')+' — '+fmtFecha(e.fecha)}); });
  (S.reuniones||[]).forEach(function(r){ if(r.aviso==null||r.aviso===''||!r.fecha) return; var rd=restaDias(r.fecha,r.aviso); if(rd<hoy) return; ag.push({d:rd,h:'07:00',g:'cal',n:'Recordatorios',t:reuIco(r.tipo)+' '+(r.titulo||r.tipo||'Reunión')+' — '+fmtFecha(r.fecha)}); });
  (S.pendientes||[]).forEach(function(t){ if(t.hecho||t.aviso==null||t.aviso===''||!t.fecha) return; var rd=restaDias(t.fecha,t.aviso); if(rd<hoy) return; ag.push({d:rd,h:'07:00',g:'cal',n:'Recordatorios',t:'✅ Pendiente: '+(t.txt||'')+' — '+fmtFecha(t.fecha)}); });
  // Aviso periódico de respaldo: 14 días después del último (o desde hoy si nunca se ha hecho).
  var ndr=restaDias(S.ultimoRespaldo||hoy,-14); if(ndr>=hoy) ag.push({d:ndr,h:'09:00',g:'cal',n:'Recordatorios',t:'💾 Haz una copia de seguridad de Égida y guárdala en Drive'});
  try{ NB.setAlerts(JSON.stringify(ag)); }catch(e){}
}
function setCalAviso(i,v){ var e=S.calendario[i]; if(!e) return; e.aviso=(v===''?null:parseInt(v)); save(); syncAvisos(); }
function calTo(title,desc,iso){ if(!iso){ alert('Este evento no tiene fecha.'); return; } if(NB.calAdd){ try{ NB.calAdd(title||'',desc||'',iso); }catch(e){} } else { alert('No disponible en esta versión.'); } }
function calFromCal(i){ var e=S.calendario[i]; if(!e) return; calTo(e.titulo||e.tipo, (e.tipo||'')+(e.nota?' · '+e.nota:''), e.fecha); }
function calFromReu(i){ var r=S.reuniones[i]; if(!r) return; calTo(r.titulo||r.tipo, 'Reunión'+(r.tipo?' · '+r.tipo:'')+(r.agenda?'\n\nAgenda:\n'+r.agenda:''), r.fecha); }

/* ---------- Reuniones (agenda + acta) ---------- */
var REU_TIPOS=[['General','👥'],['Consejo','🏛️'],['Área','📚'],['Padres','👨‍👩‍👧'],['Comisión','📋'],['Otra','📌']];
function reuIco(t){ for(var i=0;i<REU_TIPOS.length;i++) if(REU_TIPOS[i][0]===t) return REU_TIPOS[i][1]; return '👥'; }
function vReuniones(){
  var hoy=hoyISO();
  var rs=(S.reuniones||[]).slice().sort(function(a,b){ return (b.fecha||'').localeCompare(a.fecha||''); });
  var body='<button class="btn" onclick="go(\'reuNew\')">+ Nueva reunión</button>';
  if(!rs.length){ body+='<div class="card empty"><div class="big">👥</div>Guarda tus reuniones: la agenda de lo que se va a tratar y el acta con lo que se acordó.</div>'; return shell('Reuniones','Agenda y actas', body, true); }
  function row(r){ var idx=S.reuniones.indexOf(r); return '<div class="card tap" onclick="go(\'reuDet\','+idx+')"><div class="row"><div class="ico">'+reuIco(r.tipo)+'</div><div class="gro"><b>'+esc(r.titulo||r.tipo)+'</b><small>'+fmtFecha(r.fecha)+' · '+esc(r.tipo||'')+(r.acta?' · con acta':'')+'</small></div><span class="chev">›</span></div></div>'; }
  var prox=rs.filter(function(r){ return (r.fecha||'')>=hoy; }).reverse();
  var pas=rs.filter(function(r){ return (r.fecha||'')<hoy; });
  if(prox.length) body+='<h3>Próximas</h3>'+prox.map(row).join('');
  if(pas.length) body+='<h3 style="margin-top:14px">Anteriores</h3>'+pas.map(row).join('');
  return shell('Reuniones','Agenda y actas', body, true);
}
function vReunionNew(){
  var opts=REU_TIPOS.map(function(t){ return '<option>'+t[0]+'</option>'; }).join('');
  var body='<div class="card">'+
    '<label>Fecha</label><input id="r_fec" type="date" value="'+hoyISO()+'">'+
    '<label>Tipo</label><select id="r_tipo">'+opts+'</select>'+
    '<label>Título</label><input id="r_tit" placeholder="Reunión de área — Matemáticas">'+
    '<label>Agenda (qué se va a tratar)</label><textarea id="r_age" rows="5" placeholder="1. ...&#10;2. ..."></textarea>'+
    '<label>Recordatorio</label><select id="r_av">'+avisoOpts('1')+'</select>'+
    '<button class="btn" onclick="addReunion()">Guardar</button></div>';
  return shell('Nueva reunión','', body, true);
}
function addReunion(){
  var t=(document.getElementById('r_tit').value||'').trim(); if(!t){ alert('Escribe el título'); return; }
  var av=document.getElementById('r_av').value;
  S.reuniones.push({id:uid(),fecha:document.getElementById('r_fec').value,tipo:document.getElementById('r_tipo').value,titulo:t,agenda:(document.getElementById('r_age').value||'').trim(),acta:'',acuerdos:'',aviso:(av===''?null:parseInt(av))});
  save(); syncAvisos(); goBack();
}
function vReunion(){
  var idx=cur().arg; var r=(S.reuniones||[])[idx]; if(!r){ return shell('Reunión','', '<p class="muted">No encontrada.</p>', true); }
  var body='<div class="card"><div class="row"><div class="ico">'+reuIco(r.tipo)+'</div><div class="gro"><b>'+esc(r.titulo)+'</b><small>'+fmtFecha(r.fecha)+' · '+esc(r.tipo||'')+'</small></div></div></div>';
  body+='<div class="card"><label>Agenda (qué se va a tratar)</label><textarea id="rd_age" rows="5">'+esc(r.agenda||'')+'</textarea>'+
    '<label>Acta (qué se trató)</label><textarea id="rd_acta" rows="6" placeholder="Resumen de lo que se habló…">'+esc(r.acta||'')+'</textarea>'+
    '<label>Acuerdos y compromisos</label><textarea id="rd_acu" rows="4" placeholder="Quién hace qué y para cuándo…">'+esc(r.acuerdos||'')+'</textarea>'+
    '<label>Recordatorio</label><select id="rd_av">'+avisoOpts(r.aviso)+'</select>'+
    '<button class="btn" onclick="saveReunion('+idx+')">Guardar</button></div>';
  body+='<button class="btn line" onclick="calFromReu('+idx+')">📅 Añadir a Google Calendar</button>';
  body+='<button class="btn line" onclick="pdfReu('+idx+')">🖨️ Imprimir / PDF del acta</button>';
  body+='<button class="btn line" style="color:var(--danger)" onclick="delReunion('+idx+')">Eliminar reunión</button>';
  return shell('Reunión','', body, true);
}
function saveReunion(i){ var r=S.reuniones[i]; if(!r) return; r.agenda=(document.getElementById('rd_age').value||'').trim(); r.acta=(document.getElementById('rd_acta').value||'').trim(); r.acuerdos=(document.getElementById('rd_acu').value||'').trim(); var av=document.getElementById('rd_av').value; r.aviso=(av===''?null:parseInt(av)); save(); syncAvisos(); goBack(); }
function delReunion(i){ if(confirm('¿Eliminar esta reunión y su acta?')){ S.reuniones.splice(i,1); save(); syncAvisos(); resetTo('reuniones'); } }

/* ---------- Proyectos de aula / transversales ---------- */
var PROY_ESTADOS=[['Planeado','🗓️'],['En curso','🚀'],['Terminado','✅']];
function proyIco(e){ for(var i=0;i<PROY_ESTADOS.length;i++) if(PROY_ESTADOS[i][0]===e) return PROY_ESTADOS[i][1]; return '📂'; }
function vProyectos(){
  var ps=(S.proyectos||[]).slice();
  var body='<button class="btn" onclick="go(\'proyNew\')">+ Nuevo proyecto</button>';
  if(!ps.length){ body+='<div class="card empty"><div class="big">📂</div>Organiza tus proyectos de aula y transversales: objetivos, actividades y en qué van.</div>'; return shell('Proyectos','De aula y transversales', body, true); }
  var orden={'En curso':0,'Planeado':1,'Terminado':2};
  ps.sort(function(a,b){ return (orden[a.estado]||9)-(orden[b.estado]||9); });
  function row(p){ var idx=S.proyectos.indexOf(p); return '<div class="card tap" onclick="go(\'proyDet\','+idx+')"><div class="row"><div class="ico">'+proyIco(p.estado)+'</div><div class="gro"><b>'+esc(p.titulo)+'</b><small>'+esc(p.tipo||'')+(p.grado?' · '+esc(p.grado):'')+' · '+esc(p.estado||'Planeado')+'</small></div><span class="chev">›</span></div></div>'; }
  body+=ps.map(row).join('');
  return shell('Proyectos','De aula y transversales', body, true);
}
function vProyectoNew(){
  var body='<div class="card">'+
    '<label>Nombre del proyecto</label><input id="p_tit" placeholder="Feria de ciencias">'+
    '<label>Tipo</label><select id="p_tipo"><option>De aula</option><option>Transversal</option><option>Institucional</option></select>'+
    '<label>Grado / área (opcional)</label><input id="p_gra" placeholder="5° · Ciencias">'+
    '<label>¿De qué trata?</label><textarea id="p_desc" rows="3" placeholder="Breve descripción"></textarea>'+
    '<label>Objetivos</label><textarea id="p_obj" rows="3" placeholder="Qué se busca lograr"></textarea>'+
    '<label>Actividades</label><textarea id="p_act" rows="4" placeholder="1. ...&#10;2. ..."></textarea>'+
    '<button class="btn" onclick="addProyecto()">Guardar</button></div>';
  return shell('Nuevo proyecto','', body, true);
}
function addProyecto(){
  var t=(document.getElementById('p_tit').value||'').trim(); if(!t){ alert('Escribe el nombre'); return; }
  S.proyectos.push({id:uid(),titulo:t,tipo:document.getElementById('p_tipo').value,grado:(document.getElementById('p_gra').value||'').trim(),desc:(document.getElementById('p_desc').value||'').trim(),obj:(document.getElementById('p_obj').value||'').trim(),act:(document.getElementById('p_act').value||'').trim(),estado:'Planeado'});
  save(); goBack();
}
function vProyecto(){
  var idx=cur().arg; var p=(S.proyectos||[])[idx]; if(!p){ return shell('Proyecto','', '<p class="muted">No encontrado.</p>', true); }
  var est=PROY_ESTADOS.map(function(e){ return '<option'+(e[0]===p.estado?' selected':'')+'>'+e[0]+'</option>'; }).join('');
  var body='<div class="card"><label>Nombre</label><input id="pd_tit" value="'+esc(p.titulo)+'">'+
    '<label>Tipo</label><input id="pd_tipo" value="'+esc(p.tipo||'')+'">'+
    '<label>Grado / área</label><input id="pd_gra" value="'+esc(p.grado||'')+'">'+
    '<label>Estado</label><select id="pd_est">'+est+'</select>'+
    '<label>¿De qué trata?</label><textarea id="pd_desc" rows="3">'+esc(p.desc||'')+'</textarea>'+
    '<label>Objetivos</label><textarea id="pd_obj" rows="3">'+esc(p.obj||'')+'</textarea>'+
    '<label>Actividades</label><textarea id="pd_act" rows="5">'+esc(p.act||'')+'</textarea>'+
    '<button class="btn" onclick="saveProyecto('+idx+')">Guardar</button></div>';
  body+='<button class="btn line" onclick="pdfProy('+idx+')">🖨️ Imprimir / Guardar PDF</button>';
  body+='<button class="btn line" style="color:var(--danger)" onclick="delProyecto('+idx+')">Eliminar proyecto</button>';
  return shell('Proyecto','', body, true);
}
function saveProyecto(i){ var p=S.proyectos[i]; if(!p) return; p.titulo=(document.getElementById('pd_tit').value||'').trim()||p.titulo; p.tipo=document.getElementById('pd_tipo').value; p.grado=(document.getElementById('pd_gra').value||'').trim(); p.estado=document.getElementById('pd_est').value; p.desc=(document.getElementById('pd_desc').value||'').trim(); p.obj=(document.getElementById('pd_obj').value||'').trim(); p.act=(document.getElementById('pd_act').value||'').trim(); save(); goBack(); }
function delProyecto(i){ if(confirm('¿Eliminar este proyecto?')){ S.proyectos.splice(i,1); save(); resetTo('proyectos'); } }
function openModGuia(mi,pi){ var m=(window._mods||[])[mi]; var p=m&&(m.planeadores||[])[pi]; if(!p||!p.guia) return; window._guia={head:'Guía didáctica', title:p.titulo, md:p.guia}; go('guia'); }
function openModSec(mi,pi,si){ var m=(window._mods||[])[mi]; var p=m&&(m.planeadores||[])[pi]; var s=p&&(p.secciones||[])[si]; if(!s) return; window._guia={head:s.t||'Sección', title:(p.titulo||'')+' — '+(s.t||''), md:s.md||''}; go('guia'); }
/* ----- Actividades didácticas y juegos (todos los grados, sin materiales/tech) ----- */
function loadDID(){ if(window._did) return window._did; try{ window._did=JSON.parse(NB.asset('actividades_didacticas.json')); }catch(e){ window._did={cats:[]}; } return window._did; }
function openDID(i){ var a=loadDID(); var c=(a.cats||[])[i]; if(!c) return; window._guia={head:(c.ic?c.ic+' ':'')+c.t, title:'Actividades didácticas', md:c.md||''}; go('guia'); }
function vDidacticas(){
  var a=loadDID();
  var body='<div class="note">📒 '+esc(a.intro||'')+'</div>';
  body+=(a.cats||[]).map(function(c,i){ return '<div class="card tap" onclick="openDID('+i+')"><div class="row"><div class="ico">'+(c.ic||'📒')+'</div><div class="gro"><b>'+esc(c.t)+'</b><small>'+esc(c.resumen||'')+'</small></div><span class="chev">›</span></div></div>'; }).join('');
  return shell('Actividades didácticas','Juegos para enseñar y repasar · todos los grados', body, true);
}

/* ----- Banco de actividades lúdicas (en el esqueleto) ----- */
function loadACT(){ if(window._act) return window._act; try{ window._act=JSON.parse(NB.asset('actividades_ludicas.json')); }catch(e){ window._act={cats:[]}; } return window._act; }
function openACT(i){ var a=loadACT(); var c=(a.cats||[])[i]; if(!c) return; window._guia={head:(c.ic?c.ic+' ':'')+c.t, title:'Actividades lúdicas', md:c.md||''}; go('guia'); }
function vActividades(){
  var a=loadACT();
  var body='<div class="note">🎲 '+esc(a.intro||'')+'</div>';
  body+=(a.cats||[]).map(function(c,i){ return '<div class="card tap" onclick="openACT('+i+')"><div class="row"><div class="ico">'+(c.ic||'🎲')+'</div><div class="gro"><b>'+esc(c.t)+'</b><small>'+esc(c.resumen||'')+'</small></div><span class="chev">›</span></div></div>'; }).join('');
  return shell('Actividades lúdicas','Juegos y dinámicas listos para usar', body, true);
}

/* ----- Guía del profesor (en el esqueleto de la app) ----- */
var _gpNivel=null, _gpMat=null;
function loadGP(){ if(window._gp) return window._gp; try{ window._gp=JSON.parse(NB.asset('guias_profesor.json')); }catch(e){ window._gp={niveles:{},guias:{}}; } return window._gp; }
function setGP(n){ _gpNivel=n; _gpMat=null; render(); }
function setGPMat(m){ _gpMat=m; render(); }
function openGP(si){ var gp=loadGP(); var s=(gp.guias[_gpMat]||[])[si]; if(!s) return; window._guia={head:s.t||'Guía del profesor', title:_gpMat||'', md:s.md||''}; go('guia'); }
function vGuiaProf(){
  var gp=loadGP();
  if(!_gpNivel){
    var b='<div class="note">📘 Guías para enseñar mejor cada materia: cómo aprenden los estudiantes, ritmos de aprendizaje, los pensamientos y cátedras de cada área, evaluación y qué cambia por grado. Elige el nivel:</div>';
    b+='<div class="card tap" onclick="setGP(\'primaria\')"><div class="row"><div class="ico">🧒</div><div class="gro"><b>Primaria</b><small>Transición a 5°</small></div><span class="chev">›</span></div></div>';
    b+='<div class="card tap" onclick="setGP(\'bachillerato\')"><div class="row"><div class="ico">🎓</div><div class="gro"><b>Bachillerato</b><small>6° a 11°, con todas las áreas y preparación Saber 11</small></div><span class="chev">›</span></div></div>';
    return shell('Guía del profesor','Formación docente · por materia', b, true);
  }
  var nivTxt=_gpNivel==='primaria'?'Primaria':'Bachillerato';
  if(!_gpMat){
    var mats=(gp.niveles[_gpNivel]||[]);
    var body='<div class="card tap" onclick="setGP(null)"><div class="row"><div class="ico">↩️</div><div class="gro"><b>Cambiar nivel</b><small>'+nivTxt+'</small></div></div></div>';
    body+='<div class="note">Elige la materia para ver su guía.</div>';
    body+=mats.map(function(m){ return '<div class="card tap" onclick="setGPMat('+JSON.stringify(m).replace(/"/g,'&quot;')+')"><div class="row"><div class="ico">'+matIco(m)+'</div><div class="gro"><b>'+esc(m)+'</b><small>Cómo enseñarla (0° a 11°)</small></div><span class="chev">›</span></div></div>'; }).join('');
    return shell('Guía del profesor', nivTxt+' · elige la materia', body, true);
  }
  var secs=gp.guias[_gpMat]||[];
  var body='<div class="card tap" onclick="setGPMat(null)"><div class="row"><div class="ico">↩️</div><div class="gro"><b>Cambiar materia</b><small>'+nivTxt+' · '+esc(_gpMat)+'</small></div></div></div>';
  body+='<div class="card"><div class="row"><div class="ico">📘</div><div class="gro"><b>'+esc(_gpMat)+'</b><small>Guía para el profesor · toca cada tema</small></div></div>'+secs.map(function(s,si){ return '<button class="btn sec" style="width:auto;padding:8px 12px;margin:8px 8px 0 0" onclick="openGP('+si+')">'+esc((s.ic?s.ic+' ':'📖 ')+(s.t||'Sección'))+'</button>'; }).join('')+'</div>';
  return shell('Guía del profesor', esc(_gpMat), body, true);
}
function openPlanGuia(i){ var p=(S.planeadores||[])[i]; if(!p||!p.guia) return; window._guia={head:'Guía didáctica', title:p.titulo, md:p.guia}; go('guia'); }
function openPlanSec(i,si){ var p=(S.planeadores||[])[i]; var s=p&&(p.secciones||[])[si]; if(!s) return; window._guia={head:s.t||'Sección', title:(p.titulo||'')+' — '+(s.t||''), md:s.md||''}; go('guia'); }
function vGuia(){ var g=window._guia||{}; return shell(g.head||'Guía didáctica', g.title||'', '<div class="doc">'+md(g.md||'Sin guía.')+'</div>', true); }
function importMod(i){
  var m=(window._mods||[])[i]; if(!m) return;
  var pls=m.planeadores||[]; if(!pls.length){ alert('Este módulo no trae planeadores.'); return; }
  pls.forEach(function(p){ S.planeadores.push(JSON.parse(JSON.stringify(p))); });
  save(); alert('Importado: '+pls.length+' planeador'+(pls.length===1?'':'es')+' agregado'+(pls.length===1?'':'s')+'.'); resetTo('mas'); go('planeadores');
}

/* ----- Licencia (por grados) ----- */
var GRADOS_LIST=[['T','Transición'],['1','1°'],['2','2°'],['3','3°'],['4','4°'],['5','5°'],['6','6°'],['7','7°'],['8','8°'],['9','9°'],['10','10°'],['11','11°'],['INST','Institucional (todos)']];
/* Paquetes de venta: cada uno define qué grados desbloquea la licencia. */
var PAQUETES=[
  ['PRE','Transición (preescolar)','T'],
  ['PRIM','Primaria 1° a 5°','1,2,3,4,5'],
  ['PRIM_T','Primaria con Transición (0° a 5°)','T,1,2,3,4,5'],
  ['SEC','Básica secundaria 6° a 9°','6,7,8,9'],
  ['MEDIA','Media 10° y 11°','10,11'],
  ['BACH','Bachillerato completo 6° a 11°','6,7,8,9,10,11'],
  ['TODO','Institucional (todos los grados)','INST'],
  ['CUSTOM','Personalizado (elegir grados)','']
];
function paqTxt(k){ var f=PAQUETES.find(function(x){return x[0]===k;}); return f?f[1]:''; }
function licSt(){ try{ return JSON.parse(NB.lic?NB.lic():'{}'); }catch(e){ return {}; } }
function vLicencia(){
  var st=licSt(); var body='';
  if(st.tech){
    body+='<div class="card"><div class="row"><div class="ico">🛠️</div><div class="gro"><b>Edición Técnico</b><small>Acceso completo a todos los grados. Puedes generar licencias.</small></div></div></div>';
  } else if(st.active){
    var det = st.perpetua ? 'Permanente' : (st.trial ? ('Prueba · '+(st.days>=0?st.days:0)+' días restantes') : ('Vence '+esc(st.until)));
    body+='<div class="card"><div class="row"><div class="ico">✅</div><div class="gro"><b>Licencia activa</b><small>'+esc((st.gradosTxt||[]).join(', '))+' · '+det+(st.colegio?' · '+esc(st.colegio):'')+'</small></div></div></div>';
  } else {
    body+='<div class="note">La base de Égida y el <b>Asistente PIAR</b> están incluidos. Activa una licencia para desbloquear el contenido de tus grados.</div>';
    if(st.kind && st.kind!=='none' && st.detail) body+='<div class="card"><div class="row"><div class="ico">⚠️</div><div class="gro"><b>'+esc(st.detail)+'</b></div></div></div>';
  }
  if(!st.tech){
    body+='<div class="card"><label>Código de este teléfono</label><div class="pill mono">'+esc(st.id||'')+'</div>'+
      '<button class="btn line" onclick="NB.copy&&NB.copy('+JSON.stringify(st.id||'').replace(/"/g,'&quot;')+')">Copiar código</button>'+
      '<button class="btn" onclick="licPedir('+JSON.stringify(st.id||'').replace(/"/g,'&quot;')+')">Pedir licencia (compartir código)</button></div>';
    body+='<div class="card"><label>Pega aquí tu licencia</label><textarea id="lic_in" rows="3" placeholder="EGI1...."></textarea><button class="btn" onclick="licActivate()">Activar</button></div>';
  }
  if(st.tech) body+=licGenForm();
  return shell('Licencia', st.tech?'Generador':'Tus grados', body, true);
}
function licPedir(id){ try{ NB.share && NB.share('Hola, quiero una licencia de Égida. El código de mi teléfono es: '+id); }catch(e){} }
function licActivate(){ var t=(document.getElementById('lic_in')||{}).value||''; var r={}; try{ r=JSON.parse(NB.activate(t)); }catch(e){} alert(r.msg||'No se pudo activar.'); if(r.ok) render(); }
function licGenForm(){
  var pf=window._prefill||{};
  var pl=[['TRIAL_7D','Prueba 7 días'],['MONTH_1','1 mes'],['MONTH_6','6 meses'],['YEAR_1','1 año'],['PERPETUA','Permanente (solo tú)']];
  var selG=(pf.grados||'').split(',');
  var g=GRADOS_LIST.map(function(x){ return '<label class="chk"><input type="checkbox" value="'+x[0]+'"'+(selG.indexOf(x[0])>=0?' checked':'')+'> '+esc(x[1])+'</label>'; }).join('');
  var po=pl.map(function(x){ return '<option value="'+x[0]+'">'+x[1]+'</option>'; }).join('');
  var pq=PAQUETES.map(function(x){ return '<option value="'+x[0]+'"'+(pf.paqKey===x[0]?' selected':'')+'>'+esc(x[1])+'</option>'; }).join('');
  var cols=[]; (S.clientes||[]).forEach(function(c){ if(c.col && cols.indexOf(c.col)<0) cols.push(c.col); });
  var dl=cols.map(function(c){ return '<option value="'+esc(c)+'">'; }).join('');
  var titulo=pf.id?'Renovar / actualizar licencia':'Generar licencia';
  return '<div class="card"><b>'+titulo+'</b>'+
    (pf.id?'<div class="note">🔁 Es el <b>mismo usuario</b> (se mantiene su código). Elige el <b>nuevo plan</b> y toca Generar: se renueva sin cambiarle la licencia.</div>':'')+
    '<label>Código del teléfono del cliente</label><input id="g_id" placeholder="32 caracteres" value="'+esc(pf.id||'')+'">'+
    '<label>Nombre del cliente</label><input id="g_nombre" placeholder="Nombre y apellido" value="'+esc(pf.nombre||'')+'">'+
    '<label>Teléfono / WhatsApp (opcional)</label><input id="g_tel" placeholder="Ej: 300 123 4567" value="'+esc(pf.tel||'')+'">'+
    '<label>Paquete que compró el cliente</label><select id="g_paq" onchange="paqChange()">'+pq+'</select>'+
    '<div id="g_grados_wrap" style="display:'+(pf.paqKey==='CUSTOM'?'block':'none')+'"><label>Grados</label><div id="g_grados" class="chks">'+g+'</div></div>'+
    '<label>Contenido cifrado que compró (paquetes)</label>'+paqPickHtml()+
    '<label>Plan</label><select id="g_plan">'+po+'</select>'+
    '<label>Colegio / grupo (opcional)</label><input id="g_col" list="g_cols" placeholder="Nombre del colegio o grupo" value="'+esc(pf.col||'')+'"><datalist id="g_cols">'+dl+'</datalist>'+
    '<button class="btn" onclick="licGenerate()">Generar</button><div id="g_out"></div></div>';
}
function paqChange(){ var v=(document.getElementById('g_paq')||{}).value||''; var w=document.getElementById('g_grados_wrap'); if(w) w.style.display=(v==='CUSTOM'?'block':'none'); }
var _cat=null;
function catPaquetes(){ if(_cat===null){ try{ _cat=JSON.parse(NB.asset('paquetes_catalogo.json')||'[]'); }catch(e){ _cat=[]; } } return _cat; }
function pkgLabel(c){ return c.materia==='*' ? ('Primaria '+c.grado+'° (grado completo)') : (esc(c.materia)+' '+c.grado+'°'); }
function paqPickHtml(){
  var cs=catPaquetes();
  if(!cs.length) return '<div class="note">No hay catálogo de paquetes (falta paquetes_catalogo.json en el Técnico).</div>';
  var prim=cs.filter(function(c){return c.nivel==='primaria';});
  var bach=cs.filter(function(c){return c.nivel!=='primaria';});
  var selP=((window._prefill||{}).paquetesContenido)||[];
  function row(c){ return '<label class="chk"><input type="checkbox" value="'+esc(c.pkg)+'"'+(selP.indexOf(c.pkg)>=0?' checked':'')+'> '+pkgLabel(c)+'</label>'; }
  var h='<div id="g_pkgs" class="chks" style="max-height:220px;overflow:auto;border:1px solid var(--line);border-radius:10px;padding:6px">';
  if(prim.length) h+='<div class="note" style="margin:2px 0"><b>Primaria</b></div>'+prim.map(row).join('');
  if(bach.length) h+='<div class="note" style="margin:6px 0 2px"><b>Bachillerato</b></div>'+bach.map(row).join('');
  h+='</div>';
  return h;
}
function licGenerate(){
  var id=(document.getElementById('g_id').value||'').trim();
  var plan=document.getElementById('g_plan').value;
  var out=document.getElementById('g_out');
  var paqKey=(document.getElementById('g_paq')||{}).value||'';
  var paqDef=PAQUETES.find(function(x){return x[0]===paqKey;});
  var grades = (paqKey==='CUSTOM')
    ? [].slice.call(document.querySelectorAll('#g_grados input:checked')).map(function(c){return c.value;}).join(',')
    : (paqDef?paqDef[2]:'');
  if(!grades){ out.innerHTML='<div class="note" style="color:var(--danger)">Elige un paquete (o marca los grados en Personalizado).</div>'; return; }
  var col=(document.getElementById('g_col').value||'').trim();
  var nombre=((document.getElementById('g_nombre')||{}).value||'').trim();
  var tel=((document.getElementById('g_tel')||{}).value||'').trim();
  var r={}; try{ r=JSON.parse(NB.issue(id,plan,grades,col)); }catch(e){}
  if(r.error){ out.innerHTML='<div class="note" style="color:var(--danger)">'+esc(r.error)+'</div>'; return; }
  window._tok=r.token;
  // Entitlement de paquetes cifrados que compró (opcional)
  var pkgs=[].slice.call(document.querySelectorAll('#g_pkgs input:checked')).map(function(c){return c.value;});
  window._ent=''; var entMsg='';
  if(pkgs.length){ var e={}; try{ e=JSON.parse(NB.issueEnt(id, JSON.stringify(pkgs))); }catch(_){}
    if(e.token){ window._ent=e.token; entMsg='<div class="note">🔒 '+pkgs.length+' paquete(s) de contenido autorizados</div>'; }
    else entMsg='<div class="note" style="color:var(--danger)">Paquetes: '+esc(e.error||'no se pudo generar el entitlement')+'</div>'; }
  if(!S.clientes) S.clientes=[];
  var reg={ id:id, nombre:nombre, tel:tel, plan:r.plan||plan, grados:r.grados||grades, paqKey:paqKey, paquete:(paqDef?paqDef[1]:''), paquetesContenido:pkgs, col:col, until:r.until||'', token:r.token, ent:window._ent, fecha:hoyISO() };
  var ex=(S.clientes||[]).map(function(c){return c.id;}).indexOf(id);
  var renov=ex>=0;
  if(renov) S.clientes[ex]=reg; else S.clientes.unshift(reg);
  window._prefill=null; save();
  out.innerHTML='<div class="note">'+(renov?'🔁 Renovado':'✅')+' '+esc(paqDef&&paqKey!=='CUSTOM'?paqDef[1]:(r.grados||grades))+' · '+esc(r.plan||'')+' · hasta '+esc(r.until||'')+'</div>'+entMsg+
    '<div class="pill mono">'+esc(r.token)+'</div>'+(window._ent?'<div class="pill mono">'+esc(window._ent)+'</div>':'')+
    '<button class="btn" onclick="licShareTok()">Enviar al cliente</button>';
}
function licShareTok(){ var t='Tu licencia de Égida (pégala en Más › Licencia › Activar):\n'+(window._tok||''); if(window._ent) t+='\n\n'+window._ent; try{ NB.share && NB.share(t); }catch(e){} }

/* ---------- Render ---------- */
/* ===================== TÉCNICO: clases, notas, asistencia, estadística, demo ===================== */
var _tech=null;
function isTech(){ if(_tech===null){ try{ _tech = NB.tech ? !!NB.tech() : !!(JSON.parse(NB.lic?NB.lic():'{}').tech); }catch(e){ _tech=false; } } return _tech; }
function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,6); }
function gKey(gid,per){ return gid+'|'+per; }
function grupoById(id){ return (S.grupos||[]).find(function(g){ return g.id===id; }); }
function promEst(gid,eid){ var sum=0,n=0; for(var p=1;p<=4;p++){ var b=(S.notas[gKey(gid,p)]||{})[eid]||[]; b.forEach(function(v){ sum+=v; n++; }); } return n? sum/n : null; }
function promGrupo(g){ var ps=[]; (g.estudiantes||[]).forEach(function(e){ var pe=promEst(g.id,e.id); if(pe!=null) ps.push(pe); }); return ps.length? ps.reduce(function(a,b){return a+b;},0)/ps.length : null; }
function asistPct(gid){ var P=0,T=0,tot=0; Object.keys(S.asist||{}).forEach(function(k){ if(k.indexOf(gid+'|')===0){ var d=S.asist[k]; Object.keys(d).forEach(function(eid){ var v=d[eid]; tot++; if(v==='P')P++; else if(v==='T')T++; }); } }); return tot? Math.round((P+T*0.5)*100/tot) : null; }
function nota1(v){ return v==null?'—':(Math.round(v*10)/10).toFixed(1); }

function vClases(){
  var gs=S.grupos||[];
  var body='<button class="btn" onclick="go(\'grupoNew\')">+ Agregar grupo</button>';
  if(!gs.length) body+='<div class="card empty"><div class="big">📋</div>Crea tus grupos (tus clases reales). Para solo mostrar la app, usa <b>Modo demo</b>.</div>';
  else body+=gs.map(function(g){ var ne=(g.estudiantes||[]).length, pr=promGrupo(g);
    return '<div class="card tap" onclick="go(\'grupo\',\''+g.id+'\')"><div class="row"><div class="ico">'+(g.demo?'🎬':'📘')+'</div><div class="gro"><b>'+esc(g.nombre)+'</b><small>'+esc(g.grado||'')+(g.materia?' · '+esc(g.materia):'')+' · '+ne+' est. · prom '+nota1(pr)+'</small></div><span class="chev">›</span></div></div>'; }).join('');
  return shell('Mis clases','Tus grupos, notas y asistencia', body, true);
}
function vGrupoNew(){
  var body='<div class="card"><label>Nombre del grupo</label><input id="g_nom" placeholder="6°A Matemáticas">'+
    '<label>Grado</label><input id="g_gra" placeholder="6°">'+
    '<label>Materia</label><input id="g_mat" placeholder="Matemáticas">'+
    '<button class="btn" onclick="addGrupo()">Guardar</button></div>';
  return shell('Nuevo grupo','', body, true);
}
function addGrupo(){ var n=(document.getElementById('g_nom').value||'').trim(); if(!n){ alert('Escribe el nombre'); return; }
  S.grupos.push({id:uid(), nombre:n, grado:(document.getElementById('g_gra').value||'').trim(), materia:(document.getElementById('g_mat').value||'').trim(), estudiantes:[], demo:false}); save(); goBack(); }
function delGrupo(id){ if(!confirm('¿Quitar este grupo y sus notas?')) return; S.grupos=S.grupos.filter(function(g){return g.id!==id;}); Object.keys(S.notas).forEach(function(k){ if(k.indexOf(id+'|')===0) delete S.notas[k]; }); Object.keys(S.asist).forEach(function(k){ if(k.indexOf(id+'|')===0) delete S.asist[k]; }); save(); resetTo('clases'); }

function vGrupo(){
  var g=grupoById(cur().arg); if(!g) return resetTo('clases');
  var body='<div class="card"><b>'+esc(g.nombre)+'</b><br><small class="muted">'+esc(g.grado||'')+(g.materia?' · '+esc(g.materia):'')+'</small></div>';
  body+='<div class="row2"><button class="btn sec" style="width:auto;padding:10px 12px;margin:0 8px 0 0" onclick="go(\'gnotas\',\''+g.id+'\')">📝 Notas</button><button class="btn sec" style="width:auto;padding:10px 12px;margin:0" onclick="go(\'gasist\',\''+g.id+'\')">✅ Asistencia</button></div>';
  body+='<h3>Estudiantes ('+(g.estudiantes||[]).length+')</h3>';
  body+=(g.estudiantes||[]).map(function(e){ return '<div class="card"><div class="row"><div class="ico">🧑‍🎓</div><div class="gro"><b>'+esc(e.nombre)+'</b><small>prom '+nota1(promEst(g.id,e.id))+'</small></div><button class="back" style="color:var(--danger)" onclick="delEst(\''+g.id+'\',\''+e.id+'\')">Quitar</button></div></div>'; }).join('')||'<p class="muted">Sin estudiantes.</p>';
  body+='<button class="btn line" onclick="addEst(\''+g.id+'\')">+ Agregar estudiante</button>';
  body+='<button class="btn" style="background:var(--danger)" onclick="delGrupo(\''+g.id+'\')">Eliminar grupo</button>';
  return shell('Grupo','', body, true);
}
function addEst(gid){ var n=prompt('Nombre del estudiante:'); if(!n) return; n=n.trim(); if(!n) return; var g=grupoById(gid); g.estudiantes.push({id:uid(), nombre:n}); save(); render(); }
function delEst(gid,eid){ var g=grupoById(gid); g.estudiantes=g.estudiantes.filter(function(e){return e.id!==eid;}); save(); render(); }

function vGNotas(){
  var g=grupoById(cur().arg); if(!g) return resetTo('clases');
  var per=window._per||1; window._per=per;
  var body='<div class="card"><b>'+esc(g.nombre)+'</b><div class="row2" style="margin-top:8px">'+[1,2,3,4].map(function(p){ return '<button class="btn '+(p===per?'':'line')+'" style="width:auto;padding:8px 12px;margin:0 6px 0 0" onclick="setPer('+p+')">P'+p+'</button>'; }).join('')+'</div></div>';
  body+=(g.estudiantes||[]).map(function(e){ var b=(S.notas[gKey(g.id,per)]||{})[e.id]||[];
    var av=b.length? b.reduce(function(a,c){return a+c;},0)/b.length : null;
    return '<div class="card"><div class="row"><div class="gro"><b>'+esc(e.nombre)+'</b><small>notas: '+(b.map(nota1).join(', ')||'—')+' · prom '+nota1(av)+'</small></div><button class="btn sec" style="width:auto;padding:8px 12px;margin:0" onclick="addNota(\''+g.id+'\',\''+e.id+'\')">+ nota</button></div></div>'; }).join('')||'<p class="muted">Agrega estudiantes primero.</p>';
  return shell('Notas · P'+per,'', body, true);
}
function setPer(p){ window._per=p; render(); }
function addNota(gid,eid){ var v=prompt('Nota (1.0 a 5.0):'); if(v==null) return; v=parseFloat((''+v).replace(',','.')); if(isNaN(v)||v<0||v>5){ alert('Nota inválida'); return; } var k=gKey(gid,window._per||1); if(!S.notas[k])S.notas[k]={}; if(!S.notas[k][eid])S.notas[k][eid]=[]; S.notas[k][eid].push(Math.round(v*10)/10); save(); render(); }

function vGAsist(){
  var g=grupoById(cur().arg); if(!g) return resetTo('clases');
  var fecha=window._afecha||hoyISO(); window._afecha=fecha;
  var k=gKey(g.id,fecha); var d=S.asist[k]||{};
  var body='<div class="card"><b>'+esc(g.nombre)+'</b><br><label>Fecha</label><input id="a_fec" type="date" value="'+fecha+'" onchange="setAFecha(this.value)"></div>';
  body+=(g.estudiantes||[]).map(function(e){ var v=d[e.id]||'';
    function b(code,txt,col){ return '<button class="btn" style="width:auto;padding:6px 10px;margin:0 4px 0 0;background:'+(v===code?col:'var(--line,#ccc)')+';color:'+(v===code?'#fff':'#333')+'" onclick="setAsist(\''+g.id+'\',\''+e.id+'\',\''+code+'\')">'+txt+'</button>'; }
    return '<div class="card"><div class="row"><div class="gro"><b>'+esc(e.nombre)+'</b></div></div><div style="margin-top:6px">'+b('P','Presente','#36b37e')+b('A','Ausente','#e5484d')+b('T','Tarde','#f5a623')+'</div></div>'; }).join('')||'<p class="muted">Agrega estudiantes primero.</p>';
  return shell('Asistencia','', body, true);
}
function setAFecha(v){ window._afecha=v; render(); }
function setAsist(gid,eid,code){ var k=gKey(gid,window._afecha||hoyISO()); if(!S.asist[k])S.asist[k]={}; S.asist[k][eid]=code; save(); render(); }

function barPct(pct,col){ pct=pct||0; return '<div style="background:rgba(128,128,128,.25);border-radius:8px;height:9px;overflow:hidden;margin:5px 0"><div style="height:100%;width:'+pct+'%;background:'+(col||'#36b37e')+'"></div></div>'; }
function dlCard(){ return '<div class="card"><b>Descargas de la app</b><div id="dlstats" class="note" style="margin-top:6px">Toca «Ver descargas» (necesita internet).</div><button class="btn line" onclick="dlFetch()">📈 Ver descargas</button></div>'; }
function dlFetch(){ var el=document.getElementById('dlstats'); if(el) el.innerHTML='⏳ Consultando…'; if(NB.stats) NB.stats(); else if(el) el.innerHTML='Esta versión no lo permite.'; }
window.egidaStats=function(json){ var el=document.getElementById('dlstats'); if(!el) return; var d=null; try{ d=JSON.parse(json); }catch(e){} if(!d){ el.innerHTML='⚠️ No se pudo consultar. Revisa tu internet.'; return; } el.innerHTML='<b style="font-size:1.3rem">'+(d.total||0)+'</b> descargas en total<br>🤖 Android: '+(d.android||0)+' &nbsp; 🍎 iOS: '+(d.ios||0); };
function vStats(){
  var gs=S.grupos||[];
  var head=isTech()?dlCard():'';
  if(!gs.length) return shell('Estadística','', head+'<div class="card empty"><div class="big">📊</div>Aún no hay datos de clases. Crea un grupo o carga el <b>Modo demo</b>.</div>', true);
  var totEst=0,proms=[],asis=[];
  gs.forEach(function(g){ totEst+=(g.estudiantes||[]).length; var p=promGrupo(g); if(p!=null)proms.push(p); var a=asistPct(g.id); if(a!=null)asis.push(a); });
  var promG=proms.length? proms.reduce(function(a,b){return a+b;},0)/proms.length : null;
  var asisG=asis.length? Math.round(asis.reduce(function(a,b){return a+b;},0)/asis.length) : null;
  var body=head+'<div class="card"><b>Resumen general</b><small class="muted"> · '+gs.length+' grupos · '+totEst+' estudiantes</small>'+
    '<p style="margin:8px 0 0">Promedio general: <b>'+nota1(promG)+'</b></p>'+barPct(promG?promG*20:0,'#4c6ef5')+
    '<p style="margin:8px 0 0">Asistencia: <b>'+(asisG==null?'—':asisG+'%')+'</b></p>'+barPct(asisG,'#36b37e')+'</div>';
  body+='<h3>Por grupo</h3>';
  body+=gs.map(function(g){ var p=promGrupo(g), a=asistPct(g.id);
    return '<div class="card tap" onclick="go(\'grupo\',\''+g.id+'\')"><div class="row"><div class="ico">'+(g.demo?'🎬':'📘')+'</div><div class="gro"><b>'+esc(g.nombre)+'</b><small>'+(g.estudiantes||[]).length+' est. · prom '+nota1(p)+' · asist '+(a==null?'—':a+'%')+'</small>'+barPct(p?p*20:0,'#4c6ef5')+'</div><span class="chev">›</span></div></div>'; }).join('');
  return shell('Estadística','Promedios y asistencia', body, true);
}

var DEMO_SETS={
  primaria:{t:'Demo primaria', d:'2 grupos de primaria', defs:[{n:'4°A',g:'4°',m:'Matemáticas',e:30},{n:'5°B',g:'5°',m:'Lengua',e:32}]},
  bachillerato:{t:'Demo bachillerato', d:'3 grupos de bachillerato', defs:[{n:'6°A',g:'6°',m:'Ciencias Naturales',e:34},{n:'9°A',g:'9°',m:'Física',e:33},{n:'11°A',g:'11°',m:'Filosofía',e:35}]},
  grande:{t:'Demo colegio grande', d:'5 grupos, muchos estudiantes', defs:[{n:'6°A',g:'6°',m:'Matemáticas',e:38},{n:'7°B',g:'7°',m:'Lengua',e:40},{n:'8°A',g:'8°',m:'Ciencias Sociales',e:37},{n:'10°A',g:'10°',m:'Química',e:36},{n:'11°B',g:'11°',m:'Inglés',e:39}]}
};
function demoActual(){ var g=(S.grupos||[]).filter(function(x){return x.demo;}); return g.length?(g[0].demoSet||'demo'):''; }
function vDemo(){
  var act=demoActual();
  var body='<div class="note">🎬 El <b>Modo demo</b> llena la app con datos de ejemplo (grupos, estudiantes, notas y asistencia ficticios) para mostrársela a otros profes sin usar datos reales. No afecta tus clases reales y puedes borrarlo cuando quieras.</div>';
  if(act){ var s=DEMO_SETS[act];
    body+='<div class="card"><div class="row"><div class="ico">🎬</div><div class="gro"><b>Cargado: '+esc(s?s.t:'Demo')+'</b><small>'+(S.grupos||[]).filter(function(x){return x.demo;}).length+' grupos de ejemplo</small></div></div></div>';
    body+='<button class="btn" onclick="go(\'stats\')">Ver estadística demo</button>';
    body+='<button class="btn line" style="color:var(--danger)" onclick="demoClear()">🗑️ Quitar datos demo</button>';
    body+='<h3>Cambiar a otro set</h3>';
  } else body+='<h3>Elige un set para cargar</h3>';
  Object.keys(DEMO_SETS).forEach(function(k){ if(k===act) return; var s=DEMO_SETS[k];
    body+='<div class="card tap" onclick="demoRun(\''+k+'\')"><div class="row"><div class="ico">▶️</div><div class="gro"><b>'+esc(s.t)+'</b><small>'+esc(s.d)+'</small></div><span class="chev">›</span></div></div>';
  });
  body+='<h3 style="margin-top:20px">Demostrar un paquete de contenido</h3>';
  body+='<div class="note">Carga un paquete para enseñárselo al comprador (así lo vería el profesor) y quítalo para mostrar otro. No se mezcla ni se guarda nada.</div>';
  body+='<div id="pkgdemo">'+pkgDemoList()+'</div>';
  return shell('Modo demo','Para mostrar la app', body, true);
}
function demoCat(){ try{ return JSON.parse(NB.asset('paquetes_catalogo.json')||'[]'); }catch(e){ return []; } }
function pkgDemoLabel(c){ return c.materia==='*' ? ('Primaria '+c.grado+'° (completo)') : (esc(c.materia)+' '+c.grado+'°'); }
function pkgDemoList(){
  var cs=demoCat(); if(!cs.length) return '<div class="note">No hay catálogo de paquetes (falta paquetes_catalogo.json).</div>';
  return '<select id="pkgdemo_sel">'+cs.map(function(c){ return '<option value="'+esc(c.pkg)+'|'+esc(c.url)+'">'+pkgDemoLabel(c)+'</option>'; }).join('')+'</select>'+
    '<button class="btn" onclick="pkgDemoShow()">👁️ Mostrar este paquete</button><div id="pkgdemo_out"></div>';
}
function pkgDemoShow(){
  var v=(document.getElementById('pkgdemo_sel')||{}).value||''; if(!v) return;
  var url=v.split('|')[1]; var base=''; try{ base=(NB.contentBase?NB.contentBase():'')||''; }catch(e){}
  var out=document.getElementById('pkgdemo_out'); if(out) out.innerHTML='<div class="note">⏳ Bajando y abriendo… (necesita internet)</div>';
  if(NB.pkgPreview) NB.pkgPreview(base+url); else if(out) out.innerHTML='<div class="note">Esta versión no permite previsualizar.</div>';
}
window.egidaPkg=function(json){
  var out=document.getElementById('pkgdemo_out'); if(!out) return;
  var d=null; try{ d=JSON.parse(json); }catch(e){}
  if(!d||!d.modulos){ out.innerHTML='<div class="note" style="color:var(--danger)">No se pudo abrir el paquete. Revisa tu internet e inténtalo de nuevo.</div>'; return; }
  var h='<div class="card"><div class="row"><div class="ico">🔓</div><div class="gro"><b>'+esc(d.pkg)+'</b><small>'+d.modulos.length+' módulo(s)</small></div></div></div>';
  h+=d.modulos.map(function(m){
    var pls=(m.planeadores||[]).map(function(p){ return '<li>'+esc(p.titulo||p.materia||'')+'</li>'; }).join('');
    return '<div class="card"><b>'+esc(m.titulo||m.id)+'</b> <small class="muted">'+esc(m.materia||'')+' '+esc(m.grado||'')+'</small>'+(pls?'<ul style="margin:6px 0 0;padding-left:18px">'+pls+'</ul>':'')+'</div>';
  }).join('');
  h+='<button class="btn line" style="color:var(--danger)" onclick="pkgDemoClear()">🗑️ Quitar</button>';
  out.innerHTML=h;
};
function pkgDemoClear(){ var out=document.getElementById('pkgdemo_out'); if(out) out.innerHTML=''; }
function demoOverlay(done,total){
  var el=document.getElementById('demoov');
  if(!el){ el=document.createElement('div'); el.id='demoov'; el.style.cssText='position:fixed;top:0;left:0;right:0;bottom:0;z-index:999;background:rgba(20,16,32,.82);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font-size:1.1rem'; document.body.appendChild(el); }
  var pct=total?Math.round(done*100/total):0;
  el.innerHTML='<div>⏳ Espera un momento…</div><div style="font-size:.95rem;opacity:.85">'+done+' de '+total+'</div><div style="width:200px;height:10px;background:rgba(255,255,255,.25);border-radius:6px;overflow:hidden"><div style="height:100%;width:'+pct+'%;background:#a78bfa"></div></div>';
}
function demoOverlayHide(){ var el=document.getElementById('demoov'); if(el) el.parentNode.removeChild(el); }
function demoWipe(){ var ids=(S.grupos||[]).filter(function(g){return g.demo;}).map(function(g){return g.id;}); S.grupos=(S.grupos||[]).filter(function(g){return !g.demo;}); ids.forEach(function(id){ Object.keys(S.notas).forEach(function(k){ if(k.indexOf(id+'|')===0) delete S.notas[k]; }); Object.keys(S.asist).forEach(function(k){ if(k.indexOf(id+'|')===0) delete S.asist[k]; }); }); }
function demoClear(){ if(!confirm('¿Borrar todos los datos de demostración?')) return; demoWipe(); save(); render(); }
var DEMO_NOM=['Ana','Luis','Valentina','Juan','Sara','Mateo','Camila','Andrés','Isabella','Samuel','Laura','Daniel','Mariana','Sebastián','Gabriela','Tomás','Antonia','Emiliano','Salomé','Martín','Juliana','Nicolás','Catalina','Diego'];
var DEMO_AP=['Gómez','Martínez','Ruiz','Herrera','López','Díaz','Rojas','Peña','Mora','Castro','Vargas','Ortiz','Suárez','Jiménez','Ramírez','Torres','Cardona','Mejía','Quintero','Navarro','Pardo','Beltrán'];
function demoNombre(n){ return DEMO_NOM[n%DEMO_NOM.length]+' '+DEMO_AP[(n*7+3)%DEMO_AP.length]; }
function demoRun(key){
  var set=DEMO_SETS[key]; if(!set) return;
  demoWipe();
  var hoy=new Date(), tareas=[], cont=0, grupos=[];
  set.defs.forEach(function(df){ var gid=uid(); var ests=[];
    grupos.push({id:gid, nombre:df.n+' '+df.m, grado:df.g, materia:df.m, estudiantes:ests, demo:true, demoSet:key});
    for(var i=0;i<df.e;i++){ (function(){ var c=cont++; tareas.push(function(){ var eid=uid(); ests.push({id:eid, nombre:demoNombre(c)}); for(var p=1;p<=4;p++){ var k=gKey(gid,p); if(!S.notas[k])S.notas[k]={}; S.notas[k][eid]=[r25(),r25(),r25()]; } }); })(); }
    tareas.push((function(gid,ests){ return function(){ for(var d=0;d<8;d++){ var dt=new Date(hoy.getTime()-d*2*86400000); var f=dt.getFullYear()+'-'+pad2(dt.getMonth()+1)+'-'+pad2(dt.getDate()); var ak=gKey(gid,f); S.asist[ak]={}; ests.forEach(function(e){ var r=Math.random(); S.asist[ak][e.id]= r<0.85?'P':(r<0.93?'T':'A'); }); } }; })(gid,ests));
  });
  S.grupos=(S.grupos||[]).concat(grupos);
  var total=tareas.length, done=0;
  demoOverlay(0,total);
  function step(){ var end=Math.min(done+10,total); for(;done<end;done++){ tareas[done](); } demoOverlay(done,total); if(done<total){ setTimeout(step,16); } else { save(); demoOverlayHide(); resetTo('stats'); } }
  setTimeout(step,30);
}
function r25(){ return Math.round((2.8+Math.random()*2.2)*10)/10; }
function pad2(n){ return (n<10?'0':'')+n; }

/* ----- Modo presentación (filtro por nivel/grado/materia) ----- */
var MATERIAS_CANON=[['matem','Matemáticas'],['lengua','Lengua'],['natural','C. Naturales'],['social','C. Sociales'],['ingl','Inglés'],['[ée]tica','Ética'],['filosof','Filosofía'],['qu[íi]mica','Química'],['f[íi]sica','Física'],['educaci[óo]n f','Ed. Física'],['art','Artística'],['religi','Religiosa'],['tecnolog','Tecnología'],['econ','Econ. y Políticas'],['paz','Cátedra de la Paz'],['socioemoc','Socioemocional'],['icfes|saber','ICFES']];
function presOn(){ return !!(S.pres&&S.pres.on); }
function presNivel(n){ return !presOn()||!S.pres.nivel||S.pres.nivel===n; }
function presGrado(g){ if(!presOn()) return true; if(S.pres.nivel){ var o=NIVELES[S.pres.nivel]||[]; if(o.indexOf(g)<0) return false; } if(S.pres.grados&&S.pres.grados.length) return S.pres.grados.indexOf(g)>=0; return true; }
function presMateria(mat){ if(!presOn()) return true; if(!S.pres.materias||!S.pres.materias.length) return true; var m=(mat||'').toLowerCase(); return S.pres.materias.some(function(k){ return new RegExp(k).test(m); }); }
function vPres(){
  if(presOn()){
    var niv=S.pres.nivel?(S.pres.nivel==='primaria'?'Primaria':'Bachillerato'):'Todos los niveles';
    var gr=(S.pres.grados&&S.pres.grados.length)?S.pres.grados.join(', '):'todos';
    var mt=(S.pres.materias&&S.pres.materias.length)?S.pres.materias.map(function(k){ var f=MATERIAS_CANON.find(function(x){return x[0]===k;}); return f?f[1]:k; }).join(', '):'todas';
    var body='<div class="card"><div class="row"><div class="ico">🎥</div><div class="gro"><b>Presentación activa</b><small>'+esc(niv)+' · grados: '+esc(gr)+' · materias: '+esc(mt)+'</small></div></div></div>';
    body+='<div class="note">El cliente ve solo este alcance. El resto queda oculto mientras dure la presentación.</div>';
    body+='<button class="btn" onclick="presSalir()">Salir de presentación</button>';
    return shell('Modo presentación','En curso', body, true);
  }
  var body='<div class="note">🎥 Muéstrale al cliente cómo se vería la app <b>solo con lo suyo</b>. Elige el alcance; el resto se oculta hasta que salgas.</div>';
  body+='<div class="card"><label>Nivel</label><select id="pr_niv"><option value="">Todos</option><option value="primaria">Primaria</option><option value="bachillerato">Bachillerato</option></select></div>';
  var gr=GRADO_ORDEN.map(function(g){ return '<label class="chk"><input type="checkbox" class="pr_g" value="'+esc(g)+'"> '+esc(g)+'</label>'; }).join('');
  body+='<div class="card"><label>Grados (opcional)</label><div class="chks">'+gr+'</div></div>';
  var mt=MATERIAS_CANON.map(function(x){ return '<label class="chk"><input type="checkbox" class="pr_m" value="'+esc(x[0])+'"> '+esc(x[1])+'</label>'; }).join('');
  body+='<div class="card"><label>Materias (opcional)</label><div class="chks">'+mt+'</div></div>';
  body+='<button class="btn" onclick="presIniciar()">Iniciar presentación</button>';
  return shell('Modo presentación','Elige el alcance', body, true);
}
function presIniciar(){
  var niv=document.getElementById('pr_niv').value;
  var gs=[].slice.call(document.querySelectorAll('.pr_g:checked')).map(function(c){return c.value;});
  var ms=[].slice.call(document.querySelectorAll('.pr_m:checked')).map(function(c){return c.value;});
  S.pres={on:true, nivel:niv, grados:gs, materias:ms}; save(); _nivel=null; _grado=null; resetTo('inicio');
}
function presSalir(){ S.pres={on:false,nivel:'',grados:[],materias:[]}; save(); _nivel=null; _grado=null; resetTo('inicio'); }
function presBanner(){ if(!presOn()) return ''; return '<div class="note" style="background:#fde68a;color:#7c2d12">🎥 Modo presentación activo · <a href="#" onclick="presSalir();return false" style="color:#7c2d12;font-weight:700">Salir</a></div>'; }

/* ----- Administración (licencias/clientes) ----- */
function gradTxt(csv){ if((csv||'').indexOf('INST')>=0) return 'Institucional'; return (csv||'').split(',').map(function(k){ var f=GRADOS_LIST.find(function(x){return x[0]===k;}); return f?f[1]:k; }).join(', '); }
function planTxt(p){ var m={TRIAL_7D:'Prueba 7d',MONTH_1:'1 mes',MONTH_6:'6 meses',YEAR_1:'1 año',PERPETUA:'Permanente'}; return m[p]||p||''; }
function vAdmin(){
  var cs=S.clientes||[];
  var body='<div class="card tap" onclick="nuevaLic()"><div class="row"><div class="ico">➕</div><div class="gro"><b>Generar licencia</b><small>Crear una licencia nueva para un cliente</small></div><span class="chev">›</span></div></div>';
  body+='<h3>Clientes ('+cs.length+')</h3>';
  if(!cs.length){ body+='<p class="muted">Aún no hay licencias registradas. Las que generes quedan guardadas aquí.</p>'; return shell('Administración','Licencias y clientes', body, true); }
  var groups={}, order=[];
  cs.forEach(function(c,i){ var k=c.col||'__sin__'; if(!groups[k]){ groups[k]=[]; order.push(k); } groups[k].push(i); });
  if(!S._adminOpen) S._adminOpen={};
  var multi=order.length>1 || order[0]!=='__sin__';
  order.forEach(function(k){
    var arr=groups[k], titulo=(k==='__sin__')?'Sin grupo':k;
    var open=multi ? !!S._adminOpen[k] : true;
    body+='<div class="card" style="padding:10px">';
    if(multi) body+='<div class="row tap" onclick="admToggle('+JSON.stringify(k).replace(/"/g,'&quot;')+')"><div class="ico">🏫</div><div class="gro"><b>'+esc(titulo)+'</b><small>'+arr.length+' licencia(s)</small></div><span class="chev">'+(open?'▾':'›')+'</span></div>';
    if(open) body+=arr.map(function(i){ var c=cs[i];
      return '<div class="card" style="margin-top:8px"><div class="row"><div class="ico">🧑</div><div class="gro"><b>'+esc(c.nombre||'(sin nombre)')+'</b><small>'+esc(c.paquete||gradTxt(c.grados))+' · '+esc(planTxt(c.plan))+(c.until?' · hasta '+esc(c.until):'')+'</small>'+(c.tel?'<small class="muted">📞 '+esc(c.tel)+'</small>':'')+'</div></div>'+
        '<div style="margin-top:6px"><button class="btn sec" style="width:auto;padding:8px 12px;margin:0 8px 8px 0" onclick="cliTok('+i+')">📋 Copiar</button><button class="btn line" style="width:auto;padding:8px 12px;margin:0 8px 8px 0" onclick="cliShare('+i+')">Enviar</button><button class="btn" style="width:auto;padding:8px 12px;margin:0 8px 8px 0" onclick="cliRenovar('+i+')">🔁 Renovar</button><button class="btn line" style="width:auto;padding:8px 12px;margin:0;color:var(--danger)" onclick="cliDel('+i+')">Quitar</button></div></div>';
    }).join('');
    body+='</div>';
  });
  return shell('Administración','Licencias y clientes', body, true);
}
function admToggle(k){ if(!S._adminOpen) S._adminOpen={}; S._adminOpen[k]=!S._adminOpen[k]; save(); render(); }
function nuevaLic(){ window._prefill=null; go('licencia'); }
function cliRenovar(i){ var c=(S.clientes||[])[i]; if(!c) return; window._prefill={id:c.id,nombre:c.nombre||'',tel:c.tel||'',col:c.col||'',paqKey:c.paqKey||'',paquetesContenido:c.paquetesContenido||[],grados:c.grados||''}; go('licencia'); }
function cliTok(i){ var c=(S.clientes||[])[i]; if(c&&NB.copy){ NB.copy(c.token); alert('Licencia copiada.'); } }
function cliShare(i){ var c=(S.clientes||[])[i]; if(c&&NB.share) NB.share('Licencia ÉGIDA para '+(c.nombre||c.col||'tu equipo')+':\n'+c.token+(c.ent?'\n\n'+c.ent:'')); }
function cliDel(i){ if(!confirm('¿Quitar del registro? (no desactiva la licencia ya entregada)')) return; S.clientes.splice(i,1); save(); render(); }

/* ----- Modo guía (recorrido configurable por tipo de profe) ----- */
var TOUR={
 primaria:['🏠 Inicio: tu día, tus pendientes de hoy y tus próximas fechas de un vistazo.','✅ Pendientes: tus tareas con recordatorio opcional; Égida te avisa y las muestra en el Inicio.','📦 Módulos → Primaria: planeadores listos por materia y grado, con juegos y pasaporte de progreso.','🏆 Mi progreso: marca "Ya lo logré" y gana insignias por materia.','📊 Mis planillas: abre tu Excel de notas sin buscar carpetas.','🧩 PIAR: inclusión y DUA para estudiantes con alguna condición, exportable a PDF.','📝 Observador del estudiante: anecdotario reservado (académico, convivencia, reconocimientos), solo en tu teléfono y exportable a PDF.','📅 Efemérides escolares: fechas patrias de Colombia listas para tus izadas de bandera; añádelas a tu calendario.'],
 bachillerato:['🗓️ Horario: organiza tus clases con día, hora y salón.','✅ Pendientes: tus tareas con recordatorio; aparecen en tu Inicio para que no se te pasen.','📦 Módulos → Bachillerato: todas las áreas de la Ley 115 + Asistente ICFES (Saber 11).','📁 Documentos institucionales: PEI, manual, SIEE y formatos a la mano.','📋 Mis clases + 📊 Estadística: notas, asistencia y promedios por grupo.','📝 Observador del estudiante: registra hechos de cada estudiante y expórtalos en PDF; queda reservado en tu teléfono.','📅 Efemérides escolares: conmemoraciones de Colombia que puedes pasar al calendario.','🎬 Modo demo: presenta la app con datos de ejemplo, sin datos reales.'],
 coordinador:['🎬 Modo demo: carga datos de ejemplo y abre la Estadística para presentar la app.','📊 Estadística: promedios y asistencia por grupo y general.','✅ Pendientes: lleva tus tareas de gestión con recordatorio, visibles en el Inicio.','📅 Efemérides escolares: fechas conmemorativas de Colombia para la programación institucional.','🔑 Administración: genera licencias por grado y lleva el registro de clientes.','📦 Módulos: contenido completo de primaria y bachillerato (Ley 115 + ICFES).','📁 Documentos y biblioteca MEN oficiales.']
};
function vTour(){
  var t=window._tourTipo||'';
  if(!t){ var b='<div class="note">🎓 Elige el tipo de profe para ver un recorrido guiado, paso a paso.</div>'+
     '<button class="btn" onclick="setTour(\'primaria\')">👩‍🏫 Profe de primaria</button>'+
     '<button class="btn" onclick="setTour(\'bachillerato\')">👨‍🏫 Profe de bachillerato</button>'+
     '<button class="btn" onclick="setTour(\'coordinador\')">🧑‍💼 Coordinador / rector</button>';
     return shell('Modo guía','Recorrido por tipo de profe', b, true); }
  var pasos=TOUR[t]||[]; var nom=(t==='primaria'?'Primaria':t==='bachillerato'?'Bachillerato':'Coordinador');
  var body='<div class="card"><b>Recorrido: '+nom+'</b></div>';
  body+=pasos.map(function(p,i){ return '<div class="card"><div class="row"><div class="ico">'+(i+1)+'</div><div class="gro">'+esc(p)+'</div></div></div>'; }).join('');
  body+='<button class="btn line" onclick="setTour(\'\')">Cambiar tipo de profe</button>';
  return shell('Modo guía','', body, true);
}
function setTour(k){ window._tourTipo=k; if(k){ S.perfilTipo=k; save(); } render(); }

/* ---------- Bienvenida / configuración inicial (primera vez y edición) ---------- */
function vBienvenida(){
  var editar=!!S.onboarded;
  var tech=isTech();
  var tipos=[['primaria','👩‍🏫 Primaria'],['bachillerato','👨‍🏫 Bachillerato'],['coordinador','🧑‍💼 Coordinación / Rectoría']];
  var sel=S.perfilTipo||'primaria';
  var b='<div class="top" style="position:relative"><h1>'+(editar?'Mis datos':'¡Bienvenido a Égida!')+'</h1><div class="sub">'+(editar?'Actualiza tu información':'El amparo del maestro')+'</div></div><div class="wrap">';
  if(!editar) b+='<div class="card center"><img src="logo.png" alt="Égida" style="width:72px;height:72px;border-radius:18px"><p class="muted" style="margin-top:8px">'+(tech?'<b>Edición Técnico.</b> Escribe tu nombre si quieres (opcional). Esta edición genera licencias y hace demos; no necesita tu horario ni tu colegio.':'Cuéntanos quién eres para personalizar la app. Esta información se queda <b>solo en tu teléfono</b>.')+'</p></div>';
  b+='<div class="card"><label>Tu nombre'+(tech?' (opcional)':'')+'</label><input id="ob_nom" placeholder="'+(tech?'Tu nombre':'Prof. Ana María')+'" value="'+esc(S.perfilNombre||'')+'">';
  if(!tech) b+='<label>Institución educativa</label><input id="ob_col" placeholder="I.E. San José" value="'+esc(S.colegio||'')+'">'+
     '<label>¿Qué enseñas?</label><select id="ob_tipo">'+tipos.map(function(t){return '<option value="'+t[0]+'"'+(t[0]===sel?' selected':'')+'>'+t[1]+'</option>';}).join('')+'</select>';
  b+='<button class="btn" onclick="saveBienvenida()">'+(editar?'Guardar cambios':(tech?'Entrar':'Comenzar a usar Égida'))+'</button></div>';
  if(editar) b+='<button class="btn line" onclick="goBack()">Cancelar</button>';
  b+='</div>';
  return b;
}
function saveBienvenida(){
  S.perfilNombre=((document.getElementById('ob_nom')||{}).value||'').trim();
  var colEl=document.getElementById('ob_col'); if(colEl) S.colegio=(colEl.value||'').trim();
  var tipoEl=document.getElementById('ob_tipo'); if(tipoEl) S.perfilTipo=tipoEl.value||'primaria';
  S.onboarded=true; save(); resetTo('inicio');
}

/* ---------- Ayuda contextual (botón "?" en el encabezado) ---------- */
var HELP={
  inicio:'Esta es tu pantalla de inicio. Arriba ves el saludo y tu día: las clases de hoy según tu horario y las próximas fechas del calendario. Toca los accesos para entrar a cada herramienta.',
  piar:'El Asistente PIAR te orienta sobre inclusión (normativa, DUA, perfiles, rutas y actividades). Orienta al docente; no diagnostica. Puedes guardar cualquier documento como PDF.',
  horario:'Arma tu horario semanal. Toca "+ Agregar" para añadir una clase (día, hora, materia y grado). Las clases de hoy aparecen luego en el Inicio.',
  planeadores:'Crea un planeador por materia o grado. Dentro puedes agregar temas e ir marcando los que ya diste, y guardarlo como PDF.',
  planDet:'Marca cada tema como "dado" cuando lo veas en clase. El botón 🖨️ genera un PDF del planeador para imprimir o compartir.',
  calendario:'Registra fechas importantes del colegio (períodos, entregas, izadas…). Cada evento puede tener un recordatorio y añadirse a Google Calendar.',
  reuniones:'Guarda tus reuniones con agenda, acta y acuerdos. Puedes ponerles recordatorio, pasarlas a Google Calendar y exportar el acta en PDF.',
  reuDet:'Escribe la agenda, el acta y los acuerdos. El botón 🖨️ genera un PDF del acta, listo para imprimir o enviar.',
  proyectos:'Organiza tus proyectos de aula y transversales: objetivos, actividades y en qué van. Cada proyecto se puede exportar en PDF.',
  evidencias:'Toma fotos como evidencia de tu trabajo y quedan organizadas en carpetas visibles del teléfono, para tu evaluación de desempeño.',
  acudientes:'Guarda los números de los acudientes aquí dentro (sin agregarlos a tus contactos) y escríbeles por WhatsApp con mensajes listos.',
  biblioteca:'Consulta los documentos del MEN (PDF) que hayas copiado al teléfono, organizados por carpeta.',
  notas:'Trae tu planilla de notas (Excel o CSV) y ábrela para editarla; Égida guarda una copia de respaldo cada vez.',
  backup:'Crea una copia de seguridad cifrada de toda tu información y guárdala en Google Drive. Así puedes pasarla a otro teléfono o recuperarla.',
  modulos:'Importa módulos de clase (paquetes que te comparten) para sumar planeadores y guías por materia y grado.',
  tour:'Un recorrido guiado por Égida según tu tipo de profe. Útil la primera vez para conocer todo lo que puedes hacer.',
  pend:'Tu lista de tareas. Si a una le pones fecha y recordatorio, Égida te avisa a tiempo y aparece en tu Inicio. Toca el cuadro para marcarla como hecha.',
  observador:'Lleva el observador (anecdotario) de tus estudiantes: hechos académicos, de convivencia o reconocimientos, con su fecha. Es información reservada y puedes exportarla en PDF.',
  obsNew:'Describe el hecho de forma objetiva, sin juicios ni diagnósticos. Elige el estudiante, el tipo y la fecha.',
  efem:'Consulta las fechas conmemorativas del calendario escolar colombiano y añade al calendario las que vayas a trabajar (izadas de bandera, actividades).'
};
function ayuda(){ var t=HELP[cur().v]; if(t) alert(t); }

/* ---------- Exportar a PDF (usa la impresión de Android: imprimir o "Guardar como PDF") ---------- */
function _val(id,fb){ var e=document.getElementById(id); return e?e.value:(fb||''); }
function txtHtml(t){ t=esc((t||'').trim()); if(!t) return '<p style="color:#999">—</p>'; return '<p>'+t.replace(/\n{2,}/g,'</p><p>').replace(/\n/g,'<br>')+'</p>'; }
function pdfCab(){ var n=esc(S.perfilNombre||''), c=esc(S.colegio||''); var sub=[n,c].filter(function(x){return x;}).join(' · ');
  return '<div style="border-bottom:2px solid #6d28d9;padding-bottom:8px;margin-bottom:14px"><div style="font-size:20px;font-weight:700;color:#6d28d9">Égida</div>'+(sub?'<div style="font-size:12px;color:#555">'+sub+'</div>':'')+'</div>'; }
function docHTML(titulo,cuerpo){
  return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+
    'body{font-family:-apple-system,Roboto,Arial,sans-serif;color:#1a1a1a;margin:28px;line-height:1.5}'+
    'h1{font-size:22px;margin:0 0 4px}h2{font-size:16px;color:#6d28d9;border-bottom:1px solid #ddd;padding-bottom:4px;margin-top:22px}'+
    'h3{font-size:15px;margin-top:16px}p{margin:6px 0}ul{margin:6px 0 6px 18px}li{margin:3px 0}'+
    '.meta{color:#666;font-size:12px;margin-bottom:10px}blockquote{border-left:3px solid #c4b5fd;margin:8px 0;padding:2px 12px;color:#555}'+
    'code{background:#f3f0fb;padding:1px 4px;border-radius:4px}.foot{margin-top:30px;border-top:1px solid #ddd;padding-top:8px;color:#888;font-size:11px}'+
    '</style></head><body>'+pdfCab()+'<h1>'+esc(titulo)+'</h1><div class="meta">Generado el '+fmtFecha(hoyISO())+'</div>'+cuerpo+
    '<div class="foot">Égida · El amparo del maestro · DREAMHELL Software</div></body></html>';
}
function imprimir(titulo,cuerpo){ if(NB.print){ try{ NB.print(docHTML(titulo,cuerpo), titulo); }catch(e){ alert('No se pudo abrir la impresión.'); } } else alert('Esta versión no permite exportar a PDF.'); }
function pdfPlan(i){ var p=(S.planeadores||[])[i]; if(!p) return;
  var temas=p.temas||[], dados=temas.filter(function(t){return t.dado;}).length;
  var c='<div class="meta">'+esc(p.materia||'')+(p.grado?' · '+esc(p.grado):'')+'</div>';
  if(p.dba) c+='<p><b>DBA / estándar (MEN):</b> '+esc(p.dba)+'</p>';
  c+='<h2>Temas ('+dados+' de '+temas.length+' dados)</h2>';
  c+= temas.length? ('<ul>'+temas.map(function(t){return '<li>'+(t.dado?'✔ ':'◻ ')+esc(t.t)+'</li>';}).join('')+'</ul>') : '<p>Sin temas registrados.</p>';
  if(p.guia){ c+='<h2>Guía didáctica</h2>'+md(p.guia); }
  imprimir('Planeador — '+(p.titulo||''), c);
}
function pdfReu(i){ var r=(S.reuniones||[])[i]; if(!r) return;
  var c='<div class="meta">'+fmtFecha(r.fecha)+' · '+esc(r.tipo||'')+'</div>';
  c+='<h2>Agenda</h2>'+txtHtml(_val('rd_age',r.agenda));
  c+='<h2>Acta</h2>'+txtHtml(_val('rd_acta',r.acta));
  c+='<h2>Acuerdos y compromisos</h2>'+txtHtml(_val('rd_acu',r.acuerdos));
  imprimir('Acta — '+(r.titulo||'Reunión'), c);
}
function pdfProy(i){ var p=(S.proyectos||[])[i]; if(!p) return;
  var c='<div class="meta">'+esc(_val('pd_tipo',p.tipo))+' · '+esc(_val('pd_est',p.estado))+(p.grado?' · '+esc(_val('pd_gra',p.grado)):'')+'</div>';
  c+='<h2>¿De qué trata?</h2>'+txtHtml(_val('pd_desc',p.desc));
  c+='<h2>Objetivos</h2>'+txtHtml(_val('pd_obj',p.obj));
  c+='<h2>Actividades</h2>'+txtHtml(_val('pd_act',p.act));
  imprimir('Proyecto — '+(_val('pd_tit',p.titulo)||p.titulo||''), c);
}
function pdfPiar(){ var a=cur().arg, c=loadPiar()[a.c]; if(!c) return; var it=c.items[a.i]; var txt=''; try{ txt=NB.asset(it.p)||''; }catch(e){} if(!txt){ alert('No hay contenido para exportar.'); return; } imprimir(it.t||'Documento', md(txt)); }

/* ---------- Pendientes (tareas del docente, con recordatorio) ---------- */
function vPendientes(){
  var hoy=hoyISO();
  var ps=(S.pendientes||[]).slice().sort(function(a,b){ if(!!a.hecho!==!!b.hecho) return a.hecho?1:-1; return (a.fecha||'9999-99-99').localeCompare(b.fecha||'9999-99-99'); });
  var body='<div class="card"><label>Nueva tarea</label><input id="pe_txt" placeholder="Revisar talleres de 5°">'+
    '<label>¿Para cuándo? (opcional)</label><input id="pe_fec" type="date">'+
    '<label>Recordatorio</label><select id="pe_av">'+avisoOpts('')+'</select>'+
    '<button class="btn" onclick="addPend()">Agregar tarea</button></div>';
  if(!ps.length){ body+='<div class="card empty"><div class="big">✅</div>No tienes pendientes. Agrega tus tareas y, si les pones fecha y recordatorio, Égida te avisa a tiempo.</div>'; }
  else body+=ps.map(function(t){ var idx=S.pendientes.indexOf(t); var venc=(t.fecha&&t.fecha<hoy&&!t.hecho);
    return '<div class="card"><div class="row"><button onclick="togglePend('+idx+')" style="background:none;border:none;font-size:22px;margin:0;padding:0 10px 0 0;line-height:1">'+(t.hecho?'✅':'⬜')+'</button>'+
      '<div class="gro" style="'+(t.hecho?'opacity:.5;text-decoration:line-through':'')+'"><b>'+esc(t.txt)+'</b>'+(t.fecha?'<small style="'+(venc?'color:var(--danger)':'')+'">'+(t.aviso!=null?'🔔 ':'')+fmtFecha(t.fecha)+' · '+diasA(t.fecha)+'</small>':'')+'</div>'+
      '<button class="btn line" style="width:auto;padding:6px 10px;margin:0;color:var(--danger)" onclick="delPend('+idx+')">✕</button></div></div>';
  }).join('');
  return shell('Pendientes','Tus tareas, sin que se te pasen', body, true);
}
function addPend(){ var t=(document.getElementById('pe_txt').value||'').trim(); if(!t){ alert('Escribe la tarea'); return; } var av=document.getElementById('pe_av').value; S.pendientes.push({id:uid(),txt:t,fecha:document.getElementById('pe_fec').value||'',hecho:false,aviso:(av===''?null:parseInt(av))}); save(); syncAvisos(); render(); }
function togglePend(i){ var t=S.pendientes[i]; if(!t) return; t.hecho=!t.hecho; save(); syncAvisos(); render(); }
function delPend(i){ S.pendientes.splice(i,1); save(); syncAvisos(); render(); }

/* ---------- Observador del estudiante (anecdotario reservado, con PDF) ---------- */
var OBS_TIPOS=[['Académica','📘'],['Convivencia','🤝'],['Reconocimiento','⭐']];
function obsIco(t){ for(var i=0;i<OBS_TIPOS.length;i++) if(OBS_TIPOS[i][0]===t) return OBS_TIPOS[i][1]; return '📝'; }
function vObservador(){
  var os=(S.observador||[]).slice().sort(function(a,b){ return (b.fecha||'').localeCompare(a.fecha||''); });
  var body='<div class="note">📝 Registra hechos del estudiante (académicos, de convivencia o reconocimientos) con su fecha. Es información <b>reservada</b>: queda solo en tu teléfono.</div>';
  body+='<button class="btn" onclick="go(\'obsNew\')">+ Nueva observación</button>';
  if(os.length) body+='<button class="btn line" onclick="pdfObs()">🖨️ Imprimir / PDF del observador</button>';
  if(!os.length){ body+='<div class="card empty"><div class="big">📒</div>Aún no hay observaciones. Toca "+ Nueva observación".</div>'; }
  else body+=os.map(function(o){ return '<div class="card"><div class="row"><div class="ico">'+obsIco(o.tipo)+'</div><div class="gro"><b>'+esc(o.est||'(estudiante)')+'</b><small>'+esc(o.tipo||'')+(o.grado?' · '+esc(o.grado):'')+' · '+fmtFecha(o.fecha)+'</small></div><button class="btn line" style="width:auto;padding:6px 10px;margin:0;color:var(--danger)" onclick="delObs('+JSON.stringify(o.id).replace(/"/g,'&quot;')+')">✕</button></div><p style="margin:8px 0 0">'+esc(o.texto)+'</p></div>'; }).join('');
  return shell('Observador del estudiante','Anecdotario reservado', body, true);
}
function vObsNew(){
  var tipos=OBS_TIPOS.map(function(t){ return '<option>'+t[0]+'</option>'; }).join('');
  var body='<div class="card"><label>Estudiante</label><input id="o_est" placeholder="Nombre del estudiante">'+
    '<label>Grado (opcional)</label><input id="o_gra" placeholder="5°">'+
    '<label>Tipo</label><select id="o_tipo">'+tipos+'</select>'+
    '<label>Fecha</label><input id="o_fec" type="date" value="'+hoyISO()+'">'+
    '<label>Observación</label><textarea id="o_txt" rows="5" placeholder="Describe el hecho de forma objetiva, sin juicios ni diagnósticos…"></textarea>'+
    '<button class="btn" onclick="addObs()">Guardar</button></div>';
  return shell('Nueva observación','', body, true);
}
function addObs(){ var e=(document.getElementById('o_est').value||'').trim(); var t=(document.getElementById('o_txt').value||'').trim(); if(!e||!t){ alert('Escribe el estudiante y la observación'); return; } S.observador.push({id:uid(),est:e,grado:(document.getElementById('o_gra').value||'').trim(),tipo:document.getElementById('o_tipo').value,fecha:document.getElementById('o_fec').value||hoyISO(),texto:t}); save(); goBack(); }
function delObs(id){ if(!confirm('¿Eliminar esta observación?')) return; var a=S.observador||[]; for(var i=0;i<a.length;i++){ if(a[i].id===id){ a.splice(i,1); break; } } save(); render(); }
function pdfObs(){ var os=(S.observador||[]).slice().sort(function(a,b){ return (a.est||'').localeCompare(b.est||'')||(a.fecha||'').localeCompare(b.fecha||''); }); if(!os.length) return;
  var c=os.map(function(o){ return '<h3>'+esc(o.est||'')+(o.grado?' ('+esc(o.grado)+')':'')+'</h3><div class="meta">'+esc(o.tipo||'')+' · '+fmtFecha(o.fecha)+'</div>'+txtHtml(o.texto); }).join('');
  imprimir('Observador del estudiante', c);
}

/* ---------- Efemérides escolares de Colombia (consulta + añadir al calendario) ---------- */
var EFEM=[
  {m:1,d:null,t:'Inicio del año escolar',ic:'📚',n:'Bienvenida y empalme'},
  {m:3,d:8,t:'Día Internacional de la Mujer',ic:'♀️'},
  {m:3,d:21,t:'Día de la eliminación de la discriminación racial',ic:'✊🏾'},
  {m:4,d:22,t:'Día de la Tierra',ic:'🌍'},
  {m:4,d:23,t:'Día del Idioma y del Libro',ic:'📖'},
  {m:5,d:1,t:'Día del Trabajo',ic:'🛠️'},
  {m:5,d:15,t:'Día del Maestro',ic:'🍎',n:'En Colombia'},
  {m:5,d:21,t:'Día de la Afrocolombianidad',ic:'🪘'},
  {m:5,d:null,t:'Día de la Madre (segundo domingo)',ic:'💐'},
  {m:6,d:5,t:'Día Mundial del Medio Ambiente',ic:'🌱'},
  {m:6,d:null,t:'Día del Padre (tercer domingo)',ic:'👔'},
  {m:7,d:20,t:'Día de la Independencia de Colombia',ic:'🇨🇴'},
  {m:8,d:7,t:'Batalla de Boyacá',ic:'⚔️'},
  {m:9,d:8,t:'Día Internacional de la Alfabetización',ic:'✏️'},
  {m:9,d:null,t:'Día del Amor y la Amistad (tercer sábado)',ic:'💛'},
  {m:10,d:5,t:'Día Mundial de los Docentes',ic:'🎓'},
  {m:10,d:12,t:'Día de la Diversidad Étnica y Cultural',ic:'🌎'},
  {m:10,d:31,t:'Día de los Niños y las Niñas',ic:'🎈'},
  {m:11,d:25,t:'Día de la No Violencia contra la Mujer',ic:'🧡'},
  {m:12,d:3,t:'Día de las Personas con Discapacidad',ic:'♿'},
  {m:12,d:10,t:'Día de los Derechos Humanos',ic:'🕊️'}
];
function vEfem(){
  var meses=['','Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  var body='<div class="note">📅 Fechas conmemorativas del calendario escolar colombiano, para tus izadas de bandera y actividades. Toca "➕ A mi calendario" para añadir la que quieras (con recordatorio opcional luego).</div>';
  var curM=0;
  EFEM.forEach(function(e,i){ if(e.m!==curM){ curM=e.m; body+='<h3>'+meses[curM]+'</h3>'; }
    body+='<div class="card"><div class="row"><div class="ico">'+(e.ic||'📌')+'</div><div class="gro"><b>'+esc(e.t)+'</b><small>'+(e.d?e.d+' de '+meses[e.m].toLowerCase():'Fecha variable')+(e.n?' · '+esc(e.n):'')+'</small></div></div>'+
      (e.d?'<button class="btn line" style="margin-top:8px" onclick="efemAdd('+i+')">➕ A mi calendario</button>':'')+'</div>';
  });
  return shell('Efemérides escolares','Fechas conmemorativas de Colombia', body, true);
}
function efemAdd(i){ var e=EFEM[i]; if(!e||!e.d) return; var y=new Date().getFullYear(); var iso=y+'-'+pad2(e.m)+'-'+pad2(e.d);
  if(!S.calendario) S.calendario=[];
  if(S.calendario.some(function(x){ return x.fecha===iso && (x.titulo||'')===e.t; })){ alert('Ya está en tu calendario: '+e.t+'.'); return; }
  S.calendario.push({fecha:iso,tipo:'Conmemoración',titulo:e.t,nota:'Efeméride escolar',aviso:null}); save(); syncAvisos();
  alert('Agregado al calendario: '+e.t+' ('+fmtFecha(iso)+'). Puedes ponerle recordatorio en el Calendario.');
}

/* ---------- Aviso automático de versión nueva de la app ---------- */
function _verArr(s){ return (''+(s||'')).split('.').map(function(n){ return parseInt(n,10)||0; }); }
function _verMayor(a,b){ a=_verArr(a); b=_verArr(b); var n=Math.max(a.length,b.length); for(var i=0;i<n;i++){ var x=a[i]||0, y=b[i]||0; if(x>y) return true; if(x<y) return false; } return false; }
window.egidaAppUpd=function(json){
  var d=null; try{ d=JSON.parse(json); }catch(e){}
  if(!d||!d.versionName||!d.apk) return;
  var actual=(NB.appVer&&NB.appVer())||'0';
  if(!_verMayor(d.versionName, actual)) return;
  if(S._updOmit===d.versionName) return;           // el usuario ya ocultó esta versión
  if(document.getElementById('egUpdBar')) return;
  var bar=document.createElement('div'); bar.id='egUpdBar';
  bar.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:99999;background:#7a5cf6;color:#fff;padding:12px 14px;display:flex;align-items:center;gap:10px;box-shadow:0 -3px 14px rgba(0,0,0,.45);font-size:.97rem';
  bar.innerHTML='<span style="flex:1">⬆️ Hay una versión nueva de Égida ('+esc(d.versionName)+'). Toca para actualizar.</span>'+
    '<button id="egUpdGo" style="background:#fff;color:#4a2fb0;border:0;border-radius:10px;padding:9px 16px;font-weight:700">Actualizar</button>'+
    '<button id="egUpdX" aria-label="Cerrar" style="background:transparent;color:#fff;border:0;font-size:1.3rem;padding:0 6px">✕</button>';
  document.body.appendChild(bar);
  document.getElementById('egUpdGo').onclick=function(){ if(NB.openExt) NB.openExt(d.apk); };
  document.getElementById('egUpdX').onclick=function(){ try{ S._updOmit=d.versionName; save(); }catch(e){} bar.remove(); };
};
function appUpdCheck(){ try{ if(NB.appUpd) NB.appUpd(); }catch(e){} }

var VIEWS={ inicio:vInicio, bienvenida:vBienvenida, pend:vPendientes, observador:vObservador, obsNew:vObsNew, efem:vEfem, piar:vPiar, piarCat:vPiarCat, piarDoc:vPiarDoc, horario:vHorario, horarioNew:vHorarioNew, mas:vMas, planeadores:vPlaneadores, planNew:vPlanNew, planDet:vPlanDet, evidencias:vEvidencias, evFolder:vEvFolder, acudientes:vAcudientes, acuNew:vAcuNew, acuSend:vAcuSend, acuReg:vAcuReg, biblioteca:vBiblioteca, libGroup:vLibGroup, notas:vNotas, modulos:vModulos, progreso:vProgreso, calendario:vCalendario, calNew:vCalNew, docs:vDocs, clases:vClases, grupoNew:vGrupoNew, grupo:vGrupo, gnotas:vGNotas, gasist:vGAsist, stats:vStats, demo:vDemo, admin:vAdmin, tour:vTour, pres:vPres, fondo:vFondo, backup:vBackup, actualizar:vActualizar,
  reuniones:vReuniones, reuNew:vReunionNew, reuDet:vReunion, proyectos:vProyectos, proyNew:vProyectoNew, proyDet:vProyecto, modDet:vModDet, licencia:vLicencia, acerca:vAcercaDe, guia:vGuia, guiaProf:vGuiaProf, actividades:vActividades, didacticas:vDidacticas, carpeta:vCarpeta, config:vConfig, accedit:vAccedit, acces:vAccesibilidad, proyEgida:vProyectoEgida, dba:vDBA };
function render(){
  var v=cur().v, fn=VIEWS[v]||vInicio;
  document.getElementById('app').innerHTML = fn();
  applyFondo();
  window.scrollTo(0,0);
}

/* ---------- Inicio ---------- */
loadState();
applyTheme();
applyFondo();
try{ var _st=document.createElement('style'); _st.textContent='@keyframes egFade{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}} #app .wrap{animation:egFade .18s ease}'; document.head.appendChild(_st); }catch(e){}
if(!S.onboarded){ stack=[{v:'bienvenida'}]; }
render();
try{ syncAvisos(); }catch(e){}
try{ appUpdCheck(); }catch(e){}
