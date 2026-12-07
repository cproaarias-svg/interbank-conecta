/* =========================================================
   INTERBANK CONECTA — App del cliente
   Secuencia: Ingreso → Registro → Código → Historial → Compromisos
              → Semáforo → Caso solucionado
   ========================================================= */
let ME=lsGet('ibc_me',null);            // {id, nombre}
let LOC=lsGet('ibc_cliente',{notifs:[],seen:{},estado:{}});
function saveLoc(){ lsSet('ibc_cliente',LOC); }
function nombre(){ return (ME&&ME.nombre||'Cliente').trim(); }
function primerNombre(){ return nombre().split(/\s+/)[0]; }
function iniciales(){ return nombre().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase()||'C'; }
function misCasos(){ return ME?Store.all().filter(c=>c.clienteId===ME.id).sort((a,b)=>b.last-a.last):[]; }
function getCase(code){ return Store.get(code); }
function notify(code,txt){ LOC.notifs.unshift({t:Date.now(),code,txt,read:false}); LOC.notifs=LOC.notifs.slice(0,60); saveLoc(); pushCel(txt); }
function pushCel(txt){ try{ if(LOC.push&&window.Notification&&Notification.permission==='granted'&&document.hidden){ const n=new Notification('Interbank Conecta',{body:txt,icon:'icon-192.png',tag:'ibc'+Date.now()}); n.onclick=()=>window.focus(); } }catch(e){} }
function activarPush(){
  if(!window.Notification){ toast('Tu navegador no permite notificaciones; las verás dentro de la app.'); return; }
  Notification.requestPermission().then(p=>{ LOC.push=p==='granted'; saveLoc(); render(); toast(p==='granted'?'🔔 Notificaciones del celular activadas':'Permiso denegado: verás los avisos dentro de la app'); }).catch(()=>toast('No se pudo activar'));
}
function unread(){ return LOC.notifs.filter(n=>!n.read).length; }
function guardar(c){ LOC.seen[c.code]=c.history.length; LOC.estado[c.code]=c.estado; saveLoc(); Store.save(c); }

/* Avisos: detecta lo nuevo que hicieron el banco o el semáforo */
Store.onChange(()=>{
  let primero=null;
  misCasos().forEach(c=>{
    const visto=LOC.seen[c.code], n=c.history.length;
    if(visto===undefined){ LOC.seen[c.code]=n; LOC.estado[c.code]=c.estado; return; }
    if(n>visto){
      c.history.slice(visto).filter(h=>h.who!=='cliente').forEach(h=>{
        const txt=h.who==='asesor'?`💬 ${h.by||'Asesor'} (${c.code}): ${h.txt}`:h.ch==='Semáforo'?`🚦 ${c.code}: ${h.txt}`:`${c.code}: ${h.txt}`;
        notify(c.code,txt); if(!primero) primero=txt;
      });
      LOC.seen[c.code]=n;
    }
    if(LOC.estado[c.code]&&LOC.estado[c.code]!==c.estado&&c.estado!=='solucionado'){ const t=`📋 ${c.code}: tu caso pasó a “${ESTADO_CLI[c.estado]}”.`; notify(c.code,t); if(!primero) primero=t; }
    LOC.estado[c.code]=c.estado;
  });
  revisarPlazos();
  saveLoc();
  if(primero) toast(primero.length>90?primero.slice(0,88)+'…':primero);
  if(view.name==='chat'&&!document.getElementById('sheet')){ const i=document.getElementById('chatin'), v=i?i.value:'', f=document.activeElement===i; render(); const j=document.getElementById('chatin'); if(j){ j.value=v; if(f) j.focus(); } const b=document.getElementById('chatbox'); if(b) b.scrollTop=b.scrollHeight; return; }
  if(!document.getElementById('sheet') && !escribiendo()) render();
});
function revisarPlazos(){
  LOC.plazo=LOC.plazo||{};
  misCasos().filter(c=>c.estado!=='solucionado').forEach(c=>{
    const r=deadline(c)-now(), tot=c.sla*H;
    if(r>0&&r<tot*0.25&&!LOC.plazo[c.code+'p']){ LOC.plazo[c.code+'p']=1; notify(c.code,`⏳ ${c.code}: tu caso está por vencer su plazo (${etaTexto(c)}). El asesor ya fue alertado.`); }
    if(r<=0&&!LOC.plazo[c.code+'v']){ LOC.plazo[c.code+'v']=1; notify(c.code,`⚠️ ${c.code}: tu caso tiene retraso. Lo pasamos con prioridad a un asesor.`); }
  });
}
function escribiendo(){ const a=document.activeElement; return a&&(a.tagName==='TEXTAREA'||a.tagName==='INPUT'); }

/* ---------- Navegación ---------- */
let view={name:ME?'home':'login',params:{}}, stack=[], dTab='pasaporte', listF='todos', semF='todos', semSeg='sol', agSel=0;
function go(name,params={}){ stack.push(view); view={name,params}; render(); const m=document.querySelector('main'); if(m) m.scrollTop=0; }
function back(){ view=stack.pop()||{name:'home',params:{}}; render(); }
function tab(name){ stack=[]; view={name,params:{}}; render(); }
function openCase(code,t){ dTab=t||'pasaporte'; go('detail',{code}); }

function topbar(title,sub,o={}){
  const u=unread();
  return `<div class="topbar">${o.back?`<button class="iconbtn" onclick="back()" aria-label="Volver">${ICON.back}</button>`:''}<h1>${esc(title)}${sub?`<div class="sub">${esc(sub)}</div>`:''}</h1>${o.noHelp?'':`<button class="iconbtn" onclick="go('ayuda')" aria-label="Necesito ayuda" style="font-weight:800;font-size:19px">?</button>`}${o.noBell?'':`<button class="iconbtn" onclick="go('notifs')" aria-label="Avisos">${ICON.bell}${u?`<span class="dot">${u}</span>`:''}</button>`}</div>${estadoBD()}`;
}
function bottomNav(a){
  const it=[['home','Inicio',ICON.home],['list','Mis solicitudes',ICON.list],['sem','Semáforo',ICON.light],['profile','Perfil',ICON.user]];
  return `<nav class="bottom">${it.map(i=>`<button class="${a===i[0]?'on':''}" onclick="tab('${i[0]}')">${i[2]}<span>${i[1]}</span></button>`).join('')}</nav>`;
}
function caseCard(c,t){
  const s=semaforo(c);
  return `<div class="card tap" onclick="openCase('${c.code}','${t||'pasaporte'}')" ${t==='semaforo'?`style="border-left:5px solid var(--${s==='ok'?'azul':s})"`:''}>
    <div class="row between"><span class="code small" style="color:var(--verde-osc)">${c.code}</span>${t==='semaforo'?semBadge(c):estadoBadge(c)}</div>
    <h3 style="margin-top:8px">${esc(c.tipo)}${chatMsgs(c).length&&!chatPendiente(c)&&c.estado!=='solucionado'?' <span class="badge b-verde" style="font-size:10px">💬 respuesta</span>':''}</h3>
    ${c.prioridad&&c.estado!=='solucionado'?`<p class="small" style="color:var(--rojo)">⚑ Prioridad alta · reasignado a ${esc(c.responsable)}</p>`:''}
    <p class="small muted">${c.estado==='solucionado'?'Caso cerrado':c.estado==='registrado'?'Enviado al banco · esperando a un asesor':'Pendiente: '+esc(pendiente(c))}</p>
    ${t==='semaforo'?`<p class="small muted">🚦 ${esc(motivo(c))}</p>`:''}
    <div class="progress"><div style="width:${pct(c)}%"></div></div><div class="row between small muted"><span>${pct(c)}% completado</span><span>${c.estado==='solucionado'?'Caso cerrado':'⏱ Solución '+esc(etaTexto(c))}</span></div>
  </div>`;
}

/* ===== Ilustraciones propias (SVG) ===== */
const ILU={
login:`<svg class="hero-ilu flota" viewBox="0 0 320 190" aria-label="Ilustración: cliente atendido desde su celular">
  <ellipse cx="160" cy="180" rx="120" ry="8" fill="rgba(0,0,0,.12)"/>
  <rect x="112" y="18" width="96" height="160" rx="16" fill="#123524"/><rect x="118" y="26" width="84" height="144" rx="11" fill="#fff"/>
  <rect x="124" y="34" width="72" height="18" rx="6" fill="#00A651"/><circle cx="132" cy="43" r="4" fill="#fff"/><rect x="140" y="40" width="34" height="6" rx="3" fill="#fff" opacity=".85"/>
  <rect x="124" y="58" width="72" height="30" rx="7" fill="#E3F5EA"/><rect x="130" y="64" width="40" height="5" rx="2.5" fill="#00843F"/><rect x="130" y="74" width="56" height="4" rx="2" fill="#9FD9B8"/><rect x="130" y="80" width="30" height="4" rx="2" fill="#9FD9B8"/>
  <rect x="124" y="94" width="72" height="8" rx="4" fill="#EEF2F0"/><rect x="124" y="94" width="40" height="8" rx="4" fill="#00A651"/>
  <circle cx="134" cy="116" r="7" fill="#00A651"/><path d="M130.5 116l2.5 2.5 4.5-5" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>
  <circle cx="160" cy="116" r="7" fill="#00A651"/><path d="M156.5 116l2.5 2.5 4.5-5" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>
  <circle cx="186" cy="116" r="7" fill="none" stroke="#F2A900" stroke-width="3"/>
  <rect x="124" y="132" width="72" height="22" rx="8" fill="#00A651"/><rect x="138" y="140" width="44" height="6" rx="3" fill="#fff"/>
  <g transform="translate(30 30)"><rect width="78" height="38" rx="12" fill="#fff"/><path d="M58 38 l10 12 l-2 -12z" fill="#fff"/><circle cx="16" cy="19" r="8" fill="#DFF5E8"/><path d="M12 19l3 3 5-6" stroke="#00843F" stroke-width="2.2" fill="none" stroke-linecap="round"/><rect x="29" y="12" width="40" height="5" rx="2.5" fill="#123524"/><rect x="29" y="22" width="30" height="4" rx="2" fill="#9AA7A0"/></g>
  <g transform="translate(220 46)"><rect width="74" height="36" rx="12" fill="#FFF6DD"/><path d="M10 36 l-8 12 l14 -12z" fill="#FFF6DD"/><text x="37" y="15" font-size="9" text-anchor="middle" fill="#9A6B00" font-family="sans-serif" font-weight="700">IBC-2026</text><text x="37" y="28" font-size="9" text-anchor="middle" fill="#9A6B00" font-family="sans-serif">tu código</text></g>
  <g transform="translate(232 108)"><rect width="22" height="54" rx="10" fill="#123524"/><circle cx="11" cy="12" r="6" fill="#D93025" opacity=".35"/><circle cx="11" cy="27" r="6" fill="#F2A900" opacity=".35"/><circle cx="11" cy="42" r="6" fill="#00D26A"/></g>
  <g transform="translate(52 100)"><path d="M22 0 L42 8 V24 C42 38 32 46 22 50 C12 46 2 38 2 24 V8 Z" fill="#fff"/><path d="M13 25l6 6 11-12" stroke="#00A651" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>
  <circle cx="290" cy="30" r="4" fill="#fff" opacity=".6"/><circle cx="24" cy="150" r="5" fill="#fff" opacity=".5"/><circle cx="300" cy="170" r="3" fill="#fff" opacity=".5"/>
</svg>`,
hero:`<svg class="ilu" viewBox="0 0 132 110" aria-hidden="true">
  <rect x="44" y="14" width="62" height="96" rx="12" fill="rgba(255,255,255,.95)"/><rect x="52" y="24" width="46" height="10" rx="5" fill="#00A651"/>
  <rect x="52" y="40" width="46" height="16" rx="5" fill="#E3F5EA"/><rect x="52" y="62" width="30" height="5" rx="2.5" fill="#C9D6CF"/><rect x="52" y="71" width="40" height="5" rx="2.5" fill="#C9D6CF"/>
  <circle cx="104" cy="22" r="16" fill="#F2A900"/><path d="M104 13v9l6 4" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>
  <circle cx="40" cy="78" r="14" fill="#fff"/><path d="M33 78l5 5 9-10" stroke="#00A651" stroke-width="3.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`,
canales:`<svg class="ilu" viewBox="0 0 120 100" aria-hidden="true">
  <rect x="8" y="30" width="30" height="52" rx="7" fill="#fff"/><rect x="13" y="38" width="20" height="5" rx="2.5" fill="#F2A900"/><rect x="13" y="48" width="20" height="4" rx="2" fill="#E5D3A6"/>
  <circle cx="92" cy="30" r="18" fill="#fff"/><path d="M84 24c0 10 6 16 16 16l3-5-6-3-3 2c-3-1-5-3-6-6l2-3-3-6z" fill="#9A6B00"/>
  <path d="M74 66h36v22H74z" fill="#fff"/><path d="M70 66l22-14 22 14z" fill="#E5B640"/><rect x="88" y="74" width="8" height="14" fill="#E5B640"/>
  <path d="M42 56 C56 56 58 40 70 38" stroke="#9A6B00" stroke-width="2.5" fill="none" stroke-dasharray="4 4"/><path d="M42 64 C58 66 62 76 72 76" stroke="#9A6B00" stroke-width="2.5" fill="none" stroke-dasharray="4 4"/>
  <circle cx="54" cy="16" r="10" fill="#00A651"/><path d="M49 16l3.5 3.5 6.5-7" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/>
</svg>`,
chat:`<svg class="ilu" viewBox="0 0 120 100" aria-hidden="true">
  <circle cx="44" cy="46" r="26" fill="#fff"/><circle cx="44" cy="40" r="10" fill="#1565C0"/><path d="M26 64c4-10 12-14 18-14s14 4 18 14" fill="#1565C0"/>
  <path d="M30 40a14 14 0 0 1 28 0" stroke="#0D2A55" stroke-width="3" fill="none"/><rect x="26" y="38" width="6" height="10" rx="3" fill="#0D2A55"/><rect x="56" y="38" width="6" height="10" rx="3" fill="#0D2A55"/>
  <rect x="72" y="14" width="44" height="26" rx="10" fill="#fff"/><path d="M78 40 l-4 8 l10 -8z" fill="#fff"/><circle cx="84" cy="27" r="3" fill="#1565C0"/><circle cx="94" cy="27" r="3" fill="#1565C0"/><circle cx="104" cy="27" r="3" fill="#1565C0"/>
  <rect x="74" y="56" width="40" height="22" rx="9" fill="#1565C0"/><rect x="80" y="63" width="28" height="4" rx="2" fill="#fff"/><rect x="80" y="70" width="18" height="4" rx="2" fill="#fff" opacity=".8"/>
</svg>`,
semaforo:`<svg class="ilu" viewBox="0 0 120 100" aria-hidden="true">
  <rect x="16" y="10" width="30" height="80" rx="14" fill="#123524"/><circle cx="31" cy="28" r="9" fill="#D93025" opacity=".35"/><circle cx="31" cy="50" r="9" fill="#F2A900" opacity=".35"/><circle cx="31" cy="72" r="9" fill="#00D26A"/>
  <rect x="58" y="22" width="56" height="58" rx="10" fill="#fff"/><rect x="66" y="32" width="40" height="6" rx="3" fill="#00843F"/>
  <rect x="66" y="46" width="40" height="7" rx="3.5" fill="#E3F5EA"/><rect x="66" y="46" width="26" height="7" rx="3.5" fill="#00A651"/>
  <rect x="66" y="60" width="40" height="7" rx="3.5" fill="#E3F5EA"/><rect x="66" y="60" width="14" height="7" rx="3.5" fill="#F2A900"/>
</svg>`,
vacio:`<svg class="empty-ilu" viewBox="0 0 150 120" aria-hidden="true">
  <ellipse cx="75" cy="112" rx="56" ry="6" fill="#DCE7E1"/>
  <rect x="38" y="16" width="74" height="92" rx="12" fill="#fff" stroke="#C9D6CF" stroke-width="2"/>
  <rect x="50" y="30" width="50" height="10" rx="5" fill="#DFF5E8"/><rect x="50" y="48" width="38" height="6" rx="3" fill="#E6ECE8"/><rect x="50" y="60" width="46" height="6" rx="3" fill="#E6ECE8"/><rect x="50" y="72" width="30" height="6" rx="3" fill="#E6ECE8"/>
  <circle cx="108" cy="84" r="18" fill="#00A651"/><path d="M108 76v16M100 84h16" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>
</svg>`
};

/* Personajes ilustrados (propios) */
const PER={
asesora:(w=64)=>`<svg width="${w}" height="${w}" viewBox="0 0 80 80" aria-label="Asesora con audífonos" style="width:${w}px;height:${w}px">
  <circle cx="40" cy="40" r="40" fill="#E5EEFC"/>
  <path d="M14 80c2-16 13-24 26-24s24 8 26 24z" fill="#00A651"/><path d="M33 56l7 9 7-9" fill="#fff"/>
  <rect x="35" y="46" width="10" height="11" rx="4" fill="#E8B48F"/>
  <path d="M22 36c0-14 8-22 18-22s18 8 18 22c0 10-2 16-4 18H26c-2-2-4-8-4-18z" fill="#3B2418"/>
  <ellipse cx="40" cy="36" rx="13" ry="15" fill="#F2C29E"/>
  <path d="M27 31c3-8 9-11 13-11s11 3 13 11c-6-4-14-5-26 0z" fill="#3B2418"/>
  <circle cx="35" cy="37" r="1.8" fill="#2B1A12"/><circle cx="45" cy="37" r="1.8" fill="#2B1A12"/>
  <path d="M35.5 43c2.5 2.5 6.5 2.5 9 0" stroke="#B4553E" stroke-width="1.8" fill="none" stroke-linecap="round"/>
  <circle cx="31" cy="41" r="2.4" fill="#F4A3A3" opacity=".6"/><circle cx="49" cy="41" r="2.4" fill="#F4A3A3" opacity=".6"/>
  <path d="M25 37a15 15 0 0 1 30 0" stroke="#123524" stroke-width="3" fill="none"/>
  <rect x="21" y="34" width="7" height="11" rx="3.5" fill="#123524"/><rect x="52" y="34" width="7" height="11" rx="3.5" fill="#123524"/>
  <path d="M24 45c0 6 6 8 12 8" stroke="#123524" stroke-width="2" fill="none"/><circle cx="37" cy="53" r="2.4" fill="#123524"/>
</svg>`,
ayuda:(w=64)=>`<svg width="${w}" height="${w}" viewBox="0 0 80 80" aria-label="Persona pidiendo ayuda" style="width:${w}px;height:${w}px">
  <circle cx="40" cy="40" r="40" fill="#FFF3D6"/>
  <path d="M12 80c2-15 12-23 24-23s22 8 24 23z" fill="#1565C0"/>
  <rect x="31" y="47" width="10" height="11" rx="4" fill="#C98C64"/>
  <ellipse cx="36" cy="37" rx="12.5" ry="14" fill="#D9A07A"/>
  <path d="M23 34c0-11 6-16 13-16s13 5 13 15c-4-5-9-7-13-7s-9 3-13 8z" fill="#1E1E1E"/>
  <circle cx="31.5" cy="38" r="1.8" fill="#1E1E1E"/><circle cx="40.5" cy="38" r="1.8" fill="#1E1E1E"/>
  <path d="M32 45c2.5-1.6 5.5-1.6 8 0" stroke="#7A3E2A" stroke-width="1.8" fill="none" stroke-linecap="round"/>
  <path d="M29 33.5l4-1.5M43 33.5l-4-1.5" stroke="#1E1E1E" stroke-width="1.6" stroke-linecap="round"/>
  <rect x="45" y="58" width="12" height="18" rx="3" fill="#123524"/><rect x="47" y="60" width="8" height="13" rx="1.5" fill="#9FD9B8"/>
  <circle cx="61" cy="20" r="12" fill="#F2A900"/><text x="61" y="26" font-size="17" font-weight="800" text-anchor="middle" fill="#fff" font-family="sans-serif">?</text>
  <circle cx="50" cy="31" r="2.5" fill="#F2A900"/><circle cx="46" cy="36" r="1.5" fill="#F2A900"/>
</svg>`
};
const V={};

/* 1 · INGRESO */
V.login=()=>`<div class="login v5">
  <div class="logo"><div class="mark" style="width:72px;height:72px;border-radius:22px">${LOGO(54)}</div><h1>INTERBANK CONECTA</h1><p>Tu atención, sin repetir tu historia</p></div>
  ${ILU.login}
  <div style="margin-top:auto">
    <div class="card" style="box-shadow:0 4px 14px rgba(0,0,0,.08)"><div class="row"><div class="fic">${ICON.user}</div><div><b>Soy cliente</b><div class="muted small">Registra tu inconveniente y sigue tu caso de principio a fin</div></div></div>
      <label>¿Cómo te llamas?</label><input id="f-nombre" placeholder="Escribe tu nombre" autocomplete="given-name" maxlength="40" onkeydown="if(event.key==='Enter')ingresar()">
      <button class="btn mt" onclick="ingresar()">Ingresar</button></div>
    <p class="small muted" style="text-align:center;margin-top:6px">Prototipo académico con datos ficticios.<br>No solicita claves ni datos reales.</p>
  </div></div>`;
function ingresar(){
  const n=(document.getElementById('f-nombre')||{}).value||'';
  if(n.trim().length<2){ toast('Escribe tu nombre para continuar'); return; }
  ME={id:uid(),nombre:n.trim()}; lsSet('ibc_me',ME); LOC={notifs:[],seen:{},estado:{}}; saveLoc();
  stack=[]; view={name:'home',params:{}}; render();
}

/* Inicio */
let bannerIdx=0;
const BANNERS=[
  {cls:'',ilu:'canales',t:'Un solo código, todos los canales',p:'Con tu pasaporte sigues tu caso por app, llamada o agencia sin volver a explicarlo.',go:"tab('list')"},
  {cls:'b2',ilu:'chat',t:'¿Necesitas ayuda?',p:'Un asesor te orienta por chat, paso a paso. También puede llamarte.',go:'hablarAsesor()'},
  {cls:'b3',ilu:'semaforo',t:'Tu caso, siempre vigilado',p:'El semáforo avisa si tu caso se retrasa y lo pasa a otro asesor.',go:"tab('sem')"}
];
function bannerHtml(){ const b=BANNERS[bannerIdx%BANNERS.length];
  return `<div class="banner ${b.cls}" onclick="${b.go}" style="cursor:pointer"><h3>${b.t}</h3><p>${b.p}</p><p style="margin-top:8px;font-weight:700">Ver más →</p>${ILU[b.ilu]}</div>
  <div class="dots">${BANNERS.map((_,i)=>`<span class="${i===bannerIdx%BANNERS.length?'on':''}" onclick="bannerIdx=${i};render()"></span>`).join('')}</div>`; }
setInterval(()=>{ if(view.name==='home'&&!document.getElementById('sheet')&&!escribiendo()){ bannerIdx++; const el=document.getElementById('bannerbox'); if(el) el.innerHTML=bannerHtml(); } },6000);
V.home=()=>{
  const cs=misCasos(), act=cs.filter(c=>c.estado!=='solucionado'), cnt={verde:0,ambar:0,rojo:0}; act.forEach(c=>cnt[semaforo(c)]++);
  const next=act.slice().sort((a,b)=>deadline(a)-deadline(b))[0], sol=cs.length-act.length;
  return topbar('Hola, '+primerNombre(),'Bienvenido(a) a Interbank Conecta')+`<main>
  <div class="card hero" style="min-height:118px;padding-right:140px"><p style="opacity:.9;font-size:13px;margin:0">Solicitudes activas</p>
    <b style="font-size:40px;line-height:1.1;display:block">${act.length}</b><span class="badge" style="background:rgba(255,255,255,.22);color:#fff">${sol} solucionada${sol===1?'':'s'}</span>${ILU.hero}</div>
  <button class="btn" onclick="go('new')">${ICON.plus} Registrar un inconveniente</button>
  <div class="grid2 mt"><button class="quick" style="min-height:120px;gap:6px" onclick="hablarAsesor()">${PER.asesora(64)}<span>Hablar con un asesor</span><span class="small muted" style="font-weight:400">Chat o llamada</span></button><button class="quick" style="min-height:120px;gap:6px" onclick="go('ayuda')">${PER.ayuda(64)}<span>Necesito ayuda</span><span class="small muted" style="font-weight:400">Guía paso a paso</span></button></div>
  <div id="bannerbox" class="mt">${bannerHtml()}</div>
  <h2 class="mt">Tu atención, conectada</h2>
  <div class="card tap" onclick="tab('list')"><div class="row"><div class="fic ic-ver">${ICON.pass}</div><div style="flex:1;min-width:0"><span class="small muted">1 · Pasaporte de atención</span><h3 style="margin:2px 0">${cs.length} pasaporte${cs.length===1?'':'s'}</h3><p class="small muted">${cs.length?'Un código único con todo tu historial.':'Se crea al registrar tu primer inconveniente.'}</p></div></div></div>
  <div class="farrow">↓ cada registro actualiza tus compromisos</div>
  <div class="card tap" onclick="${next?`openCase('${next.code}','compromisos')`:`tab('list')`}"><div class="row"><div class="fic ic-azu">${ICON.track}</div><div style="flex:1;min-width:0"><span class="small muted">2 · Panel de compromisos</span><h3 style="margin:2px 0">${act.length} compromiso${act.length===1?'':'s'} activo${act.length===1?'':'s'}</h3><p class="small muted">${next?`Próximo: <b class="code">${next.code}</b> · ${esc(restante(next))}`:'Sin compromisos pendientes'}</p></div></div></div>
  <div class="farrow">↓ los plazos los vigila el semáforo</div>
  <div class="card tap" onclick="tab('sem')"><div class="row"><div class="fic ic-amb">🚦</div><div style="flex:1;min-width:0"><span class="small muted">3 · Semáforo</span>
    <div class="row" style="gap:12px;margin:6px 0;flex-wrap:wrap"><span class="row small" style="gap:4px"><span class="luz l-verde"></span><b>${cnt.verde}</b> en plazo</span><span class="row small" style="gap:4px"><span class="luz l-ambar"></span><b>${cnt.ambar}</b> riesgo</span><span class="row small" style="gap:4px"><span class="luz l-rojo"></span><b>${cnt.rojo}</b> detenido</span></div>
    <p class="small muted">Si tu caso se detiene, se alerta y se reasigna solo.</p></div></div></div>
  <div class="farrow">↺ cada alerta queda registrada en tu pasaporte</div>
  ${misCitas()}
  <h2 class="mt">Actividad reciente</h2>${cs.slice(0,2).map(c=>caseCard(c)).join('')||`<div class="card empty">${ILU.vacio}<p><b>Aún no tienes solicitudes</b></p><p class="small">Registra tu primer inconveniente y se generará tu pasaporte de atención.</p><button class="btn mt" onclick="go('new')">${ICON.plus} Registrar un inconveniente</button></div>`}
  </main>`+bottomNav('home');
};

V.list=()=>{
  let cs=misCasos();
  if(listF!=='todos') cs=cs.filter(c=>c.estado===listF);
  return topbar('Mis solicitudes','Tus pasaportes de atención')+`<main>
  <div class="chips mb">${[['todos','Todas'],['registrado','Registradas'],['proceso','En evaluación'],['espera','Pendientes'],['solucionado','Solucionadas']].map(f=>`<button class="chip ${listF===f[0]?'on':''}" onclick="listF='${f[0]}';render()">${f[1]}${f[0]!=='todos'?' ('+misCasos().filter(c=>c.estado===f[0]).length+')':''}</button>`).join('')}</div>
  <p class="small muted mb">Tu historial completo: puedes retomar cualquier caso desde la app, por teléfono o en agencia, sin volver a explicarlo.</p>
  ${cs.map(c=>caseCard(c)).join('')||`<div class="card empty">${ILU.vacio}<p><b>No hay solicitudes aquí</b></p><p class="small">Toca el botón + para registrar un inconveniente.</p></div>`}<div style="height:70px"></div>
  </main><button class="fab" onclick="go('new')" aria-label="Nueva solicitud">${ICON.plus}</button>`+bottomNav('list');
};

/* 2 · REGISTRO */
let nuevo={tipo:'',canal:'App',desc:'',doc:''}, creando=false;
V.new=()=>topbar('Nuevo inconveniente','',{back:true,noBell:true})+`<main>
  <div class="card">
    <label style="margin-top:0">Tipo de inconveniente</label>
    <select id="f-tipo" onchange="nuevo.tipo=this.value;slaInfo()"><option value="">Selecciona una opción</option>${Object.keys(TIPOS).map(t=>`<option ${nuevo.tipo===t?'selected':''}>${t}</option>`).join('')}</select>
    <div id="sla-info" class="small" style="margin-top:6px;color:var(--verde-osc)"></div>
    <label>Canal</label>
    <div class="chips">${CANALES.map(c=>`<button class="chip ${nuevo.canal===c?'on':''}" onclick="nuevo.desc=document.getElementById('f-desc').value;nuevo.canal='${c}';render()">${c}</button>`).join('')}</div>
    <label>Cuéntanos qué pasó</label>
    <textarea id="f-desc" placeholder="Ej.: me cobraron dos veces el mismo consumo..." oninput="nuevo.desc=this.value">${esc(nuevo.desc)}</textarea>
    <label>Adjuntar documento</label>
    <label class="btn sec sm" style="margin:0;font-weight:600">${ICON.clip} <span id="docname">${nuevo.doc?esc(nuevo.doc):'Elegir archivo'}</span><input type="file" style="display:none" onchange="nuevo.doc=this.files[0]?this.files[0].name:'';document.getElementById('docname').textContent=nuevo.doc||'Elegir archivo'"></label>
  </div>
  <button class="btn" id="btn-crear" onclick="crearCaso()">Generar mi pasaporte</button>
  <p class="small muted" style="text-align:center;margin-top:10px">Solo lo cuentas una vez. No compartas claves ni PIN.</p></main>`;
function slaInfo(){ const el=document.getElementById('sla-info'); if(!el) return; const t=TIPOS[nuevo.tipo];
  el.innerHTML=t?`→ Área responsable: <b>${t.area}</b> · Tiempo estimado de solución: <b>${t.sla<24?t.sla+' horas':Math.round(t.sla/24)+' día'+(t.sla>=48?'s':'')}</b>${GUIAS[nuevo.tipo]?`<div style="background:var(--verde-cl);border-radius:10px;padding:8px 10px;margin-top:8px;color:var(--texto)"><b>Mientras tanto:</b><ol style="margin:4px 0 0;padding-left:18px">${GUIAS[nuevo.tipo].map(g=>`<li>${g}</li>`).join('')}</ol></div>`:''}`:''; }

/* 3 · GENERADOR DE CÓDIGO */
async function crearCaso(){
  if(creando) return;
  nuevo.desc=document.getElementById('f-desc').value;
  if(!nuevo.tipo){ toast('Selecciona el tipo de inconveniente'); return; }
  if(nuevo.desc.trim().length<10){ toast('Cuéntanos qué pasó (mínimo 10 caracteres)'); return; }
  creando=true; const b=document.getElementById('btn-crear'); if(b) b.textContent='Generando…';
  const code=await Store.nextCode(), t=now(), T=TIPOS[nuevo.tipo], m=cargas();
  const resp=ASESORES.slice().sort((a,b)=>m[a]-m[b])[0];
  const c={code,clienteId:ME.id,cliente:nombre(),tipo:nuevo.tipo,canal:nuevo.canal,desc:nuevo.desc.trim(),created:t,sla:T.sla,area:T.area,responsable:resp,estado:'registrado',blocked:false,blockReason:'',
    pasos:PASOS.map((p,i)=>({n:p,done:i<1})),history:[],docs:[],citas:[],last:t};
  c.history.push({t,who:'cliente',ch:nuevo.canal,txt:c.desc,doc:nuevo.doc||undefined}); if(nuevo.doc) c.docs.push(nuevo.doc);
  c.history.push({t:t+1000,who:'sistema',ch:nuevo.canal,txt:`Pasaporte ${code} creado y enviado al equipo de ${T.area}. Asesor asignado: ${resp}. Plazo comprometido: ${T.sla} h.`});
  guardar(c); notify(code,`Tu pasaporte ${code} fue creado. Cualquier asesor podrá continuar tu caso con este código.`);
  nuevo={tipo:'',canal:'App',desc:'',doc:''}; creando=false;
  dTab='pasaporte'; stack=[{name:'home',params:{}}]; view={name:'detail',params:{code}}; render();
  sheet(`<div style="text-align:center"><h3 style="font-size:18px">¡Pasaporte creado!</h3><p class="muted small">Tu código único es</p>
    <div class="card" style="border:2px solid var(--gris-bd);box-shadow:none;margin:8px 0"><span class="code" style="font-size:24px">${code}</span></div>
    <button class="btn" onclick="copiar('${code}')">Copiar código</button>
    ${AUTO[c.tipo]?`<div style="background:var(--verde-cl);border:1.5px solid var(--verde);border-radius:14px;padding:12px;margin-top:12px;text-align:left"><b style="color:var(--verde-osc)">⚡ Solución inmediata disponible</b><p class="small" style="margin-top:4px">Este caso se puede resolver ahora mismo, sin esperar.</p><button class="btn mt" onclick="autoResolver('${code}')">${AUTO[c.tipo].btn}</button></div>`:''}
    <button class="btn gris mt" onclick="closeSheet();render()">Ver mi pasaporte</button>
    <p class="small muted mt">Tu caso ya le llegó al equipo del banco. Te avisaremos cuando un asesor responda.</p></div>`);
}
function copiar(code){ try{ navigator.clipboard.writeText(code).then(()=>toast('Código copiado'),()=>toast('Tu código: '+code)); }catch(e){ toast('Tu código: '+code); } }

function autoResolver(code){
  const c=getCase(code), A=AUTO[c.tipo]; if(!A) return;
  sheet(`<h3 style="text-align:center">⚡ Resolviendo tu caso</h3><p class="small muted" style="text-align:center">${code}</p><div id="autoSteps" class="mt"></div>`);
  let i=0;
  const tick=()=>{
    const box=document.getElementById('autoSteps'); if(!box) return;
    const fin=i===A.pasos.length-1;
    box.innerHTML=A.pasos.slice(0,i+1).map((p,k)=>`<div class="row" style="padding:8px 0"><div class="chk ${k<i||fin?'on':'now'}">${k<i||fin?'✓':''}</div><span style="font-size:14px">${esc(p)}</span></div>`).join('');
    i++;
    if(i<A.pasos.length) setTimeout(tick,900);
    else setTimeout(()=>{
      const c2=getCase(code), t=now(); c2.autoTried=true; c2.pasos.forEach(p=>p.done=true); c2.estado='solucionado'; c2.blocked=false; c2.solucion=A.fin; c2.solvedAt=t; c2.last=t;
      c2.history.push({t,who:'sistema',ch:'App',txt:'Solución inmediata en menos de 1 minuto: '+A.fin});
      guardar(c2); notify(code,`✅ ¡Tu caso ${code} se resolvió al instante! ${A.fin}`);
      closeSheet(); dTab='pasaporte'; view={name:'detail',params:{code}}; render(); toast('¡Caso solucionado al instante!');
    },900);
  };
  tick();
}

/* Detalle del caso */
function segTabs(){ return `<div class="seg">${[['pasaporte','🪪 Pasaporte'],['compromisos','📋 Compromisos'],['semaforo','🚦 Semáforo']].map(t=>`<button class="${dTab===t[0]?'on':''}" onclick="dTab='${t[0]}';render()">${t[1]}</button>`).join('')}</div>`; }
const CONN={
  pasaporte:'🔗 Cada registro llega al instante al asesor, actualiza el <b>Panel de compromisos</b> y reinicia el contador del <b>Semáforo</b>.',
  compromisos:'🔗 El plazo de este panel es lo que mide el <b>Semáforo</b>. Cada avance del asesor queda en tu <b>Pasaporte</b>.',
  semaforo:'🔗 Cada cambio de color queda en tu <b>Pasaporte</b> y, si llega a rojo, el <b>Panel</b> muestra al nuevo responsable.'
};
V.detail=({code,hist})=>{
  const c=getCase(code); if(!c) return topbar('Mi caso','',{back:true})+`<main><div class="empty">${Store.ready?'Pasaporte no encontrado':'Cargando…'}</div></main>`;
  if(c.estado==='solucionado'&&!hist) return V.solved(c);
  const s=semaforo(c);
  return topbar('Mi caso',c.code,{back:true})+`<main>
  <div class="card hero"><div class="row between"><span class="code" style="font-size:17px">${c.code}</span><span class="badge" style="background:#fff;color:var(--texto)"><span class="luz ${SEM[s].l}"></span>${SEM[s].t}</span></div>
    <h3 style="margin-top:8px">${esc(c.tipo)}</h3><p class="small" style="opacity:.9">${c.estado==='registrado'?'Enviado al banco':ESTADOS[c.estado]} · ${esc(c.area)}${c.prioridad&&c.estado!=='solucionado'?' · ⚑ Prioridad alta':''}</p>
    <div class="progress" style="background:rgba(255,255,255,.25)"><div style="width:${pct(c)}%;background:#fff"></div></div>
    <div class="row between small"><span>${pct(c)}% completado</span><span>${esc(restante(c))}</span></div></div>
  <div class="card"><div class="row between"><h3 style="margin:0">Estado de tu solicitud</h3>${estadoBadge(c)}</div>${estadoStepper(c)}
    <div class="sep"></div><div class="row" style="gap:12px"><div class="fic">${ICON.clock}</div><div><p class="small muted" style="margin:0">Tiempo estimado de solución</p><b style="font-size:17px">${esc(fechaEstimada(c))}</b><p class="small" style="margin:0;color:${deadline(c)<now()?'var(--rojo)':'var(--verde-osc)'}">${esc(etaTexto(c))}</p></div></div></div>
  <div class="grid2 mb"><button class="btn sm" style="justify-content:flex-start;padding:6px 10px" onclick="abrirChat('${c.code}')">${PER.asesora(36)}<span style="text-align:left;line-height:1.15">Hablar con un asesor${chatMsgs(c).length&&!chatPendiente(c)?' •':''}</span></button><button class="btn sec sm" style="justify-content:flex-start;padding:6px 10px" onclick="go('ayuda',{code:'${c.code}'})">${PER.ayuda(36)}<span style="text-align:left;line-height:1.15">Necesito ayuda</span></button></div>
  ${segTabs()}
  ${dTab==='pasaporte'?tabPasaporte(c):dTab==='compromisos'?panelCompromisos(c,'cliente')+citasCaso(c)+pasosHtml(c,false):semVisual(c,'cliente')}
  <div class="conn">${CONN[dTab]}</div></main>`+bottomNav('list');
};
function tabPasaporte(c){
  const abierto=c.estado!=='solucionado'; let h='';
  if(abierto&&AUTO[c.tipo]&&!c.autoTried) h+=`<div class="card" style="background:var(--verde-cl)"><h3 style="color:var(--verde-osc)">⚡ Solución inmediata disponible</h3><p class="small">Resuelve este caso ahora, sin esperar.</p><button class="btn mt" onclick="autoResolver('${c.code}')">${AUTO[c.tipo].btn}</button></div>`;
  if(abierto&&GUIAS[c.tipo]) h+=`<div class="card"><h3>Qué puedes hacer mientras tanto</h3><p class="small muted mb">Instrucciones para: ${esc(c.tipo)}</p>${GUIAS[c.tipo].map((g,i)=>`<div class="row" style="padding:6px 0;align-items:flex-start"><div class="chk on" style="width:24px;height:24px;font-size:13px">${i+1}</div><span style="font-size:14px">${g}</span></div>`).join('')}</div>`;
  h+=`<div class="card"><div class="row between"><h3>Historial del pasaporte</h3><span class="small muted">${c.history.length} registros</span></div><p class="small muted mb">App, llamada, agencia y semáforo en un solo lugar.</p>${timeline(c,'cliente')}
  ${c.docs&&c.docs.length?`<div class="sep"></div><p class="small muted">Documentos (${c.docs.length})</p>${c.docs.map(d=>`<div class="doc">${esc(d)}</div>`).join(' ')}`:''}</div>`;
  if(abierto) h+=`<div class="card"><h3>Agregar información</h3>
    <textarea id="msg" placeholder="Mensaje para el asesor..." style="min-height:70px"></textarea>
    <label class="btn gris sm" style="margin-top:8px;color:var(--texto);font-weight:600">${ICON.clip} <span id="mdoc">Adjuntar documento</span><input type="file" id="mfile" style="display:none" onchange="document.getElementById('mdoc').textContent=this.files[0]?this.files[0].name:'Adjuntar documento'"></label>
    <button class="btn mt" onclick="msgCliente('${c.code}')">${ICON.send} Enviar al asesor</button></div>
    <button class="btn sec mb" onclick="cambiarCanal('${c.code}')">${ICON.headset} Continuar por otro canal</button>`;
  return h;
}
function msgCliente(code){
  const c=getCase(code), txt=document.getElementById('msg').value.trim(), f=document.getElementById('mfile').files[0];
  if(!txt&&!f){ toast('Escribe un mensaje o adjunta un documento'); return; }
  const t=now(); c.history.push({t,who:'cliente',ch:'App',txt:txt||'Adjuntó un documento',doc:f?f.name:undefined}); if(f){ c.docs=c.docs||[]; c.docs.push(f.name); }
  if(c.estado==='espera') c.estado='proceso'; c.last=t; document.activeElement&&document.activeElement.blur(); guardar(c); render(); toast('Enviado: el asesor ya lo puede ver');
}
function cambiarCanal(code){
  sheet(`<h3>Continuar por otro canal</h3><p class="muted small mb">El asesor abrirá tu pasaporte <b class="code">${code}</b>. No repites nada.</p>
  <button class="btn gris mt" style="justify-content:flex-start" onclick="closeSheet();pedirLlamada('${code}')">${ICON.phone} Que me llamen · sin esperar en línea</button>
  <button class="btn gris mt" style="justify-content:flex-start" onclick="closeSheet();go('turno',{code:'${code}'})">${ICON.ticket} Turno en agencia · sin colas</button>
  <button class="btn gris mt" style="justify-content:flex-start" onclick="canalWeb('${code}')">${ICON.link} Banca por internet</button>`);
}
function canalWeb(code){ const c=getCase(code), t=now(); c.history.push({t,who:'sistema',ch:'Banca por internet',txt:'El cliente continuó por Banca por internet. El asesor accede al pasaporte sin pedirle que repita su consulta.'}); c.last=t; guardar(c); closeSheet(); render(); toast('Ingresa tu código en la banca: '+code); }
function pedirLlamada(code){
  const fr=['Lo antes posible (≈15 min)','Hoy 12:00 – 13:00','Hoy 17:00 – 18:00','Mañana 9:00 – 10:00'];
  sheet(`<h3>Que me llamen</h3><p class="small muted mb">Un asesor te llamará con tu pasaporte <b class="code">${code}</b> abierto.</p>${fr.map(f=>`<button class="btn gris sm mt" onclick="confirmarLlamada('${code}','${f}')">${ICON.phone} ${f}</button>`).join('')}`);
}
function confirmarLlamada(code,fr){
  const c=getCase(code), t=now(); c.citas=c.citas||[]; c.citas.push({tipo:'llamada',fr,estado:'pendiente'});
  c.history.push({t,who:'cliente',ch:'Llamada',txt:`Pidió que lo llamen: ${fr}.`}); c.last=t;
  guardar(c); notify(code,`Te llamaremos: ${fr}. Ten a la mano tu código ${code}.`); closeSheet(); render(); toast('Llamada pedida: el asesor ya la ve en su agenda');
}
let turnoSel={ag:0,dia:0,hora:-1};
V.turno=({code})=>{
  const dias=['Hoy','Mañana','Pasado mañana'];
  return topbar('Turno en agencia',code,{back:true,noBell:true})+`<main>
  <div class="card" style="background:var(--verde-cl)"><p class="small"><b>Sin colas:</b> llegas a tu hora, vas a la <b>Ventanilla Conecta</b> y el asesor ya tiene tu caso abierto.</p></div>
  <div class="card"><label style="margin-top:0">Agencia</label>
    <select onchange="turnoSel.ag=+this.value;turnoSel.hora=-1;render()">${AGENCIAS.map((a,i)=>`<option value="${i}" ${turnoSel.ag===i?'selected':''}>${a}</option>`).join('')}</select>
    <label>Día</label><div class="chips">${dias.map((d,i)=>`<button class="chip ${turnoSel.dia===i?'on':''}" onclick="turnoSel.dia=${i};turnoSel.hora=-1;render()">${d}</button>`).join('')}</div>
    <label>Hora · afluencia (semáforo)</label>
    <div class="grid2">${HORAS.map((h,i)=>{const v=afluencia(turnoSel.ag+turnoSel.dia,i),k=colorAfl(v),on=turnoSel.hora===i; return `<button class="chip ${on?'on':''}" style="border-radius:12px;padding:10px;text-align:left" onclick="turnoSel.hora=${i};render()"><b>${h}</b><br><span class="row small" style="gap:5px;margin-top:4px"><span class="luz l-${k}"></span>${k==='verde'?'Baja':k==='ambar'?'Media':'Alta'}</span></button>`;}).join('')}</div>
    <p class="small muted mt">💡 Elige una hora en verde para no hacer cola.</p></div>
  <button class="btn" onclick="confirmarTurno('${code}')">${ICON.ticket} Reservar turno</button></main>`;
};
function confirmarTurno(code){
  if(turnoSel.hora<0){ toast('Elige una hora'); return; }
  const c=getCase(code), dias=['Hoy','Mañana','Pasado mañana'], tk='C-'+String(Math.floor(Math.random()*900)+100);
  const tr={tipo:'turno',tk,ag:AGENCIAS[turnoSel.ag],dia:dias[turnoSel.dia],hora:HORAS[turnoSel.hora],estado:'pendiente'};
  c.citas=c.citas||[]; c.citas.push(tr);
  const t=now(); c.history.push({t,who:'cliente',ch:'Agencia',txt:`Reservó el turno ${tk} en ${tr.ag} · ${tr.dia} ${tr.hora}.`}); c.last=t;
  guardar(c); notify(code,`Turno ${tk} confirmado: ${tr.ag}, ${tr.dia} a las ${tr.hora}.`); turnoSel={ag:0,dia:0,hora:-1};
  dTab='compromisos'; stack=[{name:'home',params:{}}]; view={name:'detail',params:{code}}; render();
  sheet(`<div style="text-align:center"><p class="muted">Tu turno</p><p class="code" style="font-size:40px;color:var(--verde-osc);margin:4px 0">${tk}</p><p><b>${esc(tr.ag)}</b></p><p>${tr.dia} · ${tr.hora}</p>
  <div class="card mt" style="background:var(--gris-cl);box-shadow:none"><p class="small">Pasaporte vinculado: <b class="code">${code}</b></p><p class="small">Espera estimada: <b>menos de 5 minutos</b></p></div><button class="btn" onclick="closeSheet()">Entendido</button></div>`);
}
function citaTxt(x){ return x.tipo==='turno'?`🎫 <b>Turno ${x.tk}</b> · ${x.dia} ${x.hora} · ${esc(x.ag)}`:`📞 <b>Te llamaremos</b> · ${esc(x.fr)}`; }
function citasCaso(c){ const cs=citasDe(c); if(!cs.length) return ''; return `<div class="card"><h3>Citas vinculadas</h3>${cs.map(x=>`<div class="row small" style="padding:6px 0;justify-content:space-between"><span>${citaTxt(x)}</span><span class="badge ${x.estado==='atendida'?'b-azul':'b-ambar'}">${x.estado==='atendida'?'Atendida':'Pendiente'}</span></div>`).join('')}</div>`; }
function misCitas(){
  const items=[]; misCasos().forEach(c=>citasDe(c).filter(x=>x.estado==='pendiente').forEach(x=>items.push(`<div class="row small" style="padding:6px 0">${citaTxt(x)} · <span class="code">${c.code}</span></div>`)));
  return items.length?`<div class="card"><h3>Mis citas</h3>${items.join('')}</div>`:'';
}

/* 6 · SEMÁFORO */
V.sem=()=>{
  const segBar=`<div class="seg" style="grid-template-columns:1fr 1fr">${[['sol','🚦 Solicitudes'],['ag','🏦 Agencias']].map(t=>`<button class="${semSeg===t[0]?'on':''}" onclick="semSeg='${t[0]}';render()">${t[1]}</button>`).join('')}</div>`;
  if(semSeg==='ag'){
    return topbar('Semáforo','Afluencia en agencias hoy')+`<main>${segBar}
    <div class="card"><label style="margin-top:0">Agencia</label><select onchange="agSel=+this.value;render()">${AGENCIAS.map((a,i)=>`<option value="${i}" ${agSel===i?'selected':''}>${a}</option>`).join('')}</select>
    <p class="small muted mt">Verde: poca gente · Ámbar: espera media · Rojo: mucha gente.</p></div>
    ${HORAS.map((h,i)=>{const v=afluencia(agSel,i),k=colorAfl(v); return `<div class="card row" style="padding:12px 14px;border-left:5px solid var(--${k})"><b style="width:52px">${h}</b><div style="flex:1"><div class="progress" style="margin:0"><div style="width:${v}%;background:var(--${k})"></div></div></div><span class="badge ${SEM[k].cls}" style="width:70px;justify-content:center">${v}%</span></div>`;}).join('')}
    <button class="btn" onclick="elegirParaTurno()">${ICON.ticket} Reservar turno en hora verde</button></main>`+bottomNav('sem');
  }
  const cs=misCasos(), cnt={verde:0,ambar:0,rojo:0,ok:0}; cs.forEach(c=>cnt[semaforo(c)]++);
  const ord={rojo:0,ambar:1,verde:2,ok:3};
  let lista=cs.sort((a,b)=>ord[semaforo(a)]-ord[semaforo(b)]); if(semF!=='todos') lista=lista.filter(c=>semaforo(c)===semF);
  const ch=(f,lab)=>`<button class="chip ${semF===f?'on':''}" onclick="semF='${f}';render()">${lab}</button>`;
  return topbar('Semáforo','Estado de tus solicitudes')+`<main>${segBar}
  <div class="chips mb">${ch('todos','Todos')}${ch('rojo','🔴 '+cnt.rojo)}${ch('ambar','🟡 '+cnt.ambar)}${ch('verde','🟢 '+cnt.verde)}${ch('ok','✔ '+cnt.ok)}</div>
  ${lista.map(c=>caseCard(c,'semaforo')).join('')||`<div class="card empty"><div style="font-size:34px">🚦</div><p><b>${cs.length?'No hay casos con este color':'Aún no hay solicitudes que vigilar'}</b></p>${cs.length?'':'<p class="small">Cuando registres un inconveniente, el semáforo vigilará su plazo.</p>'}</div>`}
  <div class="card small muted"><b>Criterios:</b> 🟢 avanza en plazo · 🟡 usó más del 60% del plazo o 24 h sin movimiento · 🔴 bloqueado, plazo vencido o 48 h sin movimiento.</div></main>`+bottomNav('sem');
};
function elegirParaTurno(){
  const act=misCasos().filter(c=>c.estado!=='solucionado');
  if(!act.length){ toast('Primero registra un inconveniente'); return; }
  turnoSel.ag=agSel;
  if(act.length===1){ go('turno',{code:act[0].code}); return; }
  sheet(`<h3>¿Para qué caso es el turno?</h3>${act.map(c=>`<button class="btn gris sm mt" style="justify-content:space-between" onclick="closeSheet();go('turno',{code:'${c.code}'})"><span class="code">${c.code}</span><span>${esc(c.tipo)}</span></button>`).join('')}`);
}

/* 7 · CASO SOLUCIONADO */
V.solved=(c)=>{
  const canales=[]; c.history.forEach(h=>{ if(h.ch&&h.ch!=='Semáforo'&&!canales.includes(h.ch)) canales.push(h.ch); });
  const alertas=c.history.filter(h=>h.ch==='Semáforo'&&/ÁMBAR|ROJO/.test(h.txt)).length;
  return topbar('Mi caso',c.code,{back:true})+`<main>
  <div class="card" style="background:var(--verde-cl);border:1.5px solid var(--verde)"><div class="row between"><span class="code" style="font-size:16px">${c.code}</span><span class="badge b-azul">✔ Solucionado</span></div>
    <h3 style="margin-top:6px">${esc(c.tipo)}</h3><div class="progress"><div style="width:100%"></div></div><div class="row between small muted"><span>100% completado</span><span>Caso cerrado</span></div></div>
  <div class="card" style="text-align:center"><div style="width:72px;height:72px;border-radius:50%;background:var(--verde);color:#fff;font-size:40px;display:flex;align-items:center;justify-content:center;margin:6px auto 10px">✓</div>
    <h3 style="font-size:19px">¡Tu caso fue solucionado!</h3><p class="muted">${esc(c.solucion||TIPOS[c.tipo].sol)}</p></div>
  <div class="card"><h3>Resumen de tu atención</h3>
    <p class="small" style="margin-top:8px">🪪 Canales: <b>${esc(canales.join(' → '))}</b></p>
    <p class="small">💬 Consultas repetidas: <b style="color:var(--verde-osc)">0</b></p>
    <p class="small">📋 Compromiso cumplido: <b>${c.pasos.filter(p=>p.done).length} de ${c.pasos.length} pasos</b></p>
    <p class="small">🚦 Alertas del semáforo: <b>${alertas}${alertas?' (atendida'+(alertas>1?'s':'')+')':''}</b></p>
    <p class="small">👤 Atendido por: <b>${esc(c.responsable)}</b></p>
    <p class="small">⏱ Tiempo total: <b>${fmtDur((c.solvedAt||c.last)-c.created)}</b></p></div>
  <div class="card" style="text-align:center"><h3>¿Cómo calificas la atención?</h3>
    <div class="row" style="justify-content:center;gap:8px;font-size:34px;margin:8px 0">${[1,2,3,4,5].map(i=>`<span style="cursor:pointer;color:${(c.rating||0)>=i?'#F2A900':'#D0D5D9'}" onclick="calificar('${c.code}',${i})">★</span>`).join('')}</div>
    <p class="small muted">${c.rating?'¡Gracias por tu calificación!':'Toca las estrellas para calificar'}</p></div>
  <button class="btn sec" onclick="dTab='pasaporte';go('detail',{code:'${c.code}',hist:true})">Ver historial completo</button></main>`+bottomNav('list');
};
function calificar(code,n){ const c=getCase(code); c.rating=n; guardar(c); render(); toast('¡Gracias por calificar!'); }

/* ===== Mejora 3: Hablar con un asesor (chat) ===== */
function hablarAsesor(){
  const act=misCasos().filter(c=>c.estado!=='solucionado');
  sheet(`<div style="text-align:center">${PER.asesora(76)}</div><h3 style="text-align:center">Hablar con un asesor</h3><p class="small muted mb" style="text-align:center">Un asesor te orienta paso a paso. Ve todo tu historial, así que no tienes que repetir nada.</p>
  ${act.map(c=>`<button class="btn gris sm mt" style="justify-content:space-between" onclick="closeSheet();abrirChat('${c.code}')"><span>💬 ${esc(c.tipo)}</span><span class="code small">${c.code}</span></button>`).join('')}
  <button class="btn sm mt" onclick="chatGeneral()">${act.length?'Otra consulta / no sé usar la app':'Necesito orientación'}</button>`);
}
async function chatGeneral(){
  closeSheet();
  const code=await Store.nextCode(), t=now(), tipo='Orientación / ayuda con la app', T=TIPOS[tipo], m=cargas();
  const resp=ASESORES.slice().sort((a,b)=>m[a]-m[b])[0];
  const c={code,clienteId:ME.id,cliente:nombre(),tipo,canal:'Chat',desc:'Necesito orientación de un asesor.',created:t,sla:T.sla,area:T.area,responsable:resp,estado:'registrado',blocked:false,blockReason:'',pasos:PASOS.map((p,i)=>({n:p,done:i<1})),history:[],docs:[],citas:[],last:t};
  c.history.push({t,who:'sistema',ch:'Chat',txt:`Chat de orientación iniciado. Asesor asignado: ${resp}. Tiempo de respuesta estimado: menos de 10 minutos.`});
  guardar(c); abrirChat(code);
}
function abrirChat(code){ go('chat',{code}); setTimeout(()=>{ const b=document.getElementById('chatbox'); if(b) b.scrollTop=b.scrollHeight; },30); }
V.chat=({code})=>{
  const c=getCase(code); if(!c) return topbar('Chat','',{back:true})+'<main><div class="empty">Caso no encontrado</div></main>';
  const ms=chatMsgs(c), abierto=c.estado!=='solucionado';
  const burbuja=h=>h.who==='cliente'
    ?`<div style="align-self:flex-end;max-width:80%;background:var(--verde);color:#fff;border-radius:16px 16px 4px 16px;padding:9px 12px;font-size:14px">${esc(h.txt)}<div style="font-size:10px;opacity:.8;text-align:right;margin-top:3px">${fmtFecha(h.t).split('· ')[1]||''}</div></div>`
    :h.who==='asesor'?`<div class="row" style="align-self:flex-start;align-items:flex-end;gap:6px;max-width:88%">${PER.asesora(30)}<div style="flex:1;background:#fff;border:1px solid var(--gris-bd);border-radius:16px 16px 16px 4px;padding:9px 12px;font-size:14px"><b style="font-size:12px;color:var(--verde-osc)">${esc(h.by||'Asesor')}</b><br>${esc(h.txt)}<div style="font-size:10px;color:var(--gris);margin-top:3px">${fmtFecha(h.t).split('· ')[1]||''}</div></div></div>`
    :`<div style="align-self:center;font-size:12px;color:var(--gris);background:var(--gris-cl);border-radius:10px;padding:5px 10px;text-align:center;max-width:90%">${esc(h.txt)}</div>`;
  return topbar('Chat con asesor',c.code+' · '+c.tipo,{back:true,noBell:true,noHelp:true})+`
  <div class="row" style="padding:8px 14px;background:#fff;border-bottom:1px solid var(--gris-bd);gap:10px;flex-shrink:0"><div style="position:relative">${PER.asesora(44)}<span style="position:absolute;right:0;bottom:2px;width:11px;height:11px;border-radius:50%;background:#00D26A;border:2px solid #fff"></span></div><div style="flex:1;min-width:0"><b style="font-size:14px">${esc(c.responsable)}</b><div class="small muted">${chatPendiente(c)?'Notificado · responde en minutos':'Asesor de '+esc(c.area)}</div></div><button class="btn sec sm" style="width:auto;min-height:36px" onclick="pedirLlamada('${c.code}')">${ICON.phone}</button></div>
  <main id="chatbox" style="display:flex;flex-direction:column;gap:10px">
    <div style="align-self:center;text-align:center;max-width:90%">${PER.asesora(72)}<p style="font-weight:700;margin:6px 0 2px">${esc(c.responsable)}</p><p class="small muted" style="margin:0">Ve tu pasaporte completo: no necesitas repetir tu problema.</p></div>
    ${ms.map(burbuja).join('')}
    ${ms.length?'':`<div class="card" style="text-align:center"><p class="small">Escribe tu consulta o elige una opción:</p>${['¿Cómo va mi caso?','No sé qué documento enviar','Quiero que me llamen','No entiendo cómo usar la app'].map(q=>`<button class="chip" style="margin:4px" onclick="enviarChat('${c.code}','${q}')">${q}</button>`).join('')}</div>`}
  </main>
  ${abierto?`<div class="row" style="padding:10px 12px calc(10px + var(--safe-b));background:#fff;border-top:1px solid var(--gris-bd);gap:8px;flex-shrink:0"><input id="chatin" placeholder="Escribe un mensaje…" style="flex:1" onkeydown="if(event.key==='Enter')enviarChat('${c.code}')"><button class="btn" style="width:56px;min-height:48px;padding:0" onclick="enviarChat('${c.code}')" aria-label="Enviar">${ICON.send}</button></div>`
  :`<div class="demo-tag" style="padding:12px">Caso solucionado · el chat está cerrado</div>`}`;
};
function enviarChat(code,txtRapido){
  const el=document.getElementById('chatin'), txt=(txtRapido||(el&&el.value)||'').trim();
  if(!txt) return;
  const c=getCase(code), t=now(), primero=!chatMsgs(c).some(h=>h.who==='cliente');
  c.history.push({t,who:'cliente',ch:'Chat',txt}); c.last=t; if(c.estado==='espera') c.estado='proceso';
  if(primero) c.history.push({t:t+1,who:'sistema',ch:'Chat',txt:`${c.responsable} fue notificado y tiene tu historial completo. Respuesta estimada: menos de 10 minutos.`});
  if(el) el.value='';
  guardar(c); render(); const b=document.getElementById('chatbox'); if(b) b.scrollTop=b.scrollHeight;
  const i=document.getElementById('chatin'); if(i&&!txtRapido) i.focus();
}

/* ===== Mejora 5 (Valeria): Necesito ayuda, paso a paso ===== */
let ayudaPaso=0;
const TUTO=[
 ['🪪','Registra tu inconveniente','Toca “Registrar un inconveniente”, elige el tipo de problema y cuéntalo una sola vez.'],
 ['🔢','Guarda tu código','Recibirás un código como IBC-2026-1001. Con él cualquier asesor continúa tu caso.'],
 ['📋','Revisa el estado','En “Mis solicitudes” ves si tu caso está Registrado, En evaluación, Pendiente o Solucionado, y el tiempo estimado.'],
 ['🚦','Mira el semáforo','Verde: va a tiempo. Ámbar: está en riesgo. Rojo: se detuvo y se reasigna solo a otro asesor.'],
 ['🔔','Recibe avisos','Te avisamos cuando haya un avance, una respuesta o un retraso. Actívalos también en tu celular desde Perfil.'],
 ['💬','Pide ayuda humana','Si no puedes resolverlo solo, toca “Hablar con un asesor” o pide que te llamen.']
];
V.ayuda=({code})=>{
  const s=TUTO[ayudaPaso];
  return topbar('Necesito ayuda','Guía paso a paso',{back:true,noHelp:true})+`<main>
  <div class="card hero" style="text-align:center">${ayudaPaso===0?`<div style="margin:0 auto 4px">${PER.ayuda(70)}</div>`:''}<div style="font-size:44px">${s[0]}</div><p class="small" style="opacity:.9;margin:4px 0">Paso ${ayudaPaso+1} de ${TUTO.length}</p><h3 style="font-size:20px">${s[1]}</h3><p style="font-size:15px">${s[2]}</p>
    <div class="row" style="justify-content:center;gap:6px;margin-top:10px">${TUTO.map((_,i)=>`<span style="width:${i===ayudaPaso?22:8}px;height:8px;border-radius:4px;background:${i===ayudaPaso?'#fff':'rgba(255,255,255,.45)'}"></span>`).join('')}</div></div>
  <div class="grid2 mb"><button class="btn gris" ${ayudaPaso?'':'disabled style="opacity:.5"'} onclick="ayudaPaso=Math.max(0,ayudaPaso-1);render()">← Anterior</button><button class="btn" onclick="${ayudaPaso<TUTO.length-1?'ayudaPaso++;render()':`ayudaPaso=0;tab('home')`}">${ayudaPaso<TUTO.length-1?'Siguiente →':'¡Entendido!'}</button></div>
  <div class="card" style="background:linear-gradient(135deg,#E5EEFC,#F3F7FF)"><div class="row" style="gap:12px;margin-bottom:10px">${PER.asesora(70)}<div><h3 style="margin:0">¿Prefieres que te ayude una persona?</h3><p class="small" style="margin:4px 0 0">Un asesor ve tu historial y te guía paso a paso.</p></div></div>
    <button class="btn" onclick="${code?`abrirChat('${code}')`:'hablarAsesor()'}">💬 Hablar con un asesor</button>
    ${code?`<button class="btn sec mt" onclick="pedirLlamada('${code}')">${ICON.phone} Que me llamen</button>`:''}</div>
  <h2>Soluciones según tu problema</h2>
  ${Object.keys(GUIAS).filter(t=>t!=='Orientación / ayuda con la app'&&t!=='Otro inconveniente').map(t=>`<details class="card" style="padding:12px 14px"><summary style="font-weight:700;font-size:15px;cursor:pointer">${esc(t)}</summary><ol style="margin:8px 0 0;padding-left:20px;font-size:14px">${GUIAS[t].map(g=>`<li style="margin-bottom:4px">${g}</li>`).join('')}</ol><p class="small muted" style="margin-top:6px">Tiempo estimado: ${TIPOS[t].sla<24?TIPOS[t].sla+' h':Math.round(TIPOS[t].sla/24)+' día(s)'} · ${esc(TIPOS[t].area)}</p></details>`).join('')}
  </main>`+bottomNav('home');
};

/* Avisos y perfil */
V.notifs=()=>{
  const html=topbar('Avisos','',{back:true,noBell:true})+`<main>${LOC.notifs.map(n=>`<div class="card tap" onclick="openCase('${n.code}')" style="${n.read?'':'border-left:4px solid var(--verde)'}"><p class="small muted">${fmtFecha(n.t)} · <span class="code">${n.code}</span></p><p style="font-size:14px">${esc(n.txt)}</p></div>`).join('')||'<div class="empty">No tienes avisos</div>'}</main>`+bottomNav('home');
  LOC.notifs.forEach(n=>n.read=true); saveLoc(); return html;
};
V.profile=()=>topbar('Perfil','')+`<main>
  <div class="card row"><div style="width:56px;height:56px;border-radius:50%;background:var(--verde-cl);color:var(--verde-osc);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:20px">${esc(iniciales())}</div><div><b>${esc(nombre())}</b><div class="muted small">Cliente Interbank Conecta</div></div></div>
  <div class="card"><h3>Mi resumen</h3><p class="small">Pasaportes creados: <b>${misCasos().length}</b></p><p class="small">Casos solucionados: <b>${misCasos().filter(c=>c.estado==='solucionado').length}</b></p><p class="small">Consultas repetidas: <b style="color:var(--verde-osc)">0</b></p></div>
  <div class="card"><div class="row between"><div><h3 style="margin:0">🔔 Notificaciones del celular</h3><p class="small muted" style="margin:2px 0 0">Avances, respuestas y retrasos de tus casos</p></div>${LOC.push?'<span class="badge b-verde">Activadas</span>':`<button class="btn sm" style="width:auto" onclick="activarPush()">Activar</button>`}</div></div>
  <div class="card"><h3>Avisos</h3>${['Notificación en la app','Correo electrónico','SMS'].map((p,i)=>`<div class="row between" style="padding:8px 0"><span style="font-size:14px">${p}</span><input type="checkbox" ${i<2?'checked':''} style="width:24px;height:24px;-webkit-appearance:checkbox;appearance:auto;accent-color:var(--verde)"></div>`).join('')}</div>
  <button class="btn gris" onclick="borrarMias()">Borrar mis solicitudes</button>
  <button class="btn sec mt" onclick="salir()">${ICON.logout} Salir</button></main>`+bottomNav('profile');
function borrarMias(){
  sheet(`<h3>¿Borrar tus solicitudes?</h3><p class="small muted mb">Se eliminarán tus ${misCasos().length} pasaporte(s) de la base de datos, también para los asesores.</p><button class="btn rojo" onclick="confirmarBorrar()">Sí, borrar</button><button class="btn gris mt" onclick="closeSheet()">Cancelar</button>`);
}
function confirmarBorrar(){ misCasos().forEach(c=>Store.remove(c.code)); LOC={notifs:[],seen:{},estado:{}}; saveLoc(); closeSheet(); render(); toast('Solicitudes borradas'); }
function salir(){ ME=null; lsSet('ibc_me',null); LOC={notifs:[],seen:{},estado:{}}; saveLoc(); stack=[]; view={name:'login',params:{}}; render(); }

function render(){
  document.getElementById('app').classList.add('cli');
  document.getElementById('app').innerHTML=(V[view.name]||V.login)(view.params||{});
  if(view.name==='new') slaInfo();
}
Store.init(); render();
setInterval(()=>{ if(!document.getElementById('sheet')&&!escribiendo()) render(); },60000);
