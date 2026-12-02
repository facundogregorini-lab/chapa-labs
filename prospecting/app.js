// Panel de prospección: la interfaz. Las reglas están en core.js y lo propio de cada
// unidad en units.js; acá solo se dibuja y se llama a /api/prospecting.
(function () {
  'use strict';

  const C = window.ProspectingCore;
  const U = window.ProspectingUnits;
  const API = '/api/prospecting';
  const $ = (s, r = document) => r.querySelector(s);
  const main = $('#main');

  const state = {
    session: null,
    demo: false,
    unit: 'todas',
    view: 'hoy',
    data: {},        // por unidad: { accounts, events, templates, sheet, readAt, error, code }
    metrics: null,   // /api/metricas: { projects, errors }
    period: 'all',
    filters: {},     // por unidad: { stage, q, dims: { zone: 'Mar del Plata' } }
    breakdownDim: {},
    drawer: null,    // id de la cuenta abierta
    pending: null,   // envío esperando confirmación
    undo: {},        // id → { previous, version, label }
    shown: 100,
    more: {},        // bloques de Hoy desplegados completos
    editing: null,   // mensaje en edición: { unit, key, text, subject }
    agent: { replied: null, fails: 0, override: false }, // modo Enviar
    scripts: {}, scriptDrafts: {}, scriptEditing: {}, scriptSaving: false,
    pool: {}, poolView: {}, poolSaving: false, poolDuplicate: null,
    editingTargets: null, // unidad cuyas metas del embudo se están editando
    busy: false,     // una acción en curso: un doble clic no la repite
  };

  // ─── Utilidades ─────────────────────────────────────────────
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('es-AR');
  const int = (v) => (v === null || v === undefined || Number.isNaN(v) ? '—' : nf.format(Math.round(v)));
  const pct = (v) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : `${(v * 100).toLocaleString('es-AR', { maximumFractionDigits: v < 0.1 ? 1 : 0 })}%`);
  const money = (v) => (v === null || v === undefined ? '—' : `$${nf.format(Math.round(v))}`);
  const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const shortDay = (d) => (d ? `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}` : '');
  const when = (d) => {
    if (!d || d === 'sí') return d === 'sí' ? 'Sí' : '';
    const t = C.today();
    const day = d.slice(0, 10);
    const diff = C.daysBetween(t, day);
    const hour = d.length > 10 ? ` ${d.slice(11, 16)}` : '';
    if (diff === 0) return `hoy${hour}`;
    if (diff === -1) return `ayer${hour}`;
    if (diff === 1) return 'mañana';
    return shortDay(day) + (diff < -300 || diff > 300 ? ` ${day.slice(0, 4)}` : '');
  };
  const unitOf = (id) => U.get(id);
  const units = () => U.list();
  const color = (u) => `var(--${u.color})`;
  const icon = {
    wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.8-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.5-.3Z"/></svg>',
    mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M3 6h18v12H3zM3 7l9 6 9-6"/></svg>',
    copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M8 8h12v12H8zM4 16V4h12"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2Z"/></svg>',
    ig: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path stroke="currentColor" stroke-width="2" d="M6 6l12 12M18 6 6 18"/></svg>',
    chev: '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.4" d="m6 9 6 6 6-6"/></svg>',
    ext: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/></svg>',
    building: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="1.4"/><path d="M9 21v-4h6v4M9 7h1m4 0h1M9 11h1m4 0h1"/></svg>',
  };

  function store(key, value) {
    try {
      if (value === undefined) return JSON.parse(localStorage.getItem(`cl-pr-${key}`) || 'null');
      localStorage.setItem(`cl-pr-${key}`, JSON.stringify(value));
    } catch { /* sin storage */ }
    return null;
  }

  // ─── Red ────────────────────────────────────────────────────
  async function api(op, { method = 'GET', body, query = {} } = {}) {
    const url = new URL(API, location.origin);
    url.searchParams.set('op', op);
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    const r = await fetch(url, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
    const json = await r.json().catch(() => ({ error: `El servidor respondió ${r.status}.` }));
    if (!r.ok) throw Object.assign(new Error(json.error || 'Algo salió mal.'), { status: r.status, body: json });
    return json;
  }

  const unitRequests = new Map();
  // Cuándo se pidió por última vez cada unidad (para no releerla en cada vuelta a la pestaña).
  const unitLoadedAt = {};
  async function loadUnit(id, { quiet, noSync } = {}) {
    if (state.demo) {
      state.data[id] = window.ProspectingFixture.build(unitOf(id));
      return;
    }
    if (unitRequests.has(id)) return unitRequests.get(id);
    if (!quiet) state.data[id] = { loading: true };
    unitLoadedAt[id] = Date.now();
    const work = (async () => {
      try {
        const d = await api('data', { query: { unit: id } });
        state.data[id] = d;
        if (!noSync) maybeSync(id);
      } catch (err) {
        state.data[id] = { error: err.message, code: err.body && err.body.code };
        if (err.status === 401) { state.session.user = null; render(); }
      }
    })();
    unitRequests.set(id, work);
    try { return await work; }
    finally { if (unitRequests.get(id) === work) unitRequests.delete(id); }
  }

  // habita.: si la planilla no entró a su base en la última hora, se manda (una vez por sesión del panel).
  const synced = {};
  async function maybeSync(id, { force } = {}) {
    const d = state.data[id];
    if (state.demo || !d || !d.sync || synced[id] === 'running') return;
    const age = d.sync.lastImport ? Date.now() - Date.parse(d.sync.lastImport) : Infinity;
    if (!force && (synced[id] || age < 60 * 60 * 1000)) return;
    synced[id] = 'running';
    try {
      const { report } = await api('sync', { method: 'POST', body: { unit: id } });
      synced[id] = true;
      const n = (report.created || 0) + (report.legacy_sends || 0) + (report.updated || 0);
      if (force || n) toast(`Planilla traída: ${report.created || 0} cuentas nuevas, ${report.legacy_sends || 0} envíos históricos, ${report.updated || 0} actualizadas${report.held && report.held.length ? ` · ${report.held.length} para revisar en ${unitOf(id).appName}` : ''}.`);
      await loadUnit(id, { quiet: true, noSync: true });
      render();
    } catch (err) {
      synced[id] = true;
      if (force) toast(err.message, true);
    }
  }

  async function loadMetrics() {
    if (state.demo && window.ProspectingFixture) { state.metrics = window.ProspectingFixture.metrics(); return; }
    const r = periodRange();
    const q = r.from ? `?desde=${r.from}&hasta=${r.to}` : '';
    try {
      const res = await fetch(`/api/metricas${q}`);
      state.metrics = await res.json();
    } catch {
      state.metrics = { projects: {}, errors: { all: 'Sin conexión' } };
    }
  }

  // ─── Rutas ──────────────────────────────────────────────────
  // ─── Modo extensión ─────────────────────────────────────────
  // Una pestaña abierta con ?agente=1 es la de la extensión del navegador: lo que se confirme ahí se
  // guarda como hecho por un bot (executed_by), en habita y en Turnia. Queda en esa pestaña
  // (sessionStorage) aunque se navegue; ?agente=0 lo apaga. Las otras pestañas siguen siendo de personas.
  const AGENT_KEY = 'cl-agente';
  function agentMode() { try { return sessionStorage.getItem(AGENT_KEY) === '1'; } catch { return false; } }
  function syncAgentMode() {
    const q = new URLSearchParams(location.search).get('agente');
    try { if (q === '1') sessionStorage.setItem(AGENT_KEY, '1'); else if (q === '0') sessionStorage.removeItem(AGENT_KEY); } catch { /* sin storage */ }
    let bar = document.getElementById('agent-mode-banner');
    if (!agentMode()) { if (bar) bar.remove(); return; }
    if (bar) return;
    bar = document.createElement('div');
    bar.id = 'agent-mode-banner';
    bar.setAttribute('role', 'status');
    bar.setAttribute('data-testid', 'agent-mode-banner');
    bar.style.cssText = 'position:sticky;top:0;z-index:50;padding:8px 16px;background:#1f3d2b;color:#fff;font-size:13px;text-align:center';
    const exit = new URL(location.href); exit.searchParams.set('agente', '0');
    bar.innerHTML = `<strong>Modo extensión</strong> · lo que se confirme en esta pestaña cuenta como hecho por la extensión, no por una persona. <a href="${esc(exit.pathname + exit.search)}" style="color:#fff;text-decoration:underline">Salir del modo extensión</a>`;
    document.body.prepend(bar);
  }

  function readRoute() {
    syncAgentMode();
    const m = location.pathname.match(/^\/prospecting\/?(turnia|habita|todas)?/);
    state.unit = (m && m[1]) || 'todas';
    const v = new URLSearchParams(location.search).get('vista');
    state.view = state.unit === 'todas' ? (TODAS_VIEWS.includes(v) ? v : 'resumen') : v === 'followup' ? 'hoy' : UNIT_VIEWS.includes(v) ? v : 'hoy';
    if (v === 'odontologos' && state.unit === 'turnia') state.view = 'inmobiliarias';
    if (state.view === 'inmobiliarias' && window.ProspectingAgencies) state.agf = window.ProspectingAgencies.filtersFrom(new URLSearchParams(location.search), state.unit === 'turnia' ? window.ProspectingAgencies.TURNIA : window.ProspectingAgencies.HABITA);
  }
  // Pasar de un producto a otro desde arriba: la misma pestaña (Cola, Respuestas, Embudo, Reglas…), los
  // mismos filtros y el mismo lugar de la página, con un fundido corto. El otro producto ya se trajo en
  // segundo plano (fuPrefetchOther), así que no aparece «Cargando».
  function switchUnit(unit) {
    if (unit === state.unit) return;
    const view = state.view, u = unitOf(unit);
    const keeps = unit === 'todas' ? TODAS_VIEWS.includes(view)
      : view !== 'resumen' && UNIT_VIEWS.includes(view) && (view !== 'onboarding' || u?.onboarding) && (view !== 'inmobiliarias' || u?.agencies);
    state.fu.chartFocus = null;
    go(unit, keeps ? view : unit === 'todas' ? 'resumen' : 'hoy', { keepScroll: true });
    ensureLoaded();
    if (!state.demo && !isFu() && unit !== 'todas') {
      const other = units().find((x) => x.id !== unit);
      if (other && !state.data[other.id]?.accounts) loadUnit(other.id, { quiet: true, noSync: true }).catch(() => {});
    }
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      main.classList.remove('is-switching'); void main.offsetWidth; main.classList.add('is-switching');
    }
  }
  function go(unit, view, { replace, keepScroll } = {}) {
    const previousUnit = state.unit;
    // Al cambiar de producto se mantienen el período, quién ejecuta, la búsqueda y la etapa comercial si
    // existe en los dos (Prospectado, Demo enviada, Cuenta creada…); lo propio de cada uno vuelve a Todas.
    if (unit!==state.unit && state.fu?.queueView) {
      const qv=state.fu.queueView,shared=(window.ProspectingFollowup?.COMMERCIAL?.[unit]||[]).some(([k])=>k===qv.commercial);
      state.fu.queueView={...qv,commercial:shared?qv.commercial:null,situation:null,rule:null,tech:null,closed:false,limit:25};
    }
    if (unit !== state.unit && window.ProspectingAgencies && unit !== 'todas')
      state.agf = window.ProspectingAgencies.filtersFrom(new URLSearchParams(''), unit === 'turnia' ? window.ProspectingAgencies.TURNIA : window.ProspectingAgencies.HABITA);
    state.unit = unit;
    if (unit === 'todas') state.view = TODAS_VIEWS.includes(view) ? view : 'resumen';
    else state.view = view === 'followup' ? 'hoy' : UNIT_VIEWS.includes(view) ? view : 'hoy';
    if (UNIT_FU_VIEWS.includes(state.view)) state.fu.sub = state.view;
    state.shown = 100;
    const path = state.view === 'inmobiliarias' ? agUrl() :
      `/prospecting${unit === 'todas' ? '' : `/${unit}`}${state.view !== 'hoy' ? `?vista=${state.view}` : ''}${state.demo ? (state.view !== 'hoy' ? '&' : '?') + 'ejemplo=1' : ''}`;
    history[replace ? 'replaceState' : 'pushState']({}, '', path);
    render();
    if (unit !== previousUnit && isFu() && !state.demo)
      setTimeout(() => loadFollowup({ quiet: true }), 0);
    if (!isFu() && !state.demo && state.view!=='script') {
      ensureLoaded().then(render);
      loadMetrics().then(render);
    }
    main.focus({ preventScroll: true });
    if (!keepScroll) window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  

  window.addEventListener('popstate', () => {
    readRoute(); render();
    if (isFu() && !state.demo) loadFollowup({ quiet: true });
    else if (!state.demo) ensureLoaded().then(render);
  });


  // One source of truth per product: HABITA = /admin/script, TURNIA = its own
  // Script tab. Never substitute a hardcoded copy when the source is unavailable.
  async function loadScript(unit,{quiet=false}={}){
    if(!['habita','turnia'].includes(unit)||state.demo)return;
    if(!quiet){state.scripts[unit]={...(state.scripts[unit]||{}),loading:true,error:null};render();}
    try{
      const result=await api('script',{query:{unit}});
      const old=state.scripts[unit]||{};
      if(state.scriptDrafts[unit]===undefined||state.scriptDrafts[unit]===old.body)
        state.scriptDrafts[unit]=result.body||'';
      state.scripts[unit]={...result,loading:false,error:null};
    }catch(error){
      state.scripts[unit]={...(state.scripts[unit]||{}),loading:false,error:error.message};
    }
    if(state.unit===unit&&state.view==='script')render();
  }
  function renderScript(unit){
    if(!['habita','turnia'].includes(unit))return '<section class="card glass">Elegí HABITA o TURNIA.</section>';
    if(state.demo)return '<section class="card glass"><h2>Script comercial</h2><p>El script operativo se consulta con una sesión real, no en el ejemplo.</p></section>';
    if(!state.scripts[unit]){
      state.scripts[unit]={loading:true};
      if(!state.demo)setTimeout(()=>loadScript(unit,{quiet:true}),0);
    }
    const d=state.scripts[unit],body=state.scriptDrafts[unit]??d.body??'';
    const habita=unit==='habita',dirty=body!==(d.body||''),editing=Boolean(state.scriptEditing[unit]&&d.editable);
    const date=d.updated_at&&!Number.isNaN(Date.parse(d.updated_at))
      ?new Date(d.updated_at).toLocaleString('es-AR',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'America/Argentina/Buenos_Aires'})
      :null;
    const title=habita?'HABITA':'TURNIA';
    return '<section class="os-script-workspace" data-testid="commercial-script" data-script-unit="'+unit+'">'
      +'<header class="os-script-heading"><div><span class="os-kicker">'+title+' · GUÍA DE EJECUCIÓN</span><h2>SCRIPT COMERCIAL</h2>'
      +'<p>'+(habita?'El mismo documento operativo del panel original de HABITA y su extensión. Los cambios se sincronizan en ambas vistas.':'Documento de TURNIA, separado de HABITA. Registrá acá las instrucciones reales de su equipo.')+'</p></div>'
      +'<span class="os-script-source"><span class="os-script-source-dot"></span> '+(habita?'SINCRONIZADO CON HABITA':'SCRIPT DE TURNIA')+'</span></header>'
      +(d.loading?'<p class="os-script-loading" role="status">Cargando script…</p>'
        :d.error?'<div class="os-script-error" role="alert">No se pudo leer el script: '+esc(d.error)+' <button class="btn small" type="button" data-script-refresh>Reintentar</button></div>'
        :'<form class="os-script-editor" data-script-form>'
          +'<div class="os-script-editor-top"><div><h3>GUÍA DE TRABAJO</h3><p>'+(habita?'Fuente oficial: HABITA · /admin/script':'El texto queda guardado en la planilla operativa de TURNIA')+'</p></div>'
          +(editing?'<span class="os-script-editing-label">● EDITANDO DESDE CHAPA LABS</span>'
            :'<button class="btn primary os-script-edit-button" type="button" data-script-edit '+(d.editable?'':'disabled title="No se puede editar mientras no haya conexión con el documento"')+'>✎ Editar script</button>')+'</div>'
          +'<textarea name="body" data-script-body maxlength="20000" rows="21" aria-label="Script comercial de '+title+'"'
          +(!editing?' readonly':'')+' placeholder="Todavía no hay script para TURNIA. Añadí aquí los criterios y pasos comerciales aprobados.">'+esc(body)+'</textarea>'
          +'<footer class="os-script-bottom"><div class="os-script-meta"><span data-script-dirty>'+(dirty?'Cambios sin guardar':date?'Guardado el '+esc(date):'Todavía sin guardar')+'</span>'
          +'<span data-script-count>'+int(body.length)+' / 20.000 caracteres</span></div><div class="os-script-actions">'
          +(editing?'<button class="btn" type="button" data-script-cancel>Cancelar edición</button>'
            +'<button class="btn primary" type="submit" '+(!dirty||state.scriptSaving?'disabled':'')+'>'+(state.scriptSaving?'Guardando…':'Guardar cambios')+'</button>'
            :d.editable?'<span class="os-script-readonly">Usá «Editar script» para modificarlo aquí mismo.</span>'
            :'<span class="os-script-readonly">No se pudo habilitar la edición. Reintentá cargar el documento.</span>')
          +'</div></footer></form>')
      +(habita?'<p class="os-script-original-link">Fuente: <a href="https://www.habitaia.app/admin/script" target="_blank" rel="noopener noreferrer">Abrir script original en HABITA ↗</a></p>':'')
      +'</section>';
  }
  document.addEventListener('input',(e)=>{
    if(!e.target?.matches?.('[data-script-body]'))return;
    const unit=state.unit,src=state.scripts[unit];
    if(!src)return;
    const body=e.target.value,dirty=body!==(src.body||'');
    state.scriptDrafts[unit]=body;
    const form=e.target.closest('[data-script-form]');
    const note=form?.querySelector('[data-script-dirty]');
    const count=form?.querySelector('[data-script-count]');
    const save=form?.querySelector('button[type="submit"]');
    const discard=form?.querySelector('[data-script-discard]');
    if(discard)discard.disabled=!dirty;
    if(note)note.textContent=dirty?'Cambios sin guardar':'Sin cambios';
    if(count)count.textContent=int(body.length)+' / 20.000 caracteres';
    if(save)save.disabled=!dirty||state.scriptSaving;
  });
  document.addEventListener('click',(e)=>{
    const button=e.target.closest?.('[data-script-edit],[data-script-cancel],[data-script-refresh],[data-script-discard]');
    if(!button||!main.contains(button))return;
    const unit=state.unit,src=state.scripts[unit];if(!src)return;
    if(button.hasAttribute('data-script-edit')){
      if(!src.editable){toast('El documento todavía no está disponible para editar. Actualizá y reintentá.',true);return;}
      state.scriptEditing[unit]=true;render();main.querySelector('[data-script-body]')?.focus();
    }else if(button.hasAttribute('data-script-cancel')||button.hasAttribute('data-script-discard')){
      state.scriptDrafts[unit]=src.body||'';state.scriptEditing[unit]=false;render();
    }else if(src.error||state.scriptDrafts[unit]===(src.body||''))loadScript(unit);
  });
  document.addEventListener('submit',async(e)=>{
    if(!e.target?.matches?.('[data-script-form]'))return;
    e.preventDefault();e.stopImmediatePropagation();
    const unit=state.unit,src=state.scripts[unit],body=state.scriptDrafts[unit]??'';
    if(!src?.editable||!state.scriptEditing[unit]||state.demo||state.scriptSaving||body===(src.body||''))return;
    state.scriptSaving=true;render();
    try{
      const saved=await api('script',{method:'POST',body:{unit,body}});
      if(saved.body!==body)throw Error('El servidor no confirmó el contenido del script.');
      state.scripts[unit]={...saved,loading:false,error:null};state.scriptDrafts[unit]=saved.body;state.scriptEditing[unit]=false;
      toast('Script guardado en '+(unit==='habita'?'HABITA':'TURNIA')+'.');
    }catch(err){toast(err.message||'No se pudo guardar el script.',true);}
    finally{state.scriptSaving=false;if(state.unit===unit&&state.view==='script')render();}
  });

  // ─── Prospectos: antes de la cola ───────────────────────────
  // Las inmobiliarias que todavía no recibieron el saludo, con su ranking, lo que les falta para
  // entrar a la cola y los aprendizajes. Los datos, los estados y el ranking son del producto
  // (prospecting/pool-view.js los muestra); acá se piden y se manda cada operación.
  const Pool = window.ProspectingPool;
  const poolUnit = () => { const u = state.unit !== 'todas' ? unitOf(state.unit) : null; return u && u.pool && Pool ? u : null; };
  const poolOn = () => Boolean(poolUnit()) && state.view === 'prospectos' && !state.demo;
  const poolViewOf = (unit) => Pool.defaults(state.poolView[unit] || (state.poolView[unit] = {}));
  async function loadPool(unit, { quiet = false } = {}) {
    const prev = state.pool[unit] || {};
    if (prev.loading) return;
    state.pool[unit] = { ...prev, loading: true, error: quiet ? prev.error : null };
    if (!quiet) render();
    try {
      const message = poolViewOf(unit).message;
      const data = await api('pool', { query: { unit, ...(message ? { mensaje: message } : {}) } });
      state.pool[unit] = { data, loading: false, error: null, at: Date.now() };
    } catch (err) {
      state.pool[unit] = { ...prev, loading: false, error: err.message || 'Sin conexión.' };
    }
    if (state.unit === unit && state.view === 'prospectos') render();
  }
  function renderPool(u) {
    const p = state.pool[u.id];
    if (!p) { state.pool[u.id] = { loading: true }; setTimeout(() => { state.pool[u.id] = {}; loadPool(u.id, { quiet: true }); }, 0); }
    const d = state.pool[u.id] || {};
    return Pool.render(d.data || null, poolViewOf(u.id), { name: u.name.toUpperCase(), loading: d.loading, error: d.error, saving: state.poolSaving, duplicate: state.poolDuplicate });
  }
  /** Manda una operación de Prospectos y relee la lista. Devuelve el resultado o null si falló. */
  async function poolOp(unit, prospectos, done) {
    if (state.poolSaving) return null;
    state.poolSaving = true; render();
    try {
      const { result } = await api('pool', { method: 'POST', body: { unit, prospectos } });
      if (done) toast(typeof done === 'function' ? done(result) : done);
      state.poolSaving = false;
      if (prospectos.op !== 'guardar' && prospectos.op !== 'recalcular' && prospectos.op !== 'automatico') loadFollowup({ quiet: true }); // la cola cambia cuando una entra o sale
      await loadPool(unit, { quiet: true });
      return result;
    } catch (err) {
      state.poolSaving = false;
      if (err.body && err.body.code === 'DUPLICATE') state.poolDuplicate = err.message;
      else toast(err.message || 'No se pudo guardar.', true);
      render();
      return null;
    }
  }
  document.addEventListener('click', async (e) => {
    const t = e.target.closest && e.target.closest('[data-pool]');
    if (!t || !poolOn()) return;
    // Un enlace, un campo o un botón de formulario dentro de la fila no abren la ficha.
    if (t.dataset.pool === 'open' && e.target.closest('a, input, select, textarea, label')) return;
    const unit = state.unit, view = poolViewOf(unit), id = t.dataset.id, act = t.dataset.pool;
    if (act === 'tab') { view.tab = t.dataset.value; view.shown = 50; render(); }
    else if (act === 'status') { view.status = t.dataset.value; view.shown = 50; render(); }
    else if (act === 'situation') { view.situation = t.dataset.value; view.shown = 50; render(); }
    else if (act === 'more') { view.shown += 50; render(); }
    else if (act === 'open') { view.open = view.open === id ? null : id; view.adding = false; render(); if (view.open) main.querySelector('[data-testid="pool-detail"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    else if (act === 'close') { view.open = null; render(); }
    else if (act === 'add-toggle') { view.adding = !view.adding; view.open = null; state.poolDuplicate = null; render(); }
    else if (act === 'reload') loadPool(unit);
    else if (act === 'queue') await poolOp(unit, { op: 'cola', cuenta: id }, 'Pasó a la cola: ya puede recibir el saludo.');
    else if (act === 'explore') await poolOp(unit, { op: 'cola', cuenta: id, explorar: true }, 'Pasó a la cola por exploración.');
    else if (act === 'unqueue') await poolOp(unit, { op: 'sacar', cuenta: id }, 'Salió de la cola y volvió a Prospectos.');
    else if (act === 'reopen') await poolOp(unit, { op: 'reabrir', cuenta: id }, 'Reabierta.');
    else if (act === 'check') await poolOp(unit, { op: 'comprobar', cuenta: id }, (r) => `Avisos comprobados: ${int(Object.values(r.checks || {}).filter((c) => c.ok).length)} de ${int(Object.keys(r.checks || {}).length)} se pueden importar.`);
    else if (act === 'prepare') await poolOp(unit, { op: 'preparar', cuenta: id }, (r) => `En su panel: ${int((r.prep.items || []).filter((i) => i.ok).length)} de ${int((r.prep.items || []).length)} avisos, listos para importar.`);
    else if (act === 'autofill-run') await poolOp(unit, { op: 'completar' }, (r) => Pool.autofillRun(r.run));
    else if (act === 'recalc') await poolOp(unit, { op: 'recalcular' }, (r) => `Ranking recalculado en ${int(r.changed)} prospectos.`);
  });
  document.addEventListener('keydown', (e) => {
    const row = e.key === 'Enter' && e.target.matches && e.target.matches('tr[data-pool="open"]') ? e.target : null;
    if (row && poolOn()) row.click();
  });
  document.addEventListener('submit', async (e) => {
    const form = e.target && e.target.closest ? e.target.closest('[data-pool-form]') : null;
    if (!form || !poolOn()) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const unit = state.unit, view = poolViewOf(unit), kind = form.dataset.poolForm, values = Object.fromEntries(new FormData(form));
    const data = (state.pool[unit] || {}).data;
    if (!data) return;
    if (kind === 'save') {
      const row = data.rows.find((r) => r.id === form.dataset.id);
      if (!row) return;
      const valores = Pool.changes(row, data.catalog, values);
      const body = { op: 'guardar', cuenta: row.id, valores };
      if ((values.__zona || '').trim() !== (row.zone || '')) body.zona = (values.__zona || '').trim();
      if ((values.__decisor || '').trim() !== (row.decisor || '')) body.decisor = (values.__decisor || '').trim();
      if (!Object.keys(valores).length && body.zona === undefined && body.decisor === undefined) { toast('No hay cambios para guardar.'); return; }
      await poolOp(unit, body, 'Datos guardados: ranking y estado actualizados.');
    } else if (kind === 'discard') {
      if (await poolOp(unit, { op: 'descartar', cuenta: form.dataset.id, motivo: values.motivo }, 'Descartada.')) { view.open = null; render(); }
    } else if (kind === 'fill') {
      await poolOp(unit, { op: 'llenar', cantidad: Number(values.cantidad) }, (r) => r.added.length
        ? `${int(r.added.length)} a la cola${r.added.some((x) => x.explore) ? ` (${int(r.added.filter((x) => x.explore).length)} por exploración)` : ''}.`
        : 'No había calificadas para sumar.');
    } else if (kind === 'autofill') {
      const meta = String(values.meta || '').trim();
      await poolOp(unit, { op: 'automatico', activo: values.activo === '1', meta: meta ? Number(meta) : null }, values.activo === '1' ? 'Llenado automático activo.' : 'Llenado automático apagado.');
    } else if (kind === 'create') {
      state.poolDuplicate = null;
      const valores = {};
      for (const k of ['source_channel', 'source_batch']) if ((values[k] || '').trim()) valores[k] = values[k].trim();
      const r = await poolOp(unit, { op: 'crear', nombre: values.nombre, web: values.web, whatsapp: values.whatsapp, zona: values.zona, valores, confirmar: values.confirmar === '1' }, 'Agregada a Prospectos.');
      if (r) { view.adding = false; view.open = r.id; view.status = 'todos'; view.q = ''; render(); }
    }
  });
  document.addEventListener('input', (e) => {
    if (!e.target.matches || !e.target.matches('[data-pool-search]') || !poolOn()) return;
    const view = poolViewOf(state.unit);
    view.q = e.target.value; view.shown = 50;
    clearTimeout(loadPool.t);
    loadPool.t = setTimeout(() => { render(); const box = main.querySelector('[data-pool-search]'); if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); } }, 180);
  });
  document.addEventListener('change', (e) => {
    if (!e.target.matches || !e.target.matches('[data-pool-message]') || !poolOn()) return;
    poolViewOf(state.unit).message = e.target.value || null;
    loadPool(state.unit);
  });

  // ─── Período ────────────────────────────────────────────────
  const PERIODS = [['all', 'Histórico'], ['7', '7 días'], ['30', '30 días'], ['mes', 'Este mes']];
  function periodRange() {
    const t = C.today();
    if (state.period === '7') return { from: C.addDays(t, -6), to: t };
    if (state.period === '30') return { from: C.addDays(t, -29), to: t };
    if (state.period === 'mes') return { from: `${t.slice(0, 8)}01`, to: t };
    return { from: null, to: null };
  }
  function periodSeg() {
    return `<div class="seg" role="group" aria-label="Período">${PERIODS.map(([k, l]) => `<button type="button" data-period="${k}" aria-pressed="${state.period === k}">${l}</button>`).join('')}<span class="seg-thumb" aria-hidden="true"></span></div>`;
  }

  // ─── Filtros (desagregar) ───────────────────────────────────
  const filt = (id) => (state.filters[id] = state.filters[id] || { stage: 'all', q: '', dims: {} });
  function scoped(id) {
    const d = state.data[id];
    if (!d || !d.accounts) return [];
    const f = filt(id);
    return d.accounts.filter((a) => Object.entries(f.dims).every(([k, v]) => dimValue(a, k) === v));
  }
  function dimValue(a, k) {
    if (k === 'priority') return a.priority ? `P${a.priority}` : 'Sin dato';
    return String(a[k] || '').trim() || 'Sin dato';
  }
  function crumbs(id) {
    const u = unitOf(id);
    const f = filt(id);
    const entries = Object.entries(f.dims);
    if (!entries.length) return '';
    const label = (k) => (u.dims.find(([dk]) => dk === k) || [k, k])[1];
    return `<div class="crumbs" aria-label="Filtros activos"><span>Mirando:</span>${entries.map(([k, v]) => `<button type="button" data-undim="${esc(k)}" aria-label="Quitar filtro ${esc(label(k))}">${esc(label(k))}: ${esc(v)} ✕</button>`).join('')}<button type="button" data-undim="*">Ver todo</button></div>`;
  }

  // ─── Marco ──────────────────────────────────────────────────
  function renderTop() {
  const segs = [['todas', 'General', 's1'], ...units().map(u => [u.id, u.name, u.color])];
  $('#units').innerHTML = segs.map(([id, name, color]) =>
    `<button type="button" data-unit="${id}" aria-pressed="${state.unit === id}"><span class="dot" style="--c:var(--${color})"></span>${esc(name.toUpperCase())}${id === 'todas' || fuCount(id) === '' ? '' : `<span class="count num">${fuCount(id)}</span>`}</button>`
  ).join('');
  // Cola de ejecución, Embudo y después el resto (13/11/2026).
  const common = [['hoy','COLA DE EJECUCIÓN','☷',fuCount(state.unit)],['pipeline','EMBUDO','◫'],['leads','LEADS','◧'],['responder','RESPUESTAS','◌',replyCount(state.unit)],['prospectos','PROSPECTOS','▤'],['secuencias','REGLAS Y MENSAJES','◇'],['rendimiento','RESULTADOS','▥'],['etapas','ETAPAS Y SITUACIONES','⚙'],['script','SCRIPT','▣']];
  const tabs = state.unit === 'todas'
    ? [['resumen','RESUMEN','▦'],['hoy','COLA DE EJECUCIÓN','☷',fuCount('todas')],['pipeline','EMBUDOS','◫'],['prospectos','PROSPECTOS','▤'],['secuencias','REGLAS Y MENSAJES','◇'],['rendimiento','RESULTADOS','▥']]
    : common;
  $('#tabs').innerHTML = tabs.map(([key,label,glyph,num]) =>
    `<button type="button" role="tab" data-view="${key}" aria-selected="${state.view === key}"><span class="os-icon" aria-hidden="true">${glyph}</span>${label}${num ? `<span class="count num">${num}</span>` : ''}</button>`
  ).join('');
  const legacy = state.unit === 'todas' ? [] : [
    ['adquisicion','ADQUISICIÓN ANTERIOR'],
    ['responder-legado','BANDEJA DE WHATSAPP ANTERIOR'], 
    ['embudo','EMBUDO DE PRODUCTO'],
    ['cuentas','FICHAS DE CUENTAS'],
    ['enviar','ENVÍOS Y AUDIOS'],
    ...(unitOf(state.unit).agencies ? [['inmobiliarias',cfgOf(state.unit).title.toUpperCase()]] : []),
    ...(unitOf(state.unit).onboarding ? [['onboarding','ONBOARDING']] : []),
    ['mensajes','PLANTILLAS ANTERIORES'],
    ['playbook','PLAYBOOK']
  ];
  document.body.dataset.executing = state.fu?.task ? 'true' : 'false';
  $('#legacy-tabs').innerHTML = state.fu?.task ? '' : legacy.map(([key,label]) =>
    `<button type="button" data-view="${key}" aria-current="${state.view === key ? 'page' : 'false'}">${esc(label)}</button>`
  ).join('');
  document.body.dataset.unit = state.unit;
  $('#os-place').textContent = state.unit === 'todas' ? 'GENERAL' : (unitOf(state.unit)?.name || state.unit).toUpperCase();
  // El buscador busca en habita. y Turnia a la vez; el texto nombra lo que se busca en cada espacio.
  $('#gsearch').placeholder = state.unit === 'habita' ? 'Buscar inmobiliaria o teléfono' : state.unit === 'turnia' ? 'Buscar consultorio o teléfono' : 'Buscar cuenta o teléfono';
  $('#gsearch').title = 'Nombre, teléfono o código de la demo (/p/…), en habita. y Turnia';
  const userBtn = $('#user'), user = state.session && state.session.user;
  userBtn.hidden = !user && !state.demo;
  userBtn.textContent = state.demo ? 'Ej.' : user ? user.name.slice(0,2).toUpperCase() : '';
  userBtn.title = state.demo ? 'Salir del ejemplo' : user ? `${user.name} · cerrar sesión` : '';
  userBtn.setAttribute('aria-label', userBtn.title);
  requestAnimationFrame(() => document.querySelectorAll('.seg').forEach(moveThumb));
}

  function moveThumb(seg) {
    const thumb = seg.querySelector('.seg-thumb');
    const on = seg.querySelector('[aria-pressed="true"]');
    if (!thumb || !on) return;
    thumb.style.width = `${on.offsetWidth}px`;
    thumb.style.transform = `translateX(${on.offsetLeft}px)`;
  }

  function queueCount() {
    const d = state.data[state.unit];
    if (!d || !d.accounts) return 0;
    const q = C.queue(scoped(state.unit), unitOf(state.unit), { events: d.events });
    return q.conversations.length + q.followUps.length + q.greeted.length + q.fresh.length;
  }

  // Native Habita Follow-up workspace, while preserving Chapa's business switcher.
  // The original Habita tabs, title, utility destinations and hierarchy are
  // shared across queue, responses, funnel, rules, catalog and results.
  function habitaFuChrome(content) {
    // Turnia uses the same workspace chrome (tabs, mobile layout), adapted to
    // its own copy and destinations.
    const turnia=state.unit==='turnia',general=state.unit==='todas';
    const tabs=general?[
      ['resumen','RESUMEN'],['hoy','COLA DE EJECUCIÓN'],['pipeline','EMBUDOS'],
      ['prospectos','PROSPECTOS'],['secuencias','REGLAS Y MENSAJES'],['rendimiento','RESULTADOS'],
    ]:[
      ['hoy','COLA DE EJECUCIÓN'],['pipeline','EMBUDO'],['leads','LEADS'],
      ['responder','RESPUESTAS'],['secuencias','REGLAS'],
      ['etapas','ETAPAS Y SITUACIONES'],['rendimiento','RESULTADOS'],['script','SCRIPT'],
    ];
    const links=general?[]:turnia?[
      ['PANEL DE TURNIA','https://turniasalud.app/panel/prospeccion'],
    ]:[
      ['MI INMOBILIARIA','/panel'],['GALERÍA','/galeria'],
      ['PRECIOS','/precios'],['MI CUENTA','/cuenta'],
      ['IR A MI INMOBILIARIA','/inicio'],
    ].map(([label,path])=>[label,'https://www.habitaia.app'+path]);
    return `<header class="habita-fu-workspace-head" data-testid="habita-workspace-header">
      <div class="habita-fu-head-copy">
        <span class="habita-fu-eyebrow">${general?'GENERAL':'FOLLOW-UP'}</span>
        <h1>${general?'CENTRO COMERCIAL':'EJECUCIÓN COMERCIAL'}</h1>
        <p>${general?'Turnia y habita. en un solo lugar: la cola, los embudos y los resultados de cada uno.':turnia?'Gestioná el outreach y el seguimiento de todos tus consultorios.':'Gestioná el outreach y el seguimiento de todas tus inmobiliarias.'}</p>
      </div>
      <nav class="habita-fu-utilities" aria-label="Accesos de ${general?'Chapa Labs':turnia?'Turnia':'Habita'}">
        ${links.map(([label,href])=>`<a href="${href}" target="_blank" rel="noopener noreferrer">${label}</a>`).join('')}
      </nav>
    </header>
    <nav class="habita-fu-tabs" role="tablist" aria-label="Ejecución comercial">
      ${tabs.map(([key,label])=>`<button type="button" role="tab" data-view="${key}" aria-selected="${state.view===key}" class="${state.view===key?'is-on':''}">${label}</button>`).join('')}
    </nav>`+content;
  }

  function render() {
    // Keep open editors mounted across background render cycles on the same rule.
    const ruleKey=()=>main.querySelector('[data-fu-rule-form]')?.dataset.fuRuleKey;
    const previousRule=ruleKey();
    const editors=['[data-ab-card]:has([data-ab-config]:not([hidden]))','details.fu-ref-new-message[open]','[data-fu-version-edit-form]'];
    const openEditors=editors.map(selector=>main.querySelector(selector));
    const focus=document.activeElement;
    renderTop();
    if (!state.session) return;
    const s = state.session;
    if (!state.demo && !s.google) { main.innerHTML = setupScreen(); return after(); }
    if (!state.demo && !s.user) { main.innerHTML = loginScreen(); return after(); }
    if (isFu() && !state.demo && !state.fu.loading && !state.fu.error &&
        (!state.fu.n || (fuScope() !== 'todas' && !state.fu.n.units[fuScope()]) ||
         (fuScope() === 'todas' && units().some((u) => !state.fu.n.units[u.id] && !state.fu.n.errors[u.id]))))
      setTimeout(() => loadFollowup(), 0);
    if (state.unit === 'todas') main.innerHTML = state.view === 'resumen' ? renderCommercialOverview() : renderFu();
    else if (state.view === 'script') main.innerHTML = renderScript(state.unit);
    else if (UNIT_FU_VIEWS.includes(state.view) || state.view === 'followup' || state.view === 'responder') main.innerHTML = renderFu();
    else {
      const d = state.data[state.unit];
      if (!d || d.loading) main.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div>';
      else if (d.error) main.innerHTML = unitError(state.unit, d);
      else main.innerHTML = demoBanner() + readOnlyBanner(state.unit) + ({ hoy: renderToday, adquisicion: renderToday, responder: renderResponder, 'responder-legado': renderResponder, enviar: renderSend, onboarding: renderOnboarding, embudo: renderFunnelView, cuentas: renderAccounts, inmobiliarias: renderAgencies, mensajes: renderMessages, playbook: renderPlaybook }[state.view] || renderToday)(state.unit);
    }
    if((state.unit==='todas'||(state.unit==='habita'||state.unit==='turnia')&&(isFu()||state.view==='script'))&&!state.demo)
      main.innerHTML=habitaFuChrome(main.innerHTML);
    if(previousRule===ruleKey() && state.session.user){
      const targets=['[data-ab-card]','details.fu-ref-new-message','[data-fu-version-edit-form]'];
      openEditors.forEach((old,index)=>{
        if(!old)return;
        const next=main.querySelector(targets[index]);
        if(!next)return;
        const identity=el=>JSON.stringify([el.dataset,el.querySelector('form')?.dataset]);
        if(identity(old)!==identity(next))return;
        if(index===0 && [...old.querySelectorAll('[data-ab-version="A"] option')].map(o=>o.value).join()!==[...next.querySelectorAll('[data-ab-version="A"] option')].map(o=>o.value).join())return;
        next.replaceWith(old);
        if(old.contains(focus))focus.focus({preventScroll:true});
      });
    }
    after();
  }
  // Cuenta regresiva del modo Enviar y aviso de un envío abierto sin confirmar (por ejemplo, tras recargar).
  setInterval(() => {
    const card = document.getElementById('agent');
    if (card && card.dataset.state === 'wait' && !state.busy) {
      const left = Math.ceil(((store(`next-${state.unit}`) || 0) - Date.now()) / 1000);
      if (left <= 0) render();
      else { const st = card.querySelector('.agent-status'); if (st) st.textContent = `Ritmo seguro: esperá ${left} s para el próximo.`; }
    }
  }, 1000);

  // Entrada de cada vista: las tarjetas suben en cascada, las barras crecen y los números cuentan.
  // Solo al cambiar de unidad o de vista: un dato que se actualiza no repite la animación.
  let shownKey = null;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function enter() {
    const loaded = !main.querySelector(':scope > .skeleton');
    const key = `${state.unit}/${state.view}/${state.demo}`;
    const entering = loaded && key !== shownKey;
    if (loaded) shownKey = key;
    if (!entering || calm) return;
    // La clase queda lo que dura la entrada: si llegan datos en ese momento, la animación sigue.
    main.classList.add('entering');
    clearTimeout(enter.t);
    enter.t = setTimeout(() => main.classList.remove('entering'), 1600);
    main.querySelectorAll(':scope > .card, :scope > section, :scope > .notice').forEach((c, i) => c.style.setProperty('--n', Math.min(i, 12)));
    main.querySelectorAll('.kpi .value, .hero h1').forEach(countUp);
  }
  // Enteros con separador de miles (es-AR) y, opcionalmente, un prefijo o sufijo: «1.234», «45%».
  function countUp(el) {
    if (el.children.length) return;
    const m = /^([^\d-]*)(\d{1,3}(?:\.\d{3})*|\d+)([^\d,]*)$/.exec(el.textContent.trim());
    if (!m) return;
    const target = Number(m[2].replace(/\./g, ''));
    if (!Number.isFinite(target) || target < 2) return;
    const t0 = performance.now();
    const dur = Math.min(1400, 600 + Math.log10(target + 1) * 220);
    const step = (now) => {
      if (!el.isConnected) return;
      const k = Math.min(1, (now - t0) / dur);
      el.textContent = `${m[1]}${Math.round(target * (1 - (1 - k) ** 4)).toLocaleString('es-AR')}${m[3]}`;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function after() {
    enter();
    const p = storedPending();
    if (p && !state.pending && state.view !== 'enviar' && !$('#confirm').classList.contains('on')) { state.pending = p; showConfirmBar(p, { again: true }); }
    window.LiquidGlass && window.LiquidGlass.scan();
    requestAnimationFrame(() => document.querySelectorAll('.seg').forEach(moveThumb));
    bindCharts();
  }

  // Unidades cuya planilla escribe su propia app (Turnia): acá se mira y se mide; se opera allá.
  const isReadOnly = (id) => { const d = state.data[id]; return Boolean(d && d.readOnly && !state.demo); };
  function readOnlyBanner(id) {
    const u = unitOf(id);
    const d = state.data[id];
    // habita.: sin respuesta de su API se ve la planilla, que no tiene lo que se hizo en su panel.
    if (!state.demo && u.api && u.api.rows && d && d.apiError) return `<div class="notice glass"><span class="badge off">Sin conexión</span><span>No pudimos leer ${esc(u.appName)} (${esc(d.apiError)}). Lo que ves es la planilla, que no tiene lo que se hizo en ese panel.</span><a class="btn small" href="${esc(u.appUrl)}" target="_blank" rel="noopener">${icon.ext} Abrir ${esc(u.appName)}</a></div>`;
    if (!state.demo && u.api && u.api.rows && d && !d.error && !d.loading && !d.viaApi) return `<div class="notice glass"><span class="badge off">Planilla</span><span>Falta la clave de la API de ${esc(u.name)} en Vercel (${esc(u.api.secretEnvs.join(' o '))}): lo que ves es la planilla, que no tiene lo que se hizo en ${esc(u.appName)}.</span></div>`;
    if (!isReadOnly(id)) return '';
    return `<div class="notice glass"><span class="badge off">Solo lectura</span><span>La planilla de ${esc(u.name)} la escribe ${esc(u.appName)}. Para operar desde acá falta la clave de su API en Vercel (${esc((u.api && u.api.secretEnvs.join(' o ')) || '')}); mientras tanto, para contactar, abrí el panel.</span><a class="btn small primary" href="${esc(u.appUrl)}" target="_blank" rel="noopener">${icon.ext} Abrir ${esc(u.appName)}</a></div>`;
  }

  function demoBanner() {
    if (!state.demo) return '';
    return `<div class="notice glass"><span class="badge demo">Datos de ejemplo</span><span>Cuentas ficticias para recorrer el panel. Nada se guarda ni se envía a ninguna planilla.</span><button class="btn small" type="button" data-action="exit-demo">Salir del ejemplo</button></div>`;
  }

  // ─── Pantallas de acceso ────────────────────────────────────
  function setupScreen() {
    const s = state.session;
    const item = (ok, text) => `<li>${ok ? '✓' : '○'} ${text}</li>`;
    return `<div class="center"><section class="login glass strong" data-liquid="34" aria-labelledby="setup-title">
      <span class="eyebrow">Conexión pendiente</span>
      <h1 id="setup-title">Falta conectar las planillas</h1>
      <p class="sub">El panel lee y escribe la planilla de Google de cada unidad. Se configura una vez en Vercel (proyecto chapa-labs):</p>
      <ul style="margin:0;padding:0;list-style:none;display:grid;gap:6px">
        ${item(s.auth, '<code>PROSPECTING_PASSWORD</code>: la contraseña del equipo (opcional: sin ella, cualquiera con el link entra).')}
        ${item(s.google, '<code>GOOGLE_SERVICE_ACCOUNT_JSON</code>: el archivo JSON entero de la cuenta de servicio.')}
        ${s.googleProblem ? `<li style="color:var(--bad-text)">${esc(s.googleProblem)}</li>` : ''}
        ${s.units.map((u) => item(u.sheet, `<code>${esc(u.sheetEnv)}</code>: la planilla de ${esc(unitOf(u.id).name.replace(/\.$/, ''))}.`)).join('')}
      </ul>
      <p class="sub">Los pasos están en <code>docs/PROSPECCION.md</code> del repo.</p>
      <button class="btn primary" type="button" data-action="demo">Recorrer con datos de ejemplo</button>
    </section></div>`;
  }

  function loginScreen() {
    const last = store('name') || '';
    return `<div class="center"><form class="login glass strong" id="login" data-liquid="34" aria-labelledby="login-title">
      <span class="eyebrow">Chapa Labs</span>
      <h1 id="login-title">Entrar a Prospección</h1>
      <p class="sub">Tu nombre queda en cada contacto que registres.</p>
      <label class="field">Tu nombre<input name="name" autocomplete="nickname" required value="${esc(last)}"></label>
      ${state.session.auth ? '<label class="field">Contraseña del equipo<input name="password" type="password" autocomplete="current-password" required></label>' : ''}
      <p class="sub" id="login-error" role="alert"></p>
      <button class="btn primary" type="submit">Entrar</button>
      <button class="btn ghost" type="button" data-action="demo">Ver con datos de ejemplo</button>
    </form></div>`;
  }

  function unitError(id, d) {
    const u = unitOf(id);
    return `${demoBanner()}<section class="card glass"><div class="card-head"><div><span class="eyebrow">${esc(u.name)}</span><h2>No se pudo leer la planilla</h2><p class="sub">${esc(d.error)}</p></div></div>
      ${d.code === 'NO_SHEET' ? `<p class="sub">Creá (o elegí) la planilla de ${esc(u.name)}, compartila como Editor con <code>${esc(state.session.serviceEmail || 'la cuenta de servicio')}</code> y cargá su id en <code>${esc(u.sheetEnv)}</code>.</p>` : ''}
      <div class="btns"><button class="btn" type="button" data-action="reload">Reintentar</button></div></section>`;
  }

  // ─── Resumen general (todas las unidades) ───────────────────
  // ── Resumen general (overview.js): cada embudo contra su meta, la ejecución de su cola y el cruce ──
  const ovState = () => state.ov || (state.ov = { view: { period: 'semana', grain: 'dia', step: { habita: 1, turnia: 1 }, evoWeeks: 4, evoSel: {} }, metrics: null, metricsKey: null, loading: false,
    evo: { weeks: {}, loading: false }, evoCache: {} });
  /** Las métricas de cada semana de la Evolución semanal: un pedido por semana (el mismo período que usa
   *  el embudo contra la meta), de a uno, después de la cola y del período. Las semanas cerradas quedan guardadas. */
  const evoWeeksOf = (n) => window.ProspectingOverview.buckets(window.ProspectingOverview.evoDays(C.today(), n), 'semana')
    .map((b) => ({ key: b.key, label: b.label, from: b.days[0], to: b.days[b.days.length - 1] }));
  async function evoLoad() {
    const o = ovState();
    if (o.loading || o.evo.loading || state.demo || !state.session || !state.session.user || state.fu.loading) return;
    const missing = evoWeeksOf(o.view.evoWeeks).reverse().filter((w) => !o.evo.weeks[`${w.from}:${w.to}`]);
    if (!missing.length) return;
    o.evo.loading = true;
    try {
      for (const w of missing) {
        let m;
        try { m = await (await fetch(`/api/metricas?desde=${w.from}&hasta=${w.to}`)).json(); }
        catch { m = { projects: {}, errors: { all: 'Sin conexión' } }; }
        o.evo.weeks[`${w.from}:${w.to}`] = m;
        if (state.unit === 'todas' && state.view === 'resumen') render();
      }
    } finally { o.evo.loading = false; }
    if (state.unit === 'todas' && state.view === 'resumen') render();
  }
  /** Cada semana (lunes a domingo, hasta hoy) con la misma cuenta del embudo contra la meta de ese período. */
  function ovWeekly(u, d) {
    const o = ovState();
    const today = C.today();
    return evoWeeksOf(o.view.evoWeeks).map((w) => {
      const m = o.evo.weeks[`${w.from}:${w.to}`];
      const project = m && m.projects ? m.projects[u.metricsKey] || null : null;
      const ck = `${u.id}|${w.from}:${w.to}`;
      let hit = o.evoCache[ck];
      if (!hit || hit.accounts !== d.accounts || hit.project !== project) {
        const tf = C.targetFunnel(d.accounts, u, { range: { from: w.from, to: w.to }, metrics: project });
        hit = o.evoCache[ck] = { accounts: d.accounts, project, steps: tf ? tf.steps.map((x) => x.actual) : [] };
      }
      const end = new Date(w.key + 'T12:00:00Z');
      return { key: w.key, label: w.label, short: end.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', timeZone: 'UTC' }), partial: w.key > today, steps: (u.targets || []).map((_, k) => hit.steps[k] ?? null) };
    });
  }
  function ovRange() {
    const days = window.ProspectingOverview.periodDays(ovState().view.period, C.today());
    return { from: days[0], to: days[days.length - 1] };
  }
  /** Las cuentas de cada producto y sus métricas del período: una sola vez, después de la cola (nunca en paralelo con ella). */
  async function ovLoad() {
    const o = ovState();
    if (o.loading || state.demo || !state.session || !state.session.user || state.fu.loading) return;
    const r = ovRange();
    const key = `${r.from}:${r.to}`;
    const missing = units().filter((u) => !state.data[u.id] || (!state.data[u.id].accounts && !state.data[u.id].loading && !state.data[u.id].error));
    if (!missing.length && o.metricsKey === key) return;
    o.loading = true;
    try {
      for (const u of missing) await loadUnit(u.id, { quiet: true, noSync: true });
      if (o.metricsKey !== key) {
        try { o.metrics = await (await fetch(`/api/metricas?desde=${r.from}&hasta=${r.to}`)).json(); }
        catch { o.metrics = { projects: {}, errors: { all: 'Sin conexión' } }; }
        o.metricsKey = key;
      }
    } finally { o.loading = false; }
    if (state.unit === 'todas' && state.view === 'resumen') render();
  }
  function ovUnit(u0) {
    const u = withTargets(u0);
    const d = state.data[u.id];
    const o = ovState();
    const snap = state.fu.n && state.fu.n.units[u.id];
    const base = { id: u.id, name: u.name, color: color(u), perWeek: u.targets ? u.targets[0].perWeek : 0, snap, queueSteps: u.queueSteps || {},
      queueHtml: snap && window.ProspectingResults ? window.ProspectingResults.renderQueue(u.id, snap, fuResultsView(), { name: u.name, color: color(u) })
        : `<section class="rs-card" role="alert" data-testid="overview-queue-error-${esc(u.id)}"><h3>No llegó la cola de ${esc(u.name)}</h3><p class="rs-muted">${esc((state.fu.n && state.fu.n.errors && state.fu.n.errors[u.id]) || 'Sin datos.')}</p><button class="btn small" type="button" data-fu="reload">Reintentar</button></section>` };
    if (!d || !d.accounts) return { ...base, loading: !(d && d.error) };
    const project = o.metrics && o.metrics.projects ? o.metrics.projects[u.metricsKey] : null;
    const r = ovRange();
    const funnel = C.targetFunnel(d.accounts, u, { range: r, metrics: project });
    const perDay = new Map(((project && project.prospeccion && project.prospeccion.porDia) || []).map((x) => [x.date, x]));
    const daily = window.ProspectingOverview.periodDays(o.view.period, C.today()).map((date) => {
      const row = perDay.get(date);
      const tf = C.targetFunnel(d.accounts, u, { range: { from: date, to: date }, metrics: row ? { prospeccion: row } : null });
      return { date, steps: tf ? tf.steps.map((x) => x.actual) : [], targets: tf ? tf.steps.map((x) => x.target) : [] };
    });
    return { ...base, funnel, daily, evoSteps: (u.targets || []).map((t) => ({ key: t.key, label: t.label })), weekly: ovWeekly(u, d) };
  }

  function renderCommercialOverview() {
  if (state.demo) return renderOverview();
  if (!state.fu.n) return state.fu.error
    ? `<section class="card glass"><h2>No se pudo cargar la operación comercial</h2><p>${esc(state.fu.error)}</p><button class="btn primary" type="button" data-fu="reload">Reintentar</button></section>`
    : '<div class="skeleton"></div><div class="skeleton"></div>';
  if (window.ProspectingOverview) {
    ovLoad().then(() => evoLoad());
    const list = units().filter((u) => state.fu.n.units[u.id] || state.data[u.id]);
    const errors = Object.entries(state.fu.n.errors || {}).map(([u, e]) => `${fuName(u)}: ${e}`).join(' · ');
    return window.ProspectingOverview.render({ units: list.map(ovUnit), view: ovState().view, today: C.today(),
      notice: errors, loading: ovState().loading || ovState().evo.loading });
  }
  const s = F.summary(state.fu.n, 'todas');
  const entries = units().map(u => {
    const snap = state.fu.n.units[u.id];
    const sum = F.summary(state.fu.n,u.id);
    return `<button type="button" class="os-business-card" data-business="${u.id}" data-goto="${u.id}" data-view-to="hoy">
      <div class="os-business-head"><span class="eyebrow">${u.id === 'habita' ? '● INMOBILIARIAS · VIRTUAL STAGING' : '● SALUD · ASISTENTE DE TURNOS'}</span><span class="badge ${snap?'live':'off'}">${snap?'CONECTADO':'SIN DATOS'}</span></div>
      <h2>${esc(u.name)}</h2><p>${esc(u.icp || '')}</p>
      <div class="os-business-metrics">
        <div><strong>${int(sum.ready)}</strong><small>Listas</small></div>
        <div><strong>${int(sum.replies)}</strong><small>Respuestas</small></div>
        <div><strong>${int(sum.doneToday)}</strong><small>Hechas hoy</small></div>
      </div></button>`;
  }).join('');
  const today=state.fu.n.queue.slice(0,8);
  const errors=Object.entries(state.fu.n.errors).map(([u,e])=>`<div class="notice glass"><span class="badge off">${esc(fuName(u))}</span>${esc(e)}</div>`).join('');
  return `<section class="hero"><div><span class="eyebrow">CHAPA LABS / GENERAL</span><h1>Tu centro de operaciones comerciales.</h1><p>Dos negocios, una sola ejecución. Priorizá el trabajo del día, entendé dónde se frena el avance y entrá a cada equipo sin cambiar de herramienta.</p></div><span class="os-tag">VISTA CONSOLIDADA</span></section>
    ${errors}
    <section class="card glass"><div class="os-section-heading"><div><span class="os-kicker">ACTIVIDAD DE HOY</span><h2>El pulso comercial</h2></div><button class="btn small" type="button" data-view="rendimiento">Ver resultados →</button></div>
    <div class="kpis" style="margin-top:15px">
      ${kpi('Acciones listas', int(s.ready),'Ejecutables ahora')}
      ${kpi('Respuestas', int(s.replies),'Esperan respuesta')}
      ${kpi('Demos pendientes', int(s.demos),'Por crear o enviar')}
      ${kpi('Enviadas hoy', int(s.doneToday),'Confirmadas')}
      ${kpi('Programadas', int(s.scheduled),'Pendientes futuras')}
      ${kpi('Bloqueadas', int(s.blocked),'Con motivo registrado')}
    </div></section>
    <section><div class="os-section-heading" style="margin-bottom:13px"><div><span class="os-kicker">WORKSPACES</span><h2>Elegí dónde enfocarte</h2></div></div><div class="os-business-cards">${entries}</div></section>
    <section class="os-action-banner"><div><strong>${int(s.ready)} acciones esperan al equipo</strong><p>Empezá con respuestas y demos pendientes; el motor de cada producto determina qué puede ejecutarse.</p></div><button class="btn" data-view="hoy" type="button">IR A LA COLA UNIFICADA →</button></section>
    <section class="card glass"><div class="os-section-heading"><div><span class="os-kicker">PRIORIDAD</span><h2>Próximas acciones</h2></div><button class="btn small" data-view="hoy" type="button">Ver toda la cola</button></div>
      <div class="rows" style="margin-top:12px">${today.map(x=>fuRow(x)).join('')||'<p class="empty">No hay tareas listas ahora.</p>'}</div></section>`;
}

  // Copied verbatim from Habita's situationNotes in admin-followup.tsx:
  // the same canonical descriptions must be visible in Chapa even when the
  // agency never created a custom override for the situation.
  const HABITA_SITUATION_NOTES = {
    sin_respuesta:'Todavía no respondió al mensaje.',
    confirmo_numero:'Confirmó que es el WhatsApp de la inmobiliaria.',
    interesado:'Quiere conocer o probar HABITA.',
    neutro:'Respondió sin expresar interés ni rechazo.',
    pregunta_precios:'Consultó por planes, créditos o precios.',
    mas_adelante:'Pidió retomar la conversación más adelante.',
    recontactar_vacaciones:'Pidió retomar después de sus vacaciones. No altera su etapa del embudo.',
    recontactar_mas_adelante:'Pidió retomar más adelante. No altera su etapa del embudo.',
    derivo:'Indicó con quién continuar la conversación.',
    rechazo:'Respondió que la propuesta no le interesa.',
    proveedor_ia:'Ya trabaja con otro proveedor de IA.',
    no_contactar:'Pidió que no se le vuelva a escribir.',
    sin_whatsapp:'El número no tiene WhatsApp.',
    numero_incorrecto:'El número corresponde a otro destinatario.',
  };
  function fuCatalog() {
  const unit=fuScope(),snap=state.fu.n?.units?.[unit];
  if(!snap)return '<section class="card glass">Catálogo no disponible.</section>';
  // Habita experimental: an existing operator session enables catalog editing
  // without an additional shared password. Backend is the source of authority.
  const db=snap.catalog||{},canEdit=db.available===true&&(unit==='habita'||!state.session?.open);
  const steps=F.commercialStages(unit,snap),selected=steps.find(s=>s.key===state.fu.catalogStage)||steps.find(s=>s.key==='contactado')||steps[0];
  const key=selected?.key||'contactado',canonical=Object.entries(snap.labels?.situations||{}).filter(([id])=>
    !['recontactar_vacaciones','recontactar_mas_adelante'].includes(id) ||
    !(selected?.technical||[]).some(t=>t==='no-contactado'||t==='sin-saludo'));
  const overrides=(db.overrides||[]).filter(x=>x.commercial_stage===key);
  const rules=F.ruleRows(unit,snap).filter(r=>selected?.technical?.includes(r.stage));
  const rows=[
    ...canonical.map(([id,label])=>{
      const o=overrides.find(x=>x.key===id);
      return {key:id,label:o?.label||label,description:o?.description||((unit==='habita'&&HABITA_SITUATION_NOTES[id])||''),examples:o?.examples||'',
        active:o?.enabled!==false,removed:!!o?.removed,base:true,source:'manual',maps_to:id,product_stage:null};
    }).filter(x=>!x.removed),
    ...(db.states||[]).filter(s=>s.commercial_stage===key).map(x=>({...x,base:false,active:x.active===true}))
  ];
  const editing=state.fu.catalogEdit?.commercial_stage===key?state.fu.catalogEdit:null;
  const current=editing?.create?{key:'',label:'',description:'',examples:'',active:false,maps_to:'',source:'whatsapp',product_stage:selected?.technical?.[0]||null,base:false}
    :rows.find(r=>r.key===editing?.key&&r.base===editing.base);
  const allowed=(db.canonical||canonical.map(([key,label])=>({key,label}))).filter(x=>!x.permanent_stop&&
    (!['recontactar_vacaciones','recontactar_mas_adelante'].includes(x.key)||!(selected?.technical||[]).some(t=>t==='no-contactado'||t==='sin-saludo')));
  const isCustom=!!(db.stages||[]).find(s=>s.key===key);
  const stageForm=canEdit&&state.fu.newStage?`<form class="fu-catalog-editor" data-fu-stage-form>
    <h3>Nueva etapa</h3>
    <label>Nombre de la etapa<input class="input" name="label" required minlength="2" maxlength="80"></label>
    <label>Etapa de origen<select class="input" name="technical_stage">${(snap.stages||[]).map(s=>`<option value="${esc(s.key)}">${esc(s.title)}</option>`).join('')}</select></label>
    <label>Situación de entrada<select class="input" name="entry_situation">${canonical.map(([id,label])=>`<option value="${esc(id)}">${esc(label)}</option>`).join('')}</select></label>
    <p>Se agrupa por la etapa técnica y situación de entrada. No cambia la secuencia de mensajes.</p>
    <div class="fu-ref-buttons"><button type="submit" class="btn primary">CREAR ETAPA</button><button class="btn" type="button" data-fu="new-stage">CANCELAR</button></div>
  </form>`:'';
  const editor=canEdit&&current?`<form class="fu-catalog-editor" data-fu-state-form data-testid="followup-state-editor"
    data-fu-key="${esc(current.key)}" data-fu-base="${current.base?'1':'0'}"
    data-fu-commercial="${esc(key)}" data-fu-create="${editing.create?'1':'0'}">
    <h3>${editing.create?'Nueva situación':'Editar situación'}</h3>
    <label>Nombre<input class="input" name="label" value="${esc(current.label||'')}" required maxlength="80"></label>
    <label>Descripción<textarea class="input" name="description" rows="3" maxlength="800">${esc(current.description||'')}</textarea></label>
    <label>Ejemplos de respuestas<textarea class="input" name="examples" rows="3" maxlength="2000">${esc(current.examples||'')}</textarea></label>
    ${current.base?'':`
      <div data-catalog-mapping ${current.source==='product'?'hidden':''}><label>Situación que entiende el motor
      <select class="input" name="maps_to"><option value="">Sin mapear (revisión manual)</option>
        ${allowed.map(x=>`<option value="${esc(x.key)}" ${x.key===current.maps_to?'selected':''}>${esc(x.label)}</option>`).join('')}
      </select></label></div>
      <div data-catalog-products ${current.source==='product'?'':'hidden'}><label>Condición del embudo
      <select class="input" name="product_stage">${(selected?.technical||[]).map(s=>`<option value="${esc(s)}" ${s===current.product_stage?'selected':''}>${esc((snap.stages||[]).find(x=>x.key===s)?.title||s)}</option>`).join('')}</select></label></div>
      <label>Origen<select class="input" name="source" data-fu-catalog-source>
        <option value="whatsapp" ${current.source==='whatsapp'?'selected':''}>WhatsApp</option>
        <option value="manual" ${current.source==='manual'?'selected':''}>Manual</option>
        ${selected?.technical?.length&&!isCustom?`<option value="product" ${current.source==='product'?'selected':''}>Avance del embudo</option>`:''}
      </select></label>
      <label class="fu-catalog-enabled"><input type="checkbox" name="active" ${current.active?'checked':''}>Activa para clasificación</label>`}
    <div class="fu-ref-buttons"><button class="btn" type="button" data-fu="catalog-cancel">CANCELAR</button><button type="submit" class="btn primary">GUARDAR SITUACIÓN</button></div>
  </form>`:'';
  const list=rows.map(s=>{
    const count=rules.filter(r=>s.base?(!r.raw?.catalog_situation&&(r.raw?.situations||[]).includes(s.key)):r.raw?.catalog_situation===s.key).length;
    return `<li class="fu-catalog-state-row" data-testid="followup-state-row">
      <span class="fu-catalog-state-icon">${fuStageGlyph(s.maps_to==='interesado'?'interesado':'contactado')}</span>
      <div class="fu-catalog-state-main"><strong>${esc(s.label)} ${count?`<span class="fu-catalog-rule-count">${int(count)} ${count===1?'regla':'reglas'}</span>`:''}</strong>
        <small>${esc(s.description||((snap.stages||[]).find(x=>x.key===s.product_stage)?.title||'Situación personalizada'))}</small></div>
      <button type="button" class="fu-catalog-toggle ${s.active?'is-on':''}" role="switch" aria-checked="${s.active}"
        data-fu="state-toggle" data-fu-key="${esc(s.key)}" data-fu-enabled="${s.active?'0':'1'}"
        aria-label="${s.active?'Deshabilitar':'Habilitar'} ${esc(s.label)}" ${canEdit?'':'disabled'}><span></span>${s.active?'Habilitada':'Deshabilitada'}</button>
      <button type="button" class="fu-catalog-icon-btn" data-fu="edit-situation" data-fu-key="${esc(s.key)}" data-fu-base="${s.base?'1':'0'}"
        aria-label="Editar ${esc(s.label)}" ${canEdit?'':'disabled'}>✎</button>
      <button type="button" class="fu-catalog-icon-btn" data-fu="state-delete" data-fu-key="${esc(s.key)}" data-fu-base="${s.base?'1':'0'}"
        data-fu-commercial="${esc(key)}" aria-label="Eliminar ${esc(s.label)}" ${canEdit?'':'disabled'}>×</button></li>`;
  }).join('');
  return `<section class="fu-catalog-reference" data-testid="followup-state-catalog">
    ${!canEdit?`<p class="os-warn-note">${db.available!==true?'El catálogo está en modo lectura hasta que la API del producto esté disponible.':'La edición de Turnia requiere una sesión protegida.'}</p>`:''}
    <div class="fu-catalog-layout"><aside class="fu-catalog-nav"><header><h2>Etapas del embudo</h2></header>
      <button class="btn" type="button" data-fu="new-stage" ${canEdit?'':'disabled'}>${state.fu.newStage?'CANCELAR':'+ NUEVA ETAPA'}</button>
      <nav aria-label="Etapas del embudo">${steps.map(s=>`<button type="button" aria-pressed="${s.key===key}" data-fu="catalog-stage" data-fu-stage="${esc(s.key)}">
        ${fuStageGlyph(s.key)}<span>${esc(s.title)}</span><span aria-hidden="true">›</span></button>`).join('')}</nav>
      </aside><div class="fu-catalog-content">${stageForm}
      ${isCustom?`<p class="os-view-caption">Etapa personalizada · ${esc((snap.stages||[]).find(s=>s.key===selected?.technical?.[0])?.title||'')}</p>`:''}
      <div class="fu-catalog-panel"><header class="fu-catalog-head"><div><h2>${esc(selected?.title||'Situaciones')}</h2>
        <p>${rows.filter(s=>s.active).length} de ${rows.length} situaciones habilitadas</p></div>
        <button type="button" class="btn primary" data-fu="new-situation" ${canEdit?'':'disabled'}>+ NUEVA SITUACIÓN</button></header>
        ${editor}<ul class="fu-catalog-list">${list||'<li>No hay situaciones en esta etapa.</li>'}</ul>
      </div><a class="btn small" href="${unit==='habita'?'https://www.habitaia.app/admin/follow-up':'https://turniasalud.app/panel/prospeccion'}"
        target="_blank" rel="noopener">ABRIR PANEL ORIGINAL ↗</a></div></div></section>`;
}

  async function submitCatalog(form) {
  const unit=state.unit;
  if(!['habita','turnia'].includes(unit)||state.session?.open||!state.fu.n?.units?.[unit]?.catalog?.available)return;
  const fd=new FormData(form);
  if(form.matches('[data-fu-stage-form]')){
    const values={label:String(fd.get('label')||''),technical_stage:fd.get('technical_stage'),entry_situation:fd.get('entry_situation')};
    if(await fuOp(unit,{op:'stage-create',valores:values},{label:'Etapa creada en '+fuName(unit)+'.'})){
      state.fu.newStage=false;await loadFollowup({quiet:true});render();
    }
  } else if(form.matches('[data-fu-state-form]')){
    const isNew=form.dataset.fuCreate==='1',isBase=form.dataset.fuBase==='1';
    const values={key:isNew?`custom_${Date.now().toString(36)}`:form.dataset.fuKey,
      commercial_stage:form.dataset.fuCommercial,base:isBase,create:isNew,
      label:String(fd.get('label')||''),description:String(fd.get('description')||''),
      examples:String(fd.get('examples')||''),source:String(fd.get('source')||'whatsapp'),
      maps_to:isBase||fd.get('source')==='product'?null:(fd.get('maps_to')||null),
      product_stage:isBase||fd.get('source')!=='product'?null:(fd.get('product_stage')||null),
      active:isBase?true:fd.has('active')};
    if(await fuOp(unit,{op:'state-save',valores:values},{label:'Situación guardada en '+fuName(unit)+'.'})){
      state.fu.catalogEdit=null;await loadFollowup({quiet:true});render();
    }
  }
}

  function renderOverview() {
    const range = periodRange();
    const loaded = units().filter((u) => state.data[u.id] && state.data[u.id].accounts);
    const fs = loaded.map((u) => ({ u, f: C.funnel(state.data[u.id].accounts, u, { range }), q: C.queue(state.data[u.id].accounts, u, { events: state.data[u.id].events }) }));
    const total = {};
    for (const [k] of C.FUNNEL) total[k] = fs.reduce((s, x) => s + x.f[k], 0);
    const doneToday = fs.reduce((s, x) => s + x.q.doneToday, 0);
    const goal = fs.reduce((s, x) => s + x.q.goal, 0);
    const replyRate = total.contactados ? total.respondieron / total.contactados : null;

    const cards = units().map((u) => {
      const x = fs.find((y) => y.u === u);
      const d = state.data[u.id];
      if (!x) {
        return `<button type="button" class="unit-card card glass" data-goto="${u.id}"><div class="card-head"><div><span class="eyebrow" style="color:${color(u)}">● ${esc(u.name)}</span><h2>${d && d.error ? 'Sin conexión con la planilla' : 'Cargando…'}</h2><p class="sub">${esc((d && d.error) || '')}</p></div></div></button>`;
      }
      return `<button type="button" class="unit-card card glass" data-goto="${u.id}" data-view-to="embudo" aria-label="Ver el embudo de ${esc(u.name)}">
        <div class="card-head" style="margin:0"><div><span class="eyebrow" style="color:${color(u)}">● ${esc(u.name)}</span><h2>${int(x.f.clientes)} clientes de ${int(x.f.contactados)} contactados</h2><p class="sub">${esc(u.icp)}</p></div><span class="badge ${state.demo ? 'demo' : 'live'}">${state.demo ? 'Ejemplo' : 'Planilla'}</span></div>
        ${targetHtml(u, state.data[u.id].accounts, { compact: true })}
      </button>`;
    }).join('');

    return `${demoBanner()}
      <section class="hero"><div><span class="eyebrow">Todas las unidades</span><h1>Operación comercial</h1><p>Un mismo motor y una misma forma de medir para Turnia y habita.; cada una con su ICP, su propuesta y su planilla. Tocá una unidad para bajar al detalle.</p></div>${periodSeg()}</section>
      <section class="card glass" aria-label="Totales">
        <div class="kpis">
          ${kpi('Contactos hoy', `${int(doneToday)}<span class="sub"> / ${int(goal)}</span>`, 'Meta diaria sumada')}
          ${kpi('Contactados', int(total.contactados), state.period === 'all' ? 'Histórico' : 'Primer contacto en el período')}
          ${kpi('Tasa de respuesta', pct(replyRate), total.contactados < 30 ? 'Muestra chica (n<30)' : `${int(total.respondieron)} respondieron`)}
          ${kpi('Reuniones o demos', int(total.reuniones), pct(total.contactados ? total.reuniones / total.contactados : null) + ' de contactados')}
          ${kpi('Clientes', int(total.clientes), 'Desde la prospección')}
        </div>
      </section>
      <div class="grid cols-2">${cards}</div>
      <section class="card glass">
        <div class="card-head"><div><h2>Contactos por día</h2><p class="sub">Mensajes confirmados, llamadas y visitas de cada unidad${state.period === 'all' ? ', últimos 30 días' : ''}.</p></div></div>
        ${linesChart(loaded.map((u) => ({ u, rows: C.daily(state.data[u.id].events, state.data[u.id].accounts, u, state.period === 'all' ? { from: C.addDays(C.today(), -29), to: C.today() } : range) })))}
      </section>
      ${sourcesCard()}`;
  }

  function sourcesCard() {
    const m = state.metrics;
    const rows = units().map((u) => {
      const d = state.data[u.id];
      const sheet = state.demo ? '<span class="badge demo">Ejemplo</span>' : d && d.sheet ? `<a class="badge live" href="${esc(d.sheet.url)}" target="_blank" rel="noopener">${esc(d.sheet.title || 'Planilla')} · ${esc(d.sheet.tab)}</a>` : `<span class="badge off">${esc((d && d.error) || 'Sin planilla')}</span>`;
      const app = m && m.projects && m.projects[u.metricsKey] ? '<span class="badge live">En vivo</span>' : `<span class="badge off">${esc((m && m.errors && (m.errors[u.metricsKey] || m.errors.all)) || 'Cargando…')}</span>`;
      return `<tr><td><strong>${esc(u.name)}</strong></td><td>${sheet}</td><td>${app}</td><td><a href="/${esc(u.dashboardHash)}">Producto y PostHog ${icon.ext.replace('<svg', '<svg width="12" height="12"')}</a></td></tr>`;
    }).join('');
    return `<section class="card glass"><div class="card-head"><div><h2>De dónde sale cada número</h2><p class="sub">La prospección sale de la planilla de cada unidad (se lee al abrir y después de cada cambio). Lo que pasa después del contacto, del <code>/api/metricas</code> de cada app. La web y el producto, de PostHog en el tablero.</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>Unidad</th><th>Prospección</th><th>App (/api/metricas)</th><th>Tablero</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
  }

  function metricAt(u, path) {
    const p = state.metrics && state.metrics.projects && state.metrics.projects[u.metricsKey];
    if (!p) return null;
    return path.split('.').reduce((o, k) => (o == null ? o : o[k]), p);
  }
  function productStrip(u, { title = 'Después del contacto · ' } = {}) {
    const live = state.metrics && state.metrics.projects && state.metrics.projects[u.metricsKey];
    return `<div><div class="sub" style="margin-bottom:6px">${title}${live ? '<span class="badge live">App en vivo</span>' : '<span class="badge off">App sin conexión</span>'}</div>
      <div class="kpis">${u.product.map((p) => {
        const v = metricAt(u, p.path);
        return kpi(p.label, v == null ? '—' : p.format === 'money' ? money(v) : int(v), p.hint || '');
      }).join('')}</div></div>`;
  }

  // Embudo con metas: barra = real, marca = meta. Al lado, la conversión real contra la esperada.
  // Las metas de la unidad con las que el equipo ajustó (compartidas, guardadas en el servidor).
  function withTargets(u) {
    const o = state.data[u.id] && state.data[u.id].targets;
    if (!u.targets || !o) return u;
    return { ...u, targets: u.targets.map((t, i) => (i === 0 ? { ...t, perWeek: o.perWeek || t.perWeek } : { ...t, rate: (o.rates && o.rates[t.key]) || t.rate })) };
  }

  function targetHtml(u0, accounts, { compact } = {}) {
    const u = withTargets(u0);
    const metrics = state.metrics && state.metrics.projects ? state.metrics.projects[u.metricsKey] : null;
    const tf = C.targetFunnel(accounts, u, { range: periodRange(), metrics });
    if (!tf) return '';
    const num = (v) => (v == null ? '—' : v < 10 && v % 1 ? v.toLocaleString('es-AR', { maximumFractionDigits: 1 }) : int(v));
    const status = (ok, text) => (ok == null ? '' : `<span class="tstat ${ok ? 'ok' : 'low'}">${ok ? '✓' : '↓'} ${text}</span>`);
    const src = { sheet: 'Planilla', app: 'App', none: 'Sin datos' };
    const rows = tf.steps.map((st, i) => {
      // Cada fila en su escala (la meta de abajo es chica): se ve cuánto falta o cuánto sobra.
      const max = Math.max(st.target || 0, st.actual || 0, 1e-9) * 1.12;
      const w = st.actual == null ? 0 : Math.max(st.actual ? 1.5 : 0, (st.actual / max) * 100);
      const t = Math.min(100, ((st.target || 0) / max) * 100);
      const conv = i === 0 ? `<span class="sub">meta ${int(Math.round(tf.steps[0].target))}${state.period === 'all' ? ` en ${num(tf.weeks)} sem.` : ''}</span>`
        : `${pct(st.rate)} <span class="sub">/ ${pct(st.targetRate)}</span> ${compact ? '' : status(st.rateOk, st.rateOk ? 'en meta' : `${Math.round(((st.targetRate || 0) - (st.rate || 0)) * 100)} pts`)}`;
      return `<div class="trow" role="listitem" aria-label="${esc(st.label)}: ${num(st.actual)} de una meta de ${num(st.target)}">
        <span class="tname">${esc(st.label)}${!compact && st.hint ? `<small>${esc(st.hint)}</small>` : ''}</span>
        <span class="ttrack" title="Real ${num(st.actual)} · Meta ${num(st.target)}"><span class="tbar" style="width:${w}%;--c:${color(u)}"></span><span class="tmark" style="left:${t}%"></span></span>
        <span class="tval num">${st.actual == null ? '<span class="sub">Sin datos</span>' : `${num(st.actual)}<span class="sub"> / ${num(st.target)}</span>`}</span>
        ${compact ? '' : `<span class="tconv num">${conv}</span><span class="tsrc"><span class="badge plain">${src[st.source]}</span></span>`}
      </div>`;
    }).join('');
    return `<div class="tfunnel${compact ? ' compact' : ''}" role="list">${compact ? '' : '<div class="trow thead" aria-hidden="true"><span>Paso</span><span>Real (barra) contra meta (marca), cada paso en su escala</span><span>Real / meta</span><span>Conversión / meta</span><span>Fuente</span></div>'}${rows}</div>
      <div class="legend"><span><i style="background:${color(u)}"></i>Real</span><span><i class="mark"></i>Meta del período (${state.period === 'all' ? 'desde el primer contacto' : 'período elegido'}: ${int(u.targets[0].perWeek)} saludos por semana)</span></div>`;
  }

  function targetsForm(id) {
    const u = withTargets(unitOf(id));
    const base = unitOf(id).targets;
    const pctv = (r) => Math.round(r * 1000) / 10;
    return `<form class="grid" data-targets-form style="gap:10px">
      <div class="tform">
        <label class="field">${esc(u.targets[0].label)} por semana<input type="number" name="perWeek" min="1" max="5000" step="1" required value="${u.targets[0].perWeek}" data-testid="target-perWeek"></label>
        ${u.targets.slice(1).map((t, i) => `<label class="field">${esc(t.label)} <span class="sub" style="font-weight:500">(% sobre «${esc(u.targets[i].label)}»${pctv(base[i + 1].rate) !== pctv(t.rate) ? ` · de fábrica ${pctv(base[i + 1].rate)}%` : ''})</span><span class="pct-input"><input type="number" name="rate-${esc(t.key)}" min="1" max="100" step="0.5" required value="${pctv(t.rate)}" data-testid="target-${esc(t.key)}"><span>%</span></span></label>`).join('')}
      </div>
      <p class="sub" style="margin:0">Las metas son del equipo: las ve todo el que abre el panel. ${unitOf(id).api && unitOf(id).api.targets !== false ? `Se guardan en ${esc(unitOf(id).appName)}: los saludos por semana son su misma meta semanal.` : 'Se guardan en la pestaña «Metas» de la planilla.'}</p>
      <div class="btns"><button class="btn primary" type="submit" data-testid="save-targets">Guardar metas</button><button class="btn ghost" type="button" data-action="cancel-targets">Cancelar</button><button class="btn ghost" type="button" data-action="reset-targets" data-arm="Confirmar: volver a las de fábrica">Volver a las de fábrica</button></div>
    </form>`;
  }

  const kpi = (label, value, foot) => `<div class="kpi"><div class="label">${label}</div><div class="value num">${value}</div>${foot ? `<div class="foot">${foot}</div>` : ''}</div>`;

  // ─── Embudo ─────────────────────────────────────────────────
  function funnelHtml(f, u, { compact, unitId } = {}) {
    const steps = C.funnelSteps(f);
    const max = Math.max(1, steps[0].value);
    return `<div class="funnel" role="list" aria-label="Embudo de ${esc(u.name)}">${steps.map((s, i) => {
      const w = Math.max(0.6, (s.value / max) * 100);
      const conv = i > 0 && s.ofPrev !== null ? `<div class="fconv" aria-hidden="true"><span></span><span>↳ ${pct(s.ofPrev)} del paso anterior${i > 1 && s.ofContacted !== null ? ` · ${pct(s.ofContacted)} de contactados` : ''}${i > 1 && f.contactados < 30 && !compact ? ' <span class="chip warn">Muestra chica</span>' : ''}</span></div>` : '';
      const tag = compact ? 'div' : 'button';
      return `${conv}<${tag} ${compact ? '' : `type="button" data-drill-stage="${s.key}"`} class="fstep" role="listitem" aria-label="${esc(s.label)}: ${int(s.value)}" style="--c:${color(u)}"><span class="name">${esc(s.label)}</span><span class="track"><span class="bar" style="width:${w}%"></span></span><span class="val num">${int(s.value)}</span></${tag}>`;
    }).join('')}</div>`;
  }

  /** La demo personal por versión (Turnia): cuál convierte mejor de «abrieron» a «hablaron con Sofi». */
  function demoVersionsHtml(u, accounts) {
    const vs = C.demoVersions(accounts, u);
    if (!vs) return '';
    const best = vs.filter((v) => v.abrieron >= 15).sort((a, b) => b.rate - a.rate)[0];
    return `<section class="card glass" data-testid="demo-versions"><div class="card-head"><div><h2>La demo, por versión</h2><p class="sub">Cada persona va a la versión de su primera apertura. Se compara <strong>abrieron → hablaron con Sofi</strong>: «empezaron» (tocar «Probar la demo» o la esfera) no significa lo mismo en las dos. Con menos de 15 aperturas, una persona mueve mucho el porcentaje.</p></div></div>
      <div class="table-wrap"><table><thead><tr><th>Versión</th><th class="n">Abrieron</th><th class="n">Empezaron</th><th class="n">Hablaron con Sofi</th><th>Abrieron → hablaron</th></tr></thead><tbody>
      ${vs.map((v) => `<tr><td><strong>${esc(v.label)}</strong> <span class="sub">· ${esc(v.when)}</span><div class="sub">${esc(v.steps)}</div></td><td class="n">${int(v.abrieron)}</td><td class="n">${int(v.empezaron)}</td><td class="n">${int(v.hablaron)}</td><td>${pct(v.rate)}${v.abrieron && v.abrieron < 15 ? ' <span class="chip warn">Muestra chica</span>' : best && best.key === v.key && vs.length > 1 ? ' <span class="chip">Mejor</span>' : ''}</td></tr>`).join('')}
      </tbody></table></div></section>`;
  }

  function renderFunnelView(id) {
    const u = unitOf(id);
    const d = state.data[id];
    const range = periodRange();
    const list = scoped(id);
    const f = C.funnel(list, u, { range });
    const dim = state.breakdownDim[id] || u.dims[0][0];
    const rows = C.breakdown(list, u, dim, { range }).slice(0, 14);
    const maxC = Math.max(1, ...rows.map((r) => r.contactados));
    const dayRange = state.period === 'all' ? { from: C.addDays(C.today(), -29), to: C.today() } : range;
    const series = C.daily(d.events.filter((e) => list.some((a) => a.id === e.id)), list, u, dayRange);
    const replied = f.contactados ? f.respondieron / f.contactados : null;
    return `
      <section class="hero"><div><span class="eyebrow" style="color:${color(u)}">● ${esc(u.name)} · Embudo</span><h1>${int(f.contactados)} contactados, ${int(f.respondieron)} respondieron</h1><p>${esc(u.icp)}</p></div>${periodSeg()}</section>
      ${crumbs(id)}
      <section class="card glass" data-testid="target-card"><div class="card-head"><div><h2>Embudo contra la meta</h2><p class="sub">Saludos: ${int(withTargets(u).targets[0].perWeek)} por semana. Cada paso, la conversión esperada sobre el anterior. Lo de la planilla es la cohorte contactada en el período; lo de la app, el mismo período desde su <code>/api/metricas</code>.${d.targets && d.targets.by ? ` Metas ajustadas por ${esc(d.targets.by)}.` : ''}</p></div>${state.editingTargets === id ? '' : '<button class="btn small" type="button" data-action="edit-targets" data-testid="edit-targets">Editar metas</button>'}</div>${state.editingTargets === id ? targetsForm(id) : targetHtml(u, list)}</section>
      ${demoVersionsHtml(u, scoped(id))}
      <section class="card glass"><div class="kpis">
        ${kpi('Prospectados', int(f.prospectados), `${int(f.porContactar)} por contactar con canal`)}
        ${kpi('Contactados', int(f.contactados), state.period === 'all' ? 'Histórico' : 'Primer contacto en el período')}
        ${kpi('Respondieron', pct(replied), f.maduros < 30 ? `n=${int(f.contactados)} · muestra chica` : `${int(f.respondieron)} de ${int(f.contactados)}`)}
        ${kpi('Interesados', int(f.interesados), 'Interés explícito registrado')}
        ${kpi('Reunión o demo', int(f.reuniones), '')}
        ${kpi('Clientes', int(f.clientes), '')}
        ${kpi('En observación', int(f.enObservacion), `Contactados hace menos de ${u.window} días`)}
        ${u.id === 'turnia' ? kpi('Abrieron · probaron su demo', `${int(f.abrieronDemo)} · ${int(f.probaronDemo)}`, d.signals && d.signals.matched ? `Señales de ${int(d.signals.matched)} cuentas de la app` : 'Desde la planilla') : ''}
      </div></section>
      <div class="grid cols-2">
        <section class="card glass"><div class="card-head"><div><h2>Embudo</h2><p class="sub">Cada etapa incluye a las siguientes. Tocá una etapa para ver esas cuentas.</p></div></div>${funnelHtml(f, u, { unitId: id })}
          <p class="sub" style="margin-top:12px">${int(f.perdidos)} no interesados · ${int(f.invalidos)} con número incorrecto · ${int(f.bajas)} bajas</p></section>
        <section class="card glass"><div class="card-head"><div><h2>Después del contacto</h2><p class="sub">Lo que pasa en el producto, desde la app de ${esc(u.name)} (${state.period === 'all' ? 'histórico' : 'mismo período'}).</p></div><a class="btn small" href="/${esc(u.dashboardHash)}">Ver en el tablero</a></div>${productStrip(u, { title: '' })}</section>
      </div>
      <section class="card glass"><div class="card-head"><div><h2>Ritmo diario</h2><p class="sub">Contactos confirmados por día contra la meta de ${int(u.dailyGoal)}${state.period === 'all' ? ' (últimos 30 días)' : ''}.</p></div></div>${barsChart(series, u)}</section>
      <section class="card glass"><div class="card-head"><div><h2>Por segmento</h2><p class="sub">Tocá una fila para mirar solo ese segmento en todo el panel.</p></div>
        <div class="chips" role="group" aria-label="Agrupar por">${u.dims.map(([k, l]) => `<button type="button" class="btn small" data-dim="${k}" aria-pressed="${dim === k}">${esc(l)}</button>`).join('')}</div></div>
        <div class="table-wrap"><table><thead><tr><th>${esc((u.dims.find(([k]) => k === dim) || [, ''])[1])}</th><th class="n">Prospectados</th><th class="n">Contactados</th><th>Respondieron</th><th class="n">Interesados</th><th class="n">Reuniones</th><th class="n">Clientes</th></tr></thead><tbody>
        ${rows.map((r) => `<tr class="click" data-drill-dim="${esc(dim)}" data-drill-value="${esc(r.value)}" tabindex="0"><td><strong>${esc(r.value)}</strong></td><td class="n">${int(r.prospectados)}</td><td class="n"><span class="minibar" style="width:${Math.round((r.contactados / maxC) * 60)}px;--accent:${color(u)};opacity:.45"></span> ${int(r.contactados)}</td><td class="num">${pct(r.contactados ? r.respondieron / r.contactados : null)} <span class="sub">(${int(r.respondieron)})</span>${r.contactados && r.contactados < 30 ? ' <span class="chip warn" title="Menos de 30 contactados">n<30</span>' : ''}</td><td class="n">${int(r.interesados)}</td><td class="n">${int(r.reuniones)}</td><td class="n">${int(r.clientes)}</td></tr>`).join('') || '<tr><td colspan="7" class="empty">Sin datos para agrupar.</td></tr>'}
        </tbody></table></div></section>`;
  }

  // ─── Gráficos (SVG propio, con tooltip) ─────────────────────
  // El SVG se dibuja al ancho real: así el texto de los ejes no se agranda ni se achica.
  const chartWidth = () => Math.max(300, Math.min(1200, main.clientWidth - 44));
  function fillDays(rows, from, to) {
    const by = new Map(rows.map((r) => [r.date, r]));
    const out = [];
    for (let d = from; d <= to; d = C.addDays(d, 1)) out.push(by.get(d) || { date: d, contactos: 0, nuevos: 0, respuestas: 0 });
    return out;
  }
  function scale(max) {
    const raw = Math.max(1, max) / 4;
    const p = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw);
    return { step, top: step * 4 };
  }
  function barsChart(rows, u) {
    const r = periodRange();
    const pts = fillDays(rows, r.from || C.addDays(C.today(), -29), r.to || C.today());
    const W = chartWidth(); const H = 220; const L = 34; const B = 24; const T = 10;
    const { step, top } = scale(Math.max(u.dailyGoal, ...pts.map((p) => p.contactos)));
    const bw = (W - L) / pts.length;
    const y = (v) => T + (H - T - B) * (1 - v / top);
    const grid = [0, 1, 2, 3, 4].map((i) => `<line class="gridline" x1="${L}" x2="${W}" y1="${y(step * i)}" y2="${y(step * i)}"/><text class="axis" x="${L - 6}" y="${y(step * i) + 4}" text-anchor="end">${int(step * i)}</text>`).join('');
    const bars = pts.map((p, i) => {
      const h = Math.max(p.contactos ? 2 : 0, (H - T - B) * (p.contactos / top));
      const x = L + i * bw + Math.min(2, bw * 0.15);
      const wpx = Math.max(1, bw - Math.min(4, bw * 0.3));
      return `<rect class="col" style="--i:${i}" x="${x}" y="${H - B - h}" width="${wpx}" height="${h}" rx="${Math.min(4, wpx / 2)}" fill="${color(u)}"/><rect class="hit" x="${L + i * bw}" y="${T}" width="${bw}" height="${H - T - B}" fill="transparent" data-tip="${esc(JSON.stringify({ t: shortDay(p.date), v: `${int(p.contactos)} contactos`, e: `${int(p.nuevos || 0)} nuevos · ${int(p.respuestas || 0)} respuestas` }))}"/>`;
    }).join('');
    const every = Math.ceil(pts.length / 8);
    const labels = pts.map((p, i) => (i % every === 0 ? `<text class="axis" x="${L + i * bw + bw / 2}" y="${H - 6}" text-anchor="middle">${shortDay(p.date)}</text>` : '')).join('');
    const goal = `<line x1="${L}" x2="${W}" y1="${y(u.dailyGoal)}" y2="${y(u.dailyGoal)}" stroke="var(--ink-2)" stroke-width="1.5" stroke-dasharray="5 4"/><text class="axis" x="${W}" y="${y(u.dailyGoal) - 5}" text-anchor="end">Meta ${int(u.dailyGoal)}</text>`;
    return `<div class="chart" role="img" aria-label="Contactos por día de ${esc(u.name)}"><svg viewBox="0 0 ${W} ${H}">${grid}<line class="baseline" x1="${L}" x2="${W}" y1="${H - B}" y2="${H - B}"/>${bars}${goal}${labels}</svg></div>
      <div class="legend"><span><i style="background:${color(u)}"></i>Contactos confirmados</span><span><i class="line"></i>Meta diaria</span></div>`;
  }
  function linesChart(series) {
    if (!series.length) return '<p class="empty">Sin datos todavía.</p>';
    const r = periodRange();
    const from = r.from || C.addDays(C.today(), -29);
    const to = r.to || C.today();
    const filled = series.map((s) => ({ u: s.u, pts: fillDays(s.rows, from, to) }));
    const n = filled[0].pts.length;
    const W = chartWidth(); const H = 220; const L = 34; const B = 24; const T = 10;
    const { step, top } = scale(Math.max(...filled.flatMap((s) => s.pts.map((p) => p.contactos))));
    const x = (i) => L + (n === 1 ? (W - L) / 2 : (i * (W - L - 8)) / (n - 1));
    const y = (v) => T + (H - T - B) * (1 - v / top);
    const grid = [0, 1, 2, 3, 4].map((i) => `<line class="gridline" x1="${L}" x2="${W}" y1="${y(step * i)}" y2="${y(step * i)}"/><text class="axis" x="${L - 6}" y="${y(step * i) + 4}" text-anchor="end">${int(step * i)}</text>`).join('');
    const lines = filled.map((s) => `<polyline fill="none" stroke="${color(s.u)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${s.pts.map((p, i) => `${x(i)},${y(p.contactos)}`).join(' ')}"/>`).join('');
    const ends = filled.map((s) => { const p = s.pts[n - 1]; return `<circle cx="${x(n - 1)}" cy="${y(p.contactos)}" r="4" fill="${color(s.u)}" stroke="var(--glass-strong)" stroke-width="2"/>`; }).join('');
    const hits = filled[0].pts.map((p, i) => `<rect x="${x(i) - (W - L) / n / 2}" y="${T}" width="${(W - L) / n}" height="${H - T - B}" fill="transparent" data-tip="${esc(JSON.stringify({ t: shortDay(p.date), v: filled.map((s) => `${s.u.name}: ${int(s.pts[i].contactos)}`).join(' · ') }))}"/>`).join('');
    const every = Math.ceil(n / 8);
    const labels = filled[0].pts.map((p, i) => (i % every === 0 ? `<text class="axis" x="${x(i)}" y="${H - 6}" text-anchor="middle">${shortDay(p.date)}</text>` : '')).join('');
    return `<div class="chart" role="img" aria-label="Contactos por día por unidad"><svg viewBox="0 0 ${W} ${H}">${grid}<line class="baseline" x1="${L}" x2="${W}" y1="${H - B}" y2="${H - B}"/>${lines}${ends}${hits}${labels}</svg></div>
      <div class="legend">${filled.map((s) => `<span><i style="background:${color(s.u)}"></i>${esc(s.u.name)} · ${int(s.pts.reduce((a, p) => a + p.contactos, 0))} en el período</span>`).join('')}</div>`;
  }
  function bindCharts() {
    const tip = $('#tip');
    main.querySelectorAll('[data-tip]').forEach((el) => {
      el.addEventListener('pointerenter', () => {
        const d = JSON.parse(el.dataset.tip);
        tip.innerHTML = `<strong>${esc(d.t)}</strong>${esc(d.v)}${d.e ? `<br><span class="sub">${esc(d.e)}</span>` : ''}`;
        tip.hidden = false;
      });
      el.addEventListener('pointermove', (e) => {
        tip.style.left = `${Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8)}px`;
        tip.style.top = `${e.clientY - tip.offsetHeight - 12}px`;
      });
      el.addEventListener('pointerleave', () => { tip.hidden = true; });
    });
  }

  // ─── Hoy ────────────────────────────────────────────────────
  function renderToday(id) {
    const u = unitOf(id);
    const d = state.data[id];
    const q = C.queue(scoped(id), u, { events: d.events });
    const folds = store(`folds-${id}`) || {};
    const ratio = Math.min(1, q.doneToday / q.goal);
    const R = 27; const circ = 2 * Math.PI * R;
    const block = (key, title, sub, list, { open = true, all = false } = {}) => {
      const isOpen = folds[key] === undefined ? open : folds[key];
      const cap = all || state.more[key] ? list.length : 15;
      return `<section class="card glass block" data-open="${isOpen}" aria-label="${esc(title)}">
        <button type="button" class="block-head" data-fold="${key}" aria-expanded="${isOpen}"><div><h3>${esc(title)} <span class="count num" style="vertical-align:1px">${list.length}</span></h3><p class="sub">${sub}</p></div><span class="chev">${icon.chev}</span></button>
        <div class="rows">${list.length ? list.slice(0, cap).map((a) => accountRow(a, u, key)).join('') + (list.length > cap ? `<div style="text-align:center;padding:6px"><button class="btn small" type="button" data-more-block="${key}">Ver los ${int(list.length - 15)} restantes</button></div>` : '') : `<p class="empty">${key === 'fresh' && q.freshTotal === 0 ? (u.api && !u.api.rows ? `No quedan ${esc(u.entity.many)} nuevos con WhatsApp (los que faltan son fijos o comparten un número que ya usaste). Importá la próxima lista en <a href="${esc(u.appUrl)}/importar" target="_blank" rel="noopener">${esc(u.appName)} → Importar lista</a>.` : `No quedan ${esc(u.entity.many)} nuevos con canal (los que faltan no tienen WhatsApp verificado o comparten un número ya usado): sumá una lista a la planilla.`) : 'Nada por acá.'}</p>`}</div></section>`;
    };
    return `
      <section class="hero"><div><span class="eyebrow" style="color:${color(u)}">● ${esc(u.name)} · Hoy</span><h1>${q.doneToday >= q.goal ? '¡Meta del día cumplida!' : `Te faltan ${int(q.goal - q.doneToday)} contactos nuevos`}</h1><p>${esc(u.hours)}</p></div>
        <div class="progress"><svg class="ring" viewBox="0 0 64 64" role="img" aria-label="${int(q.doneToday)} de ${int(q.goal)} contactos hoy"><circle class="bg" cx="32" cy="32" r="${R}"/><circle class="fg" style="--c0:${circ}" cx="32" cy="32" r="${R}" stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - ratio)}" transform="rotate(-90 32 32)"/></svg><div><div class="num" style="font-size:24px;font-weight:700">${int(q.doneToday)}<span class="sub"> / ${int(q.goal)}</span></div><div class="sub">contactos nuevos hoy</div></div></div></section>
      ${crumbs(id)}
      ${replyCount(id) ? `<div class="notice glass" data-testid="hoy-responder"><span class="badge live">Responder</span><span>${int(replyCount(id))} ${replyCount(id) === 1 ? 'espera' : 'esperan'} respuesta: el último mensaje es de ellos. En Responder está lo que escribió cada uno y el texto para contestarle.</span><button class="btn small primary" type="button" data-view="responder">Abrir Responder</button></div>` : ''}
      ${block('conversations', 'Conversaciones abiertas', 'Respondieron o están interesados: contestá primero.', q.conversations, { all: true })}
      ${u.greetingFirst ? block('greeted', 'Esperan la demo', 'Los saludaste. Si te respondieron, mandales la demo.', q.greeted, { open: false }) : ''}
      ${block('followUps', 'Seguimientos de hoy', 'Les escribiste y no respondieron. Arriba, quienes abrieron o probaron su demo.', q.followUps)}
      ${block('fresh', 'Nuevos para hoy', `Por prioridad hasta la meta del día. Quedan ${int(q.freshTotal)} con canal.`, q.fresh)}`;
  }

  function stagePill(a, u) {
    if (a.botOnly) return '<span class="stage" title="Figura como «Respondió», pero lo único que llegó es la respuesta automática del consultorio">Solo respuesta automática</span>';
    const lvl = C.level(a);
    return `<span class="stage ${C.closed(a) ? 'closed' : ''}" style="--o:${0.35 + Math.max(0, lvl) * 0.13}">${esc(u.stageLabel(a.stage))}</span>`;
  }
  // Los que pagan anuncios: de los más calientes (Turnia lo anota en «Señales»).
  function adBadges(a, lead = '') {
    return `${a.googleAds ? `${lead}<span class="signal" title="Paga anuncios en Google: de los más calientes">Google Ads</span>` : ''}${a.metaAds ? `${lead}<span class="signal" title="Paga anuncios en Instagram o Facebook: de los más calientes">Meta Ads</span>` : ''}`;
  }
  function signals(a) {
    return `${a.demoTried ? '<span class="signal">Probó la demo</span>' : a.demoOpened ? '<span class="signal">Abrió la demo</span>' : ''}${adBadges(a)}`;
  }

  function accountRow(a, u, block) {
    const next = C.nextTemplate(a, u);
    const tpl = next && templatesOf(u.id)[next.key];
    const text = next && tpl && next.channel === 'whatsapp' ? C.renderTemplate(tpl.text, a, u) : '';
    let action = '';
    if (isReadOnly(u.id)) return accountRowHtml(a, u, `<a class="btn small" href="${esc(u.appUrl)}" target="_blank" rel="noopener">${icon.ext} Panel</a>`, { block, text });
    // «Ya lo mandé»: registra el envío hecho directo desde WhatsApp, sin pasar por la cola (dos toques).
    const manual = (kind, key) => `<button type="button" class="btn small ghost" data-manual-sent="${esc(a.id)}" data-manual-kind="${kind}" data-key="${esc(key || '')}" data-arm="Confirmar: ya lo mandé" data-testid="manual-sent" title="Lo mandaste directo desde WhatsApp: registralo sin abrir nada">✓ Ya lo mandé</button>`;
    if (block === 'conversations') action = a.phone ? `<button type="button" class="btn small" data-chat="${esc(a.id)}">${icon.wa} Abrir chat</button>${manual('conversation')}` : '';
    else if (next && tpl && (next.channel === 'whatsapp' || next.channel === 'email' || next.channel === 'instagram')) {
      action = `<button type="button" class="btn small primary" data-testid="send-next" data-send="${esc(a.id)}" data-key="${esc(next.key)}">${next.channel === 'email' ? icon.mail : next.channel === 'instagram' ? icon.ig : icon.wa} ${esc(tpl.title)}</button>${next.channel === 'whatsapp' ? manual('sent', next.key) : ''}`;
    }
    return accountRowHtml(a, u, action, { block, text });
  }
  /** Los datos de una cuenta para un agente, en atributos: así no hay que abrir la ficha para sacar el teléfono. */
  function rowData(a, u, { state: st = '', text = '' } = {}) {
    const digits = C.waDigits(a.phone);
    const first = String(text || '').split(/\n[ \t]*-{3,}[ \t]*\n/)[0].trim();
    return ` data-phone="${esc(digits)}" data-wa-url="${esc(digits ? C.waWebLink(a.phone, first) : '')}" data-demo-url="${esc((u.demoLink && u.demoLink(a)) || '')}" data-state="${esc(st)}" data-line="${esc((a.whatsappSenders || []).join(' '))}"`;
  }
  function sharedNote(a, u) {
    const d = state.data[u.id];
    const mates = d && d.accounts ? C.sharedWith(a, d.accounts) : [];
    return mates.length ? `<span class="signal" data-testid="shared-phone" title="Es un solo chat: se le escribe una vez">Mismo número que ${esc(mates.map((x) => x.name).slice(0, 2).join(', '))}${mates.length > 2 ? '…' : ''}</span>` : '';
  }
  function accountRowHtml(a, u, action, { block = '', text = '' } = {}) {
    const lines = a.whatsappSenders || [];
    return `<div class="arow" data-testid="queue-item" data-account-id="${esc(a.id)}" data-open-account="${esc(a.id)}"${rowData(a, u, { state: block, text })} tabindex="0" role="button" aria-label="Abrir la ficha de ${esc(a.name)}">
      <div class="who"><strong>${esc(a.name)}</strong><div class="meta">${a.org && a.org !== a.name ? `<span>${esc(a.org)}</span>·` : ''}<span>${esc(a.zone || 'Sin zona')}</span>${a.priority && a.priority <= 5 ? `<span>· P${a.priority}</span>` : ''}${stagePill(a, u)}${C.isContacted(a) ? `<span title="Mensajes de la secuencia usados">${int(a.touches || 0)}/${u.maxTouches || 3} msj.</span>` : ''}${lines.map((l) => `<span class="badge plain" title="Chat en la línea ${esc(l)}">${esc(l)}</span>`).join('')}${a.lastContact ? `<span>últ. ${esc(when(a.lastContact))}</span>` : ''}${signals(a)}${sharedNote(a, u)}</div></div>
      <div class="acts">${action}</div></div>`;
  }

  // ─── Enviar (uno por vez; pensado también para un agente de IA) ─
  // Una sola tarjeta en un lugar fijo: quién, a qué número, qué texto y qué botón tocar. El estado
  // está en data-state y cada botón tiene su data-testid, para que un agente con computer use
  // (una extensión del navegador que alterna con la pestaña de WhatsApp) lo opere sin adivinar.
  function agentSkipped(id) {
    try { return new Set(JSON.parse(sessionStorage.getItem(`cl-pr-skip-${id}`) || '[]')); } catch { return new Set(); }
  }
  function skipAgent(accountId) {
    const set = agentSkipped(state.unit);
    set.add(accountId);
    try { sessionStorage.setItem(`cl-pr-skip-${state.unit}`, JSON.stringify([...set])); } catch { /* sin storage */ }
  }
  // Horas desde una fecha «AAAA-MM-DD HH:MM» de Buenos Aires.
  const hoursSince = (at) => (Date.parse(`${C.nowLocal().replace(' ', 'T')}:00Z`) - Date.parse(`${String(at).replace(' ', 'T')}:00Z`)) / 3600000;
  function sendQueue(id) {
    const u = unitOf(id);
    const d = state.data[id];
    const q = C.queue(scoped(id), u, { events: d.events });
    const wa = (a) => { const n = C.nextTemplate(a, u); return a.phone && C.canMessage(a, u) && n && n.channel === 'whatsapp'; };
    const senderOptions = id === 'turnia' ? d.whatsappSenderOptions : null;
    const selected = store('send-whatsapp-line');
    const sender = senderOptions && (selected === 'unknown' || senderOptions.includes(selected)) ? selected : 'all';
    const replied = id === 'turnia'
      ? q.conversations.filter((a) => a.stage === 'respondio' && !a.touches && a.greetingSent
        && a.lastReply > (a.permissionSent || a.greetingSent) && wa(a))
      : [];
    const items = [
      ...replied.map((a) => ({ a, step: a.permissionSent ? 'Respondió al Paso 2' : 'Respondió al saludo', check: true })),
      ...q.followUps.filter(wa).map((a) => ({ a, step: 'Seguimiento' })),
      // Turnia: después del Paso 2, el Seguimiento 1 espera 24 horas si no respondió (C.nowLocal es la hora de Buenos Aires).
      ...q.greeted.filter((a) => a.phone && !(a.permissionSent && !(a.lastReply > a.permissionSent) && hoursSince(a.permissionSent) < 24))
        .map((a) => ({ a, step: a.permissionSent ? 'Paso 2 enviado' : 'Saludado', check: true })),
      ...q.fresh.filter(wa).map((a) => ({ a, step: 'Nuevo', fresh: true })),
    ].filter(({ a }) => sender === 'all' || (sender === 'unknown' ? !a.whatsappSenders?.length : a.whatsappSenders?.includes(sender)));
    // Un número compartido, una sola vez en toda la sesión (no se le manda doble al mismo celular).
    const phones = new Set();
    const unique = items.filter(({ a }) => { const k = C.phoneKey(a.phone); if (!k) return true; if (phones.has(k)) return false; phones.add(k); return true; });
    const skipped = agentSkipped(id);
    return { q, sender, senderOptions, items: [...unique.filter((x) => !skipped.has(x.a.id)), ...unique.filter((x) => skipped.has(x.a.id))] };
  }

  function agentInstructions(u) {
    return [
      `Sos quien manda los mensajes de prospección de ${u.name} por WhatsApp Web. Trabajás con dos pestañas: este panel (${location.origin}/prospecting/${u.id}?vista=enviar) y WhatsApp Web, que el panel abre siempre en la misma pestaña.`,
      'Repetí, de a uno:',
      '1. En el panel, leé la tarjeta (data-testid="agent"): nombre (agent-name), teléfono (agent-phone) y el mensaje exacto (agent-message). Mirá data-state: solo seguís si dice "ready" o "check". Si dice "opened", ya se abrió WhatsApp para esa persona: andá al paso 4.',
      '2. Si data-state="check" (le mandamos el saludo o el Paso 2): tocá «Abrir chat» (agent-open-chat), fijate en WhatsApp si la persona respondió. Si respondió, volvé y tocá el botón principal (agent-replied). Si no, «Todavía no» (agent-skip).',
      '3. Tocá «Abrir WhatsApp» (agent-open-whatsapp): se abre WhatsApp Web en una pestaña nueva con el chat y el texto ya escritos (tarda unos segundos en cargar). Comprobá que el chat sea del mismo número y que el texto sea igual al de la tarjeta. Tocá Enviar una sola vez y esperá el tilde.',
      '4. Cerrá esa pestaña de WhatsApp (que no se acumulen: WhatsApp Web no deja que el panel la reutilice), volvé al panel y tocá «Sí, se envió» (agent-confirm-sent) solo si viste el mensaje enviado. Si no salió, «No salió» (agent-not-sent). Si WhatsApp dice que el número no es válido o no tiene WhatsApp, «No tiene WhatsApp» (agent-no-whatsapp).',
      'Si preferís una sola pestaña fija de WhatsApp: en vez de «Abrir WhatsApp», tocalo igual (marca el envío como abierto) y cerrá la pestaña nueva, o navegá tu pestaña de WhatsApp al link de data-wa-url de la tarjeta.',
      '5. Esperá a que el panel habilite el siguiente (data-state="wait" muestra la cuenta regresiva) y volvé al paso 1.',
      'Nunca: cambies el texto, respondas o converses con nadie, mandes dos veces, toques otro botón del panel, ni mandes si data-state es "paused", "done" o "stopped".',
      'Pará y avisá si: WhatsApp muestra un aviso de restricción o de cuenta bloqueada, el número o el nombre no coinciden, aparece un error, o el panel dice que pares.',
    ].join('\n');
  }

  /** La demo del mensaje que le toca es la de esta cuenta (no la de otro consultorio). */
  function demoOk(a, id) {
    const u = unitOf(id);
    const next = a && C.nextTemplate(a, u);
    const tpl = next && templatesOf(id)[next.key];
    return C.demoCheck(a, u, state.data[id].accounts, tpl ? C.renderTemplate(tpl.text, a, u) : '');
  }
  function renderSend(id) {
    const u = unitOf(id);
    const { q, items, sender, senderOptions } = sendQueue(id);
    const pending = state.pending && state.pending.inline ? state.pending : storedPending();
    const cur = pending ? (items.find((x) => x.a.id === pending.id) || { a: findAccount(pending.id), step: 'En curso' }) : items[0];
    const nextAt = store(`next-${id}`) || 0;
    const wait = Math.max(0, Math.ceil((nextAt - Date.now()) / 1000));
    const ro = isReadOnly(id);
    let phase;
    let status;
    if (ro) { phase = 'paused'; status = `Solo lectura: falta la clave de la API de ${u.name}.`; }
    else if (pending && cur && cur.a) { phase = 'opened'; status = '¿Salió el mensaje? Confirmá antes de seguir.'; }
    else if (!cur || !cur.a) {
      phase = 'done';
      status = sender !== 'all' ? 'No hay contactos en la cola para este filtro.'
        : q.freshTotal ? 'No queda nadie para hoy. Pará.' : `No queda nadie para hoy y no hay ${esc(u.entity.many)} nuevos con WhatsApp: hay que sumar otra lista. Pará.`;
    }
    else if (state.agent.fails >= 3) { phase = 'stopped'; status = 'Pará: tres envíos seguidos no salieron. Revisá WhatsApp (¿restricción, sesión cerrada?).'; }
    else if (!demoOk(cur.a, id).ok) { phase = 'stopped'; status = `Pará: ${demoOk(cur.a, id).problem} Corregí el link en su ficha o tocá «Saltar».`; }
    else if (cur.fresh && q.doneToday >= q.goal) { phase = 'done'; status = `Meta del día cumplida (${int(q.doneToday)} de ${int(q.goal)}). Pará.`; }
    else if (!C.inSendWindow(u) && store(`override-${id}`) !== C.today()) { phase = 'paused'; status = `Fuera del horario de envío (${esc(u.hours)}). Próxima franja: ${esc(C.nextSendWindow(u))}.`; }
    else if (cur.check && state.agent.replied !== cur.a.id) {
      phase = 'check';
      status = cur.a.permissionSent
        ? 'Le mandamos el Paso 2: mirá si respondió. Si dijo que sí, va el Paso 3 con la demo; si pasaron 24 horas sin respuesta, el Seguimiento 1.'
        : 'Le mandamos el saludo: mirá si respondió antes de mandar el Paso 2.';
    }
    else if (wait > 0) { phase = 'wait'; status = `Ritmo seguro: esperá ${wait} s para el próximo.`; }
    else { phase = 'ready'; status = 'Listo para enviar.'; }

    const a = cur && cur.a;
    const next = a ? (pending ? { key: pending.key } : C.nextTemplate(a, u)) : null;
    const tpl = next && templatesOf(id)[next.key];
    const text = a && tpl ? C.renderTemplate(tpl.text, a, u) : '';
    // «---» separa dos mensajes (el Seguimiento 3 de Turnia): el chat se abre con el primero y el segundo se copia aparte.
    const parts = text.split(/\n[ \t]*-{3,}[ \t]*\n/).map((t) => t.trim()).filter(Boolean);
    const digits = a ? C.waDigits(a.phone) : '';
    const senderLabel = a?.whatsappSenders?.length ? a.whatsappSenders.join(' y ') : 'Sin línea verificada';
    const kinds = { celular: 'celular de la persona', compartido: 'del consultorio u oficina', fijo: 'fijo', revisar: 'por revisar' };
    const btn = (testid, label, attrs = '', cls = '') => `<button type="button" class="btn ${cls}" data-testid="${testid}" ${attrs}>${label}</button>`;
    let actions = '';
    if (a && phase === 'check') actions = btn('agent-open-chat', `${icon.wa} Abrir chat`, `data-agent="chat"`) + btn('agent-replied', cur.a.permissionSent ? 'Mandar la demo' : 'Respondió: mandar el Paso 2', `data-agent="replied"`, 'primary') + btn('agent-skip', 'Todavía no', `data-agent="skip"`, 'ghost');
    else if (a && phase === 'opened') actions = btn('agent-confirm-sent', 'Sí, se envió', `data-agent="sent"`, 'primary') + btn('agent-not-sent', 'No salió', `data-agent="not-sent"`, 'ghost') + btn('agent-no-whatsapp', 'No tiene WhatsApp', `data-agent="no-wa"`, 'ghost danger');
    else if (a && phase === 'stopped' && state.agent.fails < 3) actions = btn('agent-skip', 'Saltar', `data-agent="skip"`, 'ghost');
    else if (a && (phase === 'ready' || phase === 'wait' || phase === 'paused')) actions = btn('agent-open-whatsapp', `${icon.wa} Abrir WhatsApp`, `data-agent="open" ${phase === 'ready' ? '' : 'disabled'}`, 'primary') + btn('agent-skip', 'Saltar', `data-agent="skip"`, 'ghost') + btn('agent-no-whatsapp', 'No tiene WhatsApp', `data-agent="no-wa"`, 'ghost danger');
    const R = 27; const circ = 2 * Math.PI * R; const ratio = Math.min(1, q.doneToday / q.goal);
    return `
      <section class="hero"><div><span class="eyebrow" style="color:${color(u)}">● ${esc(u.name)} · Enviar</span><h1>Uno por vez</h1><p>Una tarjeta, un mensaje, una confirmación. Sirve igual para una persona o para un agente de IA que alterna con la pestaña de WhatsApp. ${esc(u.hours)}</p></div>
        <div class="progress"><svg class="ring" viewBox="0 0 64 64" role="img" aria-label="${int(q.doneToday)} de ${int(q.goal)} contactos nuevos hoy"><circle class="bg" cx="32" cy="32" r="${R}"/><circle class="fg" style="--c0:${circ}" cx="32" cy="32" r="${R}" stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - ratio)}" transform="rotate(-90 32 32)"/></svg><div><div class="num" style="font-size:24px;font-weight:700">${int(q.doneToday)}<span class="sub"> / ${int(q.goal)}</span></div><div class="sub">nuevos hoy · ${int(items.length)} en la cola</div></div></div></section>
      ${senderOptions ? `<section class="card glass" aria-label="Filtro por línea de WhatsApp">
        <label class="field">WhatsApp desde el que se escribió
          <select data-send-whatsapp-line ${pending ? 'disabled' : ''}>
            ${[['all', 'Todas las líneas'], ...senderOptions.map((ending) => [ending, ending === '0022' ? '0022 · Personal' : ending === '5483' ? '5483 · Business' : ending]), ['unknown', 'Sin línea verificada']]
              .map(([value, label]) => `<option value="${esc(value)}" ${value === sender ? 'selected' : ''}>${esc(label)}</option>`).join('')}
          </select>
        </label>
        <p class="sub">${sender === 'all' || sender === 'unknown' ? 'Antes de enviar, verificá qué cuenta está abierta en WhatsApp.' : `Antes de enviar, verificá que esté abierta la cuenta terminada en ${esc(sender)}.`}</p>
      </section>` : ''}
      <section id="agent" class="card glass strong agent" data-testid="agent" data-state="${phase}" data-account-id="${esc(a ? a.id : '')}" data-phone="${esc(digits)}" data-demo-url="${esc(a ? u.demoLink(a) || '' : '')}" data-line="${esc(a && a.whatsappSenders ? a.whatsappSenders.join(' ') : '')}" data-expected-name="${esc(a ? a.name : '')}" data-template="${esc(next ? next.key : '')}" data-wa-url="${esc(a && text ? C.waWebLink(a.phone, parts[0] || text) : '')}" aria-labelledby="agent-name">
        <p class="agent-status ${phase}" role="status" aria-live="polite" data-testid="agent-status">${status}${phase === 'paused' && !ro && a ? ` <button type="button" class="btn small ghost" data-testid="agent-override-hours" data-agent="override" data-arm="Confirmar: mandar fuera de horario">Mandar igual</button>` : ''}</p>
        ${a ? `
        <div class="agent-grid">
          <div>
            <span class="eyebrow">${esc(cur.step)}${tpl ? ` · ${esc(tpl.title)}` : ''}</span>
            <h2 id="agent-name" data-testid="agent-name">${esc(a.name)}</h2>
            <p class="sub" style="margin:2px 0 10px">${esc([a.org !== a.name ? a.org : '', a.zone].filter(Boolean).join(' · '))}</p>
            <dl class="facts">
              <dt>WhatsApp</dt><dd><strong data-testid="agent-phone">+${esc(digits)}</strong>${a.phoneKind ? ` <span class="sub">(${esc(kinds[a.phoneKind] || a.phoneKind)})</span>` : ''}</dd>
              ${senderOptions ? `<dt>Línea registrada</dt><dd>${esc(senderLabel)}</dd>` : ''}
              ${C.sharedWith(a, state.data[id].accounts).length ? `<dt>Comparte el número</dt><dd data-testid="agent-shared">con ${esc(C.sharedWith(a, state.data[id].accounts).map((x) => x.name).join(', '))}: es un solo chat, se le escribe una vez</dd>` : ''}
              ${a.touches ? `<dt>Mensajes</dt><dd>${int(a.touches)} de ${u.maxTouches}</dd>` : ''}
              ${a.lastContact ? `<dt>Último</dt><dd>${esc(when(a.lastContact))}</dd>` : ''}
            </dl>
            ${signals(a) ? `<p style="margin:8px 0 0">${signals(a)}</p>` : ''}
          </div>
          <div>
            <span class="eyebrow">${phase === 'check' ? 'Lo que se manda si respondió' : 'Mensaje exacto'}</span>
            <pre class="tpl" data-testid="agent-message">${esc(parts[0] || text)}</pre>
            ${parts.slice(1).map((part, i) => `<span class="eyebrow">Mensaje ${i + 2}, aparte (para reenviar)</span><pre class="tpl" data-testid="agent-message-${i + 2}">${esc(part)}</pre><button type="button" class="btn small" data-copy-text="${esc(part)}">${icon.copy} Copiar el mensaje ${i + 2}</button>`).join('')}
          </div>
        </div>
        <div class="btns agent-actions">${actions}</div>` : ''}
      </section>
      <section class="card glass">
        <details><summary><strong>Instrucciones para el agente de IA</strong> <span class="sub">· para pegar en la extensión (por ejemplo, Claude en Chrome)</span></summary>
          <pre class="tpl" data-testid="agent-instructions" style="margin-top:10px">${esc(agentInstructions(u))}</pre>
          <div class="btns"><button class="btn small" type="button" data-action="copy-instructions">${icon.copy} Copiar instrucciones</button></div>
        </details>
      </section>
      <section class="card glass"><div class="card-head"><div><h2>Después</h2><p class="sub">${id === 'turnia' ? 'Primero, las respuestas al saludo o al Paso 2. ' : ''}Luego, seguimientos, saludos por revisar y nuevos hasta la meta. Los saltados van al final.</p></div></div>
        <div class="rows">${items.slice(cur && items[0] && items[0].a.id === (a && a.id) ? 1 : 0, 9).map((x) => `<div class="arow" data-open-account="${esc(x.a.id)}" tabindex="0" role="button"><div class="who"><strong>${esc(x.a.name)}</strong><div class="meta"><span>${esc(x.step)}</span>·<span>${esc(x.a.zone || '')}</span>${signals(x.a)}</div></div></div>`).join('') || '<p class="empty">Nadie más por ahora.</p>'}</div>
      </section>`;
  }

  // ─── Responder (la bandeja: quienes escribieron último) ─────
  // Las respuestas llegan cuando llegan y cada una necesita un texto distinto: cada fila trae lo que escribió,
  // la respuesta sugerida ya armada y todo lo que hace falta para abrir el chat sin buscarlo a ciegas
  // (data-phone, data-line, data-wa-url, data-demo-url, data-state). Se atiende en cualquier orden.
  const lineName = (l) => (l === '0022' ? '0022 · Personal' : l === '5483' ? '5483 · Business' : l);
  function lineOptions(id) { const d = state.data[id]; return (d && d.whatsappSenderOptions) || []; }
  function openLine(id) { const v = store(`open-line-${id}`); return lineOptions(id).includes(v) ? v : ''; }

  // habita.: las respuestas abiertas de su bandeja (Follow-up), por cuenta. En el ejemplo, las del fixture.
  function bandejaReplies(id) {
    const d = state.data[id];
    const raw = state.demo ? d.inboxReplies || [] : (state.fu.raw && state.fu.raw.units && state.fu.raw.units[id] && state.fu.raw.units[id].inbox) || [];
    const map = new Map();
    const extra = [];
    const key = (s) => C.norm(s).replace(/[^a-z0-9]+/g, ' ').trim();
    for (const r of raw) {
      const a = d.accounts.find((x) => x.id === r.agency_id)
        || (r.phone && d.accounts.find((x) => C.phoneKey(x.phone) && C.phoneKey(x.phone) === C.phoneKey(r.phone)))
        || (r.name && d.accounts.find((x) => key(x.org || x.name) === key(r.name) || key(x.name) === key(r.name)));
      const item = { id: r.id, at: r.received_at, text: r.body, classification: r.classification || null };
      const target = a || { id: `bandeja-${r.id}`, name: r.name || 'Sin nombre', phone: r.phone || '', stage: 'respondio', touches: 0, orphan: true };
      if (!a) extra.push(target);
      if (!map.has(target.id)) map.set(target.id, []);
      map.get(target.id).push(item);
    }
    return { map, extra };
  }
  function inboxOf(id) {
    const u = unitOf(id);
    const d = state.data[id];
    if (!d || !d.accounts) return { rows: [], bots: [] };
    if (u.inbox === 'bandeja') {
      const { map, extra } = bandejaReplies(id);
      return C.inbox([...d.accounts, ...extra], u, { replies: map });
    }
    return C.inbox(d.accounts, u);
  }
  function replyCount(id) { try { return inboxOf(id).rows.length; } catch { return 0; } }

  /** Las respuestas posibles para una fila: la sugerida primero, después los pasos de la secuencia y las demás. */
  function replyOptions(row, id) {
    const u = unitOf(id);
    const tpls = templatesOf(id);
    const a = row.a;
    const out = [];
    const add = (o) => { if (o && !out.some((x) => x.key === o.key)) out.push(o); };
    const fromTemplate = (key, extra = {}) => tpls[key] && { key, title: tpls[key].title, text: C.renderTemplate(tpls[key].text, a, u), register: { type: 'sent', template: key }, ...extra };
    const fromReply = (r) => {
      if (!r) return null;
      if (r.template) return fromTemplate(r.template, { title: r.title, register: { type: 'conversation', detail: r.title }, then: r.key === 'negativo' ? { type: 'outcome', outcome: 'perdido' } : null, classification: r.classification });
      return { key: r.key, title: r.title, text: C.renderTemplate(r.text || '', a, u), register: { type: 'conversation', detail: r.title }, classification: r.classification || null, then: null };
    };
    const plan = C.replyPlan(a, row.inbound, u);
    if (plan) {
      const o = plan.template ? fromTemplate(plan.template) : fromReply(plan.reply);
      if (o) { o.register = plan.register || o.register; o.then = plan.then || o.then || null; if (o.then && o.then.outcome === 'perdido' && !o.then.detail) o.then.detail = String(row.inbound.text || '').slice(0, 200); o.suggested = true; add(o); }
    }
    if (u.id === 'turnia' && !a.touches) ['whatsapp_permiso', 'whatsapp_permiso_turno', 'whatsapp_permiso_profesional', 'whatsapp_entrega', 'whatsapp_entrega_profesional', 'whatsapp_hablaste_doctor'].forEach((k) => add(fromTemplate(k)));
    for (const r of u.replies || []) add(fromReply(r));
    if (u.id === 'turnia') {
      const lost = { type: 'outcome', outcome: 'perdido', detail: String(row.inbound.text || '').slice(0, 200) };
      add(fromTemplate('whatsapp_feedback', { register: { type: 'conversation', detail: 'Feedback de no interesados' }, then: lost }));
      add(fromTemplate('whatsapp_feedback_sistema', { register: { type: 'conversation', detail: 'Feedback: ya tienen un sistema' }, then: lost }));
      add(fromTemplate('whatsapp_feedback_desconfianza', { register: { type: 'conversation', detail: 'Desconfían del link' }, then: null }));
    }
    return out.filter((o) => o.text);
  }

  /** Todo lo de una fila, armado una vez: lo usan la vista, los botones y los atributos para el agente. */
  function replyView(row, id) {
    const u = unitOf(id);
    const d = state.data[id];
    const a = row.a;
    const options = replyOptions(row, id);
    state.replyPick = state.replyPick || {};
    const picked = options.find((o) => o.key === state.replyPick[`${id}:${a.id}`]) || options[0] || null;
    const text = picked ? picked.text : '';
    const parts = text.split(/\n[ \t]*-{3,}[ \t]*\n/).map((s) => s.trim()).filter(Boolean);
    const open = openLine(id);
    const lineOk = !open || !row.lines.length || row.lines.includes(open);
    const demo = C.demoCheck(a, u, d.accounts, text);
    const digits = C.waDigits(a.phone);
    return { row, a, options, picked, text, parts, open, lineOk, demo, digits, waUrl: digits ? C.waWebLink(a.phone, parts[0] || text) : '', demoUrl: (u.demoLink && u.demoLink(a)) || '' };
  }

  // Buscar en el historial de WhatsApp (Turnia): la lectura diaria guarda solo el último mensaje de cada
  // chat; esto le pide a Turnia que lea los últimos 100 de cada uno en las dos líneas. Solo lee.
  // En el modo ejemplo se busca en lo último que escribió cada uno (los datos de ejemplo no tienen historial).
  function demoHistory(q) {
    const fold = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const terms = [...new Set(fold(q).split(/[\s,|]+/).filter((t) => t.length >= 3))];
    const matches = [];
    for (const a of (state.data[state.unit] || {}).accounts || []) {
      for (const c of a.chats || []) if (c.inText && !C.isAutomaticReply(c.inText) && terms.some((t) => fold(c.inText).includes(t))) matches.push({ code: a.id, name: a.name, line: c.line, at: c.inAt, text: c.inText });
    }
    const chats = {};
    for (const a of (state.data[state.unit] || {}).accounts || []) for (const c of a.chats || []) chats[c.line] = (chats[c.line] || 0) + 1;
    return { query: q, terms, lines: Object.keys(chats).sort().map((line) => ({ line, status: 'ok', chats: chats[line], read: chats[line] })), matches: matches.sort((x, y) => String(y.at).localeCompare(String(x.at))) };
  }
  function historySearchHtml() {
    const h = state.hist || (state.hist = { q: 'precio costo cuanto valor', busy: false, result: null, unit: null });
    const r = h.unit === state.unit ? h.result : null;
    const people = r ? new Set(r.matches.map((m) => m.code)).size : 0;
    const lineInfo = r ? r.lines.map((l) => `${l.line}: ${l.status === 'ok' ? `${int(l.read)} de ${int(l.chats)} chats` : esc(l.problem || 'sin configurar')}`).join(' · ') : '';
    const rows = r ? r.matches.map((m) => {
      const a = findAccount(m.code, state.unit);
      return `<div class="arow" data-testid="history-match" data-account-id="${esc(m.code)}" data-line="${esc(m.line)}" data-open-account="${esc(a ? a.id : '')}" tabindex="0" role="button"><div class="who"><strong>${esc(m.name)}</strong><div class="meta"><span>${esc(when(m.at))}</span><span class="badge plain">${esc(m.line)}</span>${a ? `<span>${esc(unitOf(state.unit).stageLabel(a.stage))}</span>` : ''}</div><div class="meta" style="white-space:pre-wrap">«${esc(m.text)}»</div></div></div>`;
    }).join('') : '';
    return `<section class="card glass" data-testid="history-search">
        <form data-history-search>
          <strong>Buscar en el historial de WhatsApp</strong> <span class="sub">· lo que escribieron en las dos líneas, en los últimos 100 mensajes de cada chat (sin las respuestas automáticas). Palabras separadas por espacios: alcanza con que aparezca una.</span>
          <div class="btns" style="margin-top:8px"><input class="input" type="search" name="q" value="${esc(h.q)}" aria-label="Palabras a buscar en el historial" data-testid="history-q" style="flex:1 1 220px" ${h.busy ? 'disabled' : ''}><button class="btn" type="submit" ${h.busy ? 'disabled' : ''}>${h.busy ? 'Leyendo los chats…' : 'Buscar'}</button></div>
        </form>
        ${r ? `<p class="sub" style="margin:10px 0 6px" data-testid="history-summary">${r.matches.length ? `${int(people)} ${people === 1 ? 'persona' : 'personas'} · ${int(r.matches.length)} ${r.matches.length === 1 ? 'mensaje' : 'mensajes'}` : 'Nadie escribió esas palabras'} · ${lineInfo}</p><div class="rows">${rows}</div>` : ''}
      </section>`;
  }
  function renderResponder(id) {
    const u = unitOf(id);
    const d = state.data[id];
    if (u.inbox === 'bandeja' && !state.demo && !state.fu.n && !state.fu.loading && !state.fu.error) setTimeout(() => loadFollowup({ quiet: true }), 0);
    const { rows, bots } = inboxOf(id);
    const opts = lineOptions(id);
    const open = openLine(id);
    const views = rows.map((r) => replyView(r, id));
    // Primero los de la línea abierta en WhatsApp Web; adentro, de la que espera hace más a la más nueva.
    views.sort((x, y) => Number(y.lineOk) - Number(x.lineOk));
    const noText = rows.filter((r) => !r.inbound.text).length;
    const other = views.filter((v) => !v.lineOk).length;
    const ro = isReadOnly(id);
    const waitingSince = rows[0] ? when(rows[0].inbound.at) : '';
    const source = u.inbox === 'bandeja'
      ? `Las respuestas abiertas en la bandeja de ${esc(u.appName)} (las registra su extensión de WhatsApp o el equipo).`
      : `Lo que leyó la lectura de WhatsApp${d.whatsappReadAt ? ` (${esc(when(d.whatsappReadAt))})` : ''} y las respuestas cargadas a mano.`;
    return `
      <section class="hero"><div><span class="eyebrow" style="color:${color(u)}">● ${esc(u.name)} · Responder</span><h1>${rows.length ? `${int(rows.length)} ${rows.length === 1 ? 'espera' : 'esperan'} respuesta` : 'No hay nadie esperando respuesta'}</h1><p>Quienes escribieron último, en cualquier orden. ${source}${waitingSince ? ` La más vieja es de ${esc(waitingSince)}.` : ''}</p></div>
        <div class="btns">${u.inbox !== 'bandeja' && !state.demo ? `<button class="btn" type="button" data-action="resp-sync" ${state.respSync ? 'disabled' : ''}>${state.respSync ? 'Leyendo los chats…' : 'Leer WhatsApp ahora'}</button>` : ''}${u.inbox === 'bandeja' && !state.demo ? `<button class="btn" type="button" data-action="resp-reload">Actualizar</button>` : ''}</div></section>
      ${opts.length ? `<section class="card glass" aria-label="Línea abierta en WhatsApp Web">
        <div class="toolbar" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:0"><span class="sub">Línea abierta en WhatsApp Web:</span>
          <div class="seg" role="group" aria-label="Línea abierta">${[['', 'No sé'], ...opts.map((l) => [l, lineName(l)])].map(([v, l]) => `<button type="button" data-open-line="${esc(v)}" aria-pressed="${open === v}" data-testid="open-line-${esc(v || 'none')}">${esc(l)}</button>`).join('')}<span class="seg-thumb" aria-hidden="true"></span></div>
          ${open ? `<span class="sub">${other ? `${int(other)} están en la otra línea: van al final, marcadas.` : 'Todas son de esta línea.'}</span>` : '<span class="sub">Elegila y el panel marca qué chats no están en esa cuenta.</span>'}</div></section>` : ''}
      <section class="card glass" aria-label="Resumen"><div class="kpis">
        ${kpi('Esperan respuesta', int(rows.length), 'El último mensaje es de ellos')}
        ${kpi('Respuestas automáticas', int(bots.length), 'Bots del consultorio: no cuentan')}
        ${opts.length ? kpi('En la otra línea', open ? int(other) : '—', open ? `No están en la ${esc(open)}` : 'Elegí la línea abierta') : ''}
        ${kpi('Sin texto', int(noText), u.inbox === 'bandeja' ? 'Sin el texto de la respuesta' : 'Respondieron por una línea que no se lee')}
      </div></section>
      <div class="replies" data-testid="reply-list">${views.map((v) => replyRowHtml(v, id)).join('') || '<section class="card glass"><p class="empty">Nadie espera respuesta. Las nuevas aparecen con la próxima lectura (o con «Leer WhatsApp ahora»).</p></section>'}</div>
      ${bots.length ? `<details class="card glass" data-testid="reply-bots"><summary><strong>Respuestas automáticas</strong> <span class="count num">${bots.length}</span> <span class="sub">· el bot del consultorio contestó, no una persona: no cuentan como «Respondió» y no se contestan.</span></summary>
        <div class="rows">${bots.map((r) => `<div class="arow" data-testid="reply-bot" data-account-id="${esc(r.a.id)}" data-state="bot" data-phone="${esc(C.waDigits(r.a.phone))}" data-line="${esc(r.lines.join(' '))}" data-open-account="${esc(r.a.orphan ? '' : r.a.id)}" tabindex="0" role="button"><div class="who"><strong>${esc(r.a.name)}</strong><div class="meta"><span>${esc(when(r.inbound.at))}</span>${r.lines.map((l) => `<span class="badge plain">${esc(l)}</span>`).join('')}</div><div class="meta" style="white-space:pre-wrap">«${esc(r.inbound.text)}»</div></div></div>`).join('')}</div>
        <p class="sub" style="margin:8px 0 0">${u.inbox === 'bandeja' ? 'Siguen en la bandeja de habita.: clasificalas ahí.' : 'La próxima lectura de WhatsApp las corrige sola en Turnia (vuelven a «Contactado» con su seguimiento).'}</p></details>` : ''}
      ${u.inbox !== 'bandeja' ? historySearchHtml() : ''}
      <section class="card glass">
        <details><summary><strong>Instrucciones para el agente de IA · Responder</strong> <span class="sub">· distintas de las de Enviar: acá se contesta en cualquier orden</span></summary>
          <pre class="tpl" data-testid="reply-instructions" style="margin-top:10px">${esc(replyInstructions(u))}</pre>
          <div class="btns"><button class="btn small" type="button" data-action="copy-reply-instructions">${icon.copy} Copiar instrucciones</button></div>
        </details>
      </section>`;
  }

  function replyRowHtml(v, id) {
    const u = unitOf(id);
    const { a, row } = v;
    const inb = row.inbound;
    const by = { whatsapp: `leído de WhatsApp${inb.line ? ` · ${inb.line}` : ''}`, manual: `cargado a mano${inb.by ? ` por ${inb.by}` : ''}`, bandeja: `bandeja de ${u.appName}`, panel: 'marcado en el panel' }[inb.source] || '';
    const ro = isReadOnly(id) || a.orphan && u.inbox !== 'bandeja';
    const k = `${id}:${a.id}`;
    const max = u.maxTouches || 3;
    return `<article class="card glass reply" data-testid="reply-item" data-unit="${esc(id)}" data-account-id="${esc(a.id)}" data-phone="${esc(v.digits)}" data-wa-url="${esc(v.waUrl)}" data-demo-url="${esc(v.demoUrl)}" data-state="${inb.text ? 'responder' : 'sin-texto'}" data-line="${esc(row.lines.join(' '))}" data-line-ok="${v.lineOk}" data-template="${esc(v.picked ? v.picked.key : '')}" data-demo-ok="${v.demo.ok}"${inb.replyId ? ` data-reply-id="${esc(inb.replyId)}"` : ''}>
      <div class="reply-head">
        <div class="who"><strong data-testid="reply-name">${esc(a.name)}</strong>${a.org && a.org !== a.name ? ` <span class="sub">${esc(a.org)}</span>` : ''}
          <div class="meta"><strong class="num" data-testid="reply-phone">${v.digits ? `+${esc(v.digits)}` : 'Sin teléfono'}</strong>${row.lines.length ? row.lines.map((l) => `<span class="badge ${v.open && l === v.open ? 'live' : 'plain'}" title="Chat en la línea ${esc(lineName(l))}">${esc(l)}</span>`).join('') : (lineOptions(id).length ? '<span class="badge off" title="No sabemos en qué línea está el chat">Línea sin verificar</span>' : '')}${a.stage ? stagePill(a, u) : ''}<span title="Mensajes de la secuencia usados">${int(a.touches || 0)}/${max} msj.</span><span>escribió ${esc(when(inb.at))}</span></div></div>
        <div class="acts">${a.orphan ? '' : `<button class="btn small ghost" type="button" data-open-account="${esc(a.id)}">Ficha</button>`}</div>
      </div>
      <blockquote class="said" data-testid="reply-last-message">${inb.text ? `«${esc(inb.text)}»` : `<span class="sub">${u.inbox === 'bandeja' ? 'Sin el texto de la respuesta.' : 'Sin texto: respondió por una línea que no se lee (mirá el chat antes de contestar).'}</span>`}</blockquote>
      <p class="sub" style="margin:0">${esc(by)}</p>
      ${row.shared && row.shared.length ? `<p class="notice-line" data-testid="reply-shared">Mismo número que ${esc(row.shared.join(', '))}: es un solo chat, contestá una vez.</p>` : ''}
      ${!v.lineOk ? `<p class="notice-line" data-testid="reply-wrong-line">Este chat está en la ${esc(row.lines.join(' y '))}, no en la ${esc(v.open)} que tenés abierta: cambiá de cuenta en WhatsApp Web antes de contestar.</p>` : ''}
      ${!v.demo.ok ? `<p class="notice-line bad" data-testid="reply-demo-problem">${esc(v.demo.problem)} No lo mandes así.</p>` : v.demo.slug && /\{link\}|https?:/.test(v.text) ? `<p class="sub" style="margin:0" data-testid="reply-demo-ok">✓ La demo del mensaje es la de esta cuenta${u.demoIsCode ? ` (/p/${esc(v.demo.slug)})` : ''}.</p>` : ''}
      ${v.picked ? `<div class="reply-body">
        <label class="field">${v.picked.suggested ? 'Respuesta sugerida (podés elegir otra)' : 'Respuesta'}<select data-reply-pick="${esc(k)}" data-testid="reply-pick">${v.options.map((o) => `<option value="${esc(o.key)}" ${o.key === v.picked.key ? 'selected' : ''}>${esc(o.title)}${o.suggested ? ' · sugerida' : ''}</option>`).join('')}</select></label>
        ${v.parts.map((p, i) => `${v.parts.length > 1 ? `<span class="eyebrow">Mensaje ${i + 1} de ${v.parts.length}</span>` : ''}<pre class="tpl" data-testid="${i ? `reply-message-${i + 1}` : 'reply-message'}">${esc(p)}</pre>`).join('')}
        <div class="btns">
          ${v.parts.map((p, i) => `<button class="btn small" type="button" data-copy-text="${esc(p)}" data-testid="${i ? `reply-copy-${i + 1}` : 'reply-copy'}">${icon.copy} Copiar${v.parts.length > 1 ? ` el ${i + 1}` : ''}</button>`).join('')}
          ${v.waUrl ? `<button class="btn small" type="button" data-reply-open="${esc(k)}" data-testid="reply-open">${icon.wa} Abrir chat</button>` : ''}
          ${ro ? '' : `<button class="btn small primary" type="button" data-reply-sent="${esc(k)}" data-testid="reply-sent" data-arm="Confirmar: ya lo mandé" ${v.demo.ok ? '' : 'disabled'}>✓ Ya lo mandé</button>
          <button class="btn small ghost" type="button" data-reply-refer="${esc(k)}" data-testid="reply-refer">Derivó a otro número</button>`}
        </div>
        ${state.referOpen === k ? `<form class="btns" data-refer-form="${esc(k)}" data-testid="reply-refer-form" style="align-items:flex-end"><label class="field" style="flex:1 1 150px">Número nuevo<input name="phone" required inputmode="tel" placeholder="223 555-1234" value="${esc((String(inb.text || '').match(/(\+?54\s?9?\s?)?\d{2,4}[\s-]?\d{3,4}[\s-]?\d{4}/) || [''])[0])}"></label><label class="field" style="flex:1 1 150px">De quién<input name="name" placeholder="Dra. Pérez (opcional)"></label><button class="btn small primary" type="submit">Guardar en esta cuenta</button></form><p class="sub" style="margin:0">Queda en la misma cuenta${u.demoIsCode ? ', con la misma demo' : ''}: no hace falta crear otra ficha.</p>` : ''}
      </div>` : ''}
    </article>`;
  }

  function replyInstructions(u) {
    const lines = u.id === 'turnia';
    return [
      `Sos quien contesta por WhatsApp Web a los ${u.entity.many} de ${u.name} que respondieron. Trabajás con dos pestañas: este panel (${location.origin}/prospecting/${u.id}?vista=responder) y WhatsApp Web.`,
      'Las respuestas llegan cuando llegan: no hay cola ni turno. Podés tomar cualquier fila de la lista (data-testid="reply-item"), en el orden que quieras, y el panel no te habilita la siguiente: cuando registrás una, desaparece.',
      `Cada fila trae todo resuelto en sus atributos: data-phone (el número con 549, solo dígitos)${lines ? ', data-line (la línea donde está el chat: 0022 o 5483) y data-line-ok' : ''}, data-wa-url, data-demo-url, data-demo-ok, data-template y data-state. Lo que escribió la persona está en reply-last-message y el texto exacto para mandar, en reply-message.`,
      'Para cada fila:',
      lines ? '1. Línea. Elegí en el panel la «Línea abierta en WhatsApp Web» (la cuenta que ves en WhatsApp Web). Contestá solo las filas con data-line-ok="true". Las de la otra línea van al final: cuando termines, cambiá de cuenta en WhatsApp Web, cambiá la línea en el panel y seguí.' : '1. Mirá que WhatsApp Web tenga abierta la cuenta del equipo de prospección.',
      '2. Abrí el chat con la búsqueda de WhatsApp Web (los clics simulados por código no funcionan: usá clics reales):',
      '   a. Clic en el buscador de chats («Buscar un chat o iniciar uno nuevo», arriba a la izquierda).',
      '   b. Escribí los últimos 10 números de data-phone (sin 549) y esperá el resultado.',
      '   c. Clic en el resultado. Si no aparece, abrí data-wa-url en la pestaña de WhatsApp Web (abre el chat directo). No crees un chat nuevo con otro número.',
      '3. Verificá antes de escribir:',
      '   - El número del chat termina en los mismos 10 números que data-phone. Si el chat muestra un nombre, mirá el número en la info del contacto.',
      '   - Lo último del chat es lo de reply-last-message. Si hay algo más nuevo, o si reply-last-message dice «Sin texto», leé el chat y elegí la respuesta que corresponda en «Respuesta» (reply-pick). Si ninguna corresponde, salteá la fila y avisá.',
      '   - Si la fila dice «Mismo número que…» (reply-shared), es un solo chat: contestás una vez.',
      '   - Si data-demo-ok="false" (reply-demo-problem), no lo mandes: el link es de otra cuenta. Avisá.',
      '4. Escribí: tocá «Copiar» (reply-copy) en el panel, pegá en el cuadro del chat y comprobá que quedó igual a reply-message. Enviá una sola vez y esperá el tilde. Si hay dos mensajes (reply-message y reply-message-2), mandá cada uno aparte, en ese orden.',
      '5. Registrá en el panel: «Ya lo mandé» (reply-sent) y otra vez para confirmar. Si pasaron el número de otra persona, después de contestar tocá «Derivó a otro número» (reply-refer), cargá el número y guardá.',
      '6. Elegí otra fila y repetí.',
      'Nunca: escribas sin verificar el número, cambies el texto a mano, contestes las «Respuestas automáticas» (son bots), mandes dos veces o registres algo que no salió.',
      'Pará y avisá si: WhatsApp muestra un aviso de restricción o de cuenta bloqueada, el número no coincide, alguien pide que no le escriban más (marcalo en su ficha: «Pidió no recibir más») o aparece un error.',
    ].join('\n');
  }

  /** Registrar una fila de Responder: el paso de la secuencia, la respuesta de conversación o, en habita., la clasificación. */
  async function replySent(id, accountId) {
    const u = unitOf(id);
    const row = inboxOf(id).rows.find((r) => r.a.id === accountId);
    if (!row) { toast('Esa respuesta ya no está en la lista.', true); render(); return; }
    const v = replyView(row, id);
    if (!v.picked) return;
    if (!v.demo.ok) { toast(v.demo.problem, true); return; }
    if (u.inbox === 'bandeja') {
      if (state.demo) { toast('En el ejemplo no se cambia nada.', true); return; }
      if (!row.inbound.replyId) { toast('No encontramos la respuesta en la bandeja.', true); return; }
      const r = await fuOp(id, { op: 'reply', id: row.inbound.replyId, clasificacion: v.picked.classification || 'neutro' }, { label: `Listo: ${v.picked.title}` });
      if (r) { await loadFollowup({ quiet: true }); render(); }
      return;
    }
    const line = v.open || (row.lines.length === 1 ? row.lines[0] : '');
    const reg = { ...v.picked.register, channel: 'whatsapp', ...(line ? { line } : {}) };
    if (reg.type === 'sent') reg.kind = /abridor/.test(reg.template) ? 'saludo' : 'mensaje';
    const res = await act(accountId, reg, { label: `Registrado: ${v.picked.title}` });
    if (res && v.picked.then) await act(accountId, v.picked.then, { label: `Marcado: ${u.stageLabel(v.picked.then.outcome)}` });
  }

  /** «Ya lo mandé»: un envío hecho directo desde WhatsApp (sin abrir nada desde el panel), con la línea abierta. */
  async function manualSent(accountId, kind, key) {
    const id = state.unit;
    const u = unitOf(id);
    const a = findAccount(accountId);
    if (!a) return;
    const line = openLine(id) || ((a.whatsappSenders || []).length === 1 ? a.whatsappSenders[0] : '');
    let action;
    if (kind === 'conversation') {
      action = u.inbox === 'bandeja' ? { type: 'note', text: 'Le respondimos por WhatsApp (a mano)' } : { type: 'conversation', channel: 'whatsapp', ...(line ? { line } : {}) };
    } else {
      const tpl = templatesOf(id)[key];
      const check = C.demoCheck(a, u, state.data[id].accounts, tpl ? C.renderTemplate(tpl.text, a, u) : '');
      if (!check.ok) { toast(check.problem, true); return; }
      const next = C.nextTemplate(a, u);
      action = { type: 'sent', channel: 'whatsapp', template: key, kind: /abridor/.test(key || '') ? 'saludo' : (next && next.key === key ? next.kind : 'mensaje'), ...(line ? { line } : {}) };
    }
    await act(accountId, action, { label: kind === 'conversation' ? 'Registrado: le respondiste' : `Registrado: ${(templatesOf(id)[key] || {}).title || 'mensaje'}`, undoable: kind !== 'conversation' && u.inbox !== 'bandeja' });
  }

  // ─── Buscador global (arriba): cualquier cuenta de cualquier unidad, esté o no en la cola del día ─
  // Por nombre, consultorio o inmobiliaria, código (el slug de la demo, «perez-a1b») o teléfono (alcanzan los
  // últimos 3 o más números, sin importar espacios ni el 549). Cada resultado abre su ficha.
  function globalSearch(q) {
    const text = C.norm(q).trim();
    const digits = String(q || '').replace(/\D+/g, '');
    if (text.length < 2 && digits.length < 3) return [];
    const out = [];
    for (const u of units()) {
      const d = state.data[u.id];
      if (!d || !d.accounts) continue;
      for (const a of d.accounts) {
        const slug = (u.demoSlug && u.demoSlug((u.demoLink && u.demoLink(a)) || '')) || '';
        const phone = String(a.phone || '').replace(/\D+/g, '');
        let score = 0;
        if (text && (C.norm(a.id) === text || C.norm(slug) === text)) score = 4;
        else if (digits.length >= 3 && phone && (phone.endsWith(digits) || (digits.length >= 6 && C.waDigits(a.phone).includes(digits.replace(/^0+/, ''))))) score = 3;
        else if (text && C.norm(`${a.name} ${a.org}`).includes(text)) score = 2;
        else if (text && C.norm(`${a.id} ${slug} ${a.zone} ${a.email} ${a.instagram}`).includes(text)) score = 1;
        if (score) out.push({ u, a, slug, score });
      }
    }
    return out.sort((x, y) => y.score - x.score || String(x.a.name).localeCompare(String(y.a.name))).slice(0, 12);
  }
  function renderGlobalResults() {
    const box = $('#gresults');
    const input = $('#gsearch');
    if (!box || !input) return;
    const q = input.value;
    const res = globalSearch(q);
    const loading = units().some((u) => !state.data[u.id] || state.data[u.id].loading);
    if (!q.trim()) { box.hidden = true; input.setAttribute('aria-expanded', 'false'); return; }
    box.innerHTML = res.length ? res.map(({ u, a, slug }, i) => `<button type="button" class="gresult" role="option" data-gresult="${esc(a.id)}" data-gunit="${esc(u.id)}" data-testid="global-result" data-account-id="${esc(a.id)}" data-phone="${esc(C.waDigits(a.phone))}" data-unit="${esc(u.id)}" ${i === 0 ? 'aria-selected="true"' : ''}>
        <span class="dot" style="--c:${color(u)}"></span><span class="gr-main"><strong>${esc(a.name)}</strong><span class="sub">${esc([a.org !== a.name ? a.org : '', a.phone, u.demoIsCode && slug ? `/p/${slug}` : ''].filter(Boolean).join(' · '))}</span></span><span class="stage">${esc(u.stageLabel(a.stage))}</span></button>`).join('')
      : `<p class="sub" style="margin:8px">${loading ? 'Cargando las cuentas…' : 'Nadie con ese nombre, teléfono o código.'}</p>`;
    box.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }
  function openFromSearch(unitId, accountId) {
    const box = $('#gresults');
    const input = $('#gsearch');
    if (box) box.hidden = true;
    if (input) { input.value = ''; input.setAttribute('aria-expanded', 'false'); }
    closeSearch();
    if (state.unit !== unitId) go(unitId, UNIT_VIEWS.includes(state.view) ? state.view : 'cuentas');
    openDrawer(accountId);
  }
  $('#gsearch').addEventListener('input', () => { clearTimeout(renderGlobalResults.t); renderGlobalResults.t = setTimeout(renderGlobalResults, 120); });
  // Las cuentas de cada negocio se leen al usar el buscador, una vez y sin redibujar la vista: en Follow-up
  // no se cargan solas (la cola lee su propia foto), y sin esto el buscador quedaba en «Cargando las cuentas…».
  function loadForSearch() {
    if (state.demo) { ensureLoaded(); return; }
    if (!state.session || !state.session.user) return;
    const missing = units().filter((u) => !state.data[u.id] || (!state.data[u.id].accounts && !state.data[u.id].loading && !state.data[u.id].error));
    for (const u of missing) loadUnit(u.id, { quiet: true, noSync: true }).finally(() => { if ($('#gsearch').value.trim()) renderGlobalResults(); });
  }
  $('#gsearch').addEventListener('focus', () => { loadForSearch(); if ($('#gsearch').value.trim()) renderGlobalResults(); });
  $('#gsearch').addEventListener('keydown', (e) => {
    const box = $('#gresults');
    const items = [...box.querySelectorAll('[data-gresult]')];
    const cur = items.findIndex((x) => x.getAttribute('aria-selected') === 'true');
    if (e.key === 'Escape') { box.hidden = true; e.target.value = ''; closeSearch(); e.target.blur(); return; }
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) {
      e.preventDefault();
      const next = (cur + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((x, i) => x.setAttribute('aria-selected', String(i === next)));
      items[next].scrollIntoView({ block: 'nearest' });
    }
    if (e.key === 'Enter' && items.length) { e.preventDefault(); const it = items[Math.max(0, cur)]; openFromSearch(it.dataset.gunit, it.dataset.gresult); }
  });
  $('#gresults').addEventListener('click', (e) => {
    const it = e.target.closest('[data-gresult]');
    if (it) openFromSearch(it.dataset.gunit, it.dataset.gresult);
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('.gsearch') || e.target.closest('#gsearch-open')) return;
    const b = $('#gresults'); if (b) b.hidden = true;
    closeSearch();
  });
  // En celular el buscador es una lupa arriba a la derecha: al tocarla se abre a todo el ancho.
  function openSearch() {
    $('#top').classList.add('is-searching');
    $('#gsearch-open').setAttribute('aria-expanded', 'true');
    const input = $('#gsearch');
    input.focus();
    if (input.value.trim()) renderGlobalResults();
  }
  function closeSearch() {
    if (!$('#top').classList.contains('is-searching')) return;
    $('#top').classList.remove('is-searching');
    $('#gsearch-open').setAttribute('aria-expanded', 'false');
  }
  $('#gsearch-open').addEventListener('click', () => ($('#top').classList.contains('is-searching') ? closeSearch() : openSearch()));
  $('#gsearch-close').addEventListener('click', () => {
    $('#gsearch').value = '';
    $('#gresults').hidden = true;
    $('#gsearch').setAttribute('aria-expanded', 'false');
    closeSearch();
  });
  // «/» o Ctrl/Cmd+K: ir al buscador desde cualquier lugar del panel (salvo mientras se escribe en otro campo).
  document.addEventListener('keydown', (e) => {
    const typing = e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]');
    const shortcut = (e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey);
    if (!shortcut && (e.key !== '/' || typing || e.metaKey || e.ctrlKey || e.altKey)) return;
    const input = $('#gsearch');
    if (!input || input.closest('[hidden]')) return;
    e.preventDefault();
    if (getComputedStyle($('#gsearch-open')).display !== 'none') openSearch();
    else { input.focus(); input.select(); }
  });

  // ─── Onboarding (posventa: garantías del Programa Fundadores) ─
  // Cada cliente: desde que se cobró el setup, operativo en 14 días (si no, se devuelve el setup) y
  // al menos 50 interacciones en su primer mes operativo (si no, el mes 2 es gratis).
  function onboardingRows(id) {
    const u = unitOf(id);
    const g = u.onboarding;
    const t = C.today();
    const d = state.data[id];
    if (!g || !d || !d.accounts) return [];
    return d.accounts.filter((a) => a.stage === 'cliente' || a.customer || a.clientAt || a.accountAt).map((a) => {
      const start = C.dayOf(a.clientAt || a.customer || a.accountAt);
      const op = C.dayOf(a.operationalAt);
      let g1;
      if (!start) g1 = { state: 'info', text: 'Falta la fecha de cobro (marcalo «Cliente»)' };
      else if (op) {
        const days = C.daysBetween(start, op);
        g1 = days <= g.setupDays ? { state: 'ok', text: `Operativa en ${days} días` } : { state: 'bad', text: `Operativa en ${days} días: corresponde devolver el setup` };
      } else {
        const left = g.setupDays - C.daysBetween(start, t);
        g1 = left < 0 ? { state: 'bad', text: `Vencida hace ${-left} días: corresponde devolver el setup` } : { state: left <= 3 ? 'risk' : 'wait', text: `Faltan ${left} días para que opere` };
      }
      let g2;
      const n = a.firstMonth || 0;
      if (!op) g2 = { state: 'info', text: 'Empieza cuando opere' };
      else {
        const elapsed = C.daysBetween(op, t);
        if (n >= g.firstMonthInteractions) g2 = { state: 'ok', text: `${int(n)} interacciones en el primer mes` };
        else if (elapsed >= 30) g2 = { state: 'bad', text: `${int(n)} de ${g.firstMonthInteractions}: el mes 2 es gratis` };
        else {
          const pace = (n / Math.max(1, elapsed)) * 30;
          g2 = { state: pace < g.firstMonthInteractions ? 'risk' : 'wait', text: `${int(n)} de ${g.firstMonthInteractions} · quedan ${30 - elapsed} días${pace < g.firstMonthInteractions ? ' · a este ritmo no llega' : ''}` };
        }
      }
      return { a, start, op, g1, g2 };
    }).sort((x, y) => ['bad', 'risk', 'wait', 'info', 'ok'].indexOf(x.g1.state) - ['bad', 'risk', 'wait', 'info', 'ok'].indexOf(y.g1.state) || String(y.start).localeCompare(String(x.start)));
  }
  function onboardingAlerts() {
    if (!state.data[state.unit] || !state.data[state.unit].accounts) return 0;
    return onboardingRows(state.unit).filter((r) => [r.g1.state, r.g2.state].some((x) => x === 'bad' || x === 'risk')).length;
  }
  function renderOnboarding(id) {
    const u = unitOf(id);
    const g = u.onboarding;
    const rows = onboardingRows(id);
    const chip = (x) => `<span class="gstate ${x.state}">${{ ok: '✓', bad: '✗', risk: '!', wait: '…', info: '·' }[x.state]} ${esc(x.text)}</span>`;
    const count = (f) => rows.filter(f).length;
    return `
      <section class="hero"><div><span class="eyebrow" style="color:${color(u)}">● ${esc(u.name)} · Onboarding</span><h1>Que cada fundador quede andando</h1><p>Posventa, fuera del embudo comercial: desde que se cobra el setup, la clínica tiene que operar en ${g.setupDays} días (si no, se devuelve el setup) y tener al menos ${g.firstMonthInteractions} interacciones en su primer mes (si no, el mes 2 es gratis).</p></div></section>
      <section class="card glass"><div class="kpis">
        ${kpi('Clientes', int(rows.length), 'Setup cobrado o cuenta vinculada')}
        ${kpi('Operativas', int(count((r) => r.op)), `Primera conversación de Sofi`)}
        ${kpi('En riesgo', int(count((r) => r.g1.state === 'risk' || r.g2.state === 'risk')), 'Garantía por vencer')}
        ${kpi('Garantías incumplidas', int(count((r) => r.g1.state === 'bad' || r.g2.state === 'bad')), 'Devolución o mes gratis')}
      </div></section>
      <section class="card glass"><div class="card-head"><div><h2>Clientes</h2><p class="sub">«Cliente desde» es cuando se marcó «Cliente» (setup cobrado); «operativa», la primera conversación de Sofi en su clínica. Vinculá la clínica real en la ficha (sección Cuenta).</p></div></div>
        <div class="table-wrap"><table><thead><tr><th>Cliente</th><th>Clínica</th><th>Cliente desde</th><th>Garantía 1 · operativa en ${g.setupDays} días</th><th>Garantía 2 · ${g.firstMonthInteractions} interacciones el primer mes</th></tr></thead><tbody>
          ${rows.map((r) => `<tr class="click" data-open-account="${esc(r.a.id)}" tabindex="0"><td><strong>${esc(r.a.name)}</strong></td><td>${r.a.accountClinic ? esc(r.a.accountClinic) : '<span class="sub">Sin vincular</span>'}${r.a.accountActive ? ' <span class="badge live">Activa</span>' : ''}</td><td>${esc(when(r.start) || '—')}</td><td>${chip(r.g1)}</td><td>${chip(r.g2)}</td></tr>`).join('') || `<tr><td colspan="5" class="empty">Todavía no hay clientes. Cuando cobres el setup, marcalo «Cliente» en su ficha y vinculá su clínica.</td></tr>`}
        </tbody></table></div></section>`;
  }

  // ─── Cuentas ────────────────────────────────────────────────
  const STAGE_FILTERS = [
    ['all', 'Todas', () => true],
    ['por_contactar', 'Por contactar', (a) => !C.isContacted(a) && !C.closed(a)],
    ['contactados', 'Contactados', (a) => C.isContacted(a)],
    ['respondieron', 'Respondieron', (a) => C.level(a) >= 2],
    ['interesados', 'Interesados', (a) => C.level(a) >= 3],
    ['reuniones', 'Reunión', (a) => C.level(a) >= 4],
    ['clientes', 'Clientes', (a) => C.level(a) >= 5],
    ['cerrados', 'Cerrados', (a) => C.closed(a)],
  ];
  function renderAccounts(id) {
    const u = unitOf(id);
    const f = filt(id);
    const q = C.norm(f.q);
    const test = (STAGE_FILTERS.find(([k]) => k === f.stage) || STAGE_FILTERS[0])[2];
    const list = scoped(id).filter(test).filter((a) => !q || C.norm([a.name, a.org, a.zone, a.phone, a.email, a.sdr, a.campaign].join(' ')).includes(q));
    const shown = list.slice(0, state.shown);
    return `
      <section class="hero"><div><span class="eyebrow" style="color:${color(u)}">● ${esc(u.name)} · Cuentas</span><h1>${int(list.length)} ${esc(u.entity.many)}</h1><p>${state.data[id].viaApi && u.api.rows ? `La base de ${esc(u.appName)}: cada cambio se guarda allá, con sus reglas.` : 'La base completa de la planilla. Los cambios se guardan en la misma fila.'}</p></div>
        <div class="btns">${state.data[id].sync ? `<button class="btn" type="button" data-action="sync" title="La planilla alimenta ${esc(u.appName)}: trae las cuentas y los envíos nuevos">Traer la planilla</button>` : ''}${state.data[id].sheet && state.data[id].sheet.url ? `<a class="btn" href="${esc(state.data[id].sheet.url)}" target="_blank" rel="noopener">${icon.ext} Abrir la planilla</a>` : ''}</div></section>
      ${sheetWarnings(id)}
      ${state.data[id].viaApi && !isReadOnly(id) ? bulkCard(id) : ''}
      ${crumbs(id)}
      <section class="card glass">
        <div class="toolbar"><input class="input search" type="search" placeholder="Buscar por nombre, zona, teléfono…" aria-label="Buscar" value="${esc(f.q)}" data-search>
          ${u.dims.slice(0, 3).map(([k, l]) => dimSelect(id, k, l)).join('')}</div>
        <div class="chips" role="group" aria-label="Etapa" style="margin-bottom:10px">${STAGE_FILTERS.map(([k, l]) => `<button type="button" class="btn small" data-stage-filter="${k}" aria-pressed="${f.stage === k}">${l}</button>`).join('')}</div>
        <div class="table-wrap"><table><thead><tr><th>${esc(u.entity.one[0].toUpperCase() + u.entity.one.slice(1))}</th><th>Zona</th><th>Etapa</th><th class="n">Msj.</th><th>Último contacto</th><th>Próximo paso</th></tr></thead><tbody>
          ${shown.map((a) => `<tr class="click" data-open-account="${esc(a.id)}" tabindex="0"><td><strong>${esc(a.name)}</strong>${a.org && a.org !== a.name ? `<div class="sub">${esc(a.org)}</div>` : ''}</td><td>${esc(a.zone)}</td><td>${stagePill(a, u)} ${signals(a)}</td><td class="n">${int(a.touches)}</td><td>${esc(when(a.lastContact))}</td><td>${esc(a.nextStep)}${a.nextAt ? ` <span class="sub">${esc(when(a.nextAt))}</span>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">Ninguna cuenta con estos filtros.</td></tr>'}
        </tbody></table></div>
        ${list.length > shown.length ? `<div style="text-align:center;margin-top:12px"><button class="btn" type="button" data-action="more">Ver ${int(Math.min(100, list.length - shown.length))} más</button></div>` : ''}
      </section>`;
  }
  // ─── Envíos hechos fuera del panel (desde el celular), en lote ─────
  const STEP_LABEL = ['saludo', 'demo', 'seguimiento', 'último'];
  const BULK_STATUS = { registrar: 'Falta registrar', 'al-dia': 'Ya está al día', ambigua: 'Hay más de una: elegí', 'no-esta': 'No está en la base', cerrada: 'Cerrada o pidió la baja' };
  function bulkPlan(id) {
    const b = state.bulk;
    const u = unitOf(id);
    return C.planBulk(C.parseBulk(b.text), state.data[id].accounts, u).map((p) => {
      if (p.status !== 'ambigua' || !b.picks[p.line]) return p;
      const a = p.matches.find((m) => m.id === b.picks[p.line]);
      if (!a) return p;
      const steps = C.closed(a) || a.optOut ? [] : p.plan(a);
      return { ...p, account: a, steps, status: C.closed(a) || a.optOut ? 'cerrada' : steps.length ? 'registrar' : 'al-dia' };
    });
  }
  function bulkCard(id) {
    const b = state.bulk;
    if (!b || b.unit !== id) {
      return `<section class="card glass"><div class="card-head"><div><h2>Mensajes mandados desde el celular</h2><p class="sub">Pegá la lista de chats (número, demo, seguimiento) y se registran los pasos que falten en ${esc(unitOf(id).name)}.</p></div><button class="btn small" type="button" data-action="bulk-open" data-testid="bulk-open">Registrar envíos en lote</button></div></section>`;
    }
    const plan = b.reviewed ? bulkPlan(id) : [];
    const todo = plan.filter((p) => p.status === 'registrar');
    const counts = {};
    for (const p of plan) counts[p.status] = (counts[p.status] || 0) + 1;
    const res = b.results || {};
    return `<section class="card glass" data-testid="bulk-card"><div class="card-head"><div><h2>Registrar envíos en lote</h2><p class="sub">Una fila por chat: el número (o el nombre del consultorio si no se ve) y, separados por «|», si se mandó la demo y el seguimiento (Sí/No). Sirve la tabla tal cual. Repetir la misma lista no duplica nada. Quedan con la fecha de hoy.</p></div><button class="btn small ghost" type="button" data-action="bulk-close">Cerrar</button></div>
      <textarea class="input" rows="8" data-bulk-text placeholder="+54 9 223 512-3456 | Sí | Sí&#10;Consultorio Pérez | Sí | No" style="width:100%;font-family:inherit">${esc(b.text)}</textarea>
      <div class="btns" style="margin-top:10px"><button class="btn" type="button" data-action="bulk-review" data-testid="bulk-review">Revisar</button>
        ${todo.length ? `<button class="btn primary" type="button" data-action="bulk-run" data-testid="bulk-run" ${b.running ? 'disabled' : ''}>${b.running ? `Registrando… ${int(b.progress || 0)}/${int(todo.length)}` : `Registrar ${int(todo.length)}`}</button>` : ''}</div>
      ${b.reviewed ? `<p class="sub" style="margin:10px 0">${Object.entries(counts).map(([k, n]) => `${esc(BULK_STATUS[k])}: <strong>${int(n)}</strong>`).join(' · ') || 'No reconocimos ninguna fila.'}</p>
      <div class="table-wrap"><table><thead><tr><th>Chat</th><th>En la base</th><th>Msj.</th><th>Qué se registra</th></tr></thead><tbody>
        ${plan.map((p) => {
          const r = p.account && res[p.account.id];
          const who = p.status === 'ambigua' && !p.account
            ? `<select class="input" data-bulk-pick="${esc(p.line)}" aria-label="Elegí la cuenta"><option value="">Elegí…</option>${p.matches.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}${m.org && m.org !== m.name ? ` · ${esc(m.org)}` : ''}</option>`).join('')}</select>`
            : p.account ? `<strong class="click" data-open-account="${esc(p.account.id)}" tabindex="0" style="text-decoration:underline">${esc(p.account.name)}</strong>${p.account.org && p.account.org !== p.account.name ? `<div class="sub">${esc(p.account.org)}</div>` : ''}` : '<span class="sub">—</span>';
          const what = r ? (r.ok ? '✓ Registrado' : `✕ ${esc(r.error)}`) : p.status === 'registrar' ? esc(p.steps.map((s) => STEP_LABEL[s]).join(' + ')) : esc(BULK_STATUS[p.status]);
          return `<tr><td>${esc(p.phone ? `${p.phone}${p.name ? ` (${p.name})` : ''}` : p.name)}<div class="sub">${p.demo ? 'demo' : 'sin demo'} · ${p.seg ? 'seguimiento' : 'sin seguimiento'}</div></td><td>${who}</td><td class="n">${p.account ? int(p.account.touches) : ''}</td><td>${what}</td></tr>`;
        }).join('')}
      </tbody></table></div>` : ''}
    </section>`;
  }
  async function runBulk(id) {
    const b = state.bulk;
    if (state.demo) { toast('En el ejemplo no se registra nada.', true); return; }
    const todo = bulkPlan(id).filter((p) => p.status === 'registrar');
    const items = [...new Map(todo.map((p) => [p.account.id, { id: p.account.id, actions: p.steps.map((step) => ({ type: 'sent', step, channel: 'whatsapp' })) }])).values()];
    b.running = true;
    b.progress = 0;
    b.results = {};
    render();
    let ok = 0;
    let bad = 0;
    for (let i = 0; i < items.length; i += 20) {
      const chunk = items.slice(i, i + 20);
      try {
        const r = await api('bulk', { method: 'POST', body: { unit: id, items: chunk } });
        for (const x of r.results) {
          b.results[x.id] = x;
          if (x.account) replaceAccount(id, x.account);
          if (x.ok) ok++; else bad++;
        }
      } catch (err) {
        for (const x of chunk) b.results[x.id] = { ok: false, error: err.message };
        bad += chunk.length;
        if (err.status === 401) break;
      }
      b.progress = Math.min(items.length, i + 20);
      render();
    }
    b.running = false;
    render();
    toast(bad ? `Registradas ${ok}; ${bad} con error (revisá la lista).` : `Registradas ${ok} personas.`, Boolean(bad));
    loadUnit(id, { quiet: true }).then(render);
  }
  function dimSelect(id, k, label) {
    const values = [...new Set(state.data[id].accounts.map((a) => dimValue(a, k)))].sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
    const cur = filt(id).dims[k] || '';
    return `<select class="input" data-dim-select="${k}" aria-label="${esc(label)}"><option value="">${esc(label)}: todas</option>${values.slice(0, 80).map((v) => `<option ${v === cur ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>`;
  }
  function sheetWarnings(id) {
    const s = state.data[id].sheet;
    if (!s || state.demo || isReadOnly(id)) return '';
    if (s.missingTab) return `<div class="notice glass"><strong>La planilla no tiene la pestaña «${esc(s.tab)}».</strong><button class="btn small primary" type="button" data-action="setup">Preparar la planilla</button></div>`;
    if (s.missingColumns && s.missingColumns.length) return `<div class="notice glass"><span>Faltan columnas que el panel completa (${esc(s.missingColumns.join(', '))}). Se agregan solas al primer cambio, o ahora:</span><button class="btn small" type="button" data-action="setup">Preparar la planilla</button></div>`;
    return '';
  }

  // ─── La lista con el embudo de demos (la de /admin/inmobiliarias de habita., tal cual) ─────────────
  // habita. · Inmobiliarias: las filas las calcula habita. y las acciones van por su API.
  // Turnia · Odontólogos: la misma vista armada con sus cuentas; las acciones son las del panel (registrar
  // el envío, la ficha, su demo /p/…). Las reglas de filtros, orden y embudo son las mismas (agencies.js).
  const AG = window.ProspectingAgencies;
  const WA_LOGO = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.4-.2Z"/></svg>';
  const STAGE_ICON = { prospect: '◎', contacted: '✉', demo_sent: '➤', interacted: '↗', panel: '▦', call: '☎', client: '✓', closed: '✕' };
  const cfgOf = (id) => (id === 'turnia' ? AG.TURNIA : AG.HABITA);
  const lc = (t) => (t ? t[0].toLowerCase() + t.slice(1) : t);
  const fromApi = (id) => unitOf(id).agencies === true;
  state.ag = {};
  state.agf = AG.filtersFrom(new URLSearchParams(location.search), cfgOf((location.pathname.match(/\/prospecting\/(turnia|habita)/) || [])[1]));
  function agUrl() {
    const cfg = cfgOf(state.unit);
    const p = new URLSearchParams({ vista: cfg.slug });
    for (const [k, v] of Object.entries(AG.filtersParams(state.agf, cfg))) if (v) p.set(k, v);
    if (state.demo) p.set('ejemplo', '1');
    return `/prospecting/${state.unit}?${p}`;
  }
  /** Cambia filtros como los links de la lista original: un valor vacío lo quita y la página vuelve a 1. */
  function agSet(change, { push = true } = {}) {
    const cfg = cfgOf(state.unit);
    const cur = AG.filtersParams(state.agf, cfg);
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...cur, pagina: '', ...change })) if (v) next.set(k, v);
    state.agf = AG.filtersFrom(next, cfg);
    state.agMenu = null;
    history[push ? 'pushState' : 'replaceState']({}, '', agUrl());
    render();
  }
  async function loadAgencies(id, { quiet } = {}) {
    if (!fromApi(id)) return;
    if (state.demo) { state.ag[id] = window.ProspectingFixture.agencies(); return; }
    if (!quiet) state.ag[id] = { loading: true };
    try { state.ag[id] = await api('agencies', { query: { unit: id } }); } catch (err) { state.ag[id] = { error: err.message }; }
  }
  function agThumb(id, photo, name) {
    if (!fromApi(id)) return `<span class="ag-thumb is-initials" aria-hidden="true">${esc(String(name || '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase())}</span>`;
    if (!photo) return '<span class="ag-thumb" aria-hidden="true">▦</span>';
    if (state.demo) return '<span class="ag-thumb" aria-hidden="true">▦</span>';
    return `<span class="ag-thumb" aria-hidden="true"><img src="/api/prospecting?op=agencyThumb&unit=${esc(id)}&foto=${esc(photo)}&w=120" alt="" loading="lazy"></span>`;
  }
  const agStagePill = (s, cfg) => `<span class="ag-pill ag-stage is-${s}"><i aria-hidden="true">${STAGE_ICON[s]}</i> ${esc(cfg.stageStep[s])}</span>`;
  const accountPill = (s, cfg) => `<span class="ag-pill ag-account is-${s}">${esc(cfg.accountLabel[s])}</span>`;
  /** Los datos de la lista: los de habita. por su API; los de Turnia, de sus cuentas en el panel. */
  function agData(id) {
    if (fromApi(id)) return state.ag[id];
    const d = state.data[id];
    if (!d || !d.accounts) return d;
    const u = unitOf(id);
    return { rows: AG.fromAccounts(d.accounts, { counted: u.counted, closed: C.closed, targets: u.targets }), toReview: [], app: u.appUrl ? new URL(u.appUrl).origin : '' };
  }
  function scorePill(score) {
    if (score === null || score === undefined) return '<span class="ag-pill ag-score is-none" title="Sin visitas externas: las del equipo no cuentan">—</span>';
    return `<span class="ag-pill ag-score ${score >= AG.HOT_SCORE ? 'is-hot' : score >= 40 ? 'is-warm' : 'is-cold'}" title="Lead score: engagement observado, no probabilidad de compra">${int(score)} / 100</span>`;
  }

  function renderAgencies(id) {
    const u = unitOf(id);
    const cfg = cfgOf(id);
    const api_ = fromApi(id);
    const d = agData(id);
    if (!d && api_) { loadAgencies(id).then(render); return '<div class="skeleton"></div><div class="skeleton"></div>'; }
    if (!d || d.loading) return '<div class="skeleton"></div><div class="skeleton"></div>';
    const app = d.app || (u.appUrl ? new URL(u.appUrl).origin : '');
    const head = `<section class="hero"><div><span class="eyebrow" style="color:${color(u)}">● ${esc(u.name)} · ${esc(cfg.title)}</span><h1>${esc(cfg.title)}</h1><p>${api_ ? `Todas las inmobiliarias, en un solo lugar: prospectos, leads y clientes. La misma lista de ${esc(u.appName)} (Inmobiliarias), con sus datos.` : `Todos los ${esc(cfg.many)}, en un solo lugar, con el embudo de su demo (/p/…) hasta el Cliente Fundador. La misma vista que armó Facu para habita., con los datos de ${esc(u.name)}.`}</p></div>
      <div class="btns">${id === 'turnia' && !state.demo ? '<button class="btn primary" type="button" data-voice-open>🎤 Audios y mensajes</button>' : ''}<button class="btn" type="button" data-action="ag-reload">Actualizar</button>${api_ ? `<a class="btn primary" href="${esc(app)}/admin/inmobiliarias/nueva" target="_blank" rel="noopener">+ Nueva inmobiliaria</a>` : u.appUrl ? `<a class="btn" href="${esc(u.appUrl)}" target="_blank" rel="noopener">${icon.ext} Abrir ${esc(u.appName)}</a>` : ''}</div></section>`;
    if (d.error) return `${head}<section class="card glass"><h2>No pudimos cargar ${esc(api_ ? 'las inmobiliarias' : `los ${cfg.many}`)}</h2><p class="sub">${esc(d.error)}</p><button class="btn" type="button" data-action="ag-reload">Reintentar</button></section>`;
    const f = state.agf;
    const v = AG.view(d.rows, f, cfg);
    const filtering = Boolean(f.account || f.minScore !== null || f.days);
    const isOn = (s, st) => f.step === s && f.stayed === st;
    // Turnia: el segmento elegido (o la pestaña) abre «Audios y mensajes» con su etapa ya elegida.
    const voiceGroup = id !== 'turnia' || state.demo ? null
      : f.step !== null ? (f.stayed ? [null, 'permiso', 'no_abrio', 'abrio', 'hablo'][f.step] || null : null)
      : !f.withDemo && f.stage === 'prospect' ? 'saludo' : !f.withDemo && f.stage === 'closed' ? 'no_interesa' : null;
    const segment = f.step !== null && f.stayed && v.funnel[f.step + 1]
      ? `a los ${int(v.funnel[f.step].count - v.funnel[f.step + 1].count)} que ${lc(cfg.stayed[f.step])}`
      : voiceGroup === 'saludo' ? 'para saludar a los que faltan' : 'con el feedback de no interesados';
    const voiceAction = voiceGroup
      ? `<div class="ag-voice-cta"><button type="button" class="btn primary small" data-voice-open data-voice-group="${voiceGroup}">✉ Enviar mensaje o audio ${esc(segment)}</button><span class="sub">${voiceGroup === 'permiso'
        ? 'Se abre en el Paso 2, con quienes respondieron el saludo. Para mandar la demo, elegí ahí el Paso 3 (respondieron el Paso 2) o el Seguimiento 1 (24 horas sin responderlo).'
        : 'Se abre con esta etapa elegida.'} Turnia arma la lista con quienes se les puede escribir (celular, sin baja, con mensajes disponibles), sin el filtro de fechas.</span></div>`
      : id === 'turnia' && !state.demo && f.step === 0 && f.stayed ? '<p class="sub ag-voice-cta">No respondieron el saludo: la secuencia no les escribe más. Si alguno respondió y no figura, tocá «Leer las respuestas ahora» en «🎤 Audios y mensajes» o marcalo «Respondió» en Turnia, y pasa al Paso 2.</p>'
      : id === 'turnia' && !state.demo && f.step !== null && !f.stayed ? '<p class="sub ag-voice-cta">Para mandar un mensaje, tocá la parte naranja de una barra: los que se quedaron en ese paso.</p>' : '';
    const set = (o) => esc(new URLSearchParams(o).toString());
    const bars = v.funnel.map((x, i) => {
      const last = i === v.funnel.length - 1;
      const went = last ? x.count : v.funnel[i + 1].count;
      const stay = x.count - went;
      const total = x.ofFirst * 100;
      const minPx = (stay > 0 ? 24 : 0) + (went > 0 ? 24 : 0);
      const wentStep = last ? i : i + 1;
      return `<li style="--i:${i}">
        <button type="button" class="ag-f-top${isOn(i, false) ? ' is-on' : ''}" data-ag-set="${set({ paso: isOn(i, false) ? '' : String(i), quedo: '' })}" title="Ver las ${int(x.count)} que llegaron a «${esc(x.label)}»"><strong class="num">${int(x.count)}</strong><small>${i === 0 ? 'Base del período' : x.ofPrevious === null ? '—' : `${x.ofPrevious}% ${cfg.ofPrevious[i]}`}</small></button>
        <div class="ag-f-plot">${x.count ? `<div class="ag-f-col" style="height:max(${total}%, ${minPx}px)">
          ${stay > 0 ? `<button type="button" class="ag-f-seg is-stayed${isOn(i, true) ? ' is-on' : ''}" style="flex-grow:${stay}" data-ag-set="${set({ paso: isOn(i, true) ? '' : String(i), quedo: isOn(i, true) ? '' : '1' })}" aria-label="${int(stay)}: ${esc(lc(cfg.stayed[i]))}. Ver sus ${esc(cfg.many)}">${int(stay)}</button>` : ''}
          ${went > 0 ? `<button type="button" class="ag-f-seg is-went${last ? ' is-last' : ''}${isOn(wentStep, false) ? ' is-on' : ''}" style="flex-grow:${went}" data-ag-set="${set({ paso: isOn(wentStep, false) ? '' : String(wentStep), quedo: '' })}" aria-label="${last ? `${int(went)}: ${esc(lc(cfg.lastNote))}` : `${int(went)} pasaron a «${esc(v.funnel[i + 1].label)}»`}. Ver sus ${esc(cfg.many)}">${int(went)}</button>` : ''}
        </div>` : '<span class="ag-f-zero"></span>'}</div>
        <span class="ag-f-label">${i + 1}. ${esc(x.label)}${last ? `<small class="is-went">${esc(cfg.lastNote)}</small>` : stay > 0 ? `<small>${int(stay)} ${esc(lc(cfg.stayed[i]))}</small>` : '<small>&nbsp;</small>'}</span>
      </li>`;
    }).join('');
    const funnel = `<section class="card glass ag-funnel"><div class="card-head"><div><h2>Funnel de demos</h2><p class="sub">Cada paso cuenta las demos que llegaron hasta ahí. El % compara con el paso anterior.</p></div>
        <div class="ag-period"><span class="sub">${esc(cfg.periodBy)}:</span><div class="seg" role="group" aria-label="Período">${AG.PERIODS.map((p) => `<button type="button" aria-pressed="${f.period.key === p.key}" data-ag-set="${set({ periodo: p.key === 'todo' ? '' : p.key, desde: '', hasta: '' })}">${esc(p.label)}</button>`).join('')}<span class="seg-thumb" aria-hidden="true"></span></div>
        <form class="ag-range" data-ag-range><label>Desde <input class="input" type="date" name="desde" value="${esc(f.period.from && f.period.key === 'rango' ? f.period.from : '')}"></label><label>Hasta <input class="input" type="date" name="hasta" value="${esc(f.period.to && f.period.key === 'rango' ? f.period.to : '')}"></label><button class="btn small" type="submit">Aplicar</button></form></div></div>
      <ul class="ag-f-legend" aria-hidden="true"><li class="is-went">Pasaron al paso siguiente</li><li class="is-stayed">Se quedaron (para hacer seguimiento)</li></ul>
      <ol class="ag-f-chart">${bars}</ol>
      ${f.step !== null ? voiceAction : ''}
      <p class="sub" style="margin:0">Tocá una parte de una barra para ver sus ${esc(cfg.many)}: lo verde pasó al paso siguiente; lo naranja se quedó ahí. ${esc(cfg.note)}</p></section>`;
    const review = d.toReview && d.toReview.length ? `<section class="card glass"><h2>Cuentas reclamadas para revisar (${int(d.toReview.length)})</h2><ul class="ag-review">${d.toReview.map((a) => `<li><a href="${esc(app)}/admin/inmobiliarias/${esc(a.id)}?pestana=cuenta" target="_blank" rel="noopener">${esc(a.name)}</a> · ${esc(a.claim_email || '')} · <span class="ag-pill ${a.claim_review === 'mismatch' ? 'is-alert' : ''}">${a.claim_review === 'mismatch' ? 'El email no coincide con su web' : 'Email personal'}</span></li>`).join('')}</ul></section>` : '';
    const tabs = [
      `<button type="button" class="btn small" aria-pressed="${!f.stage && !f.withDemo}" data-ag-set="${set({ etapa: '' })}">${esc(cfg.all)} (${int(v.totals.total)})</button>`,
      `<button type="button" class="btn small" aria-pressed="${f.withDemo}" data-ag-set="${set({ etapa: 'con-demo' })}">${esc(cfg.withDemoTab)} (${int(v.withDemos)})</button>`,
      ...cfg.stages.map((s) => `<button type="button" class="btn small" aria-pressed="${!f.withDemo && f.stage === s}" data-ag-set="${set({ etapa: cfg.stageParam[s] })}">${esc(cfg.stageTab[s])} (${int(v.totals.byStage[s])})</button>`),
    ].join('');
    const opt = (val, label, cur) => `<option value="${val}" ${String(cur ?? '') === String(val) ? 'selected' : ''}>${label}</option>`;
    const toolbar = `<section class="card glass ag-toolbar"><div class="chips ag-tabs" role="group" aria-label="Etapa comercial">${tabs}</div>
      <div class="toolbar"><input class="input search" type="search" placeholder="Buscar por nombre o teléfono…" aria-label="Buscar ${esc(cfg.one)} por nombre o teléfono" value="${esc(f.q)}" data-ag-search>
        <details class="ag-filter" ${filtering ? 'open' : ''}><summary class="btn small">Filtrar${filtering ? ' ·' : ''}</summary>
          <form class="ag-filter-form" data-ag-filters>
            <label class="field">${esc(cfg.accountTitle)}<select class="input" name="cuenta">${opt('', 'Todas', f.account && AG.ACCOUNT_PARAM[f.account])}${opt('sin-cuenta', cfg.accountLabel.none, f.account && AG.ACCOUNT_PARAM[f.account])}${opt('registrada', cfg.accountLabel.registered, f.account && AG.ACCOUNT_PARAM[f.account])}${opt('activa', cfg.accountActive, f.account && AG.ACCOUNT_PARAM[f.account])}</select></label>
            ${api_ ? '' : '<!--'}<label class="field">Lead score<select class="input" name="score">${opt('', 'Cualquiera', f.minScore)}${opt(20, '20 o más', f.minScore)}${opt(40, '40 o más', f.minScore)}${opt(60, '60 o más (calientes)', f.minScore)}${opt(80, '80 o más', f.minScore)}</select></label>${api_ ? '' : '-->'}
            <label class="field">Última actividad<select class="input" name="actividad">${opt('', 'Cualquier fecha', f.days)}${opt(7, 'Últimos 7 días', f.days)}${opt(30, 'Últimos 30 días', f.days)}${opt(90, 'Últimos 90 días', f.days)}</select></label>
            <div class="btns">${filtering ? `<button class="btn small ghost" type="button" data-ag-set="${set({ cuenta: '', score: '', actividad: '' })}">Quitar filtros</button>` : ''}<button class="btn small primary" type="submit">Aplicar</button></div>
          </form></details></div></section>`;
    const tabAction = f.step === null ? voiceAction : '';
    const scope = v.periodOn || f.step !== null ? `<p class="ag-scope">${int(v.shown.length)} ${v.shown.length === 1 ? esc(cfg.one) : esc(cfg.many)}${f.step !== null ? (f.stayed ? ` en «${esc(cfg.steps[f.step])}» sin pasar a «${esc(cfg.steps[f.step + 1])}» (${esc(lc(cfg.stayed[f.step]))})` : ` en «${esc(cfg.steps[f.step])}»`) : ' con demos en el período'}${v.periodOn ? ` · ${esc(AG.periodLabel(f.period))} (${int(v.periodDemos)} ${v.periodDemos === 1 ? 'demo' : 'demos'})` : ''} · <button type="button" class="link" data-ag-set="${set({ periodo: '', desde: '', hasta: '', paso: '', quedo: '' })}">Ver ${esc(cfg.all.toLowerCase())}</button></p>` : '';
    const sortHead = (by, label, title) => {
      const on = f.sort.by === by;
      const next = { by, dir: on && f.sort.dir === 'desc' ? 'asc' : 'desc' };
      return `<button type="button" class="ag-sort${on ? ' is-on' : ''}" data-ag-set="${set({ orden: AG.sortParam(next) })}" ${title ? `title="${esc(title)}"` : ''}>${label}<span aria-hidden="true">${on ? (f.sort.dir === 'desc' ? ' ↓' : ' ↑') : ' ↕'}</span></button>`;
    };
    const rowsHtml = v.items.map((r) => {
      const base = api_ ? `${app}/admin/inmobiliarias/${r.id}` : '';
      const pv = v.per.get(r.id);
      let demo = '—';
      if ((pv.latest || !api_) && pv.step !== null && pv.count) {
        const editable = api_ ? pv.step <= 1 && r.demos.every((x) => x.step <= 1 && x.id) : pv.step === 0;
        const label = cfg.stepLabel[pv.step];
        const stepEl = editable
          ? `<button type="button" class="ag-step is-step-${pv.step} is-button" data-ag-menu="${esc(r.id)}" aria-expanded="${state.agMenu === r.id}" title="Cambiar el estado de la demo">${esc(label)} ▾</button>`
          : `<span class="ag-step is-step-${pv.step}">${esc(label)}</span>`;
        demo = `<span class="ag-demo">${stepEl}<small>${pv.latest ? esc(AG.shortDay(pv.latest)) : 'sin enviar'}${pv.count > 1 ? ` · ${int(pv.count)} demos` : ''}${r.test ? ' · prueba' : ''}</small></span>`;
      }
      const wa = !api_ ? (u.canMessage(r) ? `<button type="button" class="ag-wa" data-ag-wa-account="${esc(r.id)}" aria-label="Escribir a ${esc(r.name)} por WhatsApp" title="Escribir por WhatsApp: abre el mensaje que le toca y después pregunta si salió">${WA_LOGO}</button>` : `<span class="ag-wa is-off" role="img" aria-label="Sin WhatsApp" title="Sin WhatsApp (fijo o por revisar)">${WA_LOGO}</span>`) : r.wa ? `<button type="button" class="ag-wa" data-ag-wa="${esc(r.wa)}" aria-label="Escribir a ${esc(r.name)} por WhatsApp" title="Escribir por WhatsApp («¡Buenas!»)">${WA_LOGO}</button>` : `<span class="ag-wa is-off" role="img" aria-label="Falta su WhatsApp" title="Falta su WhatsApp: cargalo en «Editar inmobiliaria»">${WA_LOGO}</span>`;
      return `<tr>
        <td class="is-name">${api_ ? `<a class="ag-name" href="${esc(base)}" target="_blank" rel="noopener">` : `<a class="ag-name" href="#" data-open-account="${esc(r.id)}">`}${agThumb(id, r.coverPhotoId, r.name)}<span><strong>${esc(r.name)}</strong>${adBadges(r, ' ')}${!api_ && r.org && r.org !== r.name ? `<small class="sub" style="display:block">${esc(r.org)}</small>` : ''}</span></a></td>
        <td class="is-stage" data-label="Estado">${agStagePill(r.stage, cfg)}</td>
        <td class="is-demo" data-label="Demo">${demo}</td>
        ${api_ ? `<td class="is-account" data-label="Cuenta">${accountPill(AG.accountState(r), cfg)}</td>` : ''}
        ${api_ ? `<td class="n is-props" data-label="Propiedades">${int(r.properties)}</td>` : `<td class="is-phone" data-label="Teléfono">${r.phone ? `<span class="ag-phone" title="${esc(r.zone || '')}">${esc(r.phone)}</span>` : '—'}</td>`}
        <td class="is-score" data-label="${api_ ? 'Lead score' : 'Mensajes'}">${api_ ? scorePill(r.score) : `<span class="ag-msgs"><span class="ag-pill">${int(r.touches)} / ${int(u.maxTouches || 3)}</span>${audioCheck(r, u)}</span>`}</td>
        <td class="is-when" data-label="Actividad">${r.lastActivity ? `<span class="ag-when">${esc(AG.agoText(r.lastActivity.at))}<small>${esc(r.lastActivity.text)}</small></span>` : '—'}</td>
        <td class="is-actions">${wa}
          ${api_ ? `<button type="button" class="ag-chip" data-ag-link="demo" data-id="${esc(r.id)}" ${r.shareDemo ? '' : 'disabled title="Todavía no tiene una demo publicada"'}>🔗 <span>Demo</span></button>
          <button type="button" class="ag-chip" data-ag-link="panel" data-id="${esc(r.id)}">🔑 <span>Panel</span></button>
          <a class="btn small" href="${esc(base)}" target="_blank" rel="noopener">Ver →</a>` : `<button type="button" class="ag-chip" data-ag-copy="${esc(r.demoUrl)}" ${r.demoUrl ? '' : 'disabled title="No tiene demo"'}>🔗 <span>Demo</span></button>
          <button type="button" class="btn small" data-open-account="${esc(r.id)}">Ficha →</button>`}
          <button type="button" class="btn small icon ghost" data-ag-more="${esc(r.id)}" aria-expanded="${state.agMore === r.id}" aria-label="Más acciones de ${esc(r.name)}">⋯</button>
        </td></tr>`;
    }).join('');
    const table = !v.items.length
      ? (d.rows.length ? `<p class="empty">No hay ${esc(cfg.many)} con estos filtros.</p>` : `<section class="card glass"><h2>Todavía no hay inmobiliarias</h2><p class="sub">Creá la primera: alcanza con su nombre comercial.</p><a class="btn primary" href="${esc(app)}/admin/inmobiliarias/nueva" target="_blank" rel="noopener">+ Nueva inmobiliaria</a></section>`)
      : `<section class="card glass ag-list"><div class="table-wrap"><table class="ag-table"><thead><tr>
          <th>${esc(cfg.one[0].toUpperCase() + cfg.one.slice(1))}</th><th><span title="${esc(cfg.stages.map((k) => cfg.stageStep[k]).join(' → '))}. Surge de los hechos registrados.">Estado comercial ⓘ</span></th>
          <th><span title="${api_ ? 'La última demo creada en el período y el paso más alto del funnel que alcanzaron sus demos.' : 'Hasta dónde llegó su demo (/p/…) y cuándo se la mandamos.'}">Demo ⓘ</span></th>${api_ ? `<th>${esc(cfg.accountTitle)}</th><th class="n">Propiedades</th>` : '<th>Teléfono</th>'}
          <th>${api_ ? sortHead('score', 'Lead score ⓘ', 'Engagement de visitantes externos con sus demos (0 a 100). No es probabilidad de compra. Tocá para ordenar.') : 'Mensajes'}</th><th>${sortHead('actividad', 'Última actividad')}</th><th>Acciones</th>
        </tr></thead><tbody>${rowsHtml}</tbody></table></div>
        ${v.pages > 1 ? `<nav class="ag-pages" aria-label="Páginas">${v.page > 1 ? `<button type="button" class="btn small" data-ag-set="${set({ pagina: String(v.page - 1) })}">Anterior</button>` : '<span></span>'}<span class="sub">Página ${int(v.page)} de ${int(v.pages)} · ${int(v.shown.length)} ${esc(cfg.many)}</span>${v.page < v.pages ? `<button type="button" class="btn small" data-ag-set="${set({ pagina: String(v.page + 1) })}">Siguiente</button>` : '<span></span>'}</nav>` : ''}</section>`;
    const recalc = !api_ ? '' : `<p class="ag-recalc"><button type="button" class="link" data-action="ag-recalc">${state.agRecalc === 'busy' ? 'Recalculando…' : 'Recalcular lead scores'}</button>${state.agRecalc && state.agRecalc !== 'busy' ? ` · <span role="status">${esc(state.agRecalc)}</span>` : ''}</p>`;
    state.agRows = new Map(v.items.map((r) => [r.id, { r, step: v.per.get(r.id).step, app }]));
    queueMicrotask(agPop);
    return head + funnel + review + toolbar + tabAction + scope + table + recalc;
  }
  // Turnia: tilde rápido de «le mandé un audio» desde el celular. Cuenta como mensaje (salvo que ese día ya
  // haya salido uno) y queda en «Audio enviado». Con un toque alcanza.
  function audioCheck(r, u) {
    // Ya marcado: tocarlo lo desmarca (si fue por error). Si ese audio había sumado un mensaje, se descuenta.
    if (r.audioAt) return `<button type="button" class="ag-chip is-done ag-audio" data-ag-unaudio="${esc(r.id)}" title="Audio enviado ${esc(AG.agoText(r.audioAt))}. Tocá para desmarcarlo" aria-label="Desmarcar el audio enviado a ${esc(r.name)}">🎤 ✓</button>`;
    // Sin WhatsApp no corresponde. Con los tres mensajes usados, solo si el último salió hoy: el audio va con
    // ese mensaje (no suma otro), como cuando mandás el texto con el botón y después el audio desde el celular.
    if (!u.canMessage(r)) return '';
    if (r.touches >= (u.maxTouches || 3) && r.lastContactDay !== C.today()) return '';
    return `<button type="button" class="ag-chip ag-audio" data-ag-audio="${esc(r.id)}" title="Registrar que le mandaste un audio por WhatsApp (un toque)">🎤 Audio</button>`;
  }
  // Los menús (estado de la demo y «⋯») van en una capa propia: dentro del vidrio de una tarjeta,
  // un elemento fijo queda encerrado en ella.
  function agPop() {
    let el = document.getElementById('agpop');
    if (!el) { el = document.createElement('div'); el.id = 'agpop'; document.body.appendChild(el); }
    const menuRow = state.view === 'inmobiliarias' && state.agMenu && state.agRows && state.agRows.get(state.agMenu);
    const moreRow = state.view === 'inmobiliarias' && state.agMore && state.agRows && state.agRows.get(state.agMore);
    el.innerHTML = menuRow ? stepMenu(menuRow.r, menuRow.step) : moreRow ? moreMenu(moreRow.r, moreRow.app) : '';
  }
  function moreMenu(r, app) {
    if (!fromApi(state.unit)) {
      const u = unitOf(state.unit);
      const at = state.agMenuAt || { top: 120, left: 20 };
      return `<div class="ag-more-list glass strong" style="--at-top:${at.top}px;--at-left:${Math.max(8, at.left - 200)}px" role="menu" aria-label="Más acciones de ${esc(r.name)}">
        <a role="menuitem" href="#" data-open-account="${esc(r.id)}">Abrir su ficha</a>
        ${r.demoUrl ? `<a role="menuitem" href="${esc(r.demoUrl)}" target="_blank" rel="noopener">Ver su demo</a>` : ''}
        ${u.appUrl ? `<a role="menuitem" href="${esc(u.appUrl)}" target="_blank" rel="noopener">Abrir ${esc(u.appName)}</a>` : ''}
      </div>`;
    }
    const base = `${app}/admin/inmobiliarias/${r.id}`;
    const at = state.agMenuAt || { top: 120, left: 20 };
    return `<div class="ag-more-list glass strong" style="--at-top:${at.top}px;--at-left:${Math.max(8, at.left - 200)}px" role="menu" aria-label="Más acciones de ${esc(r.name)}">
      <a role="menuitem" href="${esc(`${base}/propiedades/nueva?${new URLSearchParams({ volver: `/admin/inmobiliarias/${r.id}?pestana=propiedades` })}`)}" target="_blank" rel="noopener">Nueva propiedad</a>
      <a role="menuitem" href="${esc(`${base}/editar?${new URLSearchParams({ volver: `/admin/inmobiliarias/${r.id}` })}`)}" target="_blank" rel="noopener">Editar inmobiliaria</a>
      <a role="menuitem" href="${esc(base)}?pestana=enlaces" target="_blank" rel="noopener">Ver enlaces</a>
      <a role="menuitem" href="${esc(base)}?pestana=cuenta" target="_blank" rel="noopener">Cuenta y créditos</a>
      <a role="menuitem" href="${esc(base)}" target="_blank" rel="noopener">Ver o entrar como cliente (en su ficha)</a>
    </div>`;
  }
  function stepMenu(r, step) {
    if (!fromApi(state.unit)) {
      const at = state.agMenuAt || { top: 120, left: 20 };
      const o = (val, title, help) => `<button type="button" role="radio" aria-checked="${step === val}" class="ag-step-opt${step === val ? ' is-on' : ''}" data-ag-sent="${val}" data-id="${esc(r.id)}"><span class="dot-opt" aria-hidden="true"></span><span><strong>${title}</strong><small>${help}</small></span></button>`;
      return `<div class="ag-step-pop glass strong" style="--at-top:${at.top}px;--at-left:${at.left}px" role="dialog" aria-label="Estado de la demo de ${esc(r.name)}"><p><strong>Demo de ${esc(r.name)}</strong><span class="sub">¿Ya se la mandaste?</span></p>
        ${o(0, 'Saludado', 'Todavía no le mandamos la demo')}${o(1, 'Enviada', 'Ya se la mandamos (registra la demo)')}
        <p class="sub" style="margin:6px 0 0">Abrió, habló con Sofi, llamada y cliente se marcan solos. Para deshacer un envío, usá la ficha.</p><button type="button" class="btn small ghost" data-ag-menu="">Cancelar</button></div>`;
    }
    const o = (val, title, help) => `<button type="button" role="radio" aria-checked="${step === val}" class="ag-step-opt${step === val ? ' is-on' : ''}" data-ag-sent="${val}" data-id="${esc(r.id)}"><span class="dot-opt" aria-hidden="true"></span><span><strong>${title}</strong><small>${help}</small></span></button>`;
    const at = state.agMenuAt || { top: 120, left: 20 };
    return `<div class="ag-step-pop glass strong" style="--at-top:${at.top}px;--at-left:${at.left}px" role="dialog" aria-label="Estado de la demo de ${esc(r.name)}"><p><strong>Demo de ${esc(r.name)}</strong><span class="sub">¿En qué estado está?</span></p>
      ${o(0, 'Creada', 'Todavía no se la mandamos')}${o(1, 'Enviada', 'Ya se la mandamos (por WhatsApp u otro medio)')}
      <p class="sub" style="margin:6px 0 0">Con visita, interacción, cuenta y suscripción se marcan solos.</p><button type="button" class="btn small ghost" data-ag-menu="">Cancelar</button></div>`;
  }
  // El menú fijo se cierra si la página se mueve de verdad (no por el reacomodo al abrirlo).
  window.addEventListener('scroll', () => { if ((state.agMenu || state.agMore) && Math.abs(scrollY - (state.agMenuAt ? state.agMenuAt.y : scrollY)) > 40) { state.agMenu = null; state.agMore = null; agPop(); } }, { passive: true });
  // Un clic afuera o Escape cierran los menús.
  document.addEventListener('mousedown', (e) => { if ((state.agMenu || state.agMore) && !e.target.closest('#agpop, [data-ag-menu], [data-ag-more]')) { state.agMenu = null; state.agMore = null; agPop(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (state.agMenu || state.agMore)) { state.agMenu = null; state.agMore = null; agPop(); } });
  // Resultados: las filas de acciones se abren también con Enter o espacio.
  document.addEventListener('keydown', (e) => { const t = e.target.closest && e.target.closest('[data-fu="results-action"]'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); t.click(); } });
  async function agencyAction(body) {
    if (state.demo) { toast('En el ejemplo no se cambia nada.', true); return null; }
    return api('agency', { method: 'POST', body: { unit: state.unit, ...body } });
  }

  // ─── Mensajes ───────────────────────────────────────────────
  function templatesOf(id) {
    const u = unitOf(id);
    const custom = (state.data[id] && state.data[id].templates) || {};
    const out = {};
    for (const [k, t] of Object.entries(u.templates)) out[k] = { ...t, ...(custom[k] ? { text: custom[k].text, title: custom[k].title || t.title, subject: custom[k].subject || t.subject } : {}), custom: Boolean(custom[k] && custom[k].text.trim() !== t.text.trim()), factory: t.text, factorySubject: t.subject || '' };
    for (const [k, t] of Object.entries(custom)) if (!out[k]) out[k] = { ...t, hint: 'Agregada en la planilla', custom: true };
    out.libre = { title: 'Mensaje libre', channel: 'whatsapp', text: '', hint: 'Para una conversación en curso: escribí lo que corresponda.', builtin: true };
    return out;
  }
  function renderMessages(id) {
    const u = unitOf(id);
    const d = state.data[id];
    const sample = d.accounts.find((a) => a.stage === 'por_contactar' && a.name) || d.accounts[0] || { name: 'Ana Ejemplo', greeting: 'Ana' };
    const stats = C.templateStats(d.events, u);
    const tpls = templatesOf(id);
    return `
      <section class="hero"><div><span class="eyebrow" style="color:${color(u)}">● ${esc(u.name)} · Mensajes</span><h1>Qué decimos y qué responde</h1><p>${u.api && u.api.templates !== false ? `Son los mismos mensajes de ${esc(u.appName)}: lo que edites acá cambia allá también.` : 'Se guardan en la pestaña «Mensajes» de la planilla: el cambio llega a todo el equipo.'} Tocá «Editar» en cualquiera.</p></div></section>
      <section class="card glass"><div class="card-head"><div><h2>Respuesta por plantilla</h2><p class="sub">Cada respuesta va al último mensaje enviado antes, dentro de ${u.window} días. Un envío cuenta en la tasa cuando pasó esa ventana o ya respondió. Sin ganadora automática: con menos de 30, es muestra chica.</p></div></div>
        <div class="table-wrap"><table><thead><tr><th>Plantilla</th><th class="n">Enviados</th><th class="n">Maduros</th><th class="n">Respuestas</th><th>Tasa</th></tr></thead><tbody>
        ${stats.map((s) => `<tr><td><strong>${esc((tpls[s.template] && tpls[s.template].title) || s.template)}</strong></td><td class="n">${int(s.enviados)}</td><td class="n">${int(s.maduros)}</td><td class="n">${int(s.respuestas)}</td><td class="num"><span class="minibar" style="width:${Math.round((s.tasa || 0) * 120)}px;--accent:${color(u)}"></span> ${pct(s.tasa)} ${s.muestraChica ? '<span class="chip warn">Muestra chica</span>' : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Todavía no hay envíos registrados desde el panel.</td></tr>'}
        </tbody></table></div></section>
      <div class="grid cols-2">${Object.entries(tpls).filter(([, t]) => !t.builtin).map(([k, t]) => templateCard(id, k, t, sample)).join('')}</div>`;
  }

  const VARS = [['{saludo}', 'nombre de pila'], ['{nombre}', 'nombre completo'], ['{destinatario}', '«la Dra. Pérez»'], ['{organizacion}', 'consultorio o inmobiliaria'], ['{zona}', 'ciudad o zona'], ['{link}', 'su demo']];
  function templateCard(id, k, t, sample) {
    const u = unitOf(id);
    const editing = state.editing && state.editing.unit === id && state.editing.key === k;
    const locked = isReadOnly(id) || (u.api && u.api.templates !== false && state.data[id] && state.data[id].apiError);
    const head = `<div class="card-head" style="margin-bottom:8px"><div><h3>${esc(t.title)}</h3><p class="sub">${esc(t.hint || '')}</p></div>
      <div class="btns" style="align-items:center"><span class="badge plain">${esc(t.channel || '')}${t.custom ? ' · editado' : ''}</span>${editing || locked ? '' : `<button class="btn small" type="button" data-edit-tpl="${esc(k)}">Editar</button>`}</div></div>`;
    if (!editing) {
      return `<section class="card glass" data-tpl-card="${esc(k)}">${head}
        ${t.subject ? `<p class="sub"><strong>Asunto:</strong> ${esc(C.renderTemplate(t.subject, sample, u))}</p>` : ''}<pre class="tpl">${esc(C.renderTemplate(t.text, sample, u))}</pre></section>`;
    }
    const draft = state.editing.text;
    return `<section class="card glass strong" data-tpl-card="${esc(k)}">${head}
      <form class="grid" data-tpl-form="${esc(k)}" style="gap:10px">
        ${t.channel === 'email' ? `<label class="field">Asunto<input name="subject" value="${esc(state.editing.subject)}"></label>` : ''}
        <label class="field">Texto<textarea name="text" rows="7" data-tpl-text>${esc(draft)}</textarea></label>
        <p class="sub" style="margin:0">Variables: ${VARS.map(([v, l]) => `<button type="button" class="chip" data-insert-var="${esc(v)}" title="${esc(l)}">${esc(v)}</button>`).join(' ')}</p>
        <div><span class="eyebrow">Así lo recibe ${esc(sample.name || '')}</span><pre class="tpl" data-tpl-preview>${esc(C.renderTemplate(draft, sample, u))}</pre></div>
        <div class="btns">
          <button class="btn primary" type="submit">Guardar</button>
          <button class="btn ghost" type="button" data-action="cancel-tpl">Cancelar</button>
          ${t.factory ? '<button class="btn ghost" type="button" data-action="factory-tpl">Volver al de fábrica</button>' : ''}
        </div>
      </form></section>`;
  }

  // ─── Playbook ───────────────────────────────────────────────
  function renderPlaybook(id) {
    const u = unitOf(id);
    return `
      <section class="hero"><div><span class="eyebrow" style="color:${color(u)}">● ${esc(u.name)} · Playbook</span><h1>A quién, qué y cómo</h1><p>El foco propio de ${esc(u.name)} sobre el mismo panel.</p></div></section>
      <div class="grid cols-2 playbook">
        <section class="card glass"><span class="eyebrow">ICP</span><p class="quote" style="margin-top:6px">${esc(u.icp)}</p></section>
        <section class="card glass"><span class="eyebrow">Propuesta de valor</span><p class="quote" style="margin-top:6px">${esc(u.uvp)}</p><p style="margin-top:10px">${esc(u.proof)}</p></section>
        <section class="card glass"><h2>Reglas</h2><ul style="margin-top:10px">${u.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul></section>
        <section class="card glass"><h2>Ritmo</h2><ul style="margin-top:10px">
          <li>Meta: ${int(u.dailyGoal)} contactos nuevos por día.</li>
          <li>${esc(u.hours)}</li>
          <li>Hasta ${u.maxTouches} mensajes${u.greetingFirst ? ' (sin contar el saludo)' : ''}: el siguiente a los ${u.cadence.join(' y después a los ')} días hábiles.</li>
          <li>Ventana para medir respuesta: ${u.window} días.</li></ul></section>
      </div>
      <section class="card glass"><h2>Si te dice…</h2><div class="table-wrap" style="margin-top:8px"><table><thead><tr><th>Te dice</th><th>Respondé</th></tr></thead><tbody>${u.objections.map(([a, b]) => `<tr><td><strong>${esc(a)}</strong></td><td>${esc(b)}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="card glass"><h2>Cómo se mide (igual en todas las unidades)</h2><div class="table-wrap" style="margin-top:8px"><table><tbody>
        <tr><td><strong>Prospectados</strong></td><td>Toda la base filtrada${u.id === 'turnia' ? ' (sin los fijos que no respondieron: no tienen WhatsApp)' : ''}. No depende del período.</td></tr>
        <tr><td><strong>Contactados</strong></td><td>Cohorte: primer contacto confirmado dentro del período. Abrir el chat o el mail no cuenta: cuenta cuando confirmás que salió.</td></tr>
        <tr><td><strong>Respondieron</strong></td><td>Respuesta de una persona registrada. Una respuesta negativa cuenta; una baja sin respuesta, no.</td></tr>
        <tr><td><strong>Interesados</strong></td><td>Interés explícito registrado. Abrir o probar la demo es una señal aparte, no interés.</td></tr>
        <tr><td><strong>Reunión o demo · Clientes</strong></td><td>Cada etapa incluye a las siguientes: un cliente también cuenta como interesado y como respondió.</td></tr>
        <tr><td><strong>En observación</strong></td><td>Contactados hace menos de ${u.window} días que todavía pueden responder.</td></tr>
      </tbody></table></div></section>`;
  }

  // ─── Ficha ──────────────────────────────────────────────────
  function findAccount(id, unitId = state.unit) {
    const d = state.data[unitId];
    return d && d.accounts ? d.accounts.find((a) => a.id === id) : null;
  }

  function openDrawer(id) {
    state.drawer = id;
    const dr = $('#drawer');
    const scrim = $('#scrim');
    dr.hidden = false;
    scrim.hidden = false;
    renderDrawer();
    requestAnimationFrame(() => { dr.classList.add('on'); scrim.classList.add('on'); });
    setTimeout(() => { const f = dr.querySelector('[data-autofocus]') || dr.querySelector('button'); if (f) f.focus(); }, 60);
  }
  function closeDrawer() {
    const dr = $('#drawer');
    const scrim = $('#scrim');
    const back = state.drawer && main.querySelector(`[data-open-account="${CSS.escape(state.drawer)}"]`);
    state.drawer = null;
    dr.classList.remove('on');
    scrim.classList.remove('on');
    setTimeout(() => { if (!state.drawer) { dr.hidden = true; scrim.hidden = true; } }, 420);
    if (back) back.focus();
  }

  function renderDrawer() {
    const a = findAccount(state.drawer);
    const dr = $('#drawer');
    if (!a) { dr.innerHTML = ''; return; }
    const u = unitOf(state.unit);
    const tpls = templatesOf(state.unit);
    const next = C.nextTemplate(a, u);
    const key = (dr.dataset.key && tpls[dr.dataset.key] && dr.dataset.for === a.id) ? dr.dataset.key : next ? next.key : 'libre';
    dr.dataset.key = key;
    dr.dataset.for = a.id;
    const t = tpls[key] || { text: '' };
    const text = C.renderTemplate(t.text, a, u);
    const events = (state.data[state.unit].events || []).filter((e) => e.id === a.id).slice(-40).reverse();
    const undo = state.undo[a.id];
    const link = u.demoLink(a);
    const phoneKinds = { celular: 'celular de la persona', compartido: 'del consultorio u oficina', fijo: 'fijo', revisar: 'por revisar' };
    dr.innerHTML = `
      <div class="drawer-head"><div style="flex:1;min-width:0"><span class="eyebrow" style="color:${color(u)}">● ${esc(u.name)}</span><h2 id="drawer-title">${esc(a.name)}</h2>
        <div class="meta" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${stagePill(a, u)}${signals(a)}${a.touches ? `<span class="badge plain">${int(a.touches)} de ${u.maxTouches} mensajes</span>` : ''}${a.priority ? `<span class="badge plain">P${a.priority}</span>` : ''}</div></div>
        <button class="btn icon ghost" type="button" data-action="close" aria-label="Cerrar la ficha">${icon.close}</button></div>
      <div class="drawer-body">
        ${a.optOut || a.stage === 'baja' ? `<div class="notice glass"><strong>Pidió no recibir más.</strong> No se le escribe por ningún canal.</div>` : ''}
        ${a.nextStep || a.nextAt ? `<div class="section"><h3>Próximo paso</h3><div><strong>${esc(a.nextStep || 'Seguimiento')}</strong>${a.nextAt ? ` · ${esc(when(a.nextAt))}` : ''}</div></div>` : ''}
        ${isReadOnly(state.unit) ? `<div class="section"><h3>Contactar</h3><p class="sub" style="margin:0">${esc(u.name)} se opera en ${esc(u.appName)}: ahí está su WhatsApp, su demo y el seguimiento. Lo que hagas allá aparece acá solo.</p><div class="btns"><a class="btn primary" href="${esc(u.appUrl)}" target="_blank" rel="noopener" data-autofocus>${icon.ext} Abrir ${esc(u.appName)}</a></div></div>` : ''}
        ${!isReadOnly(state.unit) && (C.canMessage(a, u) || a.instagram) ? `<div class="section"><h3>Mensaje</h3>
          <label class="field">Plantilla<select data-tpl>${Object.entries(tpls).map(([k, x]) => `<option value="${esc(k)}" ${k === key ? 'selected' : ''}>${esc(x.title)}${next && next.key === k ? ' · sugerida' : ''}</option>`).join('')}</select></label>
          ${t.hint ? `<p class="sub" style="margin:0">${esc(t.hint)}</p>` : ''}
          <label class="field"><span class="sr">Texto</span><textarea data-text rows="6">${esc(text)}</textarea></label>
          ${!link && /\{link\}/.test(t.text) ? `<p class="sub" style="margin:0;color:var(--bad-text)">Esta cuenta no tiene link de demo: cargalo en la columna «Demo» antes de mandar.</p>` : ''}
          <div class="btns">
            ${a.phone && t.channel !== 'email' && t.channel !== 'llamada' ? `<button class="btn primary" type="button" data-send-drawer="whatsapp" data-testid="open-whatsapp" data-autofocus>${icon.wa} Abrir WhatsApp</button>` : ''}
            ${a.email && (t.channel === 'email' || !a.phone) ? `<button class="btn primary" type="button" data-send-drawer="email">${icon.mail} Abrir mail</button>` : ''}
            ${a.instagram ? `<button class="btn" type="button" data-send-drawer="instagram">${icon.ig} Copiar y abrir Instagram</button>` : ''}
            <button class="btn" type="button" data-action="copy">${icon.copy} Copiar</button>
            ${a.phone && t.channel === 'whatsapp' ? `<button class="btn ghost" type="button" data-action="manual-drawer" data-arm="Confirmar: ya lo mandé" data-testid="drawer-manual-sent" title="Lo mandaste directo desde WhatsApp">✓ Ya lo mandé a mano</button>` : ''}
          </div>
          <p class="sub" style="margin:0">Abrir el chat no cuenta como contacto: después te preguntamos si salió. Si ya lo mandaste desde WhatsApp, «Ya lo mandé a mano» lo registra sin abrir nada.</p></div>` : ''}
        ${isReadOnly(state.unit) ? '' : `<div class="section"><h3>Qué pasó</h3>
          <div class="btns">
            ${a.phone ? `<button class="btn small" type="button" data-log="call">${icon.phone} Llamé</button>` : ''}
            <button class="btn small" type="button" data-log="visit">Lo visité</button>
            <button class="btn small" type="button" data-outcome="respondio" data-testid="outcome-respondio">Respondió</button>
            <button class="btn small" type="button" data-outcome="interesado" data-testid="outcome-interesado">Interesado</button>
            <button class="btn small" type="button" data-outcome="reunion" data-testid="outcome-reunion">Reunión</button>
            <button class="btn small" type="button" data-outcome="cliente" data-testid="outcome-cliente">Cliente</button>
            ${link && !(state.data[state.unit] || {}).viaApi ? `<button class="btn small" type="button" data-demo="opened">Abrió la demo</button><button class="btn small" type="button" data-demo="tried">Probó la demo</button>` : ''}
          </div>
          <div class="btns">
            <button class="btn small ghost" type="button" data-outcome="perdido">${esc(u.stageLabel('perdido'))}</button>
            <button class="btn small ghost" type="button" data-outcome="invalido">${esc(u.stageLabel('invalido'))}</button>
            <button class="btn small ghost danger" type="button" data-outcome="baja" data-testid="outcome-baja" data-arm="Confirmar: no escribirle nunca más">Pidió no recibir más</button>
            ${C.closed(a) ? '<button class="btn small ghost" type="button" data-action="reopen">Reabrir</button>' : ''}
          </div>
          <label class="field">Detalle o evidencia (qué dijo, por qué)<input data-detail placeholder="Opcional, pero ayuda a medir bien"></label>
          ${u.inbox !== 'bandeja' && a.phone ? `<details data-testid="drawer-refer"><summary class="sub" style="cursor:pointer">Derivó a otro número (pasaron el contacto del doctor)</summary>
            <form class="btns" data-refer-drawer style="align-items:flex-end;margin-top:8px"><label class="field" style="flex:1 1 140px">Número nuevo<input name="phone" required inputmode="tel" placeholder="223 555-1234"></label><label class="field" style="flex:1 1 140px">De quién<input name="name" placeholder="Dra. Pérez (opcional)"></label><button class="btn small" type="submit">Guardar en esta cuenta</button></form>
            <p class="sub" style="margin:4px 0 0">Reemplaza el número de esta cuenta${u.demoIsCode ? ' (misma demo)' : ''} y deja el anterior en las notas.</p></details>` : ''}
          ${undo ? `<button class="btn small ghost" type="button" data-action="undo">↶ Deshacer: ${esc(undo.label)}</button>` : ''}
        </div>
        <div class="section"><h3>Agendar</h3>
          <div class="btns" style="align-items:flex-end"><label class="field" style="flex:1 1 140px">Fecha<input type="date" data-next-at value="${esc(C.dayOf(a.nextAt))}"></label><label class="field" style="flex:2 1 180px">Qué hacer<input data-next-step value="${esc(a.nextStep)}"></label><button class="btn small" type="button" data-action="schedule">Guardar</button></div>
        </div>`}
        ${u.api && !u.api.rows && !isReadOnly(state.unit) ? accountSection(a, u) : ''}
        ${productActivity(a, u)}
        ${linksSection(a, u, link)}
        <div class="section"><h3>Datos</h3>
          <dl class="facts">
            ${a.org && a.org !== a.name ? `<dt>${esc(u.entity.org)}</dt><dd>${esc(a.org)}</dd>` : ''}
            ${a.phone ? `<dt>Teléfono</dt><dd><a href="tel:${esc(a.phone.replace(/[^\d+]/g, ''))}">${esc(a.phone)}</a>${a.phoneKind ? ` <span class="sub">(${esc(phoneKinds[a.phoneKind] || a.phoneKind)})</span>` : ''}</dd>` : ''}
            ${a.email ? `<dt>Email</dt><dd>${esc(a.email)}</dd>` : ''}
            ${a.instagram ? `<dt>Instagram</dt><dd>${esc(a.instagram)}</dd>` : ''}
            ${a.web ? `<dt>Web</dt><dd><a href="${esc(/^https?:/.test(a.web) ? a.web : `https://${a.web}`)}" target="_blank" rel="noopener">${esc(a.web)}</a></dd>` : ''}
            ${a.zone ? `<dt>Zona</dt><dd>${esc(a.zone)}</dd>` : ''}
            ${a.sdr ? `<dt>SDR</dt><dd>${esc(a.sdr)}</dd>` : ''}
            ${a.campaign ? `<dt>Campaña</dt><dd>${esc(a.campaign)}</dd>` : ''}
            ${link ? `<dt>Su demo</dt><dd><a href="${esc(link)}" target="_blank" rel="noopener">${esc(link.replace(/^https?:\/\//, ''))}</a></dd>` : ''}
            ${a.firstContact ? `<dt>Primer contacto</dt><dd>${esc(when(a.firstContact))}</dd>` : ''}
            ${a.signals ? `<dt>Señales</dt><dd>${esc(a.signals)}</dd>` : ''}
            ${a.lostReason ? `<dt>Motivo</dt><dd>${esc(a.lostReason)}</dd>` : ''}
            ${Object.entries(a.extra || {}).slice(0, 8).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}
          </dl>
          <div class="btns">
            <a class="btn small" target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent(`${a.org || a.name} ${a.zone || ''}`)}">Buscar en Google</a>
            ${!a.instagram ? `<a class="btn small" target="_blank" rel="noopener" href="https://www.google.com/search?q=${encodeURIComponent(`site:instagram.com ${a.org || a.name} ${a.zone || ''}`)}">Buscar su Instagram</a>` : ''}
          </div>
          ${isReadOnly(state.unit) ? '' : `<details><summary class="sub" style="cursor:pointer">Editar datos</summary>
            <form class="grid" data-edit style="margin-top:10px;gap:8px">
              ${[['name', 'Nombre'], ['org', u.entity.org], ['greeting', 'Saludo (nombre de pila)'], ['phone', 'Teléfono'], ['email', 'Email'], ['instagram', 'Instagram'], ['web', 'Web'], ['zone', 'Zona'], ['sdr', 'SDR'], ['demoUrl', 'Link de su demo']].map(([k, l]) => `<label class="field">${esc(l)}<input name="${k}" value="${esc(a[k] || '')}"></label>`).join('')}
              <label class="field">De quién es el teléfono<select name="phoneKind">${[['', 'Sin dato'], ['celular', 'Celular de la persona (verificado)'], ['compartido', 'Del consultorio u oficina'], ['fijo', 'Fijo'], ['revisar', 'Por revisar']].map(([v, l]) => `<option value="${v}" ${a.phoneKind === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
              <button class="btn small" type="submit">Guardar datos</button>
            </form></details>`}
        </div>
        <div class="section"><h3>Notas</h3>
          ${a.notes ? `<p style="margin:0;white-space:pre-wrap;font-size:14px">${esc(a.notes)}</p>` : ''}
          ${isReadOnly(state.unit) ? (a.notes ? '' : '<p class="sub" style="margin:0">Sin notas.</p>') : '<form class="btns" data-note><input class="input" name="note" placeholder="Agregar una nota" style="flex:1 1 200px" aria-label="Nueva nota"><button class="btn small" type="submit">Agregar</button></form>'}
        </div>
        <div class="section"><h3>Historia</h3>
          ${events.length ? `<ul class="history">${events.map((e) => `<li><time>${esc(when(e.at))}</time><span><strong>${esc(eventLabel(e, u))}</strong>${e.detail ? ` · ${esc(e.detail)}` : ''}${e.by ? ` <span class="sub">· ${esc(e.by)}</span>` : ''}</span></li>`).join('')}</ul>` : `<p class="sub" style="margin:0">${isReadOnly(state.unit) ? `El historial completo está en ${esc(u.appName)}.` : 'Sin actividad registrada desde el panel.'}</p>`}
        </div>
      </div>`;
    window.LiquidGlass && window.LiquidGlass.scan();
  }

  // La cuenta real que se le dio (Turnia): mide «cuentas creadas» y «activas» de la prospección.
  // Enlaces de la ficha: lo que se comparte o se abre con esta cuenta (su demo, su panel, precios, su ficha en la app).
  // «Copiar» de la demo y del panel pide el link a habita. (el mismo de «Demo» y «Panel» en la lista de inmobiliarias).
  function linksSection(a, u, link) {
    const ext = (href, label) => `<a class="btn small" href="${esc(href)}" target="_blank" rel="noopener">${icon.ext} ${esc(label)}</a>`;
    const items = [];
    if (u.id === 'habita') {
      const site = 'https://www.habitaia.app';
      if (link) items.push(ext(link, 'Abrir su demo'));
      if (a.agencyId) {
        items.push(`<button type="button" class="btn small" data-ag-link="demo" data-id="${esc(a.agencyId)}" ${link ? '' : 'disabled title="Todavía no tiene una demo publicada"'}>🔗 <span>Copiar link de la demo</span></button>`);
        items.push(`<button type="button" class="btn small" data-ag-link="panel" data-id="${esc(a.agencyId)}">🔑 <span>Copiar link de su panel</span></button>`);
        items.push(ext(`${site}/admin/inmobiliarias/${encodeURIComponent(a.agencyId)}`, 'Su ficha en habita.'));
      } else if (link) items.push(`<button type="button" class="btn small" data-copy-text="${esc(link)}">🔗 Copiar link de la demo</button>`);
      items.push(ext(`${site}/precios`, 'Precios'), ext(`${site}/galeria`, 'Galería'));
    } else {
      if (link) items.push(ext(link, 'Abrir su demo'), `<button type="button" class="btn small" data-copy-text="${esc(link)}">🔗 Copiar link de la demo</button>`);
      if (u.appUrl) items.push(ext(u.appUrl, `Abrir ${u.appName}`));
    }
    return `<div class="section" data-testid="drawer-links"><h3>Enlaces</h3><div class="btns">${items.join('')}</div></div>`;
  }

  function accountSection(a, u) {
    const clinics = (state.data[state.unit] && state.data[state.unit].clinics) || [];
    if (a.accountAt || a.accountClinic) {
      return `<div class="section"><h3>Cuenta</h3>
        <p style="margin:0"><strong>${esc(a.accountClinic || 'Cuenta creada')}</strong> · desde ${esc(when(a.accountAt))}
          ${a.accountActive ? '<span class="badge live" style="margin-left:6px">Activa</span>' : '<span class="badge off" style="margin-left:6px">Sin turnos en 30 días</span>'}</p>
        <div class="btns"><button class="btn small ghost" type="button" data-account="" data-arm="Confirmar: desvincular">Desvincular</button></div></div>`;
    }
    return `<div class="section"><h3>Cuenta</h3>
      <p class="sub" style="margin:0">Cuando le des acceso a una clínica real, vinculala acá: así cuenta en «cuentas creadas» y, si tiene turnos, en «activas».</p>
      ${clinics.length ? `<div class="btns" style="align-items:flex-end"><label class="field" style="flex:1 1 200px">Clínica<select data-account-select><option value="">Elegí la clínica</option>${clinics.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></label><button class="btn small" type="button" data-account-link>Vincular cuenta</button></div>` : `<p class="sub" style="margin:0">${state.demo ? 'En el ejemplo no hay clínicas.' : 'No hay clínicas reales para elegir.'}</p>`}
    </div>`;
  }

  function eventLabel(e, u) {
    const tpls = templatesOf(u.id);
    const labels = { cuenta: 'Cuenta', saludo: 'Saludo enviado', mensaje: 'Mensaje enviado', llamada: 'Llamada', visita: 'Visita', respondio: 'Respondió', interesado: 'Interesado', reunion: 'Reunión', cliente: 'Cliente', perdido: u.stageLabel('perdido'), invalido: u.stageLabel('invalido'), baja: 'Pidió no recibir más', abrio_demo: 'Abrió la demo', probo_demo: 'Probó la demo', proximo: 'Agendado', nota: 'Nota', edicion: 'Datos editados', deshacer: 'Deshecho', audio_desmarcado: 'Audio desmarcado', reabrir: 'Reabierta' };
    const base = labels[e.type] || e.type;
    return e.template && tpls[e.template] ? `${base} (${tpls[e.template].title})` : base;
  }

  // ─── Acciones ───────────────────────────────────────────────
  async function act(id, action, { label, undoable } = {}) {
    const unitId = state.unit;
    const u = unitOf(unitId);
    const d = state.data[unitId];
    const a = findAccount(id, unitId);
    if (!a || state.busy) return null;
    state.busy = true;
    let res;
    try {
      if (state.demo) {
        res = C.applyAction(a, action, { unit: u, by: 'Ejemplo' });
        res = { account: { ...a, ...res.patch }, events: res.events };
      } else {
        res = await api('action', { method: 'POST', body: { unit: unitId, id, version: a.updated, action } });
      }
    } catch (err) {
      if (err.status === 409 && err.body && err.body.account) replaceAccount(unitId, err.body.account);
      toast(err.message, true);
      render();
      if (state.drawer) renderDrawer();
      return null;
    } finally {
      state.busy = false;
    }
    const before = a;
    replaceAccount(unitId, res.account);
    d.events.push(...res.events);
    if (undoable) {
      const previous = {};
      for (const k of Object.keys(res.account)) if (C.WRITABLE.includes(k) && k !== 'updated' && before[k] !== res.account[k]) previous[k] = before[k] === undefined ? '' : before[k];
      if (previous.stage) previous.stage = u.stageLabel(previous.stage);
      state.undo[id] = { previous, label };
    } else if (action.type === 'undo') delete state.undo[id];
    render();
    if (state.drawer) renderDrawer();
    if (label) toast(label + (undoable ? ' · podés deshacerlo desde la ficha' : ''));
    return res;
  }
  function replaceAccount(unitId, acc) {
    const d = state.data[unitId];
    const i = d.accounts.findIndex((x) => x.id === acc.id);
    if (i >= 0) d.accounts[i] = { ...d.accounts[i], ...acc, stage: C.stageFromText(acc.stage) };
  }

  // Abrir el canal y preguntar si salió (abrir no es enviar).
  // WhatsApp siempre en la misma pestaña («chapa-whatsapp»): en la computadora, WhatsApp Web directo
  // (sin la página de wa.me); en el celular, wa.me abre la app. Como el panel original de Turnia.
  function openWhatsApp(phone, text) {
    const coarse = matchMedia('(pointer: coarse)').matches;
    const url = coarse ? C.waLink(phone, text) : C.waWebLink(phone, text);
    if (!url) return false;
    const w = window.open(url, 'chapa-whatsapp');
    if (w) { try { w.opener = null; } catch { /* otra pestaña */ } }
    return true;
  }

  // El envío abierto y sin confirmar sobrevive a una recarga: se vuelve a preguntar si salió.
  function savePending(p) { store('pending', p ? { ...p, unit: state.unit, at: Date.now() } : null); }
  function storedPending() {
    const p = store('pending');
    return p && p.unit === state.unit && Date.now() - p.at < 6 * 3600000 ? p : null;
  }
  function showConfirmBar(p, { again } = {}) {
    const c = $('#confirm');
    const mins = again ? Math.round((Date.now() - p.at) / 60000) : 0;
    c.innerHTML = `<p>${again ? `Abriste WhatsApp para <strong>${esc(p.name)}</strong>${mins ? ` hace ${mins} min` : ''}. ¿Salió el ${p.kind === 'saludo' ? 'saludo' : 'mensaje'}?` : `¿Salió el ${p.kind === 'saludo' ? 'saludo' : 'mensaje'} a <strong>${esc(p.name)}</strong>?`}</p><button class="btn primary" type="button" data-confirm="yes" data-testid="confirm-sent">Sí, se envió</button><button class="btn ghost" type="button" data-confirm="no" data-testid="confirm-not-sent">No salió</button>`;
    c.classList.add('on');
    window.LiquidGlass && window.LiquidGlass.refresh(c);
  }

  function startSend(id, channel, key, text, { inline } = {}) {
    const u = unitOf(state.unit);
    const a = findAccount(id);
    if (!a) return;
    const tpls = templatesOf(state.unit);
    const t = tpls[key] || {};
    const body = text != null ? text : C.renderTemplate(t.text, a, u);
    const next = C.nextTemplate(a, u);
    const kind = next && next.key === key ? next.kind : /saludo/.test(key) ? 'saludo' : 'mensaje';
    let url = '';
    if (channel === 'whatsapp') url = C.waWebLink(a.phone, body);
    else if (channel === 'email') url = `mailto:${encodeURIComponent(a.email)}?subject=${encodeURIComponent(C.renderTemplate(t.subject || '', a, u))}&body=${encodeURIComponent(body)}`;
    else if (channel === 'instagram') {
      copy(body);
      const handle = String(a.instagram || '').replace(/^@|https?:\/\/(www\.)?instagram\.com\//g, '').replace(/\/.*$/, '');
      url = `https://ig.me/m/${encodeURIComponent(handle)}`;
    }
    if (!url) { toast('Esta cuenta no tiene ese canal.', true); return; }
    if (channel === 'whatsapp') openWhatsApp(a.phone, body);
    else window.open(url, '_blank', 'noopener');
    state.pending = { id, channel, key, kind, name: a.name, text: body, subject: channel === 'email' ? C.renderTemplate(t.subject || '', a, u) : '', inline: Boolean(inline) };
    savePending(state.pending);
    if (inline) { render(); return; }
    showConfirmBar(state.pending);
    setTimeout(() => { const b = $('#confirm [data-confirm="yes"]'); if (b) b.focus(); }, 50);
  }
  async function confirmSend(yes) {
    const p = state.pending || storedPending();
    state.pending = null;
    $('#confirm').classList.remove('on');
    if (!p) return;
    if (!yes) {
      savePending(null);
      if (p.inline) { state.agent.fails++; skipAgent(p.id); render(); }
      return;
    }
    const ok = await act(p.id, { type: 'sent', channel: p.channel, template: p.key, kind: p.kind, ...(p.text ? { text: String(p.text).slice(0, 4000) } : {}), ...(p.subject ? { subject: p.subject } : {}) }, { label: `${p.kind === 'saludo' ? 'Saludo' : 'Mensaje'} a ${p.name} registrado`, undoable: true });
    // El mensaje ya salió: si no se pudo registrar, se reintenta sin volver a abrir WhatsApp.
    if (!ok) {
      state.pending = p;
      if (p.inline) { render(); return; }
      const c = $('#confirm');
      c.innerHTML = `<p>No se pudo registrar el ${p.kind === 'saludo' ? 'saludo' : 'mensaje'} a <strong>${esc(p.name)}</strong>. Ya salió: reintentá cuando quieras.</p><button class="btn primary" type="button" data-confirm="yes" data-testid="confirm-sent">Reintentar</button><button class="btn ghost" type="button" data-confirm="no" data-testid="confirm-not-sent">Descartar</button>`;
      c.classList.add('on');
      return;
    }
    savePending(null);
    if (p.inline) {
      // Ritmo seguro: una pausa al azar antes del próximo envío.
      const [lo, hi] = unitOf(state.unit).pacing || [45, 90];
      store(`next-${state.unit}`, Date.now() + (lo + Math.random() * (hi - lo)) * 1000);
      state.agent.fails = 0;
      state.agent.replied = null;
      render();
    }
  }

  async function saveTargets(body) {
    const id = state.unit;
    try {
      const r = state.demo ? { targets: body.reset ? null : body } : await api('targets', { method: 'POST', body: { unit: id, ...body } });
      state.data[id].targets = r.targets && r.targets.perWeek ? r.targets : null;
      state.editingTargets = null;
      toast(body.reset ? 'Metas de fábrica' : 'Metas guardadas');
      render();
    } catch (err) {
      toast(err.message, true);
    }
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('Copiado'); } catch { toast('No se pudo copiar: seleccioná el texto.', true); }
  }

  let toastTimer = 0;
  function toast(msg, err) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.toggle('err', Boolean(err));
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('on'), err ? 6000 : 3200);
  }

  // ─── Bandeja comercial: el Follow-up de cada app, junto ──────────
  // La cola la arma cada app (habita. y Turnia) con sus reglas, sus bloqueos, sus tomas de 10 minutos
  // y sus resultados (prospecting/followup.js la pone en una sola forma). Acá se mira, se filtra y se
  // ejecuta: cada acción va a la app de su unidad a nombre de quien opera.
  const F = window.ProspectingFollowup;
  const FU_VIEWS = ['hoy', 'pipeline', 'prospectos', 'secuencias', 'rendimiento'];
  const TODAS_VIEWS = [...FU_VIEWS, 'resumen'];
  const UNIT_FU_VIEWS = [...FU_VIEWS, 'etapas', 'leads'];
  const UNIT_VIEWS = ['script', 'hoy', 'leads', 'responder', 'responder-legado', 'followup', 'pipeline', 'prospectos', 'secuencias', 'rendimiento', 'etapas', 'adquisicion', 'enviar', 'embudo', 'cuentas', 'inmobiliarias', 'onboarding', 'mensajes', 'playbook'];
  const FU_LABEL = { hoy: 'Hoy', pipeline: 'Pipeline', prospectos: 'Prospectos', secuencias: 'Secuencias', rendimiento: 'Rendimiento' };
  state.fu = { raw: null, n: null, loading: false, error: null, at: 0,
    loadedAt: {}, periodSignature: null, revision: 0, requestedRevision: 0,
    requestedScope: null, requestedPeriod: null, pendingScope: null,
    f: store('fu-filters') || {}, task: null, busy: false, sub: store('fu-sub') || 'hoy', open: {} };
  const isFu = () => (state.unit === 'todas' ? [...FU_VIEWS,'resumen'].includes(state.view) : UNIT_FU_VIEWS.includes(state.view) || state.view === 'followup' || state.view === 'responder');
  const fuView = () => state.view === 'followup' ? (state.fu.sub || 'hoy') : state.view;
  // El Resumen general muestra la cola de todas las unidades: nunca hereda el filtro de la Cola de ejecución
  // (si quedaba en habita, Turnia no se pedía y su tarjeta decía «Sin datos» sin motivo).
  const fuScope = () => (state.unit === 'todas' ? (state.view === 'resumen' ? 'todas' : state.fu.f.unit || 'todas') : state.unit);
  const fuUnits = () => units().filter((u) => fuScope() === 'todas' || u.id === fuScope());
  const fuName = (id) => (unitOf(id) || { name: id }).name;
  const fuDot = (id) => { const u = unitOf(id); return u ? `<span class="eyebrow" style="color:${color(u)};font-size:12px">● ${esc(u.name)}</span>` : ''; };
  const ago = (iso) => {
    if (!iso) return '';
    const h = (Date.now() - Date.parse(iso)) / 3600000;
    if (!Number.isFinite(h)) return '';
    if (h < 1) return 'hace minutos';
    if (h < 24) return `hace ${Math.round(h)} h`;
    return `hace ${Math.round(h / 24)} d`;
  };
  const dayTime = (iso) => (iso ? new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' }) : '');

  // The last count seen per business: switching to one product drops the other's
  // snapshot after a few minutes, and a «—» badge read as an error.
  const fuCounts = {};
  function fuCount(scope) {
    if (!state.fu.n || scope !== 'todas' && !state.fu.n.units[scope]) return fuCounts[scope] ?? '';
    return (fuCounts[scope] = F.filter(state.fu.n.queue, { unit: scope }).filter((x) => !x.claim).length);
  }

  // Cada cuánto se relee la cola sola (con la pestaña a la vista). Antes era cada minuto: unas 380
  // lecturas por día del tablero de habita., que sale entero de Supabase en cada una.
  const FU_REFRESH_MS = 5 * 60_000;
  /** Pasaron 5 minutos desde el último pedido de la cola (bien o mal: un error no se reintenta cada 30 s). */
  function fuStale() { return Date.now() - (state.fu.triedAt || 0) >= FU_REFRESH_MS; }

  async function loadFollowup({ quiet, scope: only } = {}) {
    if (state.demo) { state.fu.n = F.normalize({}); state.fu.raw = { units: {} }; return; }
    if (!state.session || !state.session.user) return;
    // `only`: traer otro producto en segundo plano (ver fuPrefetchOther), sin tocar el error de la vista.
    const scope = only || fuScope();
    const period = fuChartPeriod();
    const signature = JSON.stringify(period);
    if (state.fu.loading) {
      if (scope !== state.fu.requestedScope || signature !== state.fu.requestedPeriod ||
          state.fu.revision !== state.fu.requestedRevision) state.fu.pendingScope = scope;
      return;
    }
    // Period-dependent chart data cannot be silently mixed across ranges.
    if (state.fu.periodSignature !== null && signature !== state.fu.periodSignature) {
      state.fu.raw = null;
      state.fu.n = null;
      state.fu.loadedAt = {};
    }
    state.fu.periodSignature = signature;
    if (!only) state.fu.triedAt = Date.now();
    state.fu.loading = true;
    state.fu.requestedScope = scope;
    state.fu.requestedPeriod = signature;
    state.fu.requestedRevision = state.fu.revision;
    if (!quiet) render();
    try {
      const response = await api('followup', { query: {
        unit: scope, periodo: period.preset,
        ...(period.from ? { desde: period.from } : {}),
        ...(period.to ? { hasta: period.to } : {}),
      } });
      const now = Date.now();
      const prior = Object.fromEntries(Object.entries(state.fu.raw?.units || {})
        .filter(([id, snap]) => snap && !snap.error && now - (state.fu.loadedAt[id] || 0) < FU_REFRESH_MS + 60_000));
      const combined = F.mergeUnits(prior, response.units);
      for (const [id, snap] of Object.entries(response.units || {}))
        if (snap && !snap.error && !snap.__freshness?.stale) state.fu.loadedAt[id] = now;
      state.fu.raw = { ...response, units: combined };
      state.fu.n = F.normalize(combined);
      state.fu.at = now;
      void fuCommentIndexLoad();
      if (!only) state.fu.error = scope !== 'todas' && !state.fu.n.units[scope]
        ? state.fu.n.errors[scope] || 'No se pudo actualizar este negocio.' : null;
    } catch (err) {
      if (only) return;
      state.fu.error = err.message;
      if (err.status === 401) state.session.user = null;
      // Failed reads never replace verified data with an empty board.
    } finally {
      state.fu.loading = false;
      if (!state.fu.task && !fuRulesState('habita').dirty && !fuRulesState('turnia').dirty) render();
      else renderTopOnly();
      if (state.fu.pendingScope) {
        state.fu.pendingScope = null;
        setTimeout(() => loadFollowup({ quiet: true }), 0);
      } else if (!only) setTimeout(() => fuPrefetchOther(scope), 0);
    }
  }
  // Pasar de habita. a Turnia (o al revés) sin «Cargando»: con uno a la vista, el otro se trae en segundo
  // plano y se mantiene fresco (menos de 5 minutos, lo mismo que la cola), así el cambio muestra sus datos al instante.
  function fuPrefetchOther(scope) {
    if (state.demo || state.fu.loading || !['habita','turnia'].includes(scope)) return;
    const other = scope === 'habita' ? 'turnia' : 'habita';
    if (!units().some((u) => u.id === other)) return;
    if (state.fu.n?.units?.[other] && Date.now() - (state.fu.loadedAt[other] || 0) < FU_REFRESH_MS) return;
    void loadFollowup({ quiet: true, scope: other });
  }
  function renderTopOnly() { renderTop(); requestAnimationFrame(() => document.querySelectorAll('.seg').forEach(moveThumb)); }

  // One request to a product's Follow-up, with no screen lock: for work that
  // runs beside the main action (release in the background, pre-claim, the
  // WhatsApp-opened record). Throws on failure.
  async function fuCall(unit, followup) {
    const { result } = await api('task', { method: 'POST', body: { unit, followup: agentMode() ? { ...followup, ejecutor: 'bot' } : followup } });
    if (!['queue', 'replies', 'whatsapp-search'].includes(followup.op)) state.fu.revision++;
    return result || {};
  }
  /** Fire and forget: never blocks the next tap. */
  function fuBackground(unit, followup, onError) {
    fuCall(unit, followup).catch((err) => { if (onError) onError(err); else console.warn('Follow-up en segundo plano:', followup.op, err.message); });
  }

  async function fuOp(unit, followup, { label } = {}) {
    if (state.fu.busy) return null;
    state.fu.busy = true;
    try {
      const result = await fuCall(unit, followup);
      if (label) toast(label);
      if (result && result.warning) toast(result.warning, true);
      return result || {};
    } catch (err) {
      toast(err.message, true);
      return null;
    } finally {
      state.fu.busy = false;
    }
  }

  function fuFind(key) {
    const n = state.fu.n;
    return n ? [...n.queue, ...n.scheduled, ...n.blocked, ...(n.facu||[]), ...(n.noInteresados||[]), ...(n.executed||[])].find((x) => x.key === key) : null;
  }

  // The task opens at once with what the queue already knows (name, stage,
  // situation) while the product reserves it and builds the message. Nothing
  // can be sent or confirmed until the reservation comes back.
  const fuOpening = (it) => ({ unit: it.unit, mode: 'abriendo', item: it, name: it.name, messages: [], warnings: [], checklist: [], history: [], links: {} });
  function fuShowOpening(it) {
    state.fu.task = fuOpening(it);
    state.fu.selectedQueueKey = it.key;
    render();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
  function fuShowClaimed(it, r) {
    state.fu.task = F.prepared(it.unit, r, it);
    state.fu.task.mode = 'ejecutar';
    state.fu.selectedQueueKey = it.key;
    render();
  }

  // `claiming`: a claim already on its way for this item (started beside the
  // confirmation of the previous one), so the wait is not paid twice.
  async function fuClaim(it, { claiming, silent } = {}) {
    if (state.fu.busy) return false;
    const before = state.fu.task && state.fu.task.mode !== 'abriendo' ? state.fu.task : null;
    const beforeKey = state.fu.selectedQueueKey;
    fuShowOpening(it);
    // The screen this claim belongs to. «Volver a la cola» (or opening another
    // task) while it is on its way leaves it behind: when it arrives it is
    // released, never shown.
    const opening = state.fu.task;
    let r = null, error = null;
    try {
      r = claiming ? await claiming : null;
      if (!r) r = await fuCall(it.unit, { op: 'claim', inmobiliaria: it.id });
    } catch (err) { error = err; }
    if (state.fu.task !== opening) {
      if (r) fuBackground(it.unit, { op: 'release', inmobiliaria: it.id });
      return false;
    }
    if (!r) {
      // Do not start an expensive full-board refresh here. The previous
      // context comes back as it was; nothing was reserved.
      state.fu.task = before;
      state.fu.selectedQueueKey = beforeKey;
      render();
      if (error && !silent) toast(error.message, true);
      return false;
    }
    if (r.warning) toast(r.warning, true);
    fuShowClaimed(it, r);
    return true;
  }

  // Tasks skipped with «Siguiente tarea» in this pass through the queue: a
  // skipped one goes back to the product's queue in the same place, so without
  // this the next «Siguiente» would return to it instead of moving on.
  state.fu.skipped = new Set();
  function fuNextCandidate(currentKey) {
    // Preserve the current queue filters, stage, situation and priority order.
    // Never navigate into a different operator's claim.
    if (!state.fu.n) return null;
    const free = fuQueueSelection(fuScope()).rows.filter(x=>
      x.key!==currentKey&&x.bucket!=='ejecutada'&&!x.claim&&!fuStopped(x)&&!x.dueAt&&Boolean(x.action)
    );
    const ahead = free.find(x=>!state.fu.skipped.has(x.key));
    if (ahead || !free.length) return ahead || null;
    // End of the list: start again from the top.
    state.fu.skipped.clear();
    return free[0];
  }

  async function fuNext(clicked, { claiming } = {}) {
    if(state.fu.busy||state.fu.advancing)return;
    state.fu.advancing=true;
    const previous=state.fu.task;
    const cur=previous?.item?.key;
    if(clicked?.dataset?.fu==='next-after'){
      clicked.disabled=true;
      clicked.textContent='Abriendo siguiente…';
      clicked.setAttribute('aria-busy','true');
    }
    try {
      // Skipped without confirming: it stays behind for this pass.
      if(previous?.mode==='ejecutar'&&cur)state.fu.skipped.add(cur);
      let next=claiming?.item||fuNextCandidate(cur);
      if(!next){
        await loadFollowup({quiet:true});
        next=fuNextCandidate(cur);
      }
      if(!next&&previous?.mode==='ejecutar'&&cur)state.fu.skipped.delete(cur);
      if(!next){
        toast('No hay otra tarea libre con estos filtros. Podés cambiar los filtros desde la cola.',true);
        return;
      }
      // Never release a confirmed send. An unconfirmed claim is released
      // while the next one is taken: two requests at once, not one after the
      // other. If the release fails the reservation just runs out by itself.
      if(previous?.mode==='ejecutar'){
        fuBackground(previous.unit,{op:'release',inmobiliaria:previous.item?.id},
          ()=>toast(`${previous.name||previous.item?.name||'La tarea anterior'} queda reservada unos minutos: no se pudo liberar.`,true));
        // The old claim is no longer held. Do not leave a stale 'ejecutar'
        // task visible if claiming the new one fails.
        state.fu.task=null;
      }
      // The server validates the new claim; no speculative "sent" state.
      // Someone else may have taken it since the last read: try the ones after it.
      let claimed=await fuClaim(next,{claiming:claiming?.result,silent:true});
      for(let tries=0;!claimed&&tries<3;tries++){
        state.fu.skipped.add(next.key);
        next=fuNextCandidate(cur);
        if(!next)break;
        claimed=await fuClaim(next,{silent:true});
      }
      if(!claimed){
        toast('No se pudo tomar la siguiente tarea. Actualizamos la cola.',true);
        if(previous?.mode==='ejecutar')state.fu.task=null;
        render();
        void loadFollowup({quiet:true});
      }
    } finally {
      state.fu.advancing=false;
      if(clicked?.isConnected&&clicked?.dataset?.fu==='next-after'){
        clicked.disabled=false;
        clicked.removeAttribute('aria-busy');
        clicked.textContent=previous?.mode==='confirmado'?'Siguiente tarea →':'Siguiente pendiente →';
      }
    }
  }

  // ── Las vistas ──
  function fuTaskWithQueue(t) {
  const scope=t.unit,rows=fuQueueSelection(scope).rows;
  const selected=t.item;
  return `<section class="os-fu-task-layout" data-testid="followup-task-context">
    <aside class="os-fu-task-sidebar"><span class="os-kicker">COLA DE EJECUCIÓN · ${esc(fuName(scope).toUpperCase())}</span>
      <h2 style="margin:8px 0 3px">Trabajá sin perder el contexto.</h2>
      <p>La tarea seleccionada queda a la vista. Para cambiar a otra, liberá primero la toma o confirmá la acción.</p>
      <div class="os-fu-reply-bubble"><strong>${esc(selected.name||t.name)}</strong>
        <small>${esc(selected.stageTitle||'')} · ${esc(selected.situationLabel||'')}</small></div>
      <h3 style="font-size:12px;margin:17px 0 6px">Siguientes acciones</h3><ul>
        ${rows.slice(0,12).map(x=>`<li class="${x.key===selected.key?'is-on':''}"><b>${esc(x.name)}</b>
          <small>${esc(x.action||'Sin acción')} · ${esc(x.situationLabel||'')}</small></li>`).join('')||'<li>La cola no tiene otras acciones libres.</li>'}
      </ul>
    </aside><div class="os-fu-task-detail">${renderFuTask(t)}</div></section>`;
}

  function renderFu() {
    if (state.demo) return `${demoBanner()}<div class="notice glass"><span class="badge demo">Ejemplo</span><span>La bandeja comercial lee la cola de Follow-up de cada app: en el modo de ejemplo no hay datos.</span></div>`;
    const v = fuView();
    // A claimed task must not hijack unrelated tabs on mobile or desktop.
    // Keep its reservation, but show the selected view below the navigation.
    if (state.fu.task && v==='hoy' && window.ProspectingWhatsApp?.isMobileClient(window))
      return renderFuTask(state.fu.task);
    const sub = '';
    if (!state.fu.n || (fuScope() !== 'todas' && !state.fu.n.units[fuScope()])) {
      const reason = state.fu.n?.errors?.[fuScope()] || state.fu.error;
      if (reason) return `${sub}<section class="card glass" role="alert" data-testid="followup-unavailable">
        <h2>No pudimos cargar ${esc(fuName(fuScope()))}</h2>
        <p>${esc(reason)}. Las reglas y los prospectos no se borraron; la conexión falló.</p>
        <button class="btn primary" type="button" data-fu="reload">REINTENTAR CONEXIÓN</button>
      </section>`;
      return `${sub}<div class="skeleton"></div><div class="skeleton"></div>`;
    }
    const errors = Object.entries(state.fu.n.errors).filter(([u]) => fuScope() === 'todas' || u === fuScope())
      .map(([u, e]) => `<div class="notice glass"><span class="badge off">${esc(fuName(u))}</span><span>${esc(e)}</span></div>`).join('')
      + (state.fu.error ? `<div class="notice glass" role="status" data-testid="followup-stale-warning"><span class="badge off">CONEXIÓN</span><span>No se pudo actualizar. Se conserva la última lectura válida: ${esc(state.fu.error)}</span><button class="btn small" type="button" data-fu="reload">REINTENTAR</button></div>` : '');
    const body = { hoy: fuHoy, responder: fuReplies, pipeline: fuPipeline, leads: fuLeads, prospectos: fuProspectos, secuencias: fuSecuencias, rendimiento: fuRendimiento, etapas: fuCatalog }[v] || fuHoy;
    return sub + errors + body();
  }

  

  function fuToolbar({ search = true, groups = true, filters = true } = {}) {
    const f = state.fu.f;
    const n = state.fu.n;
    const owners = [...new Set([...n.queue, ...n.scheduled, ...n.blocked].map((x) => x.owner).filter(Boolean))].sort();
    const unitSeg = state.unit === 'todas' ? `<div class="seg" role="group" aria-label="Producto">${[['todas', 'Todas'], ...units().map((u) => [u.id, u.name])].map(([id, l]) => `<button type="button" data-fu="unit" data-fu-unit="${id}" aria-pressed="${(f.unit || 'todas') === id}">${esc(l)}</button>`).join('')}<span class="seg-thumb" aria-hidden="true"></span></div>` : '';
    return `<div class="toolbar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${unitSeg}
      ${groups ? `<select class="input" data-fu-filter="group" aria-label="Tipo de acción"><option value="">Todas las acciones</option>${F.GROUPS.map((g) => `<option value="${g}" ${f.group === g ? 'selected' : ''}>${esc(F.GROUP_LABEL[g])}</option>`).join('')}</select>` : ''}
      ${filters ? `<select class="input" data-fu-filter="priority" aria-label="Prioridad"><option value="">Toda prioridad</option>${['alta', 'media', 'baja'].map((p) => `<option value="${p}" ${f.priority === p ? 'selected' : ''}>Prioridad ${F.PRIORITY_LABEL[p].toLowerCase()}</option>`).join('')}</select>
      <select class="input" data-fu-filter="owner" aria-label="Responsable"><option value="">Todos los responsables</option><option value="—" ${f.owner === '—' ? 'selected' : ''}>Sin responsable</option>${owners.map((o) => `<option ${f.owner === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>` : ''}
      ${search ? `<input class="input" type="search" data-fu-search placeholder="Buscar nombre, zona, etapa…" value="${esc(f.q || '')}" aria-label="Buscar" style="flex:1 1 180px">` : ''}
      <button class="btn small ghost" type="button" data-fu="reload" title="Actualizar">↻ ${state.fu.loading ? 'Actualizando…' : state.fu.at ? `Actualizado ${esc(ago(new Date(state.fu.at).toISOString()))}` : 'Actualizar'}</button></div>`;
  }

  function fuRow(x, { button = true } = {}) {
    const me = state.session && state.session.user && state.session.user.name;
    const other = x.claim && x.claim.by !== me;
    const pill = { alta: 'live', media: 'demo', baja: 'plain' }[x.priority];
    const status = x.claim ? `<span class="badge ${other ? 'off' : 'live'}">${other ? `Lo tiene ${esc(x.claim.by)}` : 'Lo tenés vos'}</span>`
      : x.blocked ? `<span class="badge off" title="${esc(x.blocked)}">${x.heldFor ? `Para ${esc(x.heldFor)}` : 'Bloqueada'}</span>`
      : x.dueAt ? `<span class="badge plain">Sale ${esc(dayTime(x.dueAt))}</span>` : '';
    const action = !button ? '' : other || fuStopped(x) || x.dueAt || !x.action ? '' : `<button type="button" class="btn small primary" data-fu="claim" data-fu-key="${esc(x.key)}" data-testid="fu-execute">${icon.wa} ${esc(x.action)}</button>`;
    return `<div class="arow" data-testid="fu-item" data-fu-unit-id="${esc(x.unit)}" data-fu-open="${esc(x.key)}" data-priority="${esc(x.priority)}" data-group="${esc(x.group)}" tabindex="0" role="button" aria-label="Abrir ${esc(x.name)}">
      <div class="who"><strong>${esc(x.name)}</strong><div class="meta">${fuDot(x.unit)}${x.sub && x.sub !== x.name ? `<span>${esc(x.sub)}</span>·` : ''}${x.zone ? `<span>${esc(x.zone)}</span>` : ''}<span class="stage">${esc(x.stageTitle)}</span>${fuLineBadges(x)}${x.situation && x.situation !== 'sin_respuesta' ? `<span class="signal">${esc(x.situationLabel)}</span>` : ''}<span class="badge ${pill}">${esc(F.PRIORITY_LABEL[x.priority])}</span>${x.owner ? `<span>· ${esc(x.owner)}</span>` : ''}${x.since ? `<span>· últ. ${esc(ago(x.since))}</span>` : ''}${x.ads ? '<span class="signal">Paga anuncios</span>' : ''}${status}</div>
      ${x.blocked ? `<div class="meta" style="color:var(--bad-text)">${esc(x.blocked)}</div>` : ''}</div>
      <div class="acts">${action}</div></div>`;
  }

  /** La lectura diaria de los chats de WhatsApp de Turnia: cómo estamos y a quién falta contestarle. */
  function fuWhatsapp(scope) {
    if (scope !== 'todas' && scope !== 'turnia') return '';
    const w = F.whatsapp(state.fu.n, 'turnia');
    if (!w) return '';
    const btn = `<button class="btn small" type="button" data-fu="wa-sync" ${state.fu.waBusy ? 'disabled' : ''}>${state.fu.waBusy ? 'Leyendo los chats…' : 'Leer WhatsApp ahora'}</button>`;
    if (w.never) return `<section class="card glass" aria-label="WhatsApp de Turnia"><div class="block-head" style="cursor:default"><div><h3>WhatsApp de Turnia</h3><p class="sub" style="margin:0">Todavía no se leyeron los chats. Se leen solos una vez por día, a las 8.</p></div>${btn}</div></section>`;
    const t = w.totals;
    const shown = state.more['fu-wa'] ? 1e9 : 8;
    return `<section class="card glass" aria-label="WhatsApp de Turnia" data-testid="fu-whatsapp"><div class="block-head" style="cursor:default"><div><h3>WhatsApp de Turnia</h3><p class="sub" style="margin:0">Leído ${esc(ago(w.at))}${w.trigger ? ` · ${esc(w.trigger)}` : ''} · ${w.lines.map((l) => `<span class="badge ${l.ok ? 'live' : 'off'}">${esc(l.line)}</span> ${esc(l.text)}`).join(' · ')}</p></div>${btn}</div>
      <div class="kpis">
        ${kpi('Conversaciones', int(t.conversaciones), 'Personas a las que les escribimos')}
        ${kpi('Respondieron', int(t.respondieron), t.conversaciones ? `${Math.round((t.respondieron / t.conversaciones) * 100)}% de las conversaciones` : '')}
        ${kpi('Esperan respuesta', int(t.esperanRespuesta), 'El último mensaje es de ellos')}
        ${kpi('Nuevas', int(t.nuevas), `${int(t.abiertas)} pasaron a Respuestas${t.corregidas ? ` · ${int(t.corregidas)} corregidas (eran automáticas)` : ''}`)}
      </div>
      ${w.pending.length ? `<div class="rows">${w.pending.slice(0, shown).map((p) => `<div class="arow" data-testid="fu-wa-pending"><div class="who"><strong>${esc(p.name)}</strong><div class="meta"><span>Al ${esc(p.line)}</span>·<span>${esc(p.at)}</span></div><div class="meta" style="white-space:pre-wrap">«${esc(p.text)}»</div></div><div class="acts">${p.key ? `<button class="btn small" type="button" data-fu="from-ficha" data-fu-key="${esc(p.key)}">Abrir</button>` : ''}</div></div>`).join('')}${w.pending.length > shown ? `<div style="text-align:center;padding:6px"><button class="btn small" type="button" data-more-block="fu-wa">Ver los ${int(w.pending.length - shown)} restantes</button></div>` : ''}</div>` : ''}
    </section>`;
  }

  function fuStageGlyph(key){
  const p={
   todas:'<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 12.5 3H13a8.5 8.5 0 0 1 8 8v.5Z"/>',
   prospectado:'<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
   contactado:'<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 12.5 3H13a8.5 8.5 0 0 1 8 8v.5Z"/>',
   interesado:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
   "demo-enviada":'<rect x="3" y="5" width="14" height="14" rx="2"/><path d="m17 10 4-3v10l-4-3"/>',
   "cuenta-creada":'<rect x="4" y="5" width="16" height="17" rx="2"/><path d="M9 22v-4h6v4M8 9h.01M12 9h.01M16 9h.01M8 13h.01M12 13h.01M16 13h.01"/>',
   "cuenta-activa":'<path d="m3 12 4 4 6-7M13 16l3 3 6-8"/>',
   cliente:'<path d="m12 2 8 4.5v9L12 20l-8-4.5v-9Z"/><path d="m4 6.5 8 4.5 8-4.5M12 11v9"/>',
   saludado:'<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 12.5 3H13a8.5 8.5 0 0 1 8 8v.5Z"/>',
   "demo-visitada":'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
   converso:'<path d="M21 11a8 8 0 0 1-8 8H6l-3 3V11a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8Z"/><path d="M8 11h8M8 15h4"/>',
  }[key]||'<circle cx="12" cy="12" r="8"/>';
  return `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
}

  function fuQueueState() {
  return state.fu.queueView || (state.fu.queueView = {
    kpi:'listas',commercial:null,situation:null,rule:null,tech:null,closed:false,
    order:'comercial',limit:25,search:'',group:null,line:null,
  });
}

  // Quién ejecuta cada acción: la extensión del producto (lo que no tiene
  // responsable o está asignado a «Extensión»), Facu o Axel a mano.
  // Lo que frena «Ejecutar». Una tarea de Facu o Axel (`heldFor`) está fuera de la cola de la
  // extensión, pero desde el panel se ejecuta igual que cualquier otra (19/11/2026): antes quedaba
  // «PARA FACU» sin botón, porque se armaba como bloqueada.
  function fuStopped(x) { return Boolean(x?.blocked) && !(x.heldFor && !agentMode()); }
  function fuExecutor(x) {
  // Lo ya ejecutado: quién lo confirmó (el bot es la pestaña de la extensión), no a quién está asignada.
  if(x?.bucket==='ejecutada'&&x.execution){
    if(x.execution.executedBy==='bot')return 'extension';
    const by=String(x.execution.by||'').trim().toLowerCase();
    if(by.startsWith('facu'))return 'facu';
    if(by==='axel'||by.startsWith('axel '))return 'axel';
  }
  if(x?.bucket==='facu')return 'facu';
  const o=String(x?.owner||'').trim().toLowerCase();
  if(o.startsWith('facu'))return 'facu';
  if(o==='axel'||o.startsWith('axel '))return 'axel';
  return 'extension';
}
  const FU_EXECUTOR_LABEL={extension:'Extensión',facu:'Facu',axel:'Axel'};

  // Rubro y SDR de cada tarea de Turnia (02/12/2026): Odontólogos o Clínicas estéticas, y quién lo prospectó
  // (Axel o Facundo). Si la cola de Turnia ya los manda se usan; si no, salen de su cuenta (?vista=filas), que
  // se trae una vez en segundo plano. Las reglas de rubro y SDR están en units.js (turnia.rubroOf / sdrOf).
  const fuTagCache=new WeakMap(),fuAccountIndex=new WeakMap();
  let fuTagAccountsAsked=false;
  function fuTurniaAccounts() {
    const d=state.data.turnia;
    if(d?.accounts)return d.accounts;
    if(!fuTagAccountsAsked&&!state.demo&&state.session?.user&&state.fu.n&&!state.fu.loading){
      fuTagAccountsAsked=true;
      setTimeout(()=>loadUnit('turnia',{quiet:true,noSync:true}).then(()=>{if(state.unit==='turnia'&&isFu())render();}).catch(()=>{}),0);
    }
    return null;
  }
  function fuTags(x) {
    if(!x||x.unit!=='turnia')return null;
    const u=unitOf('turnia');
    if(!u?.rubroOf)return null;
    const accounts=fuTurniaAccounts();
    const hit=fuTagCache.get(x);
    if(hit&&hit.accounts===accounts)return hit.tags;
    const acc=fuIndexedAccount(x,accounts);
    const src={...(acc||{}),name:x.name||acc?.name,...(x.segment?{segment:x.segment,rubro:''}:{}),sdr:x.sdr||acc?.sdr||''};
    const tags={rubro:u.rubroOf(src),sdr:u.sdrOf(src)};
    fuTagCache.set(x,{accounts,tags});
    return tags;
  }
  /** La cuenta de Turnia de una tarea de la cola (por código, id o nombre), con un índice por lista de cuentas. */
  function fuIndexedAccount(x,accounts) {
    let acc=null;
    if(accounts){
      let idx=fuAccountIndex.get(accounts);
      if(!idx){
        idx={id:new Map(),name:new Map()};
        for(const a of accounts){
          idx.id.set(a.id,a);
          for(const k of [a.org,a.name]){const t=String(k||'').trim().toLowerCase();if(t&&!idx.name.has(t))idx.name.set(t,a);}
        }
        fuAccountIndex.set(accounts,idx);
      }
      acc=(x.code&&idx.id.get(x.code))||idx.id.get(x.id)||idx.name.get(String(x.name||'').trim().toLowerCase())||null;
    }
    return acc;
  }
  /** ¿Pasa el selector de rubro y SDR? `skip` deja afuera uno, para contar sus opciones. */
  function fuTagOk(x,q,skip) {
    if(skip==='all'||x?.unit!=='turnia'||(!q.rubro&&!q.sdr))return true;
    const t=fuTags(x);
    if(!t)return true;
    if(skip!=='rubro'&&q.rubro&&t.rubro!==q.rubro)return false;
    if(skip!=='sdr'&&q.sdr&&t.sdr!==q.sdr)return false;
    return true;
  }
  /** Los dos selectores (Rubro · SDR) de Turnia, con cuántos hay en cada opción. */
  function fuTagBars(q,list,where) {
    const u=unitOf('turnia');
    if(!u?.rubros)return '';
    const count=(kind,key)=>list.filter(x=>fuTagOk(x,q,kind)&&(fuTags(x)||{})[kind]===key).length;
    const total=(kind)=>list.filter(x=>fuTagOk(x,q,kind)).length;
    const bar=(kind,label,options)=>`<div class="os-fu-executor-bar os-fu-tag-bar" role="group" aria-label="${label}" data-testid="fu-${where}-${kind}">
      <span class="os-fu-tag-label">${label}</span>
      ${[['','Todos'],...options].map(([k,l])=>[k,l,k?count(kind,k):total(kind)]).filter(([k,,c])=>!k||c>0||q[kind]===k||(kind==='rubro'))
        .map(([k,l,c])=>`<button type="button" data-fu="tag-${kind}" data-fu-tag="${k}" aria-pressed="${(q[kind]||'')===k}" class="${(q[kind]||'')===k?'is-on':''}">${esc(l)} <b>${int(c)}</b></button>`).join('')}
    </div>`;
    return `<div class="os-fu-tag-bars" data-testid="fu-${where}-tags">${bar('rubro','Rubro',u.rubros)}${bar('sdr','SDR',u.sdrs)}</div>`;
  }

  // «Pendiente» es la cola (lo que falta ejecutar). «Hoy», «Ayer» y «Esta semana» (desde el lunes, en la
  // hora del navegador) son lo ya ejecutado en ese período (`n.executed`, un envío por fila): lo que se
  // ejecuta deja la cola, así que filtrar la cola por fecha no traía lo hecho (13/11/2026).
  const FU_PERIODS=[['','Pendiente'],['hoy','Hoy'],['ayer','Ayer'],['semana','Esta semana']];
  function fuInPeriod(x,period,now=new Date()) {
  if(!period)return true;
  const t=new Date(x?.since||'');
  if(Number.isNaN(t.getTime()))return false;
  const day=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const DAY=86400000;
  if(period==='hoy')return t>=day&&t<new Date(day.getTime()+DAY);
  if(period==='ayer')return t>=new Date(day.getTime()-DAY)&&t<day;
  if(period==='semana'){const monday=new Date(day.getTime()-((day.getDay()+6)%7)*DAY);return t>=monday&&t<new Date(day.getTime()+DAY);}
  return true;
}

  // La variación de cada tarjeta en Hoy · Ayer · Esta semana: contra el período anterior hasta el mismo
  // punto de avance. Hoy: de las 0 hasta ahora vs. ayer de las 0 hasta la misma hora. Ayer (cerrado): el día
  // entero vs. el anterior entero. Esta semana: del lunes hasta ahora vs. la semana pasada del lunes hasta el
  // mismo día y hora. En la hora del navegador; las APIs mandan 15 días de ejecutadas para cubrirlo.
  function fuPeriodWindows(period,now=new Date()) {
  const DAY=86400000,day=new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime(),t=now.getTime();
  if(period==='hoy')return {prev:[day-DAY,t-DAY],label:'ayer a esta hora'};
  if(period==='ayer')return {prev:[day-2*DAY,day-DAY],label:'el día anterior'};
  if(period==='semana'){const monday=day-((new Date(day).getDay()+6)%7)*DAY;return {prev:[monday-7*DAY,t-7*DAY],label:'la semana pasada a esta altura'};}
  return null;
}
  function fuInWindow(x,[from,to]) {
  const t=Date.parse(x?.since||'');
  return Number.isFinite(t)&&t>=from&&t<to;
}
  /** «▲ 18%», «▼ 13%», «= 0%» o «nuevo» (antes 0); nada si los dos son 0. */
  function fuDelta(cur,prev) {
  if(!cur&&!prev)return null;
  if(!prev)return {dir:'up',text:'nuevo'};
  const pct=Math.round((cur-prev)/prev*100);
  return pct>0?{dir:'up',text:`▲ ${pct}%`}:pct<0?{dir:'down',text:`▼ ${Math.abs(pct)}%`}:{dir:'flat',text:'= 0%'};
}

  // «Registrala a mano»: también los contactados que ya no tienen tarea (un saludo ya enviado que se
  // contesta con un audio no deja nada en la cola) y, en habita., cualquier inmobiliaria del embudo.
  function fuManualReplyOptions(n,scope) {
  const byId=new Map();
  for(const x of [...n.queue,...n.scheduled,...n.blocked,...(n.facu||[]),...(n.executed||[])])
    if(x.unit===scope&&!byId.has(x.id))byId.set(x.id,{id:x.id,name:x.name,stageTitle:x.stageTitle||''});
  const snap=n.units?.[scope];
  const titles=Object.fromEntries((snap?.stages||[]).map(s=>[s.key,s.title]));
  for(const a of (scope==='habita'?snap?.agencies||[]:[]))
    if(a.stage&&!byId.has(a.agencyId))byId.set(a.agencyId,{id:a.agencyId,name:a.name,stageTitle:titles[a.stage]||a.stage});
  return [...byId.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
  function fuLocalNow(d=new Date()) {
  const p=(v)=>String(v).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

  function fuQueueSelection(scope) {
  const n=state.fu.n,q=fuQueueState();
  const snap=scope==='todas'?null:n.units[scope];
  const stages=snap?F.commercialStages(scope,snap):[];
  const current=stages.find(s=>s.key===q.commercial)||null;
  const base=q.closed ? n.noInteresados
    : q.kpi==='bloqueadas' ? n.blocked
    : q.kpi==='respuestas' ? n.queue.filter(x=>x.group==='respuestas')
    : q.kpi==='demos' ? n.queue.filter(x=>x.group==='demos') : [...n.queue,...(n.facu||[])];
  const pick=(list,skip)=>list.filter(x=>{
    if(scope!=='todas'&&x.unit!==scope)return false;
    if(current && !(current.technical.includes(x.stage) && (!current.situation||x.situation===current.situation)))return false;
    if(q.tech&&x.stage!==q.tech)return false;
    if(q.situation&&x.situation!==q.situation&&x.catalogSituation!==q.situation&&!x.productSituations?.includes(q.situation))return false;
    if(q.rule&&x.ruleKey!==q.rule)return false;
    if(q.group&&x.group!==q.group)return false;
    if(!fuTagOk(x,q,skip))return false;
    return true;
  });
  const sort={comercial:F.byPriority,score:(a,b)=>(b.score??-1)-(a.score??-1)||F.byPriority(a,b),
    antiguo:(a,b)=>String(a.since||'').localeCompare(String(b.since||'')),
    reciente:(a,b)=>String(b.since||'').localeCompare(String(a.since||''))};
  const narrow=(list,order,skip)=>F.filter(pick(list,skip),{...state.fu.f,unit:scope==='todas'?state.fu.f.unit||'todas':scope,q:q.search}).sort(sort[order]||sort.comercial);
  const pending=narrow(base,q.order);
  // Lo ejecutado va del más reciente al más viejo, salvo que se pida «Más antiguas».
  const done=q.closed?[]:narrow(n.executed||[],q.order==='antiguo'?'antiguo':'reciente');
  const ofPeriod=(period)=>period?done.filter(x=>fuInPeriod(x,period)):pending;
  const period=q.closed?null:q.period;
  const filtered=ofPeriod(period);
  const executors={extension:0,facu:0,axel:0};
  for(const x of filtered)executors[fuExecutor(x)]++;
  const byWho=(list)=>q.executor?list.filter(x=>fuExecutor(x)===q.executor):list;
  const periods={};
  for(const [k] of FU_PERIODS)periods[k]=byWho(ofPeriod(k)).length;
  const byPeriod=byWho(filtered);
  // La línea de WhatsApp (Turnia): para operar las dos en paralelo, cada una con su cola.
  const lines={};
  for(const x of byPeriod)for(const l of (x.lines?.length?x.lines:['—']))lines[l]=(lines[l]||0)+1;
  const byLine=q.line?F.filter(byPeriod,{line:q.line}):byPeriod;
  // Turnia: lo que cuentan los selectores de rubro y SDR (la misma lista, sin esos dos filtros).
  const untagged=scope==='turnia'?byWho(period?narrow(n.executed||[],'reciente','all').filter(x=>fuInPeriod(x,period)):narrow(base,q.order,'all')):[];
  return {q,snap,stages,current,all:base,rows:byLine,executors,periods,lines,untagged,executed:Boolean(period)};
}

  // ¿Tienen WhatsApp? (Turnia, op whatsapp-check): fijo o celular salió de cómo venía escrito el número y
  // falla en los dos sentidos. Turnia se lo pregunta a WhatsApp de a 20 (no le manda nada a nadie).
  function fuPhoneCheck() {
    const r = state.fu.phoneCheck;
    const list = (title, xs) => xs.length ? `<p class="os-fu-caption" style="margin:6px 0 0"><strong>${esc(title)}:</strong> ${xs.slice(0, 12).map((x) => esc(`${x.name} (${x.to})`)).join(' · ')}${xs.length > 12 ? ` y ${int(xs.length - 12)} más` : ''}</p>` : '';
    return `<div class="os-tutorial-note" data-testid="fu-phone-check"><strong>¿Tienen WhatsApp?</strong> Fijo o celular salió de cómo venía escrito el número: hay celulares guardados como fijos y fijos guardados como celulares. Turnia le pregunta a WhatsApp, de a 20 números y despacio, sin mandarle nada a nadie, y los corrige.
      <div class="btns" style="margin-top:8px"><button class="btn small" type="button" data-fu="phone-check" ${state.fu.phoneBusy ? 'disabled' : ''}>${state.fu.phoneBusy ? 'Verificando… (1 minuto)' : 'Verificar 20 números'}</button></div>
      ${r ? `<p class="os-fu-caption" style="margin:8px 0 0" data-testid="fu-phone-check-result">${r.problem ? esc(r.problem) + ' · ' : ''}Verificados ${int(r.checked)}${r.line ? ` con la ${esc(r.line)}` : ''}: ${int(r.toWhatsapp.length)} pasaron a celular, ${int(r.toLandline.length)} a fijo y ${int(r.same)} estaban bien. Faltan ${int(r.left)}.</p>${list('Ahora con WhatsApp', r.toWhatsapp)}${list('Sin WhatsApp (quedan para llamar)', r.toLandline)}` : ''}
    </div>`;
  }
  // «Leer WhatsApp ahora» (Turnia): la lectura de las dos líneas se hace sola a las 8; este botón la trae
  // en el momento. Muestra cuándo fue la última y cómo salió cada línea.
  function fuWhatsappBar() {
    const w = F.whatsapp(state.fu.n, 'turnia');
    const btn = `<button class="btn small primary" type="button" data-fu="wa-sync" data-testid="fu-wa-sync" ${state.fu.waBusy ? 'disabled' : ''}>${state.fu.waBusy ? 'Leyendo los chats… (1 a 3 minutos)' : 'Leer WhatsApp ahora'}</button>`;
    const info = !w ? 'La lectura de WhatsApp todavía no está disponible.'
      : w.never ? 'Todavía no se leyeron los chats.'
      : `Leído ${esc(ago(w.at))} · ${w.lines.map((l) => `<span class="badge ${l.ok ? 'live' : 'off'}" title="${esc(l.text)}">${esc(l.line)}</span>`).join(' ')}`;
    return `<div class="os-tutorial-note" data-testid="fu-whatsapp-bar" style="display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap"><span><strong>WhatsApp de las dos líneas:</strong> ${info} · se lee solo todos los días a las 8.</span>${btn}</div>`;
  }
  /** La línea de WhatsApp de su chat (Turnia): «0022», «5483». */
  function fuLineBadges(x) {
    return (x.lines||[]).map(l=>` <span class="badge plain" data-testid="fu-line" title="Ya hay un chat o la línea está confirmada">${esc(l)}</span>`).join('');
  }
  function fuQueueTableRow(x,{closed=false,selected=false}={}) {
    const snap=state.fu.n?.units?.[x.unit];
    const stages=F.commercialStages(x.unit,snap).filter(v=>v.technical?.length&&!v.situation);
    const situations=fuSituationOptions(snap?.labels?.situations||{},x.stage,x.unit);
    const owner=x.owner||'Todos';
    const opts=(field,choices,value)=>'<select class="os-fu-inline-select" data-fu-row-field="'+field+'" data-fu-key="'+esc(x.key)+'" aria-label="'+esc(field+' de '+x.name)+'">'+choices.map(([v,l])=>'<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(l)+'</option>').join('')+'</select>';
    return `<tr class="os-fu-table-row ${selected?'is-selected':''}" data-fu-open="${esc(x.key)}" aria-selected="${selected}" tabindex="0" data-testid="fu-item" data-line="${esc((x.lines||[]).join(' '))}">
      <td class="os-fu-name"><span class="os-fu-agency-name"><span class="os-fu-agency-icon" aria-hidden="true">${icon.building}</span><span class="os-fu-agency-copy"><strong>${esc(x.name)}</strong><small>${esc(x.sub&&x.sub!==x.name?x.sub:x.stageTitle||'')}${fuLineBadges(x)}</small></span></span></td>
      <td>${x.unit==='habita'?opts('stage',stages.map(v=>[v.technical.includes(x.stage)?x.stage:v.technical[0],v.title]),x.stage):esc(x.stageTitle||'—')}</td>
      <td>${opts('situation',situations,x.situation)}</td>
      <td class="os-fu-next-cell"><b>${x.bucket==='ejecutada'?'✓ ':''}${esc(closed?'Sin acciones':x.action||x.actionReason||'—')}</b></td>
      <td>${esc((x.bucket==='ejecutada'?dayTime(x.since):ago(x.since))||'—')}</td>
      <td><button type="button" class="os-fu-inline-wa" data-fu="queue-whatsapp" data-fu-key="${esc(x.key)}" title="Abrir WhatsApp" aria-label="WhatsApp de ${esc(x.name)}" ${x.wa?'':'disabled'}>${icon.wa}</button></td>
      <td>${x.unit==='habita'?opts('owner',['Todos','Facu','Axel','Extensión'].map(v=>[v,v]),owner):esc(owner)}</td>
      <td><span class="os-fu-priority" data-level="${esc(x.priority)}">${esc(F.PRIORITY_LABEL[x.priority]||'—')}</span></td>
    </tr>`;
  }

  // Compact native mobile cards: only the action and the minimum decision
  // context are visible by default. Expanded details never claim a lead.
  function fuQueueMobileCard(x,{closed=false}={}) {
    const me=state.session?.user?.name;
    const locked=x.claim&&x.claim.by!==me;
    const done=x.bucket==='ejecutada';
    const executable=!closed&&!done&&!x.claim&&!fuStopped(x)&&!x.dueAt&&Boolean(x.action);
    // Una respuesta para Facu sin tarea armada: el paso es contestarle por WhatsApp.
    const reply=!closed&&!done&&!executable&&x.bucket==='facu'&&!x.heldFor&&x.wa&&!agentMode();
    const stateText=closed?'CERRADA':done?'EJECUTADA · '+dayTime(x.since).toUpperCase():x.bucket==='facu'?'PARA FACU':x.blocked?'BLOQUEADA':x.dueAt?'PROGRAMADA':
      locked?'TOMADA POR '+x.claim.by:x.claim?'YA TOMADA':!x.action?'SIN ACCIÓN':'LISTA';
    return `<article class="os-fu-mobile-item" data-testid="fu-mobile-item">
      <div class="os-fu-mobile-item-main">
        <div class="os-fu-mobile-item-body">
          <strong class="os-fu-mobile-item-name">${esc(x.name)}${fuCommentChip(x)}</strong>
          <span class="os-fu-mobile-item-stage">${esc(x.stageTitle||'')} · ${esc(x.situationLabel||'Sin clasificar')}${fuLineBadges(x)}</span>
          <span class="os-fu-mobile-item-action">${done?'✓ ':''}${esc(x.action||x.actionReason||'Sin acción programada')}</span>
        </div>
        <div class="os-fu-mobile-item-control">
          ${x.createDemo&&!closed&&!done?fuCreateDemoButton(x.unit,x.createDemo,{small:true,testid:'fu-mobile-create-demo'}):''}
          ${executable?`<button type="button" class="btn primary" data-fu="claim" data-fu-key="${esc(x.key)}" data-testid="fu-mobile-execute">EJECUTAR →</button>`:
          reply?`<button type="button" class="btn primary" data-fu="queue-whatsapp" data-fu-key="${esc(x.key)}" data-testid="fu-mobile-reply">RESPONDER →</button>`:
          `<span class="os-fu-mobile-item-status">${esc(stateText)}</span>`}
          ${closed?'':`<span class="os-fu-executor-chip" data-executor="${fuExecutor(x)}" data-testid="fu-mobile-executor">${fuExecutor(x)==='extension'?'<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7Z"/></svg>':'<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>'}${esc(FU_EXECUTOR_LABEL[fuExecutor(x)])}</span>`}
        </div>
      </div>
      <details class="os-fu-mobile-item-more" data-testid="fu-mobile-expand" data-fu-card-more="${esc(x.key)}" ${state.fu.cardOpen===x.key?'open':''}>
        <summary>Más información <span aria-hidden="true">⌄</span></summary>
        <dl>
          <dt>Ciudad</dt><dd>${esc(x.zone||'—')}</dd>
          <dt>Prioridad</dt><dd>${esc(F.PRIORITY_LABEL[x.priority]||'—')}</dd>
          <dt>Score</dt><dd>${x.score==null?'—':esc(String(x.score))}</dd>
          <dt>WhatsApp</dt><dd>${esc(x.phone||'—')}</dd>
          <dt>Última acción</dt><dd>${esc(x.lastText||'—')} ${x.since?'· '+esc(ago(x.since)):''}</dd>
          ${x.owner?`<dt>Responsable</dt><dd>${esc(x.owner)}</dd>`:''}
        </dl>
        ${fuCardCommentsBox(x)}
        <button type="button" class="btn os-fu-mobile-item-view" data-fu="queue-view" data-fu-key="${esc(x.key)}">Ver ficha completa</button>
      </details>
    </article>`;
  }

  // El borrador de la tarjeta: la versión activa de su acción con sus variables. Es el mismo texto que
  // muestra «Mensaje de WhatsApp · borrador», que copia «Copiar borrador» y que lleva «Abrir WhatsApp».
  function fuDraftVersion(x) {
    const snap=state.fu.n?.units?.[x?.unit];
    return (snap?.stages||[]).flatMap(s=>s.versions||[]).find(v=>v.id===x?.versionId)||null;
  }
  function fuDraftMessage(x) {
    const template=fuDraftVersion(x)?.body||'';
    return fillCandidate(template,x).replaceAll('{{inmobiliaria}}',x.shortName||x.name).replaceAll('{{decisor}}',x.person||'');
  }

  function fuRecommended(scope,rows,selected,q) {
    const x=rows.find(r=>r.key===state.fu.selectedQueueKey)||rows[0]||null;
    if(!x)return '<aside class="os-fu-side" data-testid="followup-recommended">No hay contactos con estos filtros.</aside>';
    const snap=state.fu.n.units[x.unit];
    const stage=F.commercialStages(x.unit,snap).find(v=>!v.situation&&v.technical.includes(x.stage));
    const task=state.fu.task;
    if(task?.mode==='confirmado')return '<aside class="os-fu-side os-fu-side-working" data-testid="followup-execution-aside">'+renderFuTask(task)+'</aside>';
    if(task?.item?.key===x.key)
      return '<aside class="os-fu-side os-fu-side-working" data-testid="followup-execution-aside">'+renderFuTask(task)+'</aside>';
    const locked=x.claim&&x.claim.by!==state.session?.user?.name;
    const done=x.bucket==='ejecutada';
    const ready=!q.closed&&!done&&!fuStopped(x)&&!x.dueAt&&!locked&&Boolean(x.action);
    const version=fuDraftVersion(x);
    const message=fuDraftMessage(x);
    const observations=[x.situationNote,version?.notes].filter(Boolean).join('\n\n');
    return `<aside class="os-fu-side os-fu-preview-side" data-testid="followup-recommended">
      <div class="os-fu-preview-head"><span class="os-fu-preview-product">● ${esc(fuName(x.unit).toUpperCase())}</span><h2>${esc(x.name)}</h2>
      <div class="os-fu-preview-tags"><span>ETAPA · ${esc(stage?.title||x.stageTitle||'—')}</span><span>SITUACIÓN · ${esc(x.situationLabel||'—')}</span><span>QUIÉN LO TOMA · ${esc(x.owner||'Todos')}</span></div></div>
      <div class="os-fu-preview-actions">
        ${x.createDemo?fuCreateDemoButton(x.unit,x.createDemo,{long:true,testid:'followup-preview-create-demo'}):''}
        <button type="button" class="btn primary" data-fu="queue-whatsapp" data-fu-key="${esc(x.key)}" ${x.wa&&!message.includes('{{inmueble_candidato}}')?'':'disabled'}>${icon.wa} Abrir WhatsApp</button>
        <button type="button" class="btn" data-copy-text="${esc(message)}" ${message&&!message.includes('{{inmueble_candidato}}')?'':'disabled'}>${icon.copy} Copiar borrador</button>
        <button type="button" class="btn" ${ready?`data-fu="preview-confirm" data-fu-key="${esc(x.key)}" data-testid="followup-preview-confirm" title="Ya lo enviaste: se guarda el envío y pasás a la siguiente"`:'disabled title="No está lista para ejecutar"'}>✓ Confirmar envío y siguiente</button>
        <button type="button" class="btn" data-fu="next-preview" ${rows.length<2?'disabled':''}>Siguiente tarea →</button>
        <button type="button" class="btn" data-fu="queue-edit-situation" data-fu-key="${esc(x.key)}">Reclasificar</button>
      </div>
      <div class="os-fu-preview-card is-action"><strong>${done?'Acción ejecutada · '+esc(dayTime(x.since)):'Próxima acción'}</strong><p>${esc(x.action||x.actionReason||'Sin acción pendiente')}</p></div>
      <div class="os-fu-preview-card"><strong>Mensaje de WhatsApp · borrador</strong><p class="os-fu-preview-message">${esc(message||'El mensaje definitivo se prepara al tomar la tarea.')}</p></div>
      <div class="os-fu-preview-card"><strong>Observaciones</strong><p class="os-fu-preview-message">${esc(observations||'Sin observaciones registradas.')}</p></div>
      <div class="os-fu-preview-card" data-testid="followup-applied-rule"><strong>Regla aplicada</strong><p>${esc((snap.rules||[]).find(r=>r.key===x.ruleKey)?.name||x.action||'No hay regla activa')}</p></div>
      <div class="os-fu-preview-card"><strong>Información del contacto</strong><dl>
        <dt>WhatsApp</dt><dd>${esc(x.phone||'Sin número')}</dd><dt>Último contacto</dt><dd>${esc(ago(x.since)||'—')}</dd>
        <dt>Actividad</dt><dd>${esc(x.stageTitle||'—')}</dd><dt>Prioridad</dt><dd>${esc(F.PRIORITY_LABEL[x.priority]||'—')}</dd>
        <dt>Zona</dt><dd>${esc(x.zone||'—')}</dd></dl></div>
      <div class="os-fu-preview-card"><strong>Resumen / Contexto</strong><p>${esc(x.lastText||'Sin acciones previas registradas.')}</p></div>
      <div class="os-fu-preview-card"><strong>Qué dijo</strong><p>${esc(x.situationNote||'Sin texto original registrado.')}</p></div>
      <p class="os-fu-caption">Abrir WhatsApp nunca confirma el envío: después de mandarlo, tocá «Confirmar envío y siguiente».</p>
      ${ready?'<button class="btn primary os-fu-side-execute" type="button" data-fu="claim" data-fu-key="'+esc(x.key)+'" data-testid="followup-recommended-execute">TOMAR TAREA →</button>':
      '<p class="os-fu-caption">'+esc(done?'Ejecutada '+dayTime(x.since)+' · '+FU_EXECUTOR_LABEL[fuExecutor(x)]:locked?'La está ejecutando '+x.claim.by:x.blocked||(x.dueAt?'Programada':'No está lista para ejecutar'))+'</p>'}
    </aside>`;
  }

  function fuHoy() {
  const scope=fuScope(),n=state.fu.n;
  const {q,snap,stages,current,rows,executors,periods,lines,untagged,executed}=fuQueueSelection(scope);
  const customStageKeys=new Set((snap?.catalog?.stages||[]).map(x=>x.key));
  const commercialStages=stages.filter(x=>!customStageKeys.has(x.key));
  const customStages=stages.filter(x=>customStageKeys.has(x.key));
  const summary=F.summary(n,scope);
  const cards=[
    ['listas','ACCIONES LISTAS',summary.ready,'Disponibles para ejecutar'],
    ['respuestas','RESPUESTAS NUEVAS',summary.replies,'Responder o clasificar'],
    ['demos','DEMOS PENDIENTES',summary.demos,'Por crear o enviar'],
    ['bloqueadas','BLOQUEADAS',summary.blocked,`${summary.scheduled} programadas`],
  ];
  const baseStageRows=q.closed?n.noInteresados:executed?(n.executed||[]):q.kpi==='bloqueadas'?n.blocked:
    q.kpi==='respuestas'?n.queue.filter(x=>x.group==='respuestas'):
    q.kpi==='demos'?n.queue.filter(x=>x.group==='demos'):[...n.queue,...(n.facu||[])];
  const stageCounter=(stage,inTime=(x)=>q.closed||fuInPeriod(x,q.period))=>F.filter(baseStageRows,{unit:scope,q:q.search,group:q.group}).filter(x=>
    (!stage||stage.technical.includes(x.stage)&&(!stage.situation||x.situation===stage.situation))&&
    (!q.situation||x.situation===q.situation||x.catalogSituation===q.situation||x.productSituations?.includes(q.situation))&&
    (!q.rule||x.ruleKey===q.rule)&&
    (q.closed||!q.executor||fuExecutor(x)===q.executor)&&fuTagOk(x,q)&&inTime(x)).length;
  // En lo ejecutado, cada tarjeta suma debajo del número su variación contra el período anterior.
  const win=executed?fuPeriodWindows(q.period):null;
  const deltaPill=(stage)=>{
    if(!win)return '';
    const cur=stageCounter(stage),prev=stageCounter(stage,x=>fuInWindow(x,win.prev)),d=fuDelta(cur,prev);
    return d?`<span class="os-fu-stage-delta" data-dir="${d.dir}" data-testid="fu-stage-delta" title="${esc(`vs. ${win.label}: ${int(prev)}`)}">${esc(d.text)}</span>`:'';
  };
  const canonical=Object.entries(snap?.labels?.situations||{});
  const override=Array.isArray(snap?.catalog?.overrides)?snap.catalog.overrides.filter(x=>!current||x.commercial_stage===current.key):[];
  const situ=[...canonical.filter(([key])=>!override.some(o=>o.key===key&&o.removed) &&
    (!['recontactar_vacaciones','recontactar_mas_adelante'].includes(key) ||
     !current || !current.technical.some(t=>t==='no-contactado'||t==='sin-saludo'))).map(([key,label])=>{
    const o=override.find(a=>a.key===key);return {key,label:o?.label||label}
  }),...(snap?.catalog?.states||[]).filter(s=>s.active&&(!current||s.commercial_stage===current.key)).map(s=>({key:s.key,label:s.label}))];
  const rules=scope!=='todas' && current?F.ruleRows(scope,snap).filter(r=>current.technical.includes(r.stage)): [];
  const showClosed=scope!=='todas' && (current?.key==='contactado'||current?.key==='saludado');
  const closedCount=n.noInteresados.filter(x=>x.unit===scope).length;
  const filterSummary=Object.entries(state.fu.f||{}).filter(([k,v])=>['owner','priority'].includes(k)&&v);
  const reasons=Object.entries(n.blocked.filter(x=>scope==='todas'||x.unit===scope).reduce((obj,x)=>{
    const k=String(x.blocked||'').split(':')[0].trim()||'Sin motivo';obj[k]=(obj[k]||0)+1;return obj;
  },{})).sort((a,b)=>b[1]-a[1]).slice(0,4);
  // Quién ejecuta y cuándo (13/11/2026): arriba de las tarjetas de etapas, para
  // elegir primero de quién es la cola y de qué día, y que las tarjetas cuenten eso.
  const topFilters=q.closed?'':`<div class="os-fu-queue-topfilters" data-testid="fu-queue-topfilters">
    <div class="os-fu-executor-bar" role="group" aria-label="Quién ejecuta" data-testid="fu-queue-executor">
      ${[['','Todos'],['extension','Extensión'],['facu','Facu'],['axel','Axel']]
        .filter(([k])=>!k||k==='extension'||executors[k]>0||q.executor===k)
        .map(([k,l])=>`<button type="button" data-fu="queue-executor" data-fu-executor="${k}" data-executor="${k||'todos'}" aria-pressed="${(q.executor||'')===k}" class="${(q.executor||'')===k?'is-on':''}">${k==='extension'?'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 4 14h7l-1 8 9-12h-7Z"/></svg>':''}${l}</button>`).join('')}
    </div>
    <div class="os-fu-period-bar" role="group" aria-label="Cuándo" data-testid="fu-queue-period">
      ${FU_PERIODS.map(([k,l])=>`<button type="button" data-fu="queue-period" data-fu-period="${k}" aria-pressed="${(q.period||'')===k}" class="${(q.period||'')===k?'is-on':''}">${esc(l)} <b>${int(periods[k]||0)}</b></button>`).join('')}
    </div>
    ${scope==='turnia'?fuTagBars(q,untagged,'queue'):''}
  </div>`;
  return `<section class="os-fu-center" data-testid="followup-queue">
    ${topFilters}
    ${scope==='todas'?`<div class="os-fu-stage-grid" aria-label="Unidades"><button class="os-fu-stage ${!state.fu.f.unit||state.fu.f.unit==='todas'?'is-on':''}" data-fu="unit" data-fu-unit="todas">TODOS LOS NEGOCIOS <strong>${n.queue.length}</strong></button>${units().map(u=>`<button class="os-fu-stage ${state.fu.f.unit===u.id?'is-on':''}" data-fu="unit" data-fu-unit="${u.id}">${esc(u.name.toUpperCase())}<strong>${n.queue.filter(x=>x.unit===u.id).length}</strong></button>`).join('')}</div>`:
      `<div class="os-fu-stage-grid" aria-label="Etapas comerciales" data-testid="followup-reference-stage-cards">
        <button class="os-fu-stage is-todas ${!current?'is-on':''}" type="button" aria-pressed="${!current}" data-fu="queue-stage" data-fu-stage=""><span class="os-fu-stage-icon">${fuStageGlyph('todas')}</span><span class="os-fu-stage-label">TODAS</span><strong>${stageCounter(null)}</strong>${deltaPill(null)||'<span class="os-fu-reference-spark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>'}</button>
        ${commercialStages.map(s=>`<button class="os-fu-stage is-${esc(s.key)} ${current?.key===s.key?'is-on':''}" type="button" aria-pressed="${current?.key===s.key}" data-fu="queue-stage" data-fu-stage="${esc(s.key)}"><span class="os-fu-stage-icon">${fuStageGlyph(s.key)}</span><span class="os-fu-stage-label">${esc(s.title.toUpperCase())}</span><strong>${stageCounter(s)}</strong>${deltaPill(s)}</button>`).join('')}
      </div>`}
    ${scope!=='todas'&&customStages.length?`<div class="os-fu-chipbar" data-testid="followup-queue-custom-stages"><strong>ETAPAS PERSONALIZADAS</strong><div class="os-fu-chips">
      ${customStages.map(s=>`<button type="button" aria-pressed="${current?.key===s.key}" class="${current?.key===s.key?'is-on':''}" data-fu="queue-stage" data-fu-stage="${esc(s.key)}">${esc(s.title)} <b>${stageCounter(s)}</b></button>`).join('')}
    </div></div>`:''}
    <div class="os-fu-queue-grid" data-testid="followup-queue-grid">
    <section class="card glass os-fu-tablecard">
    <div class="os-fu-tablehead os-fu-tablehead-fast">
      <div class="os-fu-queue-heading"><h2>${esc((current?.title||'Cola de ejecución').toLocaleUpperCase('es-AR'))}</h2>
        <span class="os-fu-ready-count" data-testid="fu-queue-count">${int(rows.length)} ${q.closed?'no interesados':executed?(rows.length===1?'ejecutada':'ejecutadas'):q.kpi==='bloqueadas'?'bloqueadas':rows.length===1?'listo':'listos'}</span></div>
      <button type="button" class="btn primary os-fu-queue-next" data-fu="next"
        ${executed||!rows.some(x=>!x.claim&&!x.blocked&&!x.dueAt&&x.action)||q.closed?'disabled':''}
        data-testid="fu-take-next">EJECUTAR SIGUIENTE →</button>
    </div>
    <button type="button" class="os-fu-filters-toggle" data-fu="queue-filters" aria-expanded="${Boolean(q.filtersOpen)}" data-testid="fu-queue-filters-toggle"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg><span>Filtros${q.search||q.situation||q.rule||q.group||q.kpi!=='listas'||q.closed||q.order!=='comercial'?' · activos':''}</span><span class="os-fu-filters-chev" aria-hidden="true">⌄</span></button>
    <div class="os-fu-filters-body" data-open="${Boolean(q.filtersOpen)}" data-testid="fu-queue-filters-body">
    <div class="os-fu-queue-compact-search"><input class="input os-fu-search" type="search" data-fu-queue-search value="${esc(q.search||'')}" placeholder="Buscar contacto…" aria-label="Buscar contacto"></div>
    <details class="os-fu-queue-advanced" data-testid="fu-queue-advanced" ${q.advancedOpen?'open':''}><summary>Filtros y métricas ${q.situation||q.rule||q.group||q.kpi!=='listas'||q.closed?'· activos':''}</summary><div class="os-fu-advanced-body"><div class="os-fu-kpis">${cards.map(([key,label,value,note])=>`<button type="button" class="os-fu-kpi ${q.kpi===key?'is-on':''}" data-fu="queue-kpi" data-fu-kpi="${key}" aria-pressed="${q.kpi===key}" data-testid="followup-kpi-${key}">
      <span>${label}</span><strong>${int(value)}</strong><small>${esc(note)}</small></button>`).join('')}</div>
    ${scope!=='todas'?`<div class="os-fu-chipbar" data-testid="followup-queue-situations"><strong>SITUACIÓN</strong><div class="os-fu-chips">
      <button type="button" class="${!q.situation?'is-on':''}" data-fu="queue-situation" data-fu-situation="">Todas <b>${n.queue.filter(x=>x.unit===scope&&(!current||current.technical.includes(x.stage))).length}</b></button>
      ${situ.map(s=>`<button type="button" class="${q.situation===s.key?'is-on':''}" data-fu="queue-situation" data-fu-situation="${esc(s.key)}">${esc(s.label)} <b>${n.queue.filter(x=>x.unit===scope&&(!current||current.technical.includes(x.stage))&&(x.situation===s.key||x.catalogSituation===s.key||x.productSituations?.includes(s.key))).length}</b></button>`).join('')}</div></div>`:''}
    ${showClosed?`<div class="os-fu-chipbar"><strong>RESULTADO DEL CONTACTO</strong><div class="os-fu-chips">
      <button type="button" class="${!q.closed?'is-on':''}" data-fu="queue-closed" data-fu-closed="0">Pendientes de acción</button>
      <button type="button" class="${q.closed?'is-on':''}" data-fu="queue-closed" data-fu-closed="1">No interesados <b>${closedCount}</b></button>
      </div><span class="os-fu-caption">Cerrados · sin envíos automáticos</span></div>`:''}
    ${current?.key==='prospectado'&&scope==='turnia'?fuPhoneCheck():''}
    ${current?.key==='prospectado'&&snap?.summary?.cap?`<div class="os-tutorial-note" data-testid="followup-first-contact-cap">Primeros contactos · ventana móvil de 24 h: <strong>${int(snap.summary.newToday||0)}/${int(snap.summary.cap)}</strong> registrados. <strong>${int(snap.summary.newRemaining??Math.max(0,snap.summary.cap-(snap.summary.newToday||0)))}</strong> cupos restantes · <strong>${int(snap.summary.newWaiting||0)}</strong> esperan cupo. Los mensajes enviados fuera de Habita no se pueden contar automáticamente.</div>`:''}
    </div></details>
    <details class="os-fu-table-filters" data-testid="fu-queue-sort-options" ${q.sortOpen?'open':''}><summary>Orden y filtros de la lista</summary><div class="os-fu-tools">
      <label>ORDENAR<select class="input" data-fu-queue-select="order"><option value="comercial" ${q.order==='comercial'?'selected':''}>Prioridad comercial</option><option value="score" ${q.order==='score'?'selected':''}>Score mayor</option><option value="antiguo" ${q.order==='antiguo'?'selected':''}>Más antiguas</option><option value="reciente" ${q.order==='reciente'?'selected':''}>Más recientes</option></select></label>
      ${rules.length?`<label>REGLA<select class="input" data-fu-queue-select="rule"><option value="">Todas</option>${rules.map(r=>`<option value="${esc(r.key)}" ${q.rule===r.key?'selected':''}>${esc(r.action||r.key)}</option>`).join('')}</select></label>`:''}
      <label>TIPO<select class="input" data-fu-queue-select="group"><option value="">Todos</option>${F.GROUPS.map(g=>`<option value="${g}" ${q.group===g?'selected':''}>${esc(F.GROUP_LABEL[g])}</option>`).join('')}</select></label>
    </div></details>
    </div>
    ${!q.closed&&scope==='turnia'&&Object.keys(lines).some(l=>l!=='—')?`<div class="os-fu-executor-bar" role="group" aria-label="Línea de WhatsApp" data-testid="fu-queue-line">
      ${[['','Todas las líneas'],...Object.keys(lines).filter(l=>l!=='—').sort().map(l=>[l,'Línea '+l]),...(lines['—']?[['—','Sin chat']]:[])]
        .map(([k,l])=>`<button type="button" data-fu="queue-line" data-fu-line="${esc(k)}" aria-pressed="${(q.line||'')===k}" class="${(q.line||'')===k?'is-on':''}">${esc(l)}${k?` <b>${int(lines[k]||0)}</b>`:''}</button>`).join('')}
    </div>`:''}
    ${filterSummary.length?`<p class="os-fu-caption">Filtros activos: ${filterSummary.map(([k,v])=>esc(k+'='+v)).join(' · ')}</p>`:''}
    ${q.kpi==='bloqueadas'&&reasons.length?`<div class="os-fu-reasons">${reasons.map(([key,count])=>`<span>${esc(key)} · <b>${count}</b></span>`).join('')}</div>`:''}
    <div class="table-wrap"><table class="os-fu-table os-fu-queue-table"><thead><tr><th>${scope==='turnia'?'CONTACTO':'INMOBILIARIA'}</th><th>ETAPA</th><th>SITUACIÓN</th><th>${executed?'ACCIÓN EJECUTADA':'PRÓXIMA ACCIÓN'}</th><th>${executed?'EJECUTADA':'ÚLTIMO CONTACTO'}</th><th>WHATSAPP</th><th>QUIÉN LO TOMA</th><th>PRIORIDAD</th></tr></thead>
    <tbody>${rows.slice(0,q.limit).map(x=>fuQueueTableRow(x,{closed:q.closed,selected:x.key===(rows.some(r=>r.key===state.fu.selectedQueueKey)?state.fu.selectedQueueKey:rows[0]?.key)})).join('')||`<tr><td colspan="8" class="empty">${executed?'No se ejecutó nada en este período con estos filtros.':'No hay contactos con estos filtros.'}</td></tr>`}</tbody></table></div>
    <div class="os-fu-mobile-list" data-testid="fu-mobile-queue">
      ${rows.slice(0,q.limit).map(x=>fuQueueMobileCard(x,{closed:q.closed})).join('')||`<p class="os-fu-mobile-empty">${executed?'No se ejecutó nada en este período con estos filtros.':'No hay tareas con estos filtros.'}</p>`}
    </div>
    ${rows.length>q.limit?`<div style="text-align:center;padding:14px"><button type="button" class="btn" data-fu="queue-more">VER ${int(Math.min(25,rows.length-q.limit))} MÁS</button></div>`:''}
    <p class="os-fu-queue-foot">Conversaciones nuevas en 24 h: <strong>${int(summary.newToday)}</strong> · confirmadas hoy: <strong>${int(summary.doneToday)}</strong></p>
    </section>
    ${q.kpi==='bloqueadas'?'':fuRecommended(scope,rows,current,q)}
    </div>
    <details class="card glass" data-fu-details="sched" ${state.fu.open.sched?'open':''}><summary><strong>Programadas</strong> <span class="count">${int(n.scheduled.filter(x=>scope==='todas'||x.unit===scope).length)}</span></summary><div class="rows">
      ${n.scheduled.filter(x=>scope==='todas'||x.unit===scope).slice(0,50).map(x=>fuRow(x,{button:false})).join('')||'<p class="empty">Sin programadas.</p>'}</div></details>
    <details class="card glass" data-fu-details="blocked" ${state.fu.open.blocked?'open':''}><summary><strong>Bloqueadas</strong> <span class="count">${int(n.blocked.filter(x=>scope==='todas'||x.unit===scope).length)}</span></summary><div class="rows">
      ${n.blocked.filter(x=>scope==='todas'||x.unit===scope).slice(0,50).map(x=>fuRow(x,{button:false})).join('')||'<p class="empty">Sin bloqueadas.</p>'}</div></details>
  </section>`;
}
  function fuReplyState() {
  return state.fu.replyView || (state.fu.replyView={selected:null,manual:false});
}

  function fuReplies() {
  const scope=fuScope(), n=state.fu.n;
  const rows=F.inboxItems(n,scope);
  const stateReply=fuReplyState();
  const selected=rows.find(r=>r.key===stateReply.selected)||rows[0]||null;
  const snap=selected?n.units[selected.unit]:n.units[scope];
  const allowed=selected?.unit==='habita'
    ? (snap?.catalog?.canonical||[]).filter(o=>o.key!=='sin_respuesta')
    : Object.entries(snap?.labels?.situations||{}).filter(([key])=>key!=='sin_respuesta').map(([key,label])=>({key,label}));
  // Habita's native Inbox derives these cards from the queue status,
  // not from whether a pending classification happens to be present.
  const without=scope==='habita'
    ? rows.filter(x=>x.status==='pendiente').length
    : rows.filter(x=>!x.classification||x.status==='pendiente').length;
  const facu=scope==='habita'?rows.length-without:rows.filter(x=>x.status==='facu').length;
  const any=scope!=='todas';
  const opts=(snap?.labels?.situations||{});
  const newManual=stateReply.manual&&any?`<form class="card glass os-fu-manual-form" data-fu-manual-reply-form data-testid="followup-reply-form">
    <div class="os-section-heading"><h2>${scope==='habita'?'Registrar una respuesta':'Registrar una respuesta manual'}</h2><button type="button" class="btn small" data-fu="reply-manual">CERRAR</button></div>
    <p class="os-fu-caption">Usá este formulario cuando recibiste un mensaje que no quedó registrado por la extensión o la lectura de WhatsApp.</p>
    <label class="field"><span>${scope==='habita'?'Inmobiliaria':'Contacto'}</span><select class="input" name="id" required><option value="">Elegí…</option>
    ${fuManualReplyOptions(n,scope).map(x=>`<option value="${esc(x.id)}">${esc(x.name)} · ${esc(x.stageTitle||'')}</option>`).join('')}</select></label>
    ${scope==='habita'?`<label class="field"><span>Hora de la respuesta (la del chat)</span><input class="input" type="datetime-local" name="hora" value="${esc(fuLocalNow())}" max="${esc(fuLocalNow())}"></label>`:''}
    <label class="field"><span>${scope==='habita'?'Lo que respondió (tal cual)':'Texto original'}</span><textarea class="input" name="texto" rows="3" maxlength="4000" required placeholder="Copiá lo que respondió… (en un audio: «Audio de 0:09»)"></textarea></label>
    <label class="field"><span>Clasificación</span><select class="input" name="clase"><option value="">${scope==="turnia"?"Sin clasificar (Turnia registra Neutro)":"Clasificar más tarde"}</option>
    ${allowed.map(x=>`<option value="${esc(x.key)}">${esc(x.label)}</option>`).join('')}</select></label>
    <button class="btn primary" type="submit">${scope==='habita'?'REGISTRAR':'REGISTRAR RESPUESTA'}</button></form>`:'';
  const item=selected?`
    <div class="os-fu-conversation-head"><div><span class="os-kicker">${scope==='habita'?'RESPUESTA PENDIENTE':'CONVERSACIÓN SELECCIONADA'}</span>
      <h2>${esc(selected.name)}</h2><p class="os-fu-caption">${esc(selected.phone||'')} · ${esc(selected.stage||'')}</p></div><span class="os-tag">${esc(fuName(selected.unit))}</span></div>
    <div class="os-fu-reply-bubble">${esc(selected.body||'No hay texto original registrado. Consultá WhatsApp antes de clasificar.')}<small>${esc(dayTime(selected.receivedAt)||'')}</small></div>
    ${selected.note?`<p class="os-fu-caption">Nota: ${esc(selected.note)}</p>`:''}
    <form data-fu-inbox-form data-fu-reply-key="${esc(selected.key)}" data-fu-reply-has-body="${selected.body?'1':'0'}">
      <fieldset class="os-fu-reply-classes"><legend>CLASIFICACIÓN ${selected.classification&&selected.confidence!=null
        ?' · la extensión sugirió «'+esc(opts[selected.classification]||selected.classification)+'» con '+Math.round(selected.confidence*100)+'%'
        :selected.confidence!=null?' · sugerida '+Math.round(selected.confidence*100)+'%':''}</legend>
      <div class="os-fu-chips">${allowed.map(o=>`<label class="${selected.classification===o.key?'is-on':''}"><input type="radio" name="clase" value="${esc(o.key)}" ${selected.classification===o.key?'checked':''}><span>${esc(o.label)}</span></label>`).join('')}</div></fieldset>
      ${selected.unit==='habita'?`<div class="os-fu-conditional" data-reply-condition="mas_adelante" ${selected.classification==="mas_adelante"?"":"hidden"}>
        <label class="field"><span>Retomar el contacto (opcional)</span><input class="input" type="date" name="hasta"></label></div>
      <div class="os-fu-conditional" data-reply-condition="derivo" ${selected.classification==="derivo"?"":"hidden"}>
        <label class="field"><span>Nombre de la nueva persona</span><input class="input" name="contactoNombre" maxlength="120"></label>
        <label class="field"><span>WhatsApp del referido</span><input class="input" name="contactoWhatsapp" maxlength="40"></label></div>`:''}
      <label class="field" style="margin-top:14px"><span>Observación (opcional)</span><textarea class="input" name="nota" rows="2" maxlength="700" placeholder="Contexto para la siguiente acción…"></textarea></label>
      <div class="os-fu-actions"><button type="submit" class="btn primary" data-testid="followup-reply-save" ${!selected.body||!selected.classification?'disabled':''} ${!selected.body?'title="No hay texto para clasificar."':''}>${selected.unit==='habita'?'GUARDAR Y PASAR A LA COLA':'APLICAR CLASIFICACIÓN'}</button>
      ${selected.unit==='habita'&&selected.status!=='facu'?'<button type="submit" class="btn" name="facu" value="1" data-testid="followup-reply-facu">ASIGNAR A FACU</button>':''}
      <button type="button" class="btn" data-fu="reply-to-queue" data-fu-id="${esc(selected.id)}">VER EN COLA →</button></div>
      <p class="os-fu-caption">Las bajas y solicitudes de no contactar quedan protegidas por el motor de cada producto. La clasificación no envía WhatsApp por sí sola.</p>
    </form>`:'<p class="empty">No hay respuestas pendientes.</p>';
  return `${scope!=='todas'?'':`<section class="hero"><div><span class="eyebrow">${scope==='todas'?'GENERAL':esc(fuName(scope).toUpperCase())} / RESPUESTAS</span>
    <h1>Conversaciones que importan.</h1><p>El mensaje original, la clasificación, el contexto y la siguiente acción pertenecen al motor del producto.</p></div>
    ${any?`<button class="btn" type="button" data-view="responder-legado">BANDEJA DE WHATSAPP ↗</button>`:''}</section>`}
    ${scope==='turnia'?fuWhatsappBar():''}
    <section class="os-fu-kpis" data-testid="followup-inbox">
      <div class="os-fu-kpi"><span>SIN CLASIFICAR</span><strong>${int(without)}</strong><small>${scope==='habita'?'la extensión no estaba segura o no las clasificó':'Requieren revisión'}</small></div>
      <div class="os-fu-kpi"><span>PARA FACU</span><strong>${int(facu)}</strong><small>${scope==='habita'?'audios, preguntas no cubiertas, confianza baja':'Respuestas especiales'}</small></div>
      <div class="os-fu-kpi"><span>${scope==='habita'?'MÍNIMO PARA APLICAR SOLA':'CONFIANZA MÍNIMA'}</span><strong>${scope==='habita'?'70%':'—'}</strong><small>${scope==='habita'?'de confianza en la clasificación':'Clasificación por el equipo'}</small></div>
      <button type="button" class="os-fu-kpi" data-fu="reply-manual" ${!any?'disabled':''} aria-expanded="${stateReply.manual}"><span>¿LLEGÓ UNA RESPUESTA?</span><strong>+</strong><small>Registrala a mano</small></button>
    </section>${newManual}
    <section class="card glass os-fu-inbox-grid"><div class="os-fu-conversation-list" aria-label="Respuestas pendientes">
      ${rows.map(r=>`<button type="button" class="os-fu-conversation ${selected?.key===r.key?'is-on':''}" data-fu="reply-select" data-fu-key="${esc(r.key)}" data-testid="followup-reply">
        <span class="os-fu-conv-head"><strong>${esc(r.name)}</strong><time>${esc(dayTime(r.receivedAt)||'')}</time></span>
        <span class="os-fu-conv-text">«${esc(r.body||'Mensaje sin texto guardado')}»</span>
        <span class="os-fu-conv-tags"><span class="os-fu-conv-status">${esc(r.status==='facu'?'PARA FACU':opts[r.classification]||r.classification||'SIN CLASIFICAR')}</span>
        ${r.confidence!=null?`<small>confianza ${Math.round(r.confidence*100)}%</small>`:''}</span>
      </button>`).join('')||'<p class="empty">No hay respuestas sin resolver. Las que la extensión clasifica con confianza se aplican solas.</p>'}
    </div><div class="os-fu-reply-detail" data-testid="followup-reply-detail">${item}</div></section>${scope==='turnia'?historySearchHtml():''}`;
}

  async function fuReplySubmit(form,submitter) {
  const fd=new FormData(form), scope=fuScope();
  if(form.matches('[data-fu-inbox-form]')){
    const r=F.inboxItems(state.fu.n,scope).find(x=>x.key===form.dataset.fuReplyKey);
    if(!r)return;
    const classification=fd.get('clase')||null, review=submitter?.name==='facu';
    if(!classification&&!review){toast('Elegí una clasificación.',true);return;}
    if(r.unit==='habita'){
      const until=fd.get('hasta')?new Date(String(fd.get('hasta'))+'T09:00:00-03:00').toISOString():null;
      // Native Habita semantics: "Asignar a Facu" is a review-only
      // operation, never an accidental classification of the reply.
      const fields=review
        ? {op:'reply',id:r.replyId,facu:true}
        : {op:'reply',id:r.replyId,clasificacion:classification,
            nota:String(fd.get('nota')||''),contactoNombre:String(fd.get('contactoNombre')||''),
            contactoWhatsapp:String(fd.get('contactoWhatsapp')||''),hasta:until};
      if(!await fuOp(r.unit,fields,{label:review?'Enviada a revisión.':'Respuesta clasificada.'}))return;
    }else{
      if(review)return;
      // La respuesta ya consta en la auditoría de Turnia: actualizar su situación, no duplicarla.
      if(!await fuOp(r.unit,{op:'situation',inmobiliaria:r.id,situacion:classification,
        texto:r.body||String(fd.get('nota')||'Clasificada desde Chapa')},{label:'Respuesta clasificada.'}))return;
    }
    await loadFollowup({quiet:true});fuReplyState().selected=null;render();
  }else if(form.matches('[data-fu-manual-reply-form]')){
    const id=String(fd.get('id')||''), body=String(fd.get('texto')||'').trim(),classification=String(fd.get('clase')||'');
    if(!id||!body){toast('Elegí el contacto y copiá su respuesta.',true);return;}
    const hora=scope==='habita'?String(fd.get('hora')||''):'';
    const at=hora?new Date(hora):null;
    const data={op:'reply',inmobiliaria:id,texto:body,...(at&&!Number.isNaN(at.getTime())?{hora:at.toISOString()}:{}),...(classification?{clasificacion:classification,confianza:1}:{})};
    if(!await fuOp(scope,data,{label:'Respuesta registrada.'}))return;
    fuReplyState().manual=false;await loadFollowup({quiet:true});render();
  }
}

  function fuBlockReasons(list) {
    const c = {};
    for (const x of list) { const k = String(x.blocked || '').split(':')[0].split('(')[0].trim(); c[k] = (c[k] || 0) + 1; }
    return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} (${v})`).join(' · ') || 'sin bloqueos';
  }

  function fuChartPeriod() {
  return state.fu.chartPeriod||(state.fu.chartPeriod={preset:'todo',from:'',to:''});
}


  // Historical funnel status, commercial stage and conversation situation
  // are three independent dimensions, also for end-of-day review.
  function fuFunnelReviewList(snap, historical, focus, chart, unit='habita') {
    const turnia=unit==='turnia';
    const n=state.fu.n;
    const chosen=focus?historical.filter(x=>{
      const step=Number(x.step),selected=Number(focus.step);
      if(x.step===null)return false;
      if(focus.mode==='lost')return step===selected&&x.lost===true;
      if(focus.mode==='stayed')return step===selected&&!x.lost;
      if(focus.mode==='advanced')return step>=(selected===chart.length-1?selected:selected+1);
      return step>=selected;
    }):historical;
    const index=new Map([...n.queue,...n.scheduled,...n.blocked,...(n.noInteresados||[])]
      .filter(x=>x.unit===unit).map(x=>[x.id,x]));
    const stages=F.commercialStages(unit,snap).filter(v=>v.technical?.length&&!v.situation);
    const situations=Object.entries(snap.labels?.situations||{});
    const limit=state.fu.funnelReviewLimit||80;
    const cards=chosen.slice(0,limit).map(x=>{
      const current=index.get(x.agencyId);
      const commercial=stages.find(st=>st.technical.includes(current?.stage));
      const technical=current?.stage||'';
      const situation=current?.situation||'';
      const digits=String(x.whatsapp||current?.phone||'').replace(/\D/g,'');
      const webLink=digits.length>=8&&digits.length<=15?'https://web.whatsapp.com/send?phone='+digits:'';
      const step=x.step===null?'Sin registrar':(chart[x.step]?.label||'Sin registrar');
      const stageOpts=stages.map(st=>'<option value="'+esc(st.technical.includes(technical)?technical:st.technical[0])+'" '+(commercial?.key===st.key?'selected':'')+'>'+esc(st.title)+'</option>').join('');
      const situOpts=situations.map(([key,label])=>'<option value="'+esc(key)+'" '+(situation===key?'selected':'')+'>'+esc(label)+'</option>').join('');
      return '<article class="os-fu-funnel-review-item" data-testid="fu-funnel-review-item">'+
        '<header><div><strong>'+esc(x.name||current?.name||(turnia?'Odontólogo':'Inmobiliaria'))+'</strong>'+
        '<span>Estado del embudo: <b>'+esc(step)+'</b>'+(x.lost?' · Perdida':'')+'</span></div>'+
        (webLink?'<a class="btn os-fu-funnel-wa" target="_blank" rel="noopener noreferrer" href="'+esc(webLink)+'">WhatsApp Web ↗</a>':'<span class="os-fu-caption">WhatsApp no disponible</span>')+
        '</header><form data-fu-funnel-review data-fu-review-unit="'+esc(unit)+'" data-fu-review-id="'+esc(x.agencyId)+'" data-fu-review-stage="'+esc(technical)+'" data-fu-review-situation="'+esc(situation)+'">'+
        // Turnia: the stage follows from what the person did (its engine has no manual stage change).
        (turnia?'':'<label>Etapa comercial<select name="etapa" class="input">'+
        '<option value="" '+(!commercial?'selected':'')+'>'+(commercial?'Sin cambio':'Sin etapa asignada')+'</option>'+stageOpts+
        '</select></label>')+'<label>Situación<select name="situacion" class="input">'+
        '<option value="" '+(!situation?'selected':'')+'>Sin clasificar</option>'+situOpts+
        '</select></label><button type="submit" class="btn os-fu-review-save">Guardar cambios</button></form>'+
        (commercial&&current?.stageTitle&&current.stageTitle!==commercial.title?'<small>Actividad actual: '+esc(current.stageTitle)+'</small>':'')+
        '</article>';
    }).join('');
    return '<section class="os-fu-funnel-review" data-testid="fu-funnel-review" aria-label="'+(turnia?'Odontólogos':'Inmobiliarias')+' del embudo">'+
      '<div class="os-fu-funnel-review-heading"><span class="os-kicker">REVISIÓN DE JORNADA</span>'+
      '<h2>'+(turnia?'Odontólogos':'Inmobiliarias')+' · '+int(chosen.length)+'</h2>'+
      '<p>'+(turnia?'Estado alcanzado y situación son campos distintos: el estado sale de lo que hizo cada uno. Guardá las correcciones antes de continuar.':'Estado alcanzado, etapa comercial y situación son campos distintos. Guardá las correcciones antes de continuar.')+'</p></div>'+
      '<div class="os-fu-funnel-review-list">'+(cards||'<p>No hay '+(turnia?'odontólogos':'inmobiliarias')+' para este filtro.</p>')+'</div>'+
      (chosen.length>limit?'<button type="button" class="btn" data-fu="funnel-review-more">Ver '+int(Math.min(80,chosen.length-limit))+' más</button>':'')+
      '</section>';
  }

  // ── Funnel comercial comparado (13/11/2026) ──
  // Barras horizontales: cuántos llegaron a cada paso en el período (por la fecha en que llegaron, de
  // `funnelDates` de cada API) y, punteado, cuántos en el mismo tramo del período anterior. Si la API
  // todavía no manda `funnelDates`, queda el gráfico de columnas de antes (fuNativeChart).
  const FU_FUNNEL_PERIODS=[['semana','Esta semana'],['pasada','Semana pasada'],['acumulado','Acumulado']];
  function fuFunnelWindows(period,now=new Date()) {
  const DAY=86400000,t=now.getTime(),day=new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime();
  const monday=day-((new Date(day).getDay()+6)%7)*DAY;
  const at=(ms)=>dayTime(new Date(ms).toISOString());
  if(period==='pasada')return {cur:[monday-7*DAY,monday],prev:[monday-14*DAY,monday-7*DAY],caption:'vs. la semana anterior completa'};
  if(period==='acumulado')return {cur:[-Infinity,t],prev:[-Infinity,t-7*DAY],caption:`vs. el acumulado de hace una semana (${at(t-7*DAY)})`,open:true};
  return {cur:[monday,t],prev:[monday-7*DAY,t-7*DAY],caption:`vs. la semana pasada hasta ${at(t-7*DAY)}`};
}
  /** La fecha de llegada a cada paso; sin fecha guardada, la del paso siguiente que la tenga («a más tardar»). */
  function fuReachDates(row) {
  const at=Array.isArray(row?.at)?row.at:[],out=[];
  let later=null;
  for(let i=Math.max(at.length-1,Number(row?.step)||0);i>=0;i--){
    const own=Date.parse(at[i]||'');
    if(Number.isFinite(own))later=later===null?own:Math.min(own,later);
    out[i]=later;
  }
  return out;
}
  /** Cuántos llegaron a cada paso en una ventana. `open`: los que llegaron sin fecha conocida cuentan (acumulado). */
  function fuFunnelCounts(dates,steps,[from,to],open=false) {
  return Array.from({length:steps},(_,i)=>dates.filter(d=>i<d.length&&(d[i]===null?open:d[i]>=from&&d[i]<to)).length);
}
  /**
   * La conversión de un paso al siguiente en una ventana: de quienes llegaron al paso anterior dentro de
   * ella, cuántos llegaron a este hasta su cierre (en «Esta semana», hasta ahora; en la anterior, hasta el
   * mismo día y hora). Así las dos ventanas tuvieron el mismo tiempo para avanzar.
   */
  function fuFunnelConversion(dates,i,[from,to],open=false) {
  const base=dates.filter(d=>i-1<d.length&&(d[i-1]===null?open:d[i-1]>=from&&d[i-1]<to));
  const went=base.filter(d=>i<d.length&&(d[i]===null||d[i]<to)).length;
  return {base:base.length,went,rate:base.length?went/base.length:null};
}
  /** «▲ 4 pp», «▼ 5 pp», «= 0 pp» entre dos tasas redondeadas. */
  function fuPointsDelta(cur,prev) {
  if(cur===null||prev===null)return null;
  const d=Math.round(cur*100)-Math.round(prev*100);
  return d>0?{dir:'up',text:`▲ ${d} pp`}:d<0?{dir:'down',text:`▼ ${-d} pp`}:{dir:'flat',text:'= 0 pp'};
}
  function fuFunnelChart(snap, unit='habita') {
  const rows=Array.isArray(snap?.funnelDates)?snap.funnelDates:null,chart=snap?.chart;
  if(!rows||!Array.isArray(chart)||!chart.length)return fuNativeChart(snap,unit);
  const turnia=unit==='turnia',who=turnia?'odontólogos':'inmobiliarias';
  const period=FU_FUNNEL_PERIODS.some(([k])=>k===state.fu.funnelCompare)?state.fu.funnelCompare:'semana';
  const win=fuFunnelWindows(period),labels=chart.map((x,i)=>x.label||`Paso ${i+1}`);
  const dates=rows.map(r=>({id:r.id,d:fuReachDates(r)}));
  const cur=fuFunnelCounts(dates.map(x=>x.d),labels.length,win.cur,win.open);
  const prev=fuFunnelCounts(dates.map(x=>x.d),labels.length,win.prev,win.open);
  const max=Math.max(1,...cur,...prev),focus=state.fu.chartFocus||null;
  const all=dates.map(x=>x.d);
  // Entre cada par de pasos: la conversión del período y la del anterior, con la diferencia en puntos.
  const connector=(i)=>{
    const c=fuFunnelConversion(all,i,win.cur,win.open),p=fuFunnelConversion(all,i,win.prev,win.open);
    if(c.rate===null)return `<li class="os-cmp-conv" data-testid="fu-funnel-conversion" aria-label="${esc(labels[i-1])} a ${esc(labels[i])}: sin base"><span class="os-cmp-conv-arrow" aria-hidden="true">↓</span><span class="os-cmp-conv-none">sin base para comparar</span></li>`;
    const d=fuPointsDelta(c.rate,p.rate);
    return `<li class="os-cmp-conv" data-testid="fu-funnel-conversion" title="${esc(`${int(c.went)} de ${int(c.base)} llegaron a ${labels[i]}`)}"><span class="os-cmp-conv-arrow" aria-hidden="true">↓</span><strong>${Math.round(c.rate*100)}%</strong>
      <span class="os-cmp-conv-was">antes ${p.rate===null?'—':Math.round(p.rate*100)+'%'}${d?`<span class="os-cmp-delta" data-dir="${d.dir}">${esc(d.text)}</span>`:''}</span></li>`;
  };
  const items=labels.map((label,i)=>{
    const d=fuDelta(cur[i],prev[i]),on=focus?.mode==='window'&&focus.step===i;
    return `${i?connector(i):''}<li class="os-cmp-row"><button type="button" class="os-cmp-hit ${on?'is-on':''}" aria-pressed="${on}" data-fu="funnel-window" data-fu-step="${i}" data-testid="fu-funnel-compare-row"
      title="Ver ${turnia?'los':'las'} ${int(cur[i])} que llegaron a ${esc(label)}">
      <span class="os-cmp-top"><b>${i+1}. ${esc(label)}</b><span class="os-cmp-vals"><strong>${int(cur[i])}</strong> vs ${int(prev[i])}${d?`<span class="os-cmp-delta" data-dir="${d.dir}">${esc(d.text)}</span>`:''}</span></span>
      <span class="os-cmp-track"><span class="os-cmp-bar" style="width:${(cur[i]/max*100).toFixed(2)}%"></span>${prev[i]?`<span class="os-cmp-prev" style="width:${(prev[i]/max*100).toFixed(2)}%" aria-hidden="true"></span>`:''}</span>
      </button></li>`;
  }).join('');
  // Tocar un paso lista a quienes llegaron a él en el período (la misma revisión de abajo).
  let review='';
  if(focus?.mode==='window'&&focus.step<labels.length){
    const ids=new Set(dates.filter(x=>{const t=x.d[focus.step];return focus.step<x.d.length&&(t===null?win.open:t>=win.cur[0]&&t<win.cur[1]);}).map(x=>x.id));
    const historical=(snap.chartRows||[]).filter(x=>ids.has(x.agencyId));
    review=fuFunnelReviewList(snap,historical,{step:focus.step,mode:'arrived'},chart,unit);
  }
  return `<section class="os-native-funnel os-cmp-funnel" data-testid="followup-native-funnel" data-period="${period}" aria-label="Funnel comercial">
    <div class="os-native-period os-cmp-period"><nav aria-label="Período del embudo">${FU_FUNNEL_PERIODS.map(([key,label])=>`<button type="button" data-fu="funnel-compare" data-fu-period="${key}" aria-pressed="${period===key}" class="${period===key?'is-on':''}">${esc(label)}</button>`).join('')}</nav></div>
    <p class="os-cmp-caption" data-testid="fu-funnel-compare-caption">${esc(win.caption)}</p>
    <p class="os-cmp-caption" data-testid="fu-funnel-basis">Cuenta a quienes llegaron a cada paso en el período, por la fecha en que llegaron (un saludado hace semanas que habló con Sofi esta semana suma acá). El funnel de ${turnia?'Odontólogos':'Inmobiliarias'} agrupa por la fecha del primer contacto; en «Acumulado» / «Todo» los dos dan lo mismo.</p>
    <div class="os-native-legend"><span><i class="is-went"></i>${period==='pasada'?'Semana pasada':period==='acumulado'?'Hasta hoy':'Esta semana'}</span><span><i class="os-cmp-legend-prev"></i>${period==='pasada'?'Semana anterior':period==='acumulado'?'Hasta hace una semana':'Semana pasada a esta altura'}</span></div>
    <ol class="os-cmp-chart" aria-label="Embudo comercial comparado con el período anterior">${items}</ol>
    ${review}
  </section>`;
}

  function fuNativeChart(snap, unit='habita') {
  const chart=snap?.chart,lostAt=snap?.lostAt,rows=snap?.chartRows;
  const turnia=unit==='turnia',who=turnia?'odontólogos':'inmobiliarias',lostWord=turnia?'perdidos':'perdidas';
  if(!Array.isArray(chart)||!Array.isArray(lostAt)||!Array.isArray(rows))
    return `<div class="os-funnel-note" data-testid="followup-native-chart-unavailable">El embudo histórico original todavía no está disponible en la API. El resumen de etapas y reglas se mantiene debajo.</div>`;
  const period=fuChartPeriod(),focus=state.fu.chartFocus||null;
  // The exact labels and source explanations of Habita's
  // CommercialFunnelChart, not generic "del paso anterior" placeholders.
  // Turnia: its own steps (stepOf in turniasalud followup-stages.ts), from the greeting.
  const stayedLabels=turnia?[
    'Sin demo todavía','No abrieron la demo','Visitaron, sin conversar',
    'Conversaron, sin cuenta','Cuentas sin actividad','Sin pago',
  ]:[
    'Sin interés todavía','Interesados, sin demo','No se enviaron',
    'No abrieron la demo','Visitaron, sin interactuar',
    'Interactuaron, sin cuenta','Cuenta sin uso','Sin suscripción',
  ];
  const previousLabels=turnia?[
    '', 'de los saludados','de las enviadas','de los que la visitaron',
    'de los que conversaron','de las cuentas','de las activas',
  ]:[
    '', 'de los contactados','de los interesados','de las creadas',
    'de las enviadas','de las visitadas','de las que interactuaron',
    'de las cuentas creadas','de las cuentas activas',
  ];
  const counts=chart.map(x=>Number(x.count)||0),max=Math.max(0,...counts);
  const below=counts.filter(n=>n>0&&n<=max*.3),limit=below.length?Math.max(...below)*1.25:max;
  const broken=max>0&&limit<max/3;
  const height=n=>{
    if(n<=0||max<=0)return 0;
    if(!broken)return 100*n/max;
    if(n<=limit)return n/limit*78;
    return 78+22*Math.log(n/limit)/Math.log(max/limit);
  };
  const segment=(i,mode,count,label,style,extra='')=>{
    if(count<=0)return '';
    const selected=focus?.step===i&&focus.mode===mode;
    return `<button type="button" class="os-native-segment is-${mode} ${selected?'is-on':''} ${extra}" style="${style}" data-fu="funnel-select" data-fu-step="${i}" data-fu-mode="${mode}"
      aria-label="${int(count)} ${esc(label)}. Ver ${who}" aria-pressed="${selected}" title="${int(count)} · ${esc(label)}">${int(count)}</button>`;
  };
  const picks=chart.map((x,i)=>{
    const count=Number(x.count)||0,last=i===chart.length-1,next=Number(chart[i+1]?.count||0);
    const advanced=last?count:next,lost=last?0:Number(lostAt[i]||0),stayed=Math.max(0,count-advanced-lost);
    const full=height(count),went=height(advanced),rest=Math.max(0,full-went);
    const selected=focus?.step===i&&focus.mode==='arrived';
    const label=x.label||`Paso ${i+1}`;
    return `<li class="os-native-step">
      <button type="button" class="os-native-step-top ${selected?'is-on':''}" aria-pressed="${selected}" data-fu="funnel-select" data-fu-step="${i}" data-fu-mode="arrived"
        title="Ver ${turnia?'los':'las'} ${int(count)} que llegaron a ${esc(label)}"><strong>${int(count)}</strong><small>${i===0?'Base del período':x.ofPrevious==null?'—':`${int(x.ofPrevious)}% ${esc(previousLabels[i]||'del paso anterior')}`}</small></button>
      <div class="os-native-step-plot">
        ${count?`<div class="os-native-bar ${broken&&count>limit?'is-broken':''}" style="height:max(${full.toFixed(3)}%,${(stayed>0?1:0)+(lost>0?1:0)+(advanced>0?1:0)*24}px)">
          ${segment(i,'stayed',stayed,`se quedaron en ${label}`,`flex-grow:${stayed+lost?(rest*stayed/(stayed+lost)).toFixed(3):0}`)}
          ${segment(i,'lost',lost,`se perdieron en ${label}`,`flex-grow:${stayed+lost?(rest*lost/(stayed+lost)).toFixed(3):0}`)}
          ${broken&&count>limit&&(stayed>0||lost>0)&&advanced>0?'<span class="os-native-break" aria-hidden="true"></span>':''}
          ${segment(i,'advanced',advanced,last?'clientes pagos':`pasaron a ${chart[i+1]?.label||'el siguiente paso'}`,`flex-grow:${Math.max(1,went).toFixed(3)}`,last?'is-last':'')}
        </div>`:'<span class="os-native-zero"></span>'}
      </div><div class="os-native-step-label"><b>${i+1}. ${esc(label)}</b>
        ${last?'<small class="is-went">Clientes pagos</small>':stayed>0?`<small class="is-stayed">${int(stayed)} ${esc((stayedLabels[i]||'sin avanzar').toLocaleLowerCase('es-AR'))}</small>`:(!lost?'<small>&nbsp;</small>':'')}
        ${lost?`<small class="is-lost">${int(lost)} ${lostWord}</small>`:''}
      </div></li>`;
  }).join('');
  return `<section class="os-native-funnel" data-testid="followup-native-funnel">
    <div class="os-native-head"><div><h2>Funnel comercial</h2><p>Cada paso cuenta ${turnia?'los odontólogos que llegaron':'las inmobiliarias que llegaron'} hasta ahí. El % compara con el paso anterior.</p></div>
      <div class="os-native-period"><span>PERÍODO</span><nav aria-label="Período del embudo">${[['hoy','Hoy'],['7','7 días'],['30','30 días'],['mes','Este mes'],['todo','Todo']].map(([key,label])=>`<button type="button" data-fu="funnel-period" data-fu-period="${key}" class="${period.preset===key&&!period.from&&!period.to?'is-on':''}">${label}</button>`).join('')}</nav>
        <form data-fu-chart-range><label>Desde <input class="input" type="date" name="desde" value="${esc(period.from||'')}"></label>
          <label>Hasta <input class="input" type="date" name="hasta" value="${esc(period.to||'')}"></label>
          <button class="btn small" type="submit">APLICAR</button></form></div></div>
    <div class="os-native-legend"><span><i class="is-went"></i>Pasaron al paso siguiente</span>
      <span><i class="is-stayed"></i>Se quedaron (seguimiento)</span><span><i class="is-lost"></i>${turnia?'Perdidos (cerrados)':'Perdidas (no interesadas)'}</span></div>
    <div class="os-native-chart-scroll"><ol class="os-native-chart ${turnia?'is-turnia':''}" aria-label="Embudo comercial histórico">${picks}</ol></div>
    ${turnia?`<p class="os-native-note">Tocá una parte de una barra para ver sus odontólogos: lo verde pasó al paso siguiente; lo naranja se quedó ahí; lo gris se perdió (no le interesa, sin WhatsApp o pidió la baja). Una barra cortada no está a escala por encima del corte, para que se vean los pasos chicos. Cuenta a los saludados en el período (por la fecha del saludo), con las definiciones del embudo de Turnia: cada paso cuenta a quien llegó ahí o más lejos.</p>`:`<p class="os-native-note">Tocá una parte de una barra para ver sus inmobiliarias: lo verde pasó al paso siguiente; lo naranja se quedó ahí; lo gris se perdió (no interesadas). Una barra cortada no está a escala por encima del corte, para que se vean los pasos chicos. Los dos primeros pasos salen de la columna «Estado» de la planilla de prospección (se sincroniza cada hora) y el período los cuenta por la fecha del primer contacto; una inmobiliaria con demo cuenta también en esos pasos. «Con interacción» incluye descargas e imágenes generadas en la demo; «Cuenta con interacción»: la cuenta subió o importó una propiedad, o generó una imagen. Un envío a un número incorrecto o sin WhatsApp no cuenta como contacto. Las inmobiliarias de prueba (QA) no cuentan.</p>`}
    ${fuFunnelReviewList(snap,rows,focus,chart,unit)}
  </section>`;
}

  // ─── Leads: dónde está cada lead hoy, por qué no sale y qué reglas dejaron de salir ───
  // La vista la arma cada app (habita.: amoblaia src/lib/followup/leads.ts); prospecting/followup.js
  // la pone en una sola forma. Acá solo se mira y se filtra: tomar o retomar usa las mismas ops.
  const LEAD_TONE={lista:'is-ready',tomada:'is-ready',programada:'is-later',reprogramada:'is-later',equipo:'is-team',respuesta:'is-team',bloqueada:'is-bad',hecha:'is-done',sin_accion:'is-done'};
  function fuLeads(){
    const scope=fuScope();
    if(scope==='todas')return `<section class="card glass"><p>Elegí habita. o Turnia para ver sus leads.</p></section>`;
    const L=F.leads(state.fu.n,scope),snap=state.fu.n.units[scope];
    if(!L)return `<section class="card glass"><p>Los leads de ${esc(fuName(scope))} no están disponibles.</p></section>`;
    const sit=(k)=>(snap.labels?.situations||{})[k]||k||'—';
    const stageTitle=(k)=>L.stages.find(s=>s.key===k)?.title||k;
    const stageIdx=(k)=>L.stages.findIndex(s=>s.key===k);
    const pick=L.stages.find(s=>s.key===state.fu.leadsStage)||L.stages.find(s=>F.LEAD_STUCK.some(x=>s.states[x]))||L.stages[0];
    const filter=state.fu.leadsState||'';
    const daysTxt=(d)=>d==null?'':d<=1?'desde hoy':`hace ${int(d)} días`;
    const lastTxt=(iso)=>{if(!iso)return 'nunca';const d=Math.round((Date.now()-Date.parse(iso))/86400000);return `${dayTime(iso)} · ${d<=0?'hoy':d===1?'ayer':`hace ${d} días`}`;};
    const alertRule=(k)=>L.alerts.find(a=>a.kind==='regla'&&a.ruleKey===k);
    const statesLine=(st)=>F.LEAD_STATES.filter(k=>st[k]).map(k=>`${int(st[k])} ${esc(F.LEAD_STATE_LABEL[k].toLowerCase())}`).join(' · ');
    const alerts=L.alerts.map(a=>a.kind==='regla'
      ?`<li><button type="button" class="os-leads-alert is-bad" data-fu="leads-pick" data-fu-stage="${esc(a.stage)}" data-fu-state="trabados">
          <span><b>${esc(a.name)}</b> no sale ${a.days==null?'desde que existe':`hace ${int(a.days)} días`}</span>
          <small>${esc(stageTitle(a.stage))}: ${int(a.pending)} leads esperándola · ${statesLine(a.states)}</small></button></li>`
      :`<li><button type="button" class="os-leads-alert is-warn" data-fu="leads-pick" data-fu-stage="${esc(a.stage)}" data-fu-state="lista">
          <span><b>${int(a.count)} ${a.count===1?'lista':'listas'} sin mandar</b> en ${esc(stageTitle(a.stage))}</span>
          <small>La más vieja lleva ${int(a.oldest)} días lista y nadie la ejecutó.</small></button></li>`).join('');
    const bar=(s)=>{const tot=s.count||0;return `<span class="os-leads-bar" aria-hidden="true">${F.LEAD_STATES.filter(k=>s.states[k]).map(k=>`<i class="${LEAD_TONE[k]}" style="width:${(s.states[k]/tot)*100}%"></i>`).join('')}</span>`;};
    const cards=L.stages.map((s,i)=>{
      const stuck=F.LEAD_STUCK.reduce((n,k)=>n+(s.states[k]||0),0);
      const rules=(s.rules||[]).filter(r=>r.enabled).map(r=>`<li class="${alertRule(r.key)?'is-bad':''}"><span>${esc(r.name)}</span><small>${esc(lastTxt(r.lastSentAt))}</small></li>`).join('');
      return `<button type="button" class="os-leads-stage ${s.key===pick.key?'is-on':''} ${(s.rules||[]).some(r=>alertRule(r.key))?'has-alert':''}" aria-pressed="${s.key===pick.key}" data-fu="leads-stage" data-fu-stage="${esc(s.key)}">
        <span class="os-kicker">ETAPA ${i+1}</span><strong>${esc(s.title)}</strong>
        <span class="os-leads-count">${int(s.count)}</span>${bar(s)}
        <small>${s.count?statesLine(s.states):'Nadie en esta etapa'}</small>
        ${i>0?`<small class="os-leads-progress">Ya: ${esc(L.stages[i-1].goal||'')} · Falta: ${esc(s.goal||'')}</small>`:''}
        ${stuck?`<span class="os-leads-stuck">${int(stuck)} ${stuck===1?'trabado':'trabados'}</span>`:''}
        ${rules?`<ul class="os-leads-rules" aria-label="Reglas de la etapa">${rules}</ul>`:''}
      </button>`;}).join('');
    const own=L.rows.filter(r=>r.stage===pick.key);
    const shown=own.filter(r=>!filter||(filter==='trabados'?F.LEAD_STUCK.includes(r.state):r.state===filter))
      .sort((a,b)=>F.LEAD_STATES.indexOf(a.state)-F.LEAD_STATES.indexOf(b.state)||(b.days||0)-(a.days||0));
    const chips=[['','Todos',own.length],['trabados','Trabados',own.filter(r=>F.LEAD_STUCK.includes(r.state)).length],
      ...F.LEAD_STATES.filter(k=>pick.states[k]).map(k=>[k,F.LEAD_STATE_LABEL[k],pick.states[k]])]
      .map(([k,l,c])=>`<button type="button" class="btn small ${filter===k?'primary':''}" aria-pressed="${filter===k}" data-fu="leads-state" data-fu-state="${esc(k)}">${esc(l)} · ${int(c)}</button>`).join('');
    const app=unitOf(scope)?.appUrl?new URL(unitOf(scope).appUrl).origin:'';
    const idx=stageIdx(pick.key);
    const action=(r)=>(r.createDemo&&r.state!=='hecha'?fuCreateDemoButton(scope,r.createDemo,{small:true,testid:'leads-create-demo'}):'')+action0(r);
    const action0=(r)=>r.state==='lista'&&r.queued&&!r.createDemo?`<button type="button" class="btn small primary" data-fu="claim" data-fu-key="${esc(r.key)}">Tomarla</button>`
      :scope==='habita'&&r.state==='equipo'&&/^Pasada a/.test(r.reason)?`<button type="button" class="btn small" data-fu="leads-retake" data-fu-id="${esc(r.agencyId)}" data-fu-name="${esc(r.name)}">Retomar</button>`
      :scope==='habita'&&app?`<a class="btn small" href="${esc(`${app}/admin/inmobiliarias/${r.agencyId}`)}" target="_blank" rel="noopener">Ver ficha</a>`:'';
    const rows=shown.slice(0,200).map(r=>`<tr data-lead="${esc(r.agencyId)}">
      <th scope="row">${esc(r.name)}${r.days!=null?`<small>${esc(F.LEAD_STATE_LABEL[r.state])} ${esc(daysTxt(r.days))}</small>`:''}</th>
      <td><span class="os-leads-pill ${LEAD_TONE[r.state]}">${esc(r.state==='equipo'&&r.who?`Esperando a ${r.who}`:F.LEAD_STATE_LABEL[r.state])}</span></td>
      <td>${esc(r.reason||'')}</td>
      <td>${esc(sit(r.situation))}</td>
      <td>${idx>0?`${esc(L.stages[idx-1].goal||'')} ✓<br><small>falta ${esc(pick.goal||'')}</small>`:'<small>Sin contactar</small>'}</td>
      <td>${r.lastRule?`${esc(r.lastRule.label)}<br><small>${esc(lastTxt(r.lastRule.at))}${r.lastRule.stage!==r.stage?` · en ${esc(stageTitle(r.lastRule.stage))}`:''}</small>`:L.complete?'<small>Ninguna todavía</small>':'<small>—</small>'}</td>
      <td>${esc(r.next||'—')}</td>
      <td>${action(r)}</td></tr>`).join('');
    return `<section class="hero"><div><span class="eyebrow">${esc(fuName(scope).toUpperCase())} / LEADS</span><h1>Dónde está cada lead hoy.</h1>
      <p>Cuántos hay en cada etapa, en qué estado de la cola están, por qué no salen y qué reglas activas dejaron de ejecutarse.</p></div></section>
      ${L.complete?'':`<div class="notice glass" role="status"><span class="badge off">PARCIAL</span><span>${esc(fuName(scope))} todavía no manda la lista completa de leads: se ven solo los pendientes de la cola, sin días en el estado ni la última regla ejecutada.</span></div>`}
      ${alerts?`<section class="card glass os-leads-alerts" data-testid="leads-alerts" aria-labelledby="leads-alerts-h"><h2 id="leads-alerts-h">Para revisar</h2><ul>${alerts}</ul></section>`:L.complete?`<div class="notice glass" role="status" data-testid="leads-alerts-ok"><span class="badge">OK</span><span>Todas las reglas activas con leads salieron en los últimos ${int(L.staleDays)} días.</span></div>`:''}
      <div class="os-leads-legend" aria-label="Estados">${['lista','programada','equipo','bloqueada','hecha'].map(k=>`<span><i class="${LEAD_TONE[k]}"></i>${esc(F.LEAD_STATE_LABEL[k])}</span>`).join('')}</div>
      <div class="os-leads-stages" data-testid="leads-stages">${cards}</div>
      <section class="card glass os-leads-detail" data-testid="leads-detail" aria-labelledby="leads-detail-h">
        <div class="os-leads-detail-head"><div><span class="os-kicker">DETALLE</span><h2 id="leads-detail-h">${esc(pick.title)} · ${int(pick.count)}</h2></div><div class="btns">${chips}</div></div>
        ${shown.length?`<div class="os-leads-table"><table><thead><tr><th scope="col">${esc(scope==='turnia'?'Consultorio':'Inmobiliaria')}</th><th scope="col">Estado</th><th scope="col">Por qué</th><th scope="col">Situación</th><th scope="col">Avance</th><th scope="col">Última regla ejecutada</th><th scope="col">Próxima acción</th><th scope="col"><span class="sr">Acción</span></th></tr></thead><tbody>${rows}</tbody></table></div>${shown.length>200?`<p class="sub">Se muestran 200 de ${int(shown.length)}.</p>`:''}`:'<p class="sub">No hay leads con ese filtro.</p>'}
      </section>`;
  }

  function fuPipeline() {
  const n=state.fu.n, scope=fuScope();
  if(scope==='todas'){
    const cards=units().filter(u=>n.units[u.id]).map(u=>{
      const stages=F.commercialStages(u.id,n.units[u.id]);
      const live=F.summary(n,u.id);
      return `<button type="button" class="os-business-card" data-business="${u.id}" data-goto="${u.id}" data-view-to="pipeline">
        <div class="os-business-head"><span class="os-kicker">EMBUDO ${esc(u.name.toUpperCase())}</span><span class="os-tag">${int(live.ready)} LISTAS</span></div><h2>${esc(u.name)}</h2>
        <p>${stages.length} etapas comerciales con sus definiciones de conversión independientes.</p>
        <div class="os-business-metrics"><div><strong>${int(stages[0]?.reached||0)}</strong><small>Inicio</small></div>
        <div><strong>${int(stages.reduce((s,x)=>s+x.waiting,0))}</strong><small>En etapas</small></div>
        <div><strong>${int(live.blocked)}</strong><small>Bloqueadas</small></div></div>
      </button>`;
    }).join('');
    return `<section class="hero"><div><span class="eyebrow">GENERAL / EMBUDOS</span><h1>El recorrido de cada negocio.</h1><p>Seleccioná un negocio para ver sus etapas, situaciones, reglas y contactos. No se agregan tasas de conversión incompatibles.</p></div></section><div class="os-business-cards">${cards}</div>`;
  }
  const snap=n.units[scope];
  if(!snap)return `<section class="card glass"><p>El embudo de ${esc(fuName(scope))} no está disponible.</p></section>`;
  // Habita's native "Embudo" contains the historical nine-step chart.
  // The secondary generic stages/rules board was an extra Chapa invention,
  // so omit it here and keep it for Turnia only.
  if(scope==='habita')return fuFunnelChart(snap,'habita');
  // Turnia: the same «Funnel comercial» as habita., with its own steps, once its API sends the chart.
  if(scope==='turnia'&&Array.isArray(snap.chart)&&Array.isArray(snap.lostAt)&&Array.isArray(snap.chartRows))return fuFunnelChart(snap,'turnia');
  const stages=F.commercialStages(scope,snap);
  const customStageKeys=new Set((snap.catalog?.stages||[]).map(x=>x.key));
  const commercialStages=stages.filter(x=>!customStageKeys.has(x.key));
  const customStages=stages.filter(x=>customStageKeys.has(x.key));
  const selected=stages.find(s=>s.key===state.fu.pipelineStage)||stages[0];
  const tech=(selected?.technical||[]).includes(state.fu.technicalStage)?state.fu.technicalStage:null;
  const activeTech=tech||selected?.technical?.[0]||null;
  const selectedSituation=state.fu.pipelineSituation||selected?.situation||null;
  const all=[...n.queue,...n.scheduled,...n.blocked].filter(x=>x.unit===scope);
  const matchStage=x=>selected?.technical?.includes(x.stage)&&(!selected.situation||selected.situation===x.situation);
  const situationRows=all.filter(matchStage);
  const canonical=Object.entries(snap.labels?.situations||{});
  const hidden=(snap.catalog?.overrides||[]).filter(o=>o.commercial_stage===selected?.key&&o.removed);
  const situations=canonical.filter(([key])=>!hidden.some(h=>h.key===key)).map(([key,label])=>({key,label}));
  const custom=(snap.catalog?.states||[]).filter(s=>s.active&&s.commercial_stage===selected?.key).map(s=>({key:s.key,label:s.label}));
  situations.push(...custom);
  const rows=F.filter(all.filter(x=>matchStage(x)&&(!tech||x.stage===tech)&&
    (!selectedSituation||x.situation===selectedSituation||x.catalogSituation===selectedSituation||x.productSituations?.includes(selectedSituation))),
    {...state.fu.f,unit:scope});
  const own=F.ruleRows(scope,snap).filter(r=>selected?.technical?.includes(r.stage)&&(!tech||r.stage===tech));
  const versions=F.versionRows(scope,snap);
  const activeVersions=(stage,action)=>versions.filter(v=>v.stage===stage && v.action===action);
  const selectedTechnical=snap.stages?.find(x=>x.key===activeTech);
  return `<section class="hero"><div><span class="eyebrow">${esc(fuName(scope).toUpperCase())} / EMBUDO</span><h1>Etapas y decisiones.</h1><p>La misma lectura del Follow-up de Habita: elegí una etapa y revisá sus pasos, situaciones, reglas y prospectos, sin cambiar la lógica del motor.</p></div></section>
    ${scope==='habita'?fuFunnelChart(snap,'habita'):''}
    <section class="card glass" data-testid="followup-funnel"><div class="os-funnel-title"><div><span class="os-kicker">EMBUDO COMERCIAL</span><h2>${esc(fuName(scope))} · ${stages.length} etapas</h2></div><button type="button" class="btn small" data-view="etapas">ETAPAS Y SITUACIONES →</button></div>
    <div class="os-fu-stage-grid" data-testid="followup-funnel-stages">
      ${commercialStages.map(s=>`<button type="button" class="os-fu-stage is-${esc(s.key)} ${selected?.key===s.key?'is-on':''}" aria-pressed="${selected?.key===s.key}" data-fu="pipeline-stage" data-fu-stage="${esc(s.key)}"><span class="os-fu-stage-icon">${fuStageGlyph(s.key)}</span><span class="os-fu-stage-label">${esc(s.title.toUpperCase())}</span><strong>${int(s.waiting)}</strong></button>`).join('')}
    </div>
    ${customStages.length?`<div class="os-fu-chipbar" data-testid="followup-funnel-custom-stages"><strong>ETAPAS PERSONALIZADAS</strong><div class="os-fu-chips">
      ${customStages.map(s=>`<button type="button" aria-pressed="${selected?.key===s.key}" class="${selected?.key===s.key?'is-on':''}" data-fu="pipeline-stage" data-fu-stage="${esc(s.key)}">${esc(s.title)} <b>${int(s.waiting)}</b></button>`).join('')}
    </div></div>`:''}
    ${selected?.technical?.length>1?`<div class="os-fu-chipbar" data-testid="followup-funnel-substages"><strong>ETAPA TÉCNICA</strong><div class="os-fu-chips">
      <button type="button" class="${!tech?'is-on':''}" data-fu="pipeline-technical" data-fu-stage="">Todas <b>${int(selected.waiting)}</b></button>
      ${selected.technical.map(key=>{const s=snap.stages.find(x=>x.key===key);return `<button type="button" class="${tech===key?'is-on':''}" data-fu="pipeline-technical" data-fu-stage="${esc(key)}">${esc(s?.title||key)} <b>${int(s?.waiting||0)}</b></button>`}).join('')}
    </div></div>`:''}
    <div class="os-fu-chipbar"><strong>SITUACIÓN</strong><div class="os-fu-chips">
      <button class="${!selectedSituation?'is-on':''}" data-fu="pipeline-situation" data-fu-situation="">Todas <b>${int(situationRows.length)}</b></button>
      ${situations.map(s=>`<button type="button" class="${selectedSituation===s.key?'is-on':''}" data-fu="pipeline-situation" data-fu-situation="${esc(s.key)}">${esc(s.label)}
        <b>${int(situationRows.filter(x=>x.situation===s.key||x.catalogSituation===s.key||x.productSituations?.includes(s.key)).length)}</b></button>`).join('')}
    </div></div>
    <div class="os-fu-banner"><strong>${esc(selected?.title||'')}</strong><span>${int(selected?.waiting||0)} EN LA ETAPA · ${activeTech?'OBJETIVO: '+esc(selectedTechnical?.goal||'siguiente paso'):'SIN PASO PENDIENTE'}</span><button class="btn small" data-view="secuencias">EDITAR REGLAS →</button></div>
    <div class="os-fu-rules">
      ${own.map(r=>{
        const vv=activeVersions(r.stage,r.raw?.action||'principal'),active=vv.find(v=>v.status==='active'),test=vv.find(v=>v.status==='test');
        return `<div class="os-fu-rule"><small>${esc(r.when)} · ${esc(r.wait)}</small><strong>${esc(r.action)}</strong><span>${active?'V'+int(active.version)+' ACTIVA':'SIN VERSIÓN ACTIVA'}${r.enabled?'':' · REGLA APAGADA'}</span>
          <div><b>${active?pct(active.rate):'—'}</b> AVANZARON · ${int(active?.executed||0)} EJECUCIONES ${test?'<span class="os-tag">A/B</span>':''}</div></div>`;
      }).join('')||'<p class="os-fu-caption">No hay reglas configuradas en esta etapa.</p>'}
    </div></section>
    <section class="card glass os-fu-tablecard"><div class="os-fu-tablehead"><div><span class="os-kicker">CONTACTOS EN ESTA ETAPA</span><h2>${int(rows.length)} ${scope==='habita'?'inmobiliarias':'contactos'} con seguimiento</h2></div><button type="button" class="btn small" data-view="hoy">IR A LA COLA →</button></div>
    ${fuToolbar()}
    <div class="table-wrap"><table class="os-fu-table"><thead><tr><th>SCORE</th><th>CONTACTO</th><th>CIUDAD</th><th>SITUACIÓN</th><th>PRÓXIMA ACCIÓN</th><th>ÚLTIMA ACCIÓN</th><th>WHATSAPP</th><th>PRIORIDAD</th><th></th></tr></thead>
    <tbody>${rows.slice(0,100).map(x=>fuQueueTableRow(x)).join('')||'<tr><td colspan="9" class="empty">No hay contactos con seguimiento vigente en este filtro.</td></tr>'}</tbody></table></div>
    <div class="os-fu-mobile-list" data-testid="fu-mobile-funnel-list">${rows.slice(0,100).map(x=>fuQueueMobileCard(x)).join('')||'<p class="os-fu-mobile-empty">No hay contactos con seguimiento vigente en este filtro.</p>'}</div>
    ${rows.length>100?'<p class="os-fu-caption" style="padding:12px">Se muestran 100. Usá Prospectos para consultar la lista completa.</p>':''}</section>`;
}

  function fuProspectos() {
    const pu = poolUnit();
    if (pu && !state.demo) return renderPool(pu);
    if (fuScope() === 'turnia' && !state.demo) return fuTurniaProspectos();
    const n = state.fu.n;
    const f = state.fu.f;
    const scope = fuScope(), q = fuQueueState(), tagged = scope === 'turnia';
    const loose = F.filter([...n.queue, ...n.scheduled, ...n.blocked], { ...f, unit: scope });
    // Turnia: el mismo selector de rubro y SDR que arriba de la cola (y la misma elección).
    const all = tagged ? loose.filter((x) => fuTagOk(x, q)) : loose;
    const shown = state.more['fu-prospectos'] ? all.length : 100;
    const tags = (x) => fuTags(x) || {}, rubroName = (k) => (unitOf('turnia').rubros.find(([r]) => r === k) || [, '—'])[1], sdrName = (k) => (unitOf('turnia').sdrs.find(([r]) => r === k) || [, '—'])[1];
    return `<section class="hero"><div><span class="eyebrow">Prospectos</span><h1>${int(all.length)} en seguimiento</h1><p>Todos los que tienen una próxima acción en algún producto. Tocá uno para ver su contexto, su historia y lo que se puede hacer.</p></div></section>
      ${fuToolbar()}
      ${tagged ? `<div class="os-fu-queue-topfilters" data-testid="fu-prospectos-topfilters">${fuTagBars(q, loose, 'prospectos')}</div>` : ''}
      <section class="card glass"><div class="table-wrap"><table><thead><tr><th>Prospecto</th><th>Producto</th>${tagged ? '<th>Rubro</th><th>SDR</th>' : ''}<th>Responsable</th><th>Etapa</th><th>Situación</th><th>Próxima acción</th><th>Prioridad</th><th>Último contacto</th><th>Estado</th></tr></thead><tbody>
      ${all.slice(0, shown).map((x) => `<tr data-fu-open="${esc(x.key)}" tabindex="0" style="cursor:pointer"><td><strong>${esc(x.name)}</strong>${x.sub && x.sub !== x.name ? `<div class="sub">${esc(x.sub)}</div>` : ''}</td><td>${esc(fuName(x.unit))}</td>${tagged ? `<td>${esc(rubroName(tags(x).rubro))}</td><td>${esc(sdrName(tags(x).sdr))}</td>` : ''}<td>${esc(x.owner || '—')}</td><td>${esc(x.stageTitle)}</td><td>${esc(x.situationLabel)}</td><td>${esc(x.action || x.actionReason || '—')}</td><td>${esc(F.PRIORITY_LABEL[x.priority])}</td><td>${esc(ago(x.since) || '—')}</td><td>${x.claim ? `Lo tiene ${esc(x.claim.by)}` : x.blocked ? `<span style="color:var(--bad-text)">${esc(x.blocked)}</span>` : x.dueAt ? `Sale ${esc(dayTime(x.dueAt))}` : 'Lista'}</td></tr>`).join('') || `<tr><td colspan="${tagged ? 11 : 9}" class="empty">Sin resultados.</td></tr>`}
      </tbody></table></div>${all.length > shown ? `<div style="text-align:center;padding:8px"><button class="btn small" type="button" data-more-block="fu-prospectos">Ver los ${int(all.length - shown)} restantes</button></div>` : ''}</section>`;
  }

  // Prospectos de Turnia (02/12/2026): toda su base (?vista=filas), no solo lo que ya tiene una tarea en la
  // cola. La cola la arma Turnia y no mete a todos los nuevos a la vez, así que los ~100 que sumó Axel no se
  // veían. Cada cuenta dice si está en la cola (lista, programada o bloqueada y por qué) o todavía no.
  const FU_TP_STATES=[['','Todas'],['sin_contactar','Sin contactar'],['en_cola','En la cola'],['fuera','Fuera de la cola']];
  function fuTurniaProspectos() {
    const u=unitOf('turnia'),q=fuQueueState(),n=state.fu.n,d=state.data.turnia;
    const accounts=d?.accounts||null;
    if(!accounts&&!d?.loading&&!d?.error&&!unitRequests.has('turnia'))setTimeout(()=>loadUnit('turnia',{quiet:true,noSync:true}).then(()=>{if(state.unit==='turnia'&&state.view==='prospectos')render();}).catch(()=>{}),0);
    const hero=(title,sub)=>`<section class="hero"><div><span class="eyebrow">Prospectos · Turnia</span><h1>${title}</h1><p>${sub}</p></div></section>`;
    if(!accounts){
      if(d?.error)return hero('No pudimos traer la base de Turnia',esc(d.error))+'<section class="card glass"><button class="btn primary" type="button" data-fu="tp-reload">REINTENTAR</button></section>';
      return hero('Cargando la base de Turnia…','Traemos todas las cuentas de su panel (Prospección), no solo las que ya están en la cola.');
    }
    const items=[...(n?.queue||[]),...(n?.scheduled||[]),...(n?.blocked||[])].filter(x=>x.unit==='turnia');
    const byAcc=new Map();
    for(const x of items){const a=fuIndexedAccount(x,accounts);if(a&&!byAcc.has(a.id))byAcc.set(a.id,x);}
    const tp=state.fu.tp||(state.fu.tp={status:'',q:''});
    const needle=C.norm(tp.q||'');
    const rows=accounts.map(a=>{
      const item=byAcc.get(a.id)||null;
      const status=a.stage==='por_contactar'&&!item?'sin_contactar':item?'en_cola':'fuera';
      return {a,item,status,rubro:u.rubroOf(a),sdr:u.sdrOf(a)};
    });
    const ok=(r,skip)=>(skip==='rubro'||!q.rubro||r.rubro===q.rubro)&&(skip==='sdr'||!q.sdr||r.sdr===q.sdr)&&(skip==='status'||!tp.status||r.status===tp.status||(tp.status==='sin_contactar'&&r.a.stage==='por_contactar'))
      &&(!needle||C.norm([r.a.name,r.a.org,r.a.zone,r.a.phone,r.a.campaign,r.a.source].join(' ')).includes(needle));
    const list=rows.filter(r=>ok(r));
    const order={sin_contactar:0,en_cola:1,fuera:2};
    list.sort((x,y)=>order[x.status]-order[y.status]||String(x.a.name||'').localeCompare(String(y.a.name||''),'es'));
    const shown=state.more['fu-prospectos']?list.length:100;
    const count=(kind,key)=>rows.filter(r=>ok(r,kind)&&r[kind]===key).length;
    const bar=(kind,label,options)=>`<div class="os-fu-executor-bar os-fu-tag-bar" role="group" aria-label="${label}" data-testid="fu-prospectos-${kind}">
      <span class="os-fu-tag-label">${label}</span>
      ${[['','Todos'],...options].map(([k,l])=>[k,l,k?count(kind,k):rows.filter(r=>ok(r,kind)).length]).filter(([k,,c])=>!k||c>0||q[kind]===k||kind==='rubro')
        .map(([k,l,c])=>`<button type="button" data-fu="tag-${kind}" data-fu-tag="${k}" aria-pressed="${(q[kind]||'')===k}" class="${(q[kind]||'')===k?'is-on':''}">${esc(l)} <b>${int(c)}</b></button>`).join('')}
    </div>`;
    const stateChip=FU_TP_STATES.map(([k,l])=>{const c=k?rows.filter(r=>ok(r,'status')&&(r.status===k||(k==='sin_contactar'&&r.a.stage==='por_contactar'))).length:rows.filter(r=>ok(r,'status')).length;
      return `<button type="button" data-fu="tp-status" data-fu-tag="${k}" aria-pressed="${tp.status===k}" class="${tp.status===k?'is-on':''}">${esc(l)} <b>${int(c)}</b></button>`;}).join('');
    const rubroName=(k)=>(u.rubros.find(([r])=>r===k)||[,'—'])[1],sdrName=(k)=>(u.sdrs.find(([r])=>r===k)||[,'—'])[1];
    const where=(r)=>!r.item?(r.status==='sin_contactar'?'<span class="badge plain">Todavía no entró</span>':'—')
      :r.item.claim?`Lo tiene ${esc(r.item.claim.by)}`:r.item.blocked?`<span style="color:var(--bad-text)">${esc(r.item.blocked)}</span>`:r.item.dueAt?`Sale ${esc(dayTime(r.item.dueAt))}`:'<span class="badge live">Lista</span>';
    const total=rows.length,fresh=rows.filter(r=>r.a.stage==='por_contactar').length,inQueue=rows.filter(r=>r.item).length;
    return `${hero(`${int(list.length)} prospecto${list.length===1?'':'s'}`,`Toda la base de Turnia: ${int(total)} cuentas, ${int(fresh)} sin contactar y ${int(inQueue)} con una tarea en la cola. La cola la arma Turnia y suma a los nuevos de a poco (según su cupo del día); los que todavía no entraron figuran como «Todavía no entró».`)}
      <div class="os-fu-queue-topfilters" data-testid="fu-prospectos-topfilters">
        <div class="os-fu-tag-bars" data-testid="fu-prospectos-tags">${bar('rubro','Rubro',u.rubros)}${bar('sdr','SDR',u.sdrs)}</div>
        <div class="os-fu-period-bar" role="group" aria-label="Estado" data-testid="fu-prospectos-status">${stateChip}</div>
        <div class="os-fu-queue-compact-search" style="max-width:420px"><input class="input" type="search" data-fu-tp-search value="${esc(tp.q||'')}" placeholder="Buscar por nombre, zona, lista o teléfono" aria-label="Buscar prospecto"></div>
      </div>
      <section class="card glass"><div class="table-wrap"><table data-testid="fu-turnia-prospectos"><thead><tr><th>Prospecto</th><th>Rubro</th><th>SDR</th><th>Zona</th><th>Lista</th><th>Etapa</th><th>En la cola</th><th>Último contacto</th></tr></thead><tbody>
      ${list.slice(0,shown).map(r=>`<tr ${r.item?`data-fu-open="${esc(r.item.key)}"`:`data-open-account="${esc(r.a.id)}"`} tabindex="0" style="cursor:pointer" data-testid="fu-turnia-prospecto" data-status="${r.status}"><td><strong>${esc(r.a.name||r.a.org||r.a.id)}</strong>${r.a.org&&r.a.org!==r.a.name?`<div class="sub">${esc(r.a.org)}</div>`:''}</td><td>${esc(rubroName(r.rubro))}</td><td>${esc(sdrName(r.sdr))}</td><td>${esc(r.a.zone||'—')}</td><td>${esc(r.a.campaign||'—')}</td><td>${esc(u.stageLabel(r.a.stage))}</td><td>${where(r)}</td><td>${esc(ago(r.a.lastContact)||'—')}</td></tr>`).join('')||'<tr><td colspan="8" class="empty">No hay prospectos en este filtro.</td></tr>'}
      </tbody></table></div>${list.length>shown?`<div style="text-align:center;padding:8px"><button class="btn small" type="button" data-more-block="fu-prospectos">Ver los ${int(list.length-shown)} restantes</button></div>`:''}</section>`;
  }

  // Native Habita interaction: selected condition chips + '+ AGREGAR'.
  // Inputs remain native checkboxes so FormData and the commercial motor are
  // unchanged. Only their presentation and editor interactions differ.
  function syncFuRuleSituationChips(form) {
    const area=form?.querySelector('[data-fu-sit-chips]');
    const picker=form?.querySelector('[data-fu-rule-add-sit]');
    if(!area||!picker)return;
    const checkboxes=[...form.querySelectorAll('input[name="sit"]')];
    area.replaceChildren();
    const checked=checkboxes.filter(box=>box.checked);
    if(!checked.length){
      const any=document.createElement('span');
      any.className='fu-ref-chipbtn is-on is-static';
      any.textContent='✓ CUALQUIER RESPUESTA';
      area.appendChild(any);
    }else for(const box of checked){
      const button=document.createElement('button');
      button.type='button';
      button.className='fu-ref-chipbtn is-on';
      button.dataset.fu='rules-remove-sit';
      button.dataset.fuValue=box.value;
      button.setAttribute('aria-label','Quitar '+(box.dataset.label||box.value));
      button.textContent='✓ '+(box.dataset.label||box.value);
      area.appendChild(button);
    }
    picker.replaceChildren(new Option('+ AGREGAR',''));
    for(const box of checkboxes.filter(box=>!box.checked&&!box.disabled))
      picker.add(new Option(box.dataset.label||box.value,box.value));
  }

  function fuAbCard(snap,stage,action,versions){
  const a=versions.find(v=>v.status==='active'), b=versions.find(v=>v.status==='test');
  if(stage!=='no-contactado'||action!=='principal'||!a)return '';
  const run=(snap.results?.experiments||[]).find(x=>versions.some(v=>v.id===x.control_id));
  const options=intent=>[['confirm_number','Confirma el número'],['offer_demo','Ofrece enviar la demo']].map(([k,v])=>`<option value="${k}" ${intent===k?'selected':''}>${v}</option>`).join('');
  const saved=versions.filter(v=>v.channel==='whatsapp');
  const other=saved.find(v=>v.id!==a.id);
  const choices=id=>saved.map(v=>`<option value="${esc(v.id)}" data-intent="${esc(v.replyIntent||'')}" ${v.id===id?'selected':''}>V${int(v.version)} · ${esc((v.body||'').slice(0,80))}</option>`).join('');
  const arm=(letter,v,intent)=>`<label class="field"><span>Versión ${letter}</span><select class="input" data-ab-version="${letter}">${choices(v.id)}</select></label>
    <label class="field"><span>¿Qué pide ${letter}?</span><select class="input" data-ab-intent="${letter}" ${v.replyIntent?'disabled':''}>${options(v.replyIntent||intent)}</select></label>`;
  const metrics=run?`<section><strong>Resultados ${run.ended_at?'del último test':'parciales'}</strong><small>Interesados dentro de las 72 h del saludo</small>
    ${run.arms.map((r,i)=>`<div class="ab-row"><span>${i?'B':'A'} · V${int(versions.find(v=>v.id===r.id)?.version)}</span><b>${r.mature?Math.round(100*r.interested/r.mature)+' %':'—'}</b></div>`).join('')}
    <details><summary>Ver detalle por variante</summary>${run.arms.map((r,i)=>`<p>${i?'B':'A'} · ${int(r.interested)} interesados / ${int(r.mature)} primeros contactos con 72 h cumplidas · ${int(r.pending)} pendientes.</p>`).join('')}</details></section>`:'';
  return `<div class="fu-ab" data-ab-card data-control="${esc(a.id)}" data-variant="${esc(b?.id||'')}"><div class="ab-row"><strong>Test A/B</strong><button type="button" class="ab-switch" role="switch" aria-label="Test A/B" aria-checked="${Boolean(b)}" data-fu="ab-toggle"><i></i></button></div>
    ${b?`<small>En curso · reparto 50/50</small>${[a,b].map((v,i)=>`<div class="ab-row"><span>${i?'B':'A'} · V${int(v.version)} · ${v.replyIntent==='offer_demo'?'Ofrece demo':'Confirma número'}</span><b>50 %</b></div>`).join('')}`:''}
    <div data-ab-config hidden>${b?`<p>¿Con qué saludo querés seguir?</p>${[a,b].map((v,i)=>`<button type="button" class="btn small" data-fu="ab-save" data-winner="${esc(v.id)}">Finalizar y usar ${i?'B':'A'}</button>`).join('')}`:other?`<small>Una variante por inmobiliaria · 50 % cada una</small>${arm('A',a,'confirm_number')}${arm('B',other,'offer_demo')}
    <button type="button" class="btn primary" data-fu="ab-save">Iniciar test 50/50</button>`:'<p>Guardá una segunda versión desde «Nueva versión» para iniciar el test.</p>'}</div>${metrics}</div>`;
}

  function fuRuleEditor(unit,snap) {
  if(unit!=='habita'||!state.fu.ruleEdit)return '';
  const create=state.fu.ruleEdit==='__new';
  const stage=create?state.fu.ruleDraftStage:null;
  const existing=create?null:(snap.rules||[]).find(x=>x.key===state.fu.ruleEdit);
  if(!create&&!existing)return '';
  const key=stage||existing.stage;
  const actions=snap.catalog?.actions?.[key]||[{key:'principal',label:'Mensaje de la etapa'}];
  const allowed=actions.map(a=>a.key);
  // Una regla vieja puede tener una acción o un paso previo que ya no son de su etapa: se muestran tal cual
  // (para poder apagarla sin perderlos), nunca se reemplazan en silencio por otra acción.
  const anyActionLabel=k=>Object.values(snap.catalog?.actions||{}).flat().find(a=>a.key===k)?.label||k;
  const strayOption=k=>`<option value="${esc(k)}" selected>${esc(anyActionLabel(k))} · no corresponde a esta etapa</option>`;
  const tpl=create?(snap.rules||[]).find(r=>r.key===state.fu.ruleTemplate):null;
  const siblings=(snap.rules||[]).filter(r=>r.stage===key);
  const defaults={stage:key,action:allowed[0],situations:[key==='no-contactado'?'sin_respuesta':key==='no-responde'?'confirmo_numero':'interesado'],
    after_hours:48,after_action:null,position:Math.max(0,...siblings.map(r=>Number(r.position)||0))+10,
    enabled:true,hours_from:9,hours_to:19,days:[1,2,3,4,5,6],name:'',catalog_situation:null,min_demo_activity_level:0};
  const r=existing||{...defaults,...(tpl||{}),key:null,stage:key,
    action:tpl&&allowed.includes(tpl.action)?tpl.action:defaults.action,
    after_action:tpl&&allowed.includes(tpl.after_action)?tpl.after_action:null,
    catalog_situation:tpl?.catalog_situation||null,
    min_demo_activity_level:['no-abrio','sin-interaccion','sin-cuenta'].includes(key)?(tpl?.min_demo_activity_level||0):0,
    position:defaults.position,
    name:tpl?.name?`Copia de ${tpl.name}`.slice(0,80):''};
  const commercialStep=F.commercialStages(unit,snap).find(s=>s.technical.includes(key));
  const stageCommercial=commercialStep?.key;
  const availableTechnical=commercialStep?.technical||[key];
  const overrides=(snap.catalog?.overrides||[]).filter(s=>s.commercial_stage===stageCommercial&&s.removed);
  const labels=Object.entries(snap.labels?.situations||{}).filter(([s])=>{
    const cat=snap.catalog?.canonical?.find(x=>x.key===s);
    return (!cat||!cat.permanent_stop||s==='rechazo')&&!overrides.some(x=>x.key===s);
  });
  // Los estados de producto del catálogo decían lo mismo que el avance de la regla: ya no se ofrecen.
  const custom=(snap.catalog?.states||[]).filter(s=>s.active&&s.source!=='product'&&s.maps_to
    &&(s.commercial_stage===stageCommercial||(snap.catalog?.stages||[]).some(x=>x.key===s.commercial_stage&&x.technical_stage===key)));
  // Avance: las subetapas en las que corre la regla. Sin el campo (motor anterior), solo la suya.
  const covered=(Array.isArray(r.product_stages)&&r.product_stages.length?r.product_stages:[key]).filter(s=>availableTechnical.includes(s));
  const strayAction=Boolean(existing&&r.action&&!allowed.includes(r.action));
  const strayAfter=Boolean(existing&&r.after_action&&!allowed.includes(r.after_action));
  const straySits=(r.situations||[]).filter(id=>!labels.some(([x])=>x===id));
  const invalidCatalog=Boolean(r.catalog_situation&&!custom.some(s=>s.key===r.catalog_situation));
  const surveyed=r.action==='encuesta_cierre';
  const allowRejection=allowed.includes('encuesta_cierre');
  const days=[['DO',0],['LU',1],['MA',2],['MI',3],['JU',4],['VI',5],['SA',6]];
  const rank=existing?siblings.sort((a,b)=>(a.position||999)-(b.position||999)).findIndex(x=>x.key===r.key)+1:0;
  const dayPresets=[
    {label:'Lunes – Sábado',days:[1,2,3,4,5,6]},
    {label:'Lunes – Viernes',days:[1,2,3,4,5]},
    {label:'Todos los días',days:[0,1,2,3,4,5,6]},
  ];
  const dayPreset=dayPresets.find(p=>p.days.join(',')===[...(r.days||[])].sort((a,b)=>a-b).join(','));
  const hourPresets=[[9,18],[9,19],[9,20],[10,19],[8,20]];
  const hourValue=(r.hours_from??9)+'-'+(r.hours_to??19);
  const hourOptions=hourPresets.some(([a,b])=>a+'-'+b===hourValue)?hourPresets:[[r.hours_from??9,r.hours_to??19],...hourPresets];
  const linkedVersions=F.versionRows(unit,snap).filter(v=>v.stage===key&&v.action===r.action)
    .sort((a,b)=>Number(b.version)-Number(a.version));
  const selectedPreview=linkedVersions.find(v=>v.id===state.fu.previewVersion)
    ||linkedVersions.find(v=>v.status==='active')||linkedVersions[0];
  return `<form class="card glass fu-ref-editor fu-ref-rule-form" data-fu-rule-form data-fu-rule-key="${esc(r.key||'')}"
    data-fu-unit-id="habita" data-fu-stage="${esc(key)}" data-fu-position="${Number(r.position)||10}"
    data-fu-rendered-action="${esc(r.action)}" data-testid="followup-rule-form">
    <header class="fu-ref-edit-head"><div><div class="fu-ref-titleline"><span class="os-tag">${create?'NUEVA REGLA':'PRIORIDAD P'+rank}</span>
      <label class="field"><span class="sr-only">NOMBRE DE LA REGLA</span><input class="input fu-ref-rule-name" name="name" maxlength="80" value="${esc(r.name||'')}" placeholder="${esc(actions.find(a=>a.key===r.action)?.label||'Nombre de la regla')}" data-testid="followup-rule-name"></label></div>
      <p class="os-view-caption">Gana la primera regla compatible. Los cambios se guardan en el motor de Habita.</p></div>
      <label class="fu-ref-switch"><input type="checkbox" name="enabled" ${r.enabled!==false?'checked':''} data-testid="followup-rule-enabled">ACTIVA</label>
    </header>
    <section class="fu-ref-when" data-testid="followup-part-when"><h3>◷ CUÁNDO SE EJECUTA</h3>
      ${create&&tpl?'<p class="os-warn-note">Regla copiada: revisá y adaptá la situación, el mensaje y la etapa antes de guardarla.</p>':''}
      ${availableTechnical.length>1?`<div class="field" data-testid="followup-rule-progress"><span>AVANCE (CUALQUIERA DE)</span>
        ${create?`<select class="input" data-fu-rules-tech aria-label="Avance principal de la regla">
          ${availableTechnical.map(stageKey=>`<option value="${esc(stageKey)}" ${stageKey===key?'selected':''}>${esc(snap.stages?.find(x=>x.key===stageKey)?.title||stageKey)}</option>`).join('')}
        </select>`:''}
        <div class="fu-ref-situation-selected">
          ${availableTechnical.filter(stageKey=>!create||stageKey!==key).map(stageKey=>{
            const anchor=stageKey===key, on=anchor||covered.includes(stageKey);
            const missing=!on&&!(snap.catalog?.actions?.[stageKey]||[]).some(a=>a.key===r.action);
            return `<label class="fu-ref-chipbtn fu-ref-chipcheck" title="${anchor?'El mensaje de esta regla vive acá':missing?'La acción de la regla no existe en esta situación':''}"><input type="checkbox" name="product_stage" value="${esc(stageKey)}" ${on?'checked':''} ${anchor||missing?'disabled':''}> ${esc(snap.stages?.find(x=>x.key===stageKey)?.title||stageKey)}</label>`;
          }).join('')}
        </div>
        <small>${create?'El mensaje de la regla vive en el avance elegido arriba; marcá los otros en los que también corre.':'Sale del embudo, sola. La regla corre si la inmobiliaria está en alguno de los marcados.'}</small>
      </div>`:''}
      ${strayAction||strayAfter?`<p class="os-warn-note" role="alert">Esta regla tiene ${strayAction?'una acción':'un paso previo'} que no corresponde a esta etapa: se conserva para que puedas apagarla sin perderla. Para usarla, elegí ${strayAction?'una acción':'un paso previo'} de la etapa.</p>`:''}
      ${invalidCatalog?'<p class="os-warn-note" role="alert">Esta situación personalizada no está disponible en la etapa elegida. Seleccioná otra o quitá la condición antes de guardar.</p>':''}
      <div class="field"><span>RESPUESTA (CUALQUIERA DE)</span>
        <div class="fu-ref-situation-editor" data-testid="followup-rule-situations">
          <div class="fu-ref-situation-selected" data-fu-sit-chips>
            ${(r.situations||[]).length
              ?(r.situations||[]).map(id=>`<button type="button" class="fu-ref-chipbtn is-on" data-fu="rules-remove-sit" data-fu-value="${esc(id)}" aria-label="Quitar ${esc(labels.find(x=>x[0]===id)?.[1]||id)}">✓ ${esc(labels.find(x=>x[0]===id)?.[1]||id)}</button>`).join('')
              :'<span class="fu-ref-chipbtn is-on is-static">✓ CUALQUIER RESPUESTA</span>'}
          </div>
          <select class="input fu-ref-chipadd" data-fu-rule-add-sit aria-label="Agregar situación">
            <option value="">+ AGREGAR</option>
            ${labels.filter(([id])=>!(r.situations||[]).includes(id) && (id!=='rechazo'||allowRejection))
               .map(([id,label])=>`<option value="${esc(id)}">${esc(label)}</option>`).join('')}
          </select>
          ${labels.map(([id,label])=>`<input type="checkbox" class="fu-ref-situation-hidden" name="sit" value="${esc(id)}" data-label="${esc(label)}" ${(r.situations||[]).includes(id)?'checked':''} ${id==='rechazo'&&!allowRejection?'disabled':''} tabindex="-1" aria-hidden="true">`).join('')}
          ${straySits.map(id=>`<input type="checkbox" class="fu-ref-situation-hidden" name="sit" value="${esc(id)}" data-label="${esc(snap.labels?.situations?.[id]||id)}" checked tabindex="-1" aria-hidden="true">`).join('')}
        </div>
      </div>
      ${custom.length?`<label class="field"><span>SITUACIÓN PERSONALIZADA</span><select class="input" name="catalog_situation" data-fu-rule-custom><option value="">Ninguna</option>${custom.map(s=>`<option value="${esc(s.key)}" ${r.catalog_situation===s.key?'selected':''}>${esc(s.label)}</option>`).join('')}</select></label>`:''}
      <label class="field" ${r.after_action?'':'hidden'}><span>PASO PREVIO</span><select class="input" name="after_action"><option value="">Ningún paso</option>${strayAfter?strayOption(r.after_action):''}
        ${actions.filter(a=>a.key!==r.action&&a.key!=='encuesta_cierre').map(a=>`<option value="${esc(a.key)}" ${r.after_action===a.key?'selected':''}>${esc(a.label)}</option>`).join('')}</select></label>
      <label class="field"><span>ESPERA</span><div class="fu-ref-wait"><input class="input" name="after_hours" type="number" min="0" max="720" value="${Number(r.after_hours)||0}" required data-testid="followup-rule-hours"><small>horas desde nuestro último mensaje</small></div></label>
      <div class="fu-ref-send-window field" data-testid="followup-rule-send-window">
        <span>HORARIO DE ENVÍO</span>
        <div class="fu-ref-send-window-selects">
          <select class="input" data-fu-rule-days-presets aria-label="Días">
            ${dayPresets.map(p=>`<option value="${p.days.join(',')}" ${dayPreset?.label===p.label?'selected':''}>${p.label}</option>`).join('')}
            ${!dayPreset?`<option value="custom" selected>${days.filter(([_,n])=>(r.days||[]).includes(n)).map(([text])=>text).join(', ')||'Sin días'}</option>`:''}
          </select>
          <select class="input" data-fu-rule-hours-presets aria-label="Horas">
            ${hourOptions.map(([from,to])=>`<option value="${from}-${to}" ${hourValue===from+'-'+to?'selected':''}>${from}:00 – ${to}:00</option>`).join('')}
          </select>
        </div>
        <div class="fu-ref-presets-data" hidden aria-hidden="true">
          ${days.map(([_,n])=>`<input type="checkbox" name="days" value="${n}" ${(r.days||[]).includes(n)?'checked':''}>`).join('')}
          <input type="hidden" name="hours_from" value="${r.hours_from??9}">
          <input type="hidden" name="hours_to" value="${r.hours_to??19}">
        </div>
      </div>
      ${['no-abrio','sin-interaccion','sin-cuenta'].includes(key)?`<label class="field"><span>CONDICIÓN DE INTERACCIÓN CON LA DEMO</span><select class="input" name="min_demo_activity_level"><option value="0" ${(r.min_demo_activity_level||0)===0?'selected':''}>Cualquier nivel de interacción</option><option value="3" ${r.min_demo_activity_level===3?'selected':''}>Solo si generó una imagen</option></select></label>`:''}
    </section>
    <section class="fu-ref-what" data-testid="followup-part-what"><h3>◇ QUÉ SE EJECUTA</h3>
      <label class="field"><span>ACCIÓN DE LA REGLA</span><select class="input" name="action" data-fu-rule-action data-testid="followup-rule-action">
        ${strayAction?strayOption(r.action):''}${actions.map(a=>`<option value="${esc(a.key)}" ${r.action===a.key?'selected':''}>${esc(a.label)}</option>`).join('')}</select></label>
      <label class="field"><span>VERSIÓN DEL MENSAJE</span><select class="input" data-fu-rule-version aria-label="Versión del mensaje vinculada a la acción" ${linkedVersions.length?'':'disabled'}>
        ${linkedVersions.map(v=>`<option value="${esc(v.id)}" ${selectedPreview?.id===v.id?'selected':''}>V${int(v.version)} (${v.status==='active'?'activa':v.status==='test'?'en prueba':'archivada'})</option>`).join('')||'<option value="">Sin versiones</option>'}
      </select></label>
      <div data-ab-slot>${!create?fuAbCard(snap,key,r.action,linkedVersions):''}</div>
      <div class="fu-ref-what-actions"><button type="button" class="btn small" data-fu="rules-message-focus">✎ EDITAR VERSIONES</button>
        <button type="button" class="btn small" data-fu="rules-version-new">＋ NUEVA VERSIÓN</button></div>
      <p class="os-view-caption">${surveyed?'La encuesta de cierre se envía solo si el motor confirma la situación «No interesado».':'Las versiones del mensaje se conservan con su historial y su estado A/B.'}</p>
    </section>
    <footer class="fu-ref-buttons"><button type="button" class="btn" data-fu="rules-cancel">CANCELAR</button>
      <button type="submit" class="btn primary" data-testid="followup-rule-save">${create?'CREAR REGLA':'GUARDAR CAMBIOS'}</button></footer>
  </form>`;
}

  function fuVersionEditor(unit, snap, stageKey) {
  if(unit!=='habita'||!state.fu.versionEdit)return '';
  const version=(snap.stages||[]).flatMap(s=>s.versions||[]).find(v=>v.id===state.fu.versionEdit&&v.stage===stageKey);
  if(!version)return '';
  return `<form class="section" data-fu-version-edit-form data-fu-unit-id="${unit}" data-fu-version="${esc(version.id)}" style="margin-top:12px">
    <div class="os-section-heading"><h3>EDITAR V${version.version}</h3><button type="button" class="btn small" data-fu="version-edit" data-fu-version="">CERRAR</button></div>
    <p class="os-warn-note">Editar el texto de una versión mezcla métricas del texto anterior y el nuevo. Para A/B creá otra versión.</p>
    <label class="field"><span>Mensaje</span><textarea class="input" name="body" rows="6" required>${esc(version.body||'')}</textarea></label>${candidateButton(unit)}
    <label class="field"><span>Observaciones</span><textarea class="input" name="notes" rows="3">${esc(version.notes||'')}</textarea></label>
    <button class="btn primary" type="submit">GUARDAR VERSIÓN</button>
  </form>`;
}

  async function handleFuEditorSubmit(form) {
  const unit=form.dataset.fuUnitId, snap=state.fu.n?.units[unit], fd=new FormData(form);
  if(form.matches('[data-fu-rule-form]')){
    const create=!form.dataset.fuRuleKey;
    const rule=create?null:(snap?.rules||[]).find(r=>r.key===form.dataset.fuRuleKey);
    if(!create&&!rule)return;
    const action=String(fd.get('action')||rule?.action||'principal');
    const situations=fd.getAll('sit').map(String);
    const catalogKey=String(fd.get('catalog_situation')||'');
    const catalogState=(snap?.catalog?.states||[]).find(s=>s.key===catalogKey);
    if(catalogKey&&(!catalogState||!catalogState.active)){
      toast('La situación personalizada ya no está habilitada. Elegí una situación válida.',true);return;
    }
    if(catalogState?.source==='product'&&situations.length){
      toast('La situación de producto no debe combinarse con situaciones de WhatsApp.',true);return;
    }
    if(catalogState?.source!=='product'&&catalogState?.maps_to&&!situations.includes(catalogState.maps_to)){
      toast('La situación personalizada debe coincidir con la respuesta de WhatsApp que la define.',true);return;
    }
    if(action==='encuesta_cierre'&&!situations.includes('rechazo')){toast('La encuesta de cierre requiere la situación No interesado.',true);return;}
    if(action!=='encuesta_cierre'&&situations.includes('rechazo')){toast('Para No interesado elegí la acción Encuesta de cierre.',true);return;}
    // Avance: la subetapa de la regla (su casilla va deshabilitada o es el selector) más las marcadas.
    const technical=F.commercialStages(unit,snap).find(s=>s.technical.includes(form.dataset.fuStage))?.technical||[form.dataset.fuStage];
    const marked=fd.getAll('product_stage').map(String);
    const productStages=technical.filter(s=>s===form.dataset.fuStage||marked.includes(s));
    const values={...(rule||{stage:form.dataset.fuStage,position:Number(form.dataset.fuPosition)||10}),
      product_stages:productStages,
      action, name:String(fd.get('name')||'').slice(0,80),situations,
      catalog_situation:catalogKey||null,
      min_demo_activity_level:Number(fd.get('min_demo_activity_level')||0),
      after_hours:Number(fd.get('after_hours')),after_action:fd.get('after_action')||null,
      hours_from:Number(fd.get('hours_from')),hours_to:Number(fd.get('hours_to')),
      days:fd.getAll('days').map(Number),enabled:fd.has('enabled')};
    const draft=document.querySelector('[data-fu-new-rule-message]');
    const messageBody=create?String(draft?.querySelector('textarea[name="body"]')?.value||'').trim():'';
    const messageNotes=create?String(draft?.querySelector('textarea[name="notes"]')?.value||'').trim():'';
    if(create&&messageBody&&(snap?.stages||[]).flatMap(s=>s.versions||[]).some(v=>v.stage===values.stage&&v.action===action&&v.status==='active')){
      if(!window.confirm('Esta acción ya tiene un mensaje activo que otras reglas pueden usar. ¿Crear una nueva versión activa igualmente?'))return;
    }
    const saved=await fuOp(unit,{op:'rule-save',key:rule?.key||null,valores:values},{label:create?'Regla creada en Habita.':'Regla actualizada en Habita.'});
    if(saved){
      const ui=fuRulesState(unit);
      ui.dirty=false;ui.creating=false;ui.template=null;ui.selected=saved.key||rule?.key||null;
      state.fu.ruleEdit=null;
      if(create&&messageBody){
        const result=await fuOp(unit,{op:'version-create',valores:{stage:values.stage,action,channel:'whatsapp',trigger:'',body:messageBody,notes:messageNotes,
          ctas:['whatsapp','demo','copy'],status:'active'}},{label:'Mensaje creado y vinculado a la acción.'});
        if(!result)toast('La regla quedó guardada, pero el mensaje no. Creá una nueva versión desde el editor.',true);
      }
      await loadFollowup({quiet:true});render();
    }
    return;
  }
  if(form.matches('[data-fu-version-edit-form]')){
    const version=(snap?.stages||[]).flatMap(s=>s.versions||[]).find(v=>v.id===form.dataset.fuVersion);
    if(!version)return;
    const values={channel:version.channel||'whatsapp',trigger:version.trigger_label||'',
      body:String(fd.get('body')||''),ctas:version.ctas||[],notes:String(fd.get('notes')||'')};
    if(await fuOp(unit,{op:'version-update',id:version.id,valores:values},{label:'Versión actualizada en Habita.'})){
      state.fu.versionEdit=null;await loadFollowup({quiet:true});render();
    }
  }
}

  function fuRulesState(unit) {
  state.fu.rulesWorkspace ||= {};
  return state.fu.rulesWorkspace[unit] ||= {
    commercial: 'contactado',
    selected: null, creating: false, template: null, showMenu: false, picking: false,
    technical: null, dirty: false, moving: false,
  };
}

  function candidateButton(unit) {
    return unit==='habita' ? '<button type="button" class="btn small" data-fu="insert-candidate">Insertar variable · Inmueble candidato</button>' : '';
  }
  function fillCandidate(body,item) {
    return body.replace(/\{\{\s*inmueble_candidato\s*\}\}/g,()=>item?.candidateReference || '{{inmueble_candidato}}');
  }
  function fuRulesMessage(unit, snap, rule, stage, create) {
  if(create)return `<section class="fu-ref-message" data-fu-new-rule-message data-testid="followup-rule-message">
  <div class="os-section-heading"><div><span class="os-kicker">QUÉ SE EJECUTA</span><h3>Mensaje de la nueva regla</h3></div></div>
  <p class="os-view-caption">Prepará el texto junto con la regla. Guardar crea la regla y, si escribís un mensaje, una versión activa para su acción.</p>
  <label class="field"><span>MENSAJE A ENVIAR</span><textarea class="input" name="body" rows="9" maxlength="4000" placeholder="Escribí el mensaje o adaptá la plantilla…"></textarea></label>${candidateButton(unit)}
  <p class="os-view-caption">Podés usar {{inmobiliaria}} y las variables que reconoce Habita. No se envía ningún mensaje al guardar esta pantalla.</p>
  <label class="field"><span>OBSERVACIONES (OPCIONAL)</span><textarea class="input" name="notes" rows="3" maxlength="2000" placeholder="Notas para el equipo…"></textarea></label>
  <p class="os-warn-note">Las versiones anteriores se conservan. Si esta acción ya tiene una versión activa, revisá lo existente antes de crear otra.</p>
</section>`;
  const action=unit==='turnia'?'principal':rule?.action||'principal';
  const versions=F.versionRows(unit,snap).filter(v=>v.stage===stage&&v.action===action).sort((a,b)=>b.version-a.version);
  const canEdit=unit==='habita'||(!state.session?.open&&snap.catalog?.available);
  const shared=(snap.rules||[]).filter(r=>r.stage===stage&&r.action===action&&r.key!==rule?.key);
  return `<section class="fu-ref-message" data-testid="followup-rule-message">
    <div class="os-section-heading"><div><span class="os-kicker">MENSAJE VINCULADO A LA ACCIÓN</span><h3>${esc((snap.catalog?.actions?.[stage]||[]).find(a=>a.key===action)?.label||rule?.name||action)}</h3></div>
    <span class="os-tag">${versions.length} VERSIONES</span></div>
    ${shared.length?`<p class="os-warn-note">Este mensaje también lo usan ${shared.length} ${shared.length===1?'regla':'reglas'} de la etapa. Editar la versión afecta a todas; para probar un texto distinto creá una nueva versión.</p>`:''}
    ${versions.map(v=>`<article class="fu-ref-version">
      <div class="fu-ref-version-top"><b>V${int(v.version)} · ${esc(v.status==='active'?'ACTIVA':v.status==='test'?'EN PRUEBA':'ARCHIVADA')}</b>
        <small>${int(v.executed)} enviadas · ${int(v.conversions)} conversiones</small></div>
      <p>${esc(v.body||'')}</p>
      ${v.notes? `<p class="os-view-caption">Observaciones: ${esc(v.notes)}</p>`:''}
      <div class="fu-ref-buttons">${canEdit?`${unit==='habita'?`<button type="button" class="btn small" data-fu="version-edit" data-fu-version="${esc(v.id)}">EDITAR</button>`:''}
        ${v.status!=='active'?`<button type="button" class="btn small" data-fu="version-status" data-fu-unit-id="${unit}" data-fu-version="${esc(v.id)}" data-fu-status="active">ACTIVAR VERSIÓN</button>`:''}
        ${v.status==='test'?`<button type="button" class="btn small" data-fu="version-status" data-fu-unit-id="${unit}" data-fu-version="${esc(v.id)}" data-fu-status="archived">DETENER PRUEBA</button>`:''}`:''}</div>
    </article>`).join('')||'<p class="os-view-caption">Todavía no hay versiones de esta acción.</p>'}
    ${unit==='habita'?fuVersionEditor(unit,snap,stage):''}
    <details class="fu-ref-new-message">
      <summary>+ NUEVA VERSIÓN DEL MENSAJE</summary>
      <form data-fu-version-form data-fu-unit-id="${unit}" data-fu-stage="${esc(stage)}" data-fu-rule-action="${esc(action)}">
        <p class="os-view-caption">Cada versión queda registrada por separado para preservar las métricas de las anteriores.</p>
        <label class="field"><span>TEXTO DEL MENSAJE</span><textarea class="input" rows="5" name="body" maxlength="4000" required placeholder="Escribí el mensaje…"></textarea></label>${candidateButton(unit)}
        <label class="field"><span>OBSERVACIONES PARA EL EQUIPO</span><textarea class="input" rows="3" name="notes" maxlength="2000" placeholder="Contexto para ejecutar esta versión…"></textarea></label>
        <div class="fu-ref-fields"><label class="field"><span>ACCIÓN</span><select class="input" name="action" aria-label="Acción">${(snap.catalog?.actions?.[stage]||[{key:action,label:action}]).map(a=>`<option value="${esc(a.key)}" ${a.key===action?'selected':''}>${esc(a.label)}</option>`).join('')}</select></label>
        <label class="field"><span>ESTADO</span><select class="input" name="status">${unit==='habita'&&stage==='no-contactado'&&action==='principal'?'<option value="archived">Guardar sin activar</option>':''}${unit==='habita'&&stage==='no-contactado'&&action==='principal'?'':'<option value="test">Probar 50/50</option>'}<option value="active">Reemplazar versión activa</option></select></label></div>
        <button class="btn primary" type="submit" ${canEdit?'':'disabled title="Requiere sesión protegida"'}>GUARDAR NUEVA VERSIÓN</button>
      </form>
    </details>
  </section>`;
}

  function fuTurniaRuleEditor(snap, rule, stage) {
  if(!rule)return `<section class="card glass"><p class="os-view-caption">Seleccioná una regla para ver sus condiciones.</p></section>`;
  const canEdit=!state.session?.open && snap.catalog?.available;
  const reason=canEdit?'Las condiciones de esta pantalla solo restringen la cadencia nativa de Turnia; no pueden adelantar mensajes ni modificar su consentimiento.':'Las reglas siguen el motor de Turnia. Para editarlas desde acá debe estar publicada la API de configuración y la sesión protegida.';
  const days=['DO','LU','MA','MI','JU','VI','SA'];
  return `<form class="card glass fu-ref-editor" data-fu-turnia-rule-form data-fu-unit-id="turnia" data-fu-stage="${esc(stage)}">
    <div class="fu-ref-edit-head"><div><span class="os-kicker">REGLA DE TURNIA · ${esc(rule.stageTitle||stage)}</span><h3>${esc(rule.name||rule.title||rule.action||'Acción principal')}</h3></div><span class="os-tag">CADENCIA NATIVA</span></div>
    <p class="os-view-caption">${esc(reason)}</p>
    <label class="field"><span>NOMBRE</span><input class="input" name="name" value="${esc(rule.name||'')}" maxlength="120" ${canEdit?'':'disabled'}></label>
    <label class="field"><span>QUÉ SE EJECUTA</span><input class="input" value="${esc(rule.action_label||rule.action||'Mensaje de la etapa')}" disabled></label>
    <h3>Condiciones de la regla</h3>
    <div class="fu-ref-classifiers">${Object.entries(snap.labels?.situations||{}).filter(([k])=>!['no_contactar','sin_whatsapp','numero_incorrecto','rechazo'].includes(k)).map(([key,label])=>`<label><input type="checkbox" name="sit" value="${esc(key)}" ${(rule.situations||[]).includes(key)?'checked':''} ${canEdit?'':'disabled'}><span>${esc(label)}</span></label>`).join('')}</div>
    <div class="fu-ref-fields"><label class="field"><span>ESPERA MÍNIMA ADICIONAL (HORAS)</span><input class="input" name="after_hours" type="number" min="0" max="720" value="${Number(rule.after_hours??0)}" ${canEdit?'':'disabled'}></label>
      <label class="field"><span>HORARIO DESDE</span><input class="input" name="hours_from" type="number" min="0" max="23" value="${Number(rule.hours_from??8)}" ${canEdit?'':'disabled'}></label>
      <label class="field"><span>HORARIO HASTA</span><input class="input" name="hours_to" type="number" min="0" max="23" value="${Number(rule.hours_to??21)}" ${canEdit?'':'disabled'}></label></div>
    <h3>Días habilitados</h3><div class="fu-ref-classifiers">${days.map((day,i)=>`<label><input type="checkbox" name="days" value="${i}" ${(rule.days||[1,2,3,4,5,6]).includes(i)?'checked':''} ${canEdit?'':'disabled'}><span>${day}</span></label>`).join('')}</div>
    <label class="fu-ref-switch"><input type="checkbox" name="enabled" ${rule.enabled!==false?'checked':''} ${canEdit?'':'disabled'}> Regla activa</label>
    <div class="fu-ref-buttons"><button type="submit" class="btn primary" ${canEdit?'':'disabled'}>GUARDAR CAMBIOS</button></div>
  </form>`;
}

  async function fuRulesMove(unit, from, to) {
  if(unit!=='habita'||from===to)return;
  const snap=state.fu.n?.units[unit],ui=fuRulesState(unit);
  if(!snap||ui.dirty||ui.moving){toast('Guardá los cambios antes de reordenar.',true);return;}
  const step=F.commercialStages(unit,snap).find(s=>s.key===ui.commercial);
  const rows=(snap.rules||[]).filter(r=>step?.technical?.includes(r.stage)).sort((a,b)=>Number(a.position??999)-Number(b.position??999)||String(a.key).localeCompare(String(b.key)));
  const before=rows.map(r=>r.key),start=before.indexOf(from),end=before.indexOf(to);
  if(start<0||end<0)return;
  const after=[...before];after.splice(start,1);after.splice(end,0,from);
  ui.moving=true;
  const ok=await fuOp('habita',{op:'rule-reorder',before,after},{label:'Orden de reglas actualizado.'});
  ui.moving=false;
  if(ok){await loadFollowup({quiet:true});render();}
}

  // Update versions and preview without rerendering the full rule form.
  function syncFuLinkedRulePanel(form) {
    if(!form||!state.fu.n?.units?.habita)return;
    const action=form.querySelector('[data-fu-rule-action]')?.value||'principal';
    const previous=form.dataset.fuRenderedAction||action;
    if(action===previous)return;
    const message=main.querySelector('[data-testid="followup-rule-message"]');
    const changed=message&&[...message.querySelectorAll('textarea')].some(el=>el.value!==el.defaultValue&&el.value.trim());
    if(changed&&!window.confirm('Hay texto sin guardar en el mensaje. ¿Cambiar la acción y descartar ese borrador?')){
      form.querySelector('[data-fu-rule-action]').value=previous;
      return;
    }
    const snap=state.fu.n.units.habita;
    const ui=fuRulesState('habita'),stage=form.dataset.fuStage;
    const original=(snap.rules||[]).find(r=>r.key===form.dataset.fuRuleKey);
    const updated={...(original||{}),action};
    state.fu.previewVersion=null;
    const versions=F.versionRows('habita',snap).filter(v=>v.stage===stage&&v.action===action)
      .sort((a,b)=>Number(b.version)-Number(a.version));
    const picker=form.querySelector('[data-fu-rule-version]');
    if(picker){
      picker.replaceChildren();
      const active=versions.find(v=>v.status==='active')||versions[0];
      if(versions.length) for(const v of versions)
        picker.add(new Option('V'+v.version+' ('+(v.status==='active'?'activa':v.status==='test'?'en prueba':'archivada')+')',v.id,false,v.id===active?.id));
      else picker.add(new Option('Sin versiones',''));
      picker.disabled=!versions.length;
    }
    if(message)message.outerHTML=fuRulesMessage('habita',snap,updated,stage,ui.creating);
    const preview=main.querySelector('[data-testid="followup-preview"]');
    if(preview)preview.outerHTML=fuRulePreview('habita',snap,updated,stage,ui.creating);
    const slot=form.querySelector('[data-ab-slot]');
    if(slot)slot.innerHTML=original && action===original.action?fuAbCard(snap,stage,action,versions):'';
    form.dataset.fuRenderedAction=action;
  }

  function fuRulePreview(unit,snap,rule,stage,create) {
  const action=unit==='turnia'?'principal':rule?.action||'principal';
  const versions=F.versionRows(unit,snap).filter(v=>v.stage===stage&&v.action===action).sort((a,b)=>b.version-a.version);
  const active=versions.find(v=>v.id===state.fu.previewVersion)
    ||versions.find(v=>v.status==='active')||versions[0];
  const sample=[...state.fu.n.queue,...state.fu.n.scheduled].find(x=>x.unit===unit&&x.stage===stage&&x.action);
  const org=unit==='habita'?'Inmobiliaria de ejemplo':'Consultorio de ejemplo';
  const name=sample?.shortName||sample?.name||org;
  const person=sample?.person||'';
  const body=active?.body||'';
  const filled=fillCandidate(body,sample)
    .replaceAll('{{inmobiliaria}}',name).replaceAll('{{destinatario}}',name)
    .replaceAll('{{decisor}}',person).replaceAll('{{sdr}}','vos')
    .replaceAll('{{demo}}','[link a demo]').replaceAll('{{panel}}','[link a panel]')
    // {{precargas}}: en el envío dice «2 de sus propiedades listas» o «una … lista»; sin ninguna en su panel, su línea no se manda.
    .replace(/\{\{\s*precargas\s*\}\}/g,'2 de sus propiedades listas [o «una … lista»; sin ninguna, la línea no va]');
  const bubbles=filled.split(/(?:\r?\n)\s*---\s*(?:\r?\n)/).filter(Boolean);
  return `<aside class="fu-ref-wa-preview" data-testid="followup-preview">
    <h3>◉ VISTA PREVIA EN WHATSAPP</h3>
    <div class="fu-ref-wa-phone">
      <div class="fu-ref-wa-header"><span>‹</span><span class="fu-ref-wa-avatar">▣</span>
        <b title="${esc(name)}">${esc(name)}</b><span>☏</span><span>⋮</span></div>
      <div class="fu-ref-wa-chat"><span class="fu-ref-wa-today">Hoy</span>
        ${bubbles.length?bubbles.map(x=>`<div class="fu-ref-wa-bubble">${esc(x)}<small>✓✓</small></div>`).join(''):
          '<p class="fu-ref-wa-empty">Elegí una versión del mensaje para ver cómo quedaría. No se enviará nada desde esta vista.</p>'}</div>
      <div class="fu-ref-wa-bottom">
        <button type="button" class="btn small" data-view="hoy">IR A LA COLA</button>
        <button type="button" class="btn small" data-fu="rules-preview-copy" data-fu-unit-id="${esc(unit)}" data-fu-stage="${esc(stage)}" data-fu-rule-action="${esc(action)}" data-preview-text="${esc(filled)}" ${body&&!filled.includes('{{inmueble_candidato}}')?'':'disabled'}>COPIAR MENSAJE</button>
      </div>
    </div>
    <p class="os-view-caption">Simulación sin envío. El texto final y los enlaces reales se revisan al tomar cada contacto de la cola.</p>
  </aside>`;
}

  function fuSecuencias() {
  const n=state.fu.n,unit=fuScope();
  if(unit==='todas'){
    return `<section class="hero"><div><span class="eyebrow">GENERAL / REGLAS Y MENSAJES</span><h1>Dos motores, un mismo espacio.</h1>
    <p>Entrá a cada negocio para configurar sus reglas en el mismo editor. Habita y Turnia conservan sus propias condiciones de avance.</p></div></section>
    <div class="os-business-cards">${units().filter(u=>n.units[u.id]).map(u=>`<button type="button" class="os-business-card" data-goto="${u.id}" data-view-to="secuencias" data-business="${u.id}"><span class="os-kicker">REGLAS COMERCIALES</span><h2>${esc(u.name)}</h2><p>${int(n.units[u.id].rules?.length||0)} reglas · configurar flujo y mensajes</p></button>`).join('')}</div>`;
  }
  const snap=n.units[unit];
  if(!snap)return `<section class="card glass" role="alert"><p>No pudimos consultar las reglas de ${esc(fuName(unit))}. Reintentá la conexión; las reglas no fueron eliminadas.</p><button type="button" class="btn primary" data-fu="reload">REINTENTAR</button></section>`;
  const ui=fuRulesState(unit);
  const commercial=F.commercialStages(unit,snap).filter(x=>!x.key.startsWith('etapa_'));
  const active=commercial.find(s=>s.key===ui.commercial)||commercial[unit==='habita'?1:1]||commercial[0];
  const tech=active?.technical||[];
  const rules=F.ruleRows(unit,snap).filter(r=>tech.includes(r.stage))
    .sort((a,b)=>Number(a.raw.position??999)-Number(b.raw.position??999)||String(a.key).localeCompare(String(b.key)));
  const selected=ui.creating?null:rules.find(r=>r.key===ui.selected)||rules[0]||null;
  const stage=ui.creating?(ui.technical&&tech.includes(ui.technical)?ui.technical:tech[0]):selected?.stage||tech[0]||null;
  state.fu.ruleEdit=ui.creating?'__new':selected?.key||null;
  state.fu.ruleDraftStage=stage;
  state.fu.ruleTemplate=ui.creating?ui.template:null;
  const readonly=unit==='turnia'&&(state.session?.open||!snap.catalog?.available);
  const versions=F.versionRows(unit,snap);
  const raw=selected?.raw||null;
  const labels=snap.labels?.situations||{};
  const renderRules=rules.map((r,i)=>`<article class="fu-ref-rule ${selected?.key===r.key&&!ui.creating?'is-on':''}" draggable="${unit==='habita'&&!readonly&&!ui.dirty&&rules.length>1}" data-fu-drag-key="${esc(r.key)}" data-testid="followup-rule-row">
    <div class="fu-ref-rule-actions">
      <div class="fu-ref-pos">P${i+1}</div>
      <button type="button" class="fu-ref-rule-label" data-fu="rules-select" data-fu-key="${esc(r.key)}">
        <strong>${esc(r.raw.name||r.action||'Mensaje de la etapa')}</strong>
        <small>${esc(r.when)}</small>
        <small>${esc(r.wait)}${r.enabled?'':' · APAGADA'}</small>
      </button>
      ${unit==='habita'&&!readonly?`<button type="button" class="fu-catalog-toggle ${r.enabled?'is-on':''}" role="switch" aria-checked="${r.enabled}" aria-label="${r.enabled?'Apagar':'Activar'} regla P${i+1}" data-fu="rule-toggle" data-fu-unit-id="habita" data-fu-rule="${esc(r.key)}" ${ui.dirty?'disabled':''}><span></span>${r.enabled?'Activa':'Apagada'}</button>`:''}
      ${unit==='habita'&&!readonly?`<div class="fu-ref-reorder"><button type="button" class="fu-ref-move" data-fu="rules-move" data-fu-key="${esc(r.key)}" data-fu-dir="up" ${!i||ui.dirty?'disabled':''} aria-label="Subir regla" title="Subir prioridad">↑</button><button type="button" class="fu-ref-move" data-fu="rules-move" data-fu-key="${esc(r.key)}" data-fu-dir="down" ${i===rules.length-1||ui.dirty?'disabled':''} aria-label="Bajar regla" title="Bajar prioridad">↓</button></div>`:''}
    </div>
  </article>`).join('');
  const currentAction=raw?.action||'principal';
  const form=ui.creating && !stage?'<section class="card glass"><p class="os-view-caption">Cliente es el último hito del embudo y no tiene reglas configurables.</p></section>'
    :unit==='habita'?fuRuleEditor(unit,snap):fuTurniaRuleEditor(snap,raw,stage);
  const message=stage&&!ui.creating?fuRulesMessage(unit,snap,raw,stage,false):fuRulesMessage(unit,snap,raw,stage,true);
  const preview=stage?fuRulePreview(unit,snap,raw,stage,ui.creating):'';
  const addAllowed=unit==='habita'&&!readonly&&tech.length>0;
  const safeRules=rules.map(r=>r.raw);
  return `${unit==='turnia'&&state.session?.open?'<p class="os-warn-note">La edición de Turnia requiere una sesión protegida.</p>':''}
    <section class="fu-ref-flowrow" data-testid="followup-flow"><span class="fu-ref-flow-label">ETAPAS COMERCIALES</span><nav class="fu-ref-flow" aria-label="Etapas comerciales">
      ${commercial.map((s,i)=>`<button type="button" class="fu-ref-flowstep ${active?.key===s.key?'is-on':''}" data-fu="rules-stage" data-fu-stage="${esc(s.key)}" aria-pressed="${active?.key===s.key}" data-testid="followup-commercial-stage">
        <span class="fu-ref-num">${i+1}</span><span><b>${esc(s.title)}</b><small>${int(s.waiting)} esperando</small></span></button>${i<commercial.length-1?'<span class="fu-ref-arrow" aria-hidden="true">›</span>':''}`).join('')}
    </nav></section>
    <section class="fu-ref-stage-head" data-testid="followup-stage-head"><div><div class="fu-ref-stage-title"><span class="fu-ref-num">${commercial.indexOf(active)+1}</span>
      <h2>${esc(active?.title||'')}</h2><span class="os-tag">REGLAS DE LA ETAPA</span></div>
      <p>Las condiciones de avance, las respuestas de WhatsApp y los eventos de producto se configuran dentro de cada regla.</p></div>
      <p>Seleccioná una regla para editarla o creá una nueva. La cola de ejecución muestra a quién corresponde aplicarla.</p></section>
    <div class="fu-ref-workspace" data-testid="followup-rules-workspace">
      <aside class="fu-ref-list card glass" data-testid="followup-rules-list">
        <div class="os-section-heading"><div><h3>Reglas de esta etapa</h3><p class="os-view-caption">${unit==='habita'?'Arrastrá las reglas o usá las flechas para ordenar su prioridad. P1 se evalúa primero.':'Las reglas de Turnia respetan su secuencia nativa.'}</p></div>
          <div class="fu-ref-add-area"><button type="button" class="btn small" data-fu="rules-add-menu" ${addAllowed?'':'disabled'} data-testid="followup-rule-add">+ AGREGAR REGLA ▾</button>
          ${ui.showMenu?`<div class="fu-ref-add-menu"><button type="button" data-fu="rules-new">+ CREAR UNA REGLA NUEVA</button><button type="button" data-fu="rules-pick">USAR UNA REGLA EXISTENTE</button></div>`:''}</div></div>
        <div class="fu-ref-rule-list">${renderRules}${ui.creating?`<article class="fu-ref-rule is-on"><div class="fu-ref-rule-actions"><span class="fu-ref-pos">+</span><div class="fu-ref-rule-label"><strong>${ui.template?'Copia de regla existente':'Nueva regla'}</strong><small>Revisala a la derecha y guardala.</small></div></div></article>`:''}
        ${!rules.length&&!ui.creating?'<p class="os-view-caption">Esta etapa no tiene reglas configuradas.</p>':''}</div>
        <details class="fu-ref-classifier-link"><summary>Administrar clasificaciones de WhatsApp</summary><p class="os-view-caption">Las situaciones existentes y personalizadas se configuran en el mismo catálogo por etapa.</p><button type="button" class="btn small" data-view="etapas">ETAPAS Y SITUACIONES →</button></details>
      </aside>
      <div class="fu-ref-detail" data-testid="followup-rule-detail">
        ${form}
        ${message}
        ${preview}
        ${!ui.creating&&selected&&unit==='habita'&&!readonly?`<div class="fu-ref-buttons"><button type="button" class="btn" data-fu="rules-delete" data-fu-key="${esc(selected.key)}">ELIMINAR REGLA</button></div>`:''}
        ${unit==='turnia'&&!snap.catalog?.available?'<p class="os-warn-note">El editor de reglas de Turnia se activará al desplegar su catálogo y validar el motor; la lectura de reglas sigue disponible.</p>':''}
      </div></div>
    ${ui.picking?`<div class="fu-ref-picker-overlay" role="dialog" aria-modal="true" aria-labelledby="fu-rule-pick-title"><div class="fu-ref-picker card glass">
      <div class="os-section-heading"><h3 id="fu-rule-pick-title">Usar una regla existente</h3><button type="button" class="btn small" data-fu="rules-pick-close">CERRAR</button></div>
      <p class="os-view-caption">Elegí cualquier regla como punto de partida. La copia se abre a la derecha para que la adaptes a esta etapa antes de guardar.</p>
      <div class="fu-ref-picker-list">${(snap.rules||[]).map(r=>`<button type="button" data-fu="rules-template" data-fu-key="${esc(r.key)}"><b>${esc(snap.stages.find(s=>s.key===r.stage)?.title||r.stage)}</b><span>${esc(r.name||r.action)}</span><small>${esc((r.situations||[]).map(x=>labels[x]||x).join(', '))}</small></button>`).join('')}</div>
    </div></div>`:''}`;
}

  function fuResultsView(){
    return window.ProspectingResults.defaults(state.fu.resultsView||(state.fu.resultsView={windowKey:'semana',cohortBy:'contacto',period:'semana'}));
  }
  /** Las cohortes con las etapas del panel: habita. las manda calculadas; Turnia, desde sus cuentas (Odontólogos). */
  function fuResultsCohorts(id,snap){
    // Las dos apps mandan sus cohortes con su embudo de Follow-up; sin eso, Turnia se arma con sus cuentas.
    if(id==='habita'||snap.results&&snap.results.cohortFunnel)return snap.results&&snap.results.cohortFunnel;
    const rows=agData(id)&&agData(id).rows;
    if(!rows)return null;
    const cfg=AG.TURNIA;
    const stages=cfg.stages.filter((k)=>k!=='closed').map((k)=>({key:k,title:cfg.stageStep[k]}));
    return window.ProspectingResults.turniaCohorts(rows,stages);
  }

  function fuRendimiento() {
    const n = state.fu.n;
    const scope = fuScope();
    // Resultados en tres lecturas (results-view.js): la cola, las acciones y las cohortes del panel.
    if(window.ProspectingResults){
      const view=fuResultsView();
      const one=(id)=>{
        const snap=n.units[id];
        if(!snap)return `<section class="card glass" role="alert"><p>No pudimos consultar los resultados de ${esc(fuName(id))}.</p></section>`;
        return window.ProspectingResults.render(id,snap,view,{cohorts:fuResultsCohorts(id,snap)});
      };
      if(scope!=='todas')return one(scope);
      return fuUnits().filter((u)=>n.units[u.id]).map((u)=>`<section class="hero"><div>${fuDot(u.id)}<h1>${esc(u.name)}</h1><p>Cada producto con su definición de conversión: no se mezclan tasas.</p></div></section>${one(u.id)}`).join('');
    }
    const actors = F.actorRows(n, scope);
    return `<section class="hero"><div><span class="eyebrow">Rendimiento</span><h1>Qué mensajes y quién convierten</h1><p>Conversión: que la persona o la inmobiliaria avanzó de etapa después del envío, con la definición de cada producto. Con menos de 30 envíos, la muestra es chica.</p></div></section>
      ${state.unit === 'todas' ? fuToolbar({ search: false, groups: false, filters: false }) : ''}
      ${fuUnits().filter((u) => n.units[u.id]).map((u) => {
        const snap = n.units[u.id];
        const rows = F.versionRows(u.id, snap).filter((v) => v.executed > 0 || v.status !== 'archived');
        const sent = rows.reduce((s, v) => s + v.executed, 0);
        const conv = rows.reduce((s, v) => s + v.conversions, 0);
        const funnel = snap.funnel || [];
        return `<section class="card glass"><div class="card-head"><div>${fuDot(u.id)}<h2>${esc(u.name)}</h2></div></div>
          <div class="kpis">${kpi('Enviados desde Follow-up', int(sent), 'Una vez por persona y versión')}${kpi('Avanzaron después', int(conv), pct(sent ? conv / sent : null))}${funnel.slice(0, 3).map((s) => kpi(`${esc(s.title)} → ${esc(s.goal)}`, pct(s.rate), `${int(s.reached)} llegaron`)).join('')}</div>
          <div class="table-wrap" style="margin-top:12px"><table><thead><tr><th>Etapa</th><th>Versión</th><th>Enviadas</th><th>Avanzaron</th><th>Tasa</th>${u.id === 'habita' ? '<th>Tiempo mediano</th>' : ''}</tr></thead><tbody>
          ${rows.map((v) => `<tr><td>${esc(v.stageTitle)}${v.action !== 'principal' ? ` · ${esc(v.actionLabel)}` : ''}</td><td>V${v.version} ${v.status === 'test' ? '(a prueba)' : v.status === 'archived' ? '(archivada)' : ''}</td><td class="num">${int(v.executed)}</td><td class="num">${int(v.conversions)}</td><td class="num">${pct(v.rate)}${v.small ? ' <span class="sub">muestra chica</span>' : ''}${v.best ? ' <span class="signal">Mejor</span>' : ''}</td>${u.id === 'habita' ? `<td class="num">${v.medianHours === null || v.medianHours === undefined ? '—' : `${Math.round(v.medianHours)} h`}</td>` : ''}</tr>`).join('') || '<tr><td colspan="6" class="empty">Todavía no hay envíos desde Follow-up.</td></tr>'}
          </tbody></table></div></section>`;
      }).join('')}
      <section class="card glass"><div class="card-head"><div><h2>Por responsable</h2><p class="sub">Envíos confirmados por cada persona y cuántos avanzaron después.</p></div></div>
        <div class="table-wrap"><table><thead><tr><th>Quién</th><th>Producto</th><th>Enviados</th><th>Avanzaron</th><th>Tasa</th></tr></thead><tbody>
        ${actors.map((a) => `<tr><td>${esc(a.actor)}</td><td>${esc(fuName(a.unit))}</td><td class="num">${int(a.executions)}</td><td class="num">${int(a.conversions)}</td><td class="num">${pct(a.rate)}${a.executions < 30 ? ' <span class="sub">muestra chica</span>' : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Todavía no hay envíos.</td></tr>'}
        </tbody></table></div></section>`;
  }

  // ── La tarea: contexto, mensaje y checklist (como el detalle de Follow-up de habita.) ──
  function fuSituationOptions(situations, stage, unit) {
    // A stage is progress in the funnel; situations are independent metadata.
    // Recontact is available only once the first outbound contact exists.
    const first = unit === 'turnia' ? 'sin-saludo' : 'no-contactado';
    return Object.entries(situations || {}).filter(([key]) =>
      !['recontactar_vacaciones','recontactar_mas_adelante'].includes(key) || stage !== first);
  }

  // ── Comentarios de la ficha ──
  // Notas entre quien opera y la extensión, por contacto: la extensión deja
  // qué vio o qué necesita, y la persona le deja indicaciones. Viven en Chapa
  // (no cambian etapa, situación ni envíos del producto).
  state.fu.comments = { key: null, list: [], loading: false, error: null, sending: false };
  state.fu.commentIndex = {};
  const fuCommentAuthor = (c) => c.bot ? `Extensión${c.by ? ` (${c.by})` : ''}` : c.by || 'Equipo';
  function fuCommentsInner(t) {
    const c = state.fu.comments, it = t.item || {};
    const mine = c.key === `${t.unit}:${it.id}`;
    const list = mine ? c.list : [];
    const body = !mine || c.loading ? '<p class="os-fu-comments-empty">Cargando comentarios…</p>'
      : c.error ? `<p class="os-fu-comments-empty" role="alert">${esc(c.error)} <button type="button" class="btn small" data-fu="comments-reload">Reintentar</button></p>`
      : list.length ? `<ol class="os-fu-comments-list">${list.map((m) => `<li data-author="${m.bot ? 'extension' : 'persona'}"><span class="os-fu-comment-meta"><b>${esc(fuCommentAuthor(m))}</b><time>${esc(dayTime(m.at))}</time></span><p>${esc(m.text)}</p></li>`).join('')}</ol>`
      : `<p class="os-fu-comments-empty">Todavía no hay comentarios. ${agentMode() ? 'Dejale una nota al equipo.' : 'Dejale una indicación a la extensión o una nota para vos.'}</p>`;
    return `<h2>Comentarios${list.length ? ` <span class="os-fu-comments-count">${list.length}</span>` : ''}</h2>
      ${body}
      <form data-fu-comment-form>
        <textarea class="input" aria-label="Nuevo comentario" name="texto" rows="2" maxlength="2000" required placeholder="${agentMode() ? 'Comentario para el equipo' : 'Comentario para la extensión o para el equipo'}"></textarea>
        <button type="submit" class="btn primary" data-testid="fu-comment-send" ${c.sending ? 'disabled' : ''}>${c.sending ? 'Guardando…' : 'Dejar comentario'}</button>
      </form>`;
  }
  function fuCommentsBox(t) {
    if (!t || !t.item || !t.item.id || t.mode === 'abriendo' || state.demo) return '';
    // Read once per contact, after this paint; the box fills in by itself.
    if (state.fu.comments.key !== `${t.unit}:${t.item.id}`) queueMicrotask(() => { if (state.fu.task === t) fuCommentsOpen(t); });
    return `<section class="os-fu-comments" data-fu-comments data-testid="fu-comments" aria-live="polite">${fuCommentsInner(t)}</section>`;
  }
  /** Repaints only the comments box: a full render would drop what is being typed elsewhere. */
  function fuCommentsPaint() {
    const t = state.fu.task, box = main.querySelector('[data-fu-comments]');
    if (!t || !box) return;
    const draft = box.querySelector('textarea')?.value || '';
    box.innerHTML = fuCommentsInner(t);
    const area = box.querySelector('textarea');
    if (area && draft && !state.fu.comments.cleared) area.value = draft;
    state.fu.comments.cleared = false;
  }
  async function fuCommentsOpen(t, { force } = {}) {
    const it = t && t.item;
    if (!it || !it.id || state.demo) return;
    const key = `${t.unit}:${it.id}`, c = state.fu.comments;
    if (c.key === key && !force && (c.loading || !c.error)) { fuCommentsPaint(); return; }
    state.fu.comments = { key, list: [], loading: true, error: null, sending: false };
    fuCommentsPaint();
    try {
      const r = await api('comments', { query: { unit: t.unit, id: it.id } });
      if (state.fu.comments.key !== key) return;
      state.fu.comments = { key, list: r.comments || [], loading: false, error: null, sending: false };
    } catch (err) {
      if (state.fu.comments.key !== key) return;
      state.fu.comments = { key, list: [], loading: false, error: err.message || 'No se pudieron leer los comentarios.', sending: false };
    }
    fuCommentsPaint();
  }
  async function fuCommentSend(form) {
    const t = state.fu.task, it = t && t.item, c = state.fu.comments;
    const text = String(new FormData(form).get('texto') || '').trim();
    if (!it || !text || c.sending) return;
    const key = `${t.unit}:${it.id}`;
    c.sending = true;
    fuCommentsPaint();
    try {
      const r = await api('comments', { method: 'POST', body: { unit: t.unit, id: it.id, name: t.name || it.name, text, ...(agentMode() ? { ejecutor: 'bot' } : {}) } });
      if (state.fu.comments.key === key) state.fu.comments = { key, list: r.comments || [], loading: false, error: null, sending: false, cleared: true };
      state.fu.commentIndex[key] = { n: (r.comments || []).length, at: new Date().toISOString() };
      toast('Comentario guardado.');
    } catch (err) {
      c.sending = false;
      toast(err.message || 'No se pudo guardar el comentario.', true);
    }
    fuCommentsPaint();
  }
  /** Which contacts have comments, to mark them in the queue. Never blocks the queue. */
  let fuCommentIndexAt = 0;
  async function fuCommentIndexLoad() {
    if (state.demo || Date.now() - fuCommentIndexAt < 60_000) return;
    fuCommentIndexAt = Date.now();
    try {
      const got = await Promise.all(fuUnits().map((u) => api('comments', { query: { unit: u.id } }).then((r) => [u.id, r.index || {}]).catch(() => null)));
      let changed = false;
      for (const pair of got) {
        if (!pair) continue;
        for (const k of Object.keys(state.fu.commentIndex)) if (k.startsWith(pair[0] + ':')) delete state.fu.commentIndex[k];
        for (const [id, v] of Object.entries(pair[1])) { state.fu.commentIndex[`${pair[0]}:${id}`] = v; changed = true; }
      }
      if (changed && !state.fu.task && isFu() && fuView() === 'hoy') render();
    } catch { /* la cola no depende de esto */ }
  }
  const fuCommentChip = (x) => {
    const c = state.fu.commentIndex[`${x.unit}:${x.id}`];
    return c ? `<span class="os-fu-comment-chip" data-testid="fu-comment-chip" title="Tiene comentarios">💬${c.n > 1 ? ` ${c.n}` : ''}</span>` : '';
  };

  // ── Comentarios en «Más información» de las tareas para Facu (o Axel) ──
  // Lo que es para una persona (responsable Facu o Axel, o pasada a uno de
  // ellos) muestra en la tarjeta de la cola el hilo de comentarios del
  // contacto y el campo para dejar uno, sin tomar la tarea.
  state.fu.cardComments = {};
  state.fu.cardOpen = null;
  const fuForPerson = (x) => fuExecutor(x) !== 'extension' || /^Pasada a (Facu|Axel)\b/.test(String(x.blocked || ''));
  function fuCardCommentsInner(x) {
    const key = `${x.unit}:${x.id}`, c = state.fu.cardComments[key];
    const list = c?.list || [];
    const body = !c || c.loading ? '<p class="os-fu-comments-empty">Cargando comentarios…</p>'
      : c.error ? `<p class="os-fu-comments-empty" role="alert">${esc(c.error)}</p>`
      : list.length ? `<ol class="os-fu-comments-list">${list.map((m) => `<li data-author="${m.bot ? 'extension' : 'persona'}"><span class="os-fu-comment-meta"><b>${esc(fuCommentAuthor(m))}</b><time>${esc(dayTime(m.at))}</time></span><p>${esc(m.text)}</p></li>`).join('')}</ol>`
      : '<p class="os-fu-comments-empty">Todavía no hay comentarios: falta el motivo por el que se pasó.</p>';
    return `<h2>Comentarios${list.length ? ` <span class="os-fu-comments-count">${list.length}</span>` : ''}</h2>
      ${body}
      <form data-fu-card-comment-form data-fu-key="${esc(key)}">
        <textarea class="input" aria-label="Nuevo comentario" name="texto" rows="2" maxlength="2000" required placeholder="Comentario para el equipo o la extensión"></textarea>
        <button type="submit" class="btn primary" data-testid="fu-card-comment-send" ${c?.sending ? 'disabled' : ''}>${c?.sending ? 'Guardando…' : 'Dejar comentario'}</button>
      </form>`;
  }
  function fuCardCommentsBox(x) {
    if (state.demo || !x || !x.id || !fuForPerson(x)) return '';
    return `<section class="os-fu-comments os-fu-card-comments" data-fu-card-comments="${esc(x.unit + ':' + x.id)}" data-testid="fu-card-comments" aria-live="polite">${fuCardCommentsInner(x)}</section>`;
  }
  /** Repaints only that card's box, keeping what is being typed. */
  function fuCardCommentsPaint(key) {
    const x = fuFind(key);
    for (const box of main.querySelectorAll('[data-fu-card-comments]')) {
      if (box.dataset.fuCardComments !== key || !x) continue;
      const draft = box.querySelector('textarea')?.value || '';
      box.innerHTML = fuCardCommentsInner(x);
      const area = box.querySelector('textarea');
      if (area && draft && !state.fu.cardComments[key]?.cleared) area.value = draft;
      if (state.fu.cardComments[key]) state.fu.cardComments[key].cleared = false;
    }
  }
  async function fuCardCommentsLoad(key) {
    const x = fuFind(key);
    if (!x || !fuForPerson(x) || state.demo) return;
    const cur = state.fu.cardComments[key];
    if (cur && (cur.loading || !cur.error)) { fuCardCommentsPaint(key); return; }
    state.fu.cardComments[key] = { list: [], loading: true, error: null, sending: false };
    fuCardCommentsPaint(key);
    try {
      const r = await api('comments', { query: { unit: x.unit, id: x.id } });
      state.fu.cardComments[key] = { list: r.comments || [], loading: false, error: null, sending: false };
    } catch (err) {
      state.fu.cardComments[key] = { list: [], loading: false, error: err.message || 'No se pudieron leer los comentarios.', sending: false };
    }
    fuCardCommentsPaint(key);
  }
  async function fuCardCommentSend(form) {
    const key = form.dataset.fuKey, x = fuFind(key), c = state.fu.cardComments[key];
    const text = String(new FormData(form).get('texto') || '').trim();
    if (!x || !text || c?.sending) return;
    state.fu.cardComments[key] = { ...(c || { list: [], loading: false, error: null }), sending: true };
    fuCardCommentsPaint(key);
    try {
      const r = await api('comments', { method: 'POST', body: { unit: x.unit, id: x.id, name: x.name, text, ...(agentMode() ? { ejecutor: 'bot' } : {}) } });
      state.fu.cardComments[key] = { list: r.comments || [], loading: false, error: null, sending: false, cleared: true };
      state.fu.commentIndex[key] = { n: (r.comments || []).length, at: new Date().toISOString() };
      if (state.fu.comments.key === key) state.fu.comments = { key, list: r.comments || [], loading: false, error: null, sending: false };
      toast('Comentario guardado.');
    } catch (err) {
      state.fu.cardComments[key] = { ...state.fu.cardComments[key], sending: false };
      toast(err.message || 'No se pudo guardar el comentario.', true);
    }
    fuCardCommentsPaint(key);
  }

  function renderFuTask(t) {
    const it = t.item || {};
    // After a confirmed send, show a durable receipt with a separate Next
    // action. Confirmation is never conflated with release or with claiming.
    if(t.mode==='confirmado')return `${demoBanner()}
      <section class="os-fu-confirmed-receipt" data-testid="fu-confirmed-receipt" role="status">
        <span class="os-fu-confirmed-icon" aria-hidden="true">✓</span>
        <h1>Envío confirmado</h1>
        <p>El mensaje a <strong>${esc(t.name||it.name)}</strong> quedó registrado como enviado.</p>
        <p class="os-fu-confirmed-hint">Podés seguir trabajando en la misma cola y con los mismos filtros.</p>
        <div class="os-fu-confirmed-actions">
          <button type="button" class="btn primary" data-fu="next-after" data-testid="fu-next-confirmed">Siguiente tarea →</button>
          <button type="button" class="btn" data-fu="back" data-testid="fu-confirmed-back">Volver a la cola</button>
        </div>
      </section>`;
    const u = unitOf(t.unit);
    const snap = state.fu.n && state.fu.n.units[t.unit];
    const situations = (snap && snap.labels && snap.labels.situations) || {};
    const commercialStage = F.commercialStages(t.unit,snap).find(v=>!v.situation&&v.technical.includes(it.stage));
    const exec = t.mode === 'ejecutar';
    const acc = fuAccount(t.unit, it);
    const me = state.session && state.session.user && state.session.user.name;
    const otherClaim = it.claim && it.claim.by !== me;
    const rawWhatsApp=String(t.whatsappUrl||'');
    const nativeWhatsApp=window.ProspectingWhatsApp?.nativeLink(rawWhatsApp,t.phone||it.phone,(t.messages||[]).join('\n\n')||t.message||'')||'';
    const appWhatsApp=window.ProspectingWhatsApp?.appLink(rawWhatsApp,t.phone||it.phone,(t.messages||[]).join('\n\n')||t.message||'')||'';
    // Phone: the app's own link, followed in this tab, so coming back from
    // WhatsApp lands on this screen and not on an empty browser tab.
    const phoneWhatsApp=window.ProspectingWhatsApp?.isMobileClient(window)&&appWhatsApp;
    const whatsappActions=exec&&rawWhatsApp?`<a class="btn primary os-fu-wa-native" ${phoneWhatsApp?`href="${esc(appWhatsApp)}"`:`href="${esc(nativeWhatsApp||rawWhatsApp)}" target="habita-followup-whatsapp"`}
      data-fu="open-native" data-testid="fu-open-mobile" aria-label="Abrir conversación en la aplicación de WhatsApp">
      ${icon.wa} Abrir WhatsApp</a>
      <a class="btn primary os-fu-wa-desktop" href="${esc(rawWhatsApp)}" target="habita-followup-whatsapp"
      data-fu="open-native" data-testid="fu-open-desktop">${icon.wa} Abrir WhatsApp Web</a>`:'';
    if(t.mode==='abriendo')return `${demoBanner()}
      <div class="toolbar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button class="btn small" type="button" data-fu="back" data-testid="fu-opening-back">← Volver a la cola</button><span class="sub os-fu-lock-note" role="status">Reservándola para vos…</span></div>
      <section class="hero os-fu-mobile-title"><div>${fuDot(t.unit)}<h1>${esc(t.name || it.name)}</h1><p>Etapa: ${esc(commercialStage?.title || it.stageTitle || '')}${it.situationLabel ? ` · Situación: ${esc(it.situationLabel)}` : ''}</p>${it.action?`<p class="os-fu-technical-context">Próxima acción: ${esc(it.action)}</p>`:''}</div></section>
      <div class="os-fu-opening" data-testid="fu-opening" aria-busy="true"><span class="os-fu-opening-bar"></span><span class="os-fu-opening-bar"></span><span class="os-fu-opening-bar"></span><p>Armando el mensaje…</p><p class="os-fu-opening-slow">Está tardando más de lo normal. Podés esperar o volver a la cola.</p></div>`;
    return `${demoBanner()}
      <div class="toolbar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button class="btn small" type="button" data-fu="back">← Volver a la cola</button>${exec ? `<span class="sub os-fu-lock-note">Reservada para vos${t.lockedUntil ? ` hasta las ${esc(new Date(t.lockedUntil).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }))}` : ' 10 minutos'}</span>` : otherClaim ? `<span class="badge off">Lo tiene ${esc(it.claim.by)}</span>` : ''}</div>
      <section class="hero os-fu-mobile-title"><div>${fuDot(t.unit)}<h1>${esc(t.name || it.name)}</h1><p>Etapa: ${esc(commercialStage?.title || it.stageTitle || '')}${it.situationLabel ? ` · Situación: ${esc(it.situationLabel)}` : ''}</p>${commercialStage && it.stageTitle && commercialStage.title !== it.stageTitle ? `<p class="os-fu-technical-context">Actividad: ${esc(it.stageTitle)}</p>` : ''}</div></section>
      ${exec?`<div class="os-fu-mobile-send" data-testid="fu-mobile-actions">
        ${(t.stage||it.stage)==='sin-demo'?fuCreateDemoButton(t.unit,(t.links&&t.links.createDemo)||it.createDemo,{long:true,testid:'fu-create-demo-mobile'}):''}
        ${whatsappActions}
        <button type="button" class="btn os-fu-mobile-copy" data-fu="copy" data-fu-index="0">${icon.copy} Copiar mensaje</button>
        <button type="button" class="btn os-fu-open-blank" data-fu="open-blank" data-testid="fu-open-without-text">Abrir sin texto</button>
        <p>Abrir WhatsApp no confirma el envío. Volvé acá después de enviarlo.
          ${nativeWhatsApp&&rawWhatsApp?`<a class="os-fu-app-fallback" href="${esc(nativeWhatsApp)}" target="habita-followup-whatsapp" data-fu="open-native" data-testid="fu-open-fallback">Si no se abre, probá con el enlace de WhatsApp</a>`:''}
        </p>
        <button type="button" class="btn os-fu-mobile-confirm" data-fu="confirm" data-testid="fu-confirm-mobile">✓ Confirmar envío</button>
         <button type="button" class="btn primary os-fu-confirm-next" data-fu="confirm-and-next" data-testid="fu-confirm-next-desktop">✓ Confirmar envío y siguiente →</button>
        <button type="button" class="btn os-fu-mobile-next" data-fu="next-after" data-testid="fu-next-mobile"
          aria-label="Soltar esta tarea sin confirmar envío y tomar la siguiente de la misma cola">Siguiente tarea →</button>
        ${t.unit==='habita'? `<details class="os-fu-handoff" data-testid="fu-handoff">
          <summary class="btn" style="cursor:pointer">Pasar a Facu - Axel</summary>
          <label class="os-fu-handoff-reason">Por qué se la pasás <small>(obligatorio para Facu; queda en sus comentarios)</small>
            <textarea class="input" name="fu-handoff-motivo" rows="2" maxlength="2000" data-testid="fu-handoff-reason" placeholder="Qué pasó (mensaje y hora) y qué decisión hace falta"></textarea>
          </label>
          <div class="btns">
            <button class="btn small" type="button" data-fu="handoff-facu">Pasar a Facu</button>
            <button class="btn small" type="button" data-fu="handoff-axel">Pasar a Axel</button>
          </div>
        </details>`:''}
        <details class="os-fu-reclassify" data-testid="fu-reclassify">
          <summary class="btn os-fu-reclassify-cta" data-testid="fu-reclassify-open">Reclasificar</summary>
          <div class="os-fu-reclassify-body">
            ${t.unit==='habita'? `<form data-fu-change-stage>
              <label>Etapa comercial<select class="input" name="etapa" required>${F.commercialStages('habita',snap).filter(v=>v.technical.length>0 && !v.situation).map(v=>`<option value="${esc(v.technical.includes(it.stage)?it.stage:v.technical[0])}" ${v.technical.includes(it.stage)?'selected':''}>${esc(v.title)}</option>`).join('')}</select></label>
              <button type="submit" class="btn primary">Guardar etapa</button>
            </form>`:''}
            <form data-fu-change-situation>
              <label>Situación<select class="input" name="situacion" required>${fuSituationOptions(situations,it.stage,t.unit).map(([k,l])=>`<option value="${esc(k)}" ${k===it.situation?'selected':''}>${esc(l)}</option>`).join('')}</select></label>
              <input class="input" name="texto" placeholder="Motivo (opcional)" maxlength="500">
              <button type="submit" class="btn primary">Guardar situación</button>
            </form>
          </div>
        </details>
      </div>`:''}
      ${fuCommentsBox(t)}
      <div class="grid cols-3 os-fu-task-cards" data-testid="fu-detail">
        <section class="card glass os-fu-context-card"><h2>Contexto</h2>
          <dl class="facts">${it.sub && it.sub !== it.name ? `<dt>${esc(u.entity.org)}</dt><dd>${esc(it.sub)}</dd>` : ''}${t.phone || it.phone ? `<dt>WhatsApp</dt><dd>${esc(t.phone || it.phone)}</dd>` : ''}${it.zone ? `<dt>Zona</dt><dd>${esc(it.zone)}</dd>` : ''}<dt>Etapa</dt><dd>${esc(it.stageTitle || '')}</dd><dt>Prioridad</dt><dd>${esc(F.PRIORITY_LABEL[it.priority] || '')}${it.priorityManual ? ' (a mano)' : ''}</dd>${it.owner ? `<dt>Responsable</dt><dd>${esc(it.owner)}</dd>` : ''}${it.since ? `<dt>Último contacto</dt><dd>${esc(ago(it.since))}${it.lastText ? ` · ${esc(it.lastText)}` : ''}</dd>` : ''}${it.blocked ? `<dt>Bloqueada</dt><dd style="color:var(--bad-text)">${esc(it.blocked)}</dd>` : ''}${it.dueAt ? `<dt>Programada</dt><dd>${esc(dayTime(it.dueAt))}</dd>` : ''}</dl>
          <form class="section" data-fu-situation><h3>Situación</h3><select class="input" name="situacion" aria-label="Situación">${fuSituationOptions(situations,it.stage,t.unit).map(([k, l]) => `<option value="${esc(k)}" ${it.situation === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select><input class="input" name="texto" placeholder="Qué dijo (texto original)" value="${esc(it.situationNote || '')}"><button class="btn small" type="submit">Guardar situación</button></form>
          <form class="section" data-fu-reply><h3>Registrar una respuesta</h3><textarea class="input" name="texto" rows="2" placeholder="Lo que respondió por WhatsApp" required></textarea><select class="input" name="clasificacion" aria-label="Clasificación"><option value="">Resolver después (queda en Respuestas)</option>${fuSituationOptions(situations,it.stage,t.unit).filter(([k]) => k !== 'sin_respuesta').map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join('')}</select><button class="btn small" type="submit">Registrar</button></form>
          <div class="section"><h3>Prioridad y responsable</h3><div class="btns">${['alta', 'media', 'baja'].map((p) => `<button class="btn small ${it.priority === p ? 'primary' : ''}" type="button" data-fu="priority" data-fu-priority="${p}">${F.PRIORITY_LABEL[p]}</button>`).join('')}<button class="btn small ghost" type="button" data-fu="priority" data-fu-priority="">Automática</button></div>
            ${t.unit === 'turnia' ? `<form class="btns" data-fu-owner><input class="input" name="responsable" list="fu-owners" value="${esc(it.owner || '')}" placeholder="Facu, Axel…" style="flex:1 1 120px" aria-label="Responsable"><datalist id="fu-owners"><option>Facu</option><option>Axel</option>${me ? `<option>${esc(me)}</option>` : ''}</datalist><button class="btn small" type="submit">Asignar</button></form>` : '<p class="sub" style="margin:0">En habita. el responsable es el SDR de la cuenta.</p>'}</div>
          ${t.history && t.history.length ? `<div class="section"><h3>Últimas acciones</h3><ul class="history">${t.history.map((h) => `<li><time>${esc(dayTime(h.at))}</time><span>${esc(h.text)}</span></li>`).join('')}</ul></div>` : ''}
        </section>
        <section class="card glass os-fu-message-card"><h2>Mensaje</h2><div class="os-fu-preview-card is-action"><strong>Próxima acción</strong><p>${esc(it.action||it.actionReason||'Sin acción pendiente')}</p></div>
          ${exec ? `${t.warnings.map((w) => `<div class="notice glass"><span>${esc(w)}</span></div>`).join('')}${fuDemoWarning(t)}
            ${t.messages.map((m, i) => `<div class="section"><h3>${t.messages.length > 1 ? `Mensaje ${i + 1} de ${t.messages.length}` : `V${esc(t.version || '')}`}</h3><p style="margin:0;white-space:pre-wrap;font-size:15px" data-testid="fu-message" data-index="${i}">${esc(m)}</p><div class="btns"><button class="btn small" type="button" data-fu="copy" data-fu-index="${i}">${icon.copy} Copiar</button></div></div>`).join('')}
            <div class="section"><h3>Observaciones</h3><p style="margin:0;white-space:pre-wrap;font-size:14px">${esc(t.notes||'Sin observaciones registradas.')}</p></div>`
          : `<p class="sub">${it.action ? `Próxima acción: <strong>${esc(it.action)}</strong>.` : esc(it.actionReason || 'No hay nada para mandarle ahora.')}</p>${it.action && !fuStopped(it) && !it.dueAt && !otherClaim ? `<button class="btn primary" type="button" data-fu="claim" data-fu-key="${esc(it.key)}">Tomarla y armar el mensaje</button>` : ''}`}
          <div class="section"><h3>Enlaces</h3><div class="btns">${t.links && t.links.demo ? `<a class="btn small" href="${esc(t.links.demo)}" target="_blank" rel="noopener">${icon.ext} Su demo</a>` : it.demoUrl ? `<a class="btn small" href="${esc(it.demoUrl)}" target="_blank" rel="noopener">${icon.ext} Su demo</a>` : ''}${t.links && t.links.panel ? `<a class="btn small" href="${esc(t.links.panel)}" target="_blank" rel="noopener">${icon.ext} Su panel</a>` : ''}<a class="btn small" href="${esc(u.appUrl)}" target="_blank" rel="noopener">${icon.ext} Abrir ${esc(u.appName)}</a>${acc ? `<button class="btn small" type="button" data-fu="ficha" data-fu-account="${esc(acc.id)}">Ver la ficha</button>` : ''}</div></div>
        </section>
        <section class="card glass os-fu-execution-card"><h2>${exec ? 'Antes de mandar' : 'Acciones'}</h2>
          ${fuCreateDemo(t,it,u)}
          ${exec && t.checklist.length ? `<ul class="history" data-testid="fu-checklist">${t.checklist.map((c) => `<li data-check="${esc(c.key)}" data-ok="${c.ok}"><time>${c.ok ? '✓' : '✗'}</time><span><strong>${esc(c.label)}</strong>${c.note ? ` · ${esc(c.note)}` : ''}</span></li>`).join('')}</ul>` : ''}
          ${exec ? `<div class="btns os-fu-execution-primary">${whatsappActions}<button class="btn" type="button" data-fu="confirm" data-testid="fu-confirm">Confirmar envío</button></div>
            <p class="sub" style="margin:0">Abrir el chat no cuenta. Confirmá cuando lo veas enviado; si el número del chat no coincide, no lo mandes.</p>
            <form class="section" data-fu-fail><h3>No salió</h3><input class="input" name="motivo" placeholder="Por qué" aria-label="Motivo"><select class="input" name="tipo" aria-label="Tipo"><option value="">Otro motivo</option><option value="sin_whatsapp">No tiene WhatsApp</option><option value="numero_incorrecto">Número incorrecto</option></select><button class="btn small" type="submit">Registrar que no salió</button></form>` : ''}
          <form class="section" data-fu-snooze><h3>Omitir o reprogramar</h3><div class="btns">${[['1', 'Mañana'], ['3', 'En 3 días'], ['7', 'En una semana']].map(([d, l]) => `<button class="btn small" type="button" data-fu="snooze-days" data-fu-days="${d}">${l}</button>`).join('')}</div><input class="input" type="date" name="hasta" aria-label="Otra fecha"><input class="input" name="motivo" placeholder="Motivo (opcional)"><button class="btn small" type="submit">Reprogramar</button>${it.snoozedUntil ? `<button class="btn small ghost" type="button" data-fu="unsnooze">Volver a la cola</button>` : ''}</form>
          ${exec ? `<button class="btn ghost" type="button" data-fu="next-after">Siguiente pendiente →</button>` : ''}
        </section>
      </div>`;
  }

  /**
   * «Crear demo» a mano, en la app: abre la propiedad que Prospectos ya dejó en su panel (sus fotos a
   * un clic) o, si no hay, el inicio de una demo nueva. Para cuando la extensión no puede hacerla.
   * Se ve en la tarjeta de la cola, en la tarea (como botón principal) y en Leads, aunque esté bloqueada.
   */
  function fuCreateDemoHref(unit,path){
    const u=unitOf(unit);
    if(!path||!u?.appUrl)return null;
    try{return new URL(path,u.appUrl).toString();}catch{return null;}
  }
  const fuCreateDemoPrepared=(path)=>Boolean(path)&&!/\/propiedades\/nueva(\?|$)/.test(path);
  /** El botón: `small` en filas y tarjetas; `label` largo en la tarea. */
  function fuCreateDemoButton(unit,path,{small=false,long=false,testid='fu-create-demo'}={}){
    const href=fuCreateDemoHref(unit,path);
    if(!href)return '';
    const prepared=fuCreateDemoPrepared(path);
    return `<a class="btn primary${small?' small':''}" href="${esc(href)}" target="_blank" rel="noopener" data-testid="${esc(testid)}" title="${prepared?'Abre la propiedad que Prospectos dejó en su panel: importá sus fotos, generá y publicá':'Abre una demo nueva: pegá el aviso, generá y publicá'}">${icon.ext} ${long&&prepared?'Crear demo con la propiedad preparada':'Crear demo'}</a>`;
  }
  function fuCreateDemo(t,it,u){
    const path=(t.links&&t.links.createDemo)||it.createDemo;
    if(!path||(t.stage||it.stage)!=='sin-demo')return '';
    const prepared=fuCreateDemoPrepared(path);
    const button=fuCreateDemoButton(t.unit||it.unit,path,{long:true});
    if(!button)return '';
    return `<div class="os-fu-create-demo" data-testid="fu-create-demo-box"><div class="btns">${button}</div>
      <p class="sub" style="margin:4px 0 8px">${prepared?'Abre la propiedad que ya está en su panel: tocá «Importar fotos de la publicación», elegí las mejores, generá y publicá.':'Abre una demo nueva en '+esc(u.appName)+': pegá el aviso, generá y publicá.'} Al publicarla, la tarea avanza sola.</p></div>`;
  }

  /** El mensaje armado por la app lleva la demo de otra cuenta (por ejemplo, la de otro consultorio con el mismo número). */
  function fuDemoWarning(t) {
    const u = unitOf(t.unit);
    const d = state.data[t.unit];
    const acc = fuAccount(t.unit, t.item);
    if (!u || !acc || !d || !d.accounts) return '';
    const check = C.demoCheck(acc, u, d.accounts, (t.messages || []).join('\n'));
    return check.ok ? '' : `<div class="notice glass" data-testid="fu-demo-problem"><span class="badge off">Demo equivocada</span><span>${esc(check.problem)} No lo mandes así.</span></div>`;
  }

  /** La cuenta de la planilla o de la app que corresponde a esta tarea (para abrir su ficha). */
  function fuAccount(unit, it) {
    const d = state.data[unit];
    if (!d || !d.accounts || !it) return null;
    const name = String(it.name || '').trim().toLowerCase();
    return d.accounts.find((a) => (it.code && a.id === it.code) || a.id === it.id) || d.accounts.find((a) => name && (String(a.org || '').trim().toLowerCase() === name || String(a.name || '').trim().toLowerCase() === name)) || null;
  }

  /** En la ficha: lo que dice la bandeja (situación, próxima acción, quién la tiene). */
  function fuForAccount(a, unit) {
    const n = state.fu.n;
    if (!n) return null;
    const name = String(a.org || a.name || '').trim().toLowerCase();
    return [...n.queue, ...n.scheduled, ...n.blocked].find((x) => x.unit === unit && (x.code === a.id || x.id === a.id || (name && x.name.trim().toLowerCase() === name))) || null;
  }
  function productActivity(a, u) {
    const link = u.demoLink(a);
    const facts = [
      link ? ['Su demo', `<a href="${esc(link)}" target="_blank" rel="noopener">${esc(link.replace(/^https?:\/\//, ''))}</a>`] : null,
      a.demoOpened ? ['Abrió la demo', esc(when(a.demoOpened))] : null,
      a.demoTried ? ['Probó la demo', esc(when(a.demoTried))] : null,
      a.demoChat ? ['Conversó en la demo', esc(when(a.demoChat))] : null,
      a.accountAt ? ['Cuenta creada', `${esc(when(a.accountAt))}${a.accountClinic ? ` · ${esc(a.accountClinic)}` : ''}`] : null,
      a.accountActive ? ['Cuenta activa', esc(when(a.accountActive))] : null,
      a.operationalAt ? ['Operativa desde', esc(when(a.operationalAt))] : null,
      a.clientAt ? ['Cliente desde', esc(when(a.clientAt))] : null,
    ].filter(Boolean);
    const fu = fuForAccount(a, u.id);
    return `${fu ? `<div class="section"><h3>Operación comercial · Follow-up</h3><p style="margin:0"><strong>${esc(fu.action || fu.actionReason || 'Sin acción')}</strong> · ${esc(fu.stageTitle)}${fu.situationLabel ? ` · ${esc(fu.situationLabel)}` : ''}</p><p class="sub" style="margin:0">${fu.claim ? `Lo tiene ${esc(fu.claim.by)}` : fu.blocked ? esc(fu.blocked) : fu.dueAt ? `Sale ${esc(dayTime(fu.dueAt))}` : 'En la cola'}${fu.owner ? ` · responsable ${esc(fu.owner)}` : ''}</p><div class="btns"><button class="btn small" type="button" data-fu="from-ficha" data-fu-key="${esc(fu.key)}">Abrir en la bandeja</button></div></div>` : ''}
      <div class="section"><h3>Actividad de producto</h3>${facts.length ? `<dl class="facts">${facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>` : `<p class="sub" style="margin:0">Todavía no hay actividad en ${esc(u.name)}.</p>`}</div>`;
  }

  // ── Eventos de la bandeja ──
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-fu], [data-fu-open]');
    if (!t || !main.contains(t) && !$('#drawer').contains(t)) return;
    const ds = t.dataset;
    if (ds.fu === undefined && ds.fuOpen) {
      if (e.target.closest('button, a, select, input, textarea, label')) return;
      const it = fuFind(ds.fuOpen);
      if (it) { state.fu.selectedQueueKey=it.key;render(); }
      return;
    }
    if (ds.arm && ds.armed !== '1') return; // la confirmación en dos clics la maneja el panel
    const task = state.fu.task;
    const it = task && task.item;
    const fields = () => ({ ...F.taskFields(it), ...(task.versionId ? { version: task.versionId } : {}), ...(task.actionKey ? { tarea: task.actionKey } : {}), ...(task.stage ? { etapa: task.stage } : {}) });
    switch (ds.fu) {
      case 'sub': state.fu.sub = ds.fuSub; store('fu-sub', state.fu.sub); go(state.unit, state.fu.sub); break;
      case 'reply-select': fuReplyState().selected=ds.fuKey;render();break;
      case 'reply-manual': fuReplyState().manual=!fuReplyState().manual;render();break;
      case 'reply-to-queue': { state.fu.task=null;go(state.unit,'hoy');const x=[...state.fu.n.queue,...state.fu.n.blocked,...state.fu.n.scheduled].find(x=>x.unit===state.unit&&x.id===ds.fuId);if(x){state.fu.task={unit:x.unit,mode:'ver',item:x,name:x.name,messages:[],warnings:[],checklist:[],history:[],links:{}};render();}break; }
      case 'next-preview': {
        const rows=fuQueueSelection(fuScope()).rows;
        // Sin elegida, la tarjeta muestra la primera: «Siguiente» va a la segunda, no se queda en la misma.
        const i=Math.max(0,rows.findIndex(x=>x.key===state.fu.selectedQueueKey));
        if(rows.length)state.fu.selectedQueueKey=rows[(i+1)%rows.length].key;
        render();break;
      }
      case 'queue-whatsapp': {
        const x=fuFind(ds.fuKey);
        if(!x?.wa||!x.phone){toast('Este contacto no tiene WhatsApp válido.',true);break;}
        // Con el borrador ya escrito, igual que «Copiar borrador». Si le falta el inmueble, el chat abre vacío.
        const draft=fuDraftMessage(x);
        openWhatsApp(x.phone,draft.includes('{{inmueble_candidato}}')?'':draft);
        break;
      }
      case 'queue-view': {
        const item=fuFind(ds.fuKey);
        if(item){
          state.fu.selectedQueueKey=item.key;render();
        }
        break;
      }
      case 'queue-edit-situation': {
        const item=fuFind(ds.fuKey);
        if(item){
          state.fu.selectedQueueKey=item.key;
          const row=main.querySelector('[data-fu-row-field="situation"][data-fu-key="'+CSS.escape(item.key)+'"]');
          if(row){row.focus();row.click();}else render();
        }
        break;
      }
      case 'ov-period': {
        ovState().view.period = ds.fuPeriod; render(); ovLoad(); break;
      }
      case 'ov-grain': {
        ovState().view.grain = ds.fuGrain; render(); break;
      }
      case 'ov-evo-weeks': {
        ovState().view.evoWeeks = Number(ds.fuWeeks) || 4; render(); evoLoad(); break;
      }
      case 'ov-evo-step': {
        const v = ovState().view, id = ds.fuUnitId, k = ds.fuEvoStep;
        const keys = (withTargets(unitOf(id)).targets || []).map((t) => t.key);
        const on = new Set(v.evoSel[id] || window.ProspectingOverview.evoDefault(keys));
        if (on.has(k)) on.delete(k); else on.add(k);
        v.evoSel[id] = keys.filter((x) => on.has(x)); render(); break;
      }
      case 'ov-step': {
        ovState().view.step[ds.fuUnitId] = Number(ds.fuStep); render(); break;
      }
      case 'results-window': {
        const r=fuResultsView();
        r.windowKey=ds.fuWindow;render();break;
      }
      case 'results-cohort': {
        const r=fuResultsView();
        r.cohortBy=ds.fuCohort;r.cohortBack=0;render();break;
      }
      case 'results-cohort-back': {
        const r=fuResultsView();
        r.cohortBack=Math.max(0,Number(ds.fuBack)||0);render();break;
      }
      case 'results-period': {
        const r=fuResultsView();
        r.period=ds.fuPeriod;r.day=null;render();break;
      }
      case 'results-day': {
        const r=fuResultsView();
        r.day=ds.fuDay&&r.day!==ds.fuDay?ds.fuDay:null;render();break;
      }
      case 'results-open': {
        const r=fuResultsView();
        r.open=r.open===ds.fuBar?null:ds.fuBar;render();break;
      }
      case 'results-action': {
        // A double click opens the row too: its second click is ignored instead of closing it again.
        if(e.detail>1)break;
        const r=fuResultsView();
        r.action=r.action===ds.fuActionType?null:ds.fuActionType;render();break;
      }
      case 'results-weights-toggle': {
        e.preventDefault();
        const r=fuResultsView();
        r.weightsOpen=!r.weightsOpen;render();break;
      }
      case 'queue-stage': {
        const q=fuQueueState();q.commercial=ds.fuStage||null;q.tech=null;q.situation=null;q.rule=null;q.closed=false;q.limit=25;render();break;
      }
      case 'queue-kpi': {
        const q=fuQueueState();
        if(ds.fuKpi==='respuestas'&&q.kpi==='respuestas'&&state.unit!=='todas'){go(state.unit,'responder');break;}
        q.kpi=ds.fuKpi;q.group=null;q.closed=false;q.limit=25;render();break;
      }
      case 'queue-situation': {
        const q=fuQueueState();q.situation=ds.fuSituation||null;q.limit=25;render();break;
      }
      case 'queue-closed': {
        const q=fuQueueState();q.closed=ds.fuClosed==='1';q.rule=null;q.group=null;q.situation=null;q.limit=25;render();break;
      }
      case 'queue-more': fuQueueState().limit+=25;render();break;
      case 'queue-filters': {const q=fuQueueState();q.filtersOpen=!q.filtersOpen;render();break;}
      case 'queue-executor': {const q=fuQueueState();q.executor=ds.fuExecutor||null;q.limit=25;render();break;}
      case 'tp-status': {const tp=state.fu.tp||(state.fu.tp={status:'',q:''});tp.status=ds.fuTag||'';state.more['fu-prospectos']=false;render();break;}
      case 'tp-reload': {state.data.turnia=null;loadUnit('turnia',{quiet:true,noSync:true}).then(render);render();break;}
      case 'tag-rubro': case 'tag-sdr': {const q=fuQueueState();q[ds.fu==='tag-rubro'?'rubro':'sdr']=ds.fuTag||null;q.limit=25;state.more['fu-prospectos']=false;render();break;}
      case 'queue-period': {const q=fuQueueState();q.period=ds.fuPeriod||null;q.limit=25;render();break;}
      case 'queue-line': {const q=fuQueueState();q.line=ds.fuLine||null;q.limit=25;render();break;}
      case 'funnel-period': {
        const p=fuChartPeriod();p.preset=ds.fuPeriod||'todo';p.from='';p.to='';
        state.fu.chartFocus=null;await loadFollowup({quiet:true});render();break;
      }
      case 'funnel-compare': {
        state.fu.funnelCompare=ds.fuPeriod||'semana';state.fu.chartFocus=null;state.fu.funnelReviewLimit=80;render();break;
      }
      case 'funnel-window': {
        const step=Number(ds.fuStep),prev=state.fu.chartFocus;
        state.fu.chartFocus=prev?.mode==='window'&&prev.step===step?null:{step,mode:'window'};
        state.fu.funnelReviewLimit=80;render();break;
      }
      case 'funnel-select': {
        const next={step:Number(ds.fuStep),mode:ds.fuMode};
        const prev=state.fu.chartFocus;
        state.fu.chartFocus=prev?.step===next.step&&prev?.mode===next.mode?null:next;
        state.fu.funnelReviewLimit=80;
        render();break;
      }
      case 'funnel-reset':state.fu.chartFocus=null;render();break;
      case 'funnel-review-more':state.fu.funnelReviewLimit=(state.fu.funnelReviewLimit||80)+80;render();break;
      case 'leads-stage': state.fu.leadsStage = ds.fuStage; state.fu.leadsState = ''; render(); break;
      case 'leads-state': state.fu.leadsState = ds.fuState || ''; render(); break;
      case 'leads-pick': state.fu.leadsStage = ds.fuStage; state.fu.leadsState = ds.fuState || ''; render(); document.querySelector('[data-testid="leads-detail"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); break;
      case 'leads-retake': {
        if (await fuOp(state.unit, { op: 'handoff', inmobiliaria: ds.fuId, para: null }, { label: `${ds.fuName || 'La inmobiliaria'} volvió a la cola.` })) loadFollowup();
        break;
      }
      case 'pipeline-stage': state.fu.pipelineStage = ds.fuStage; state.fu.technicalStage = null; state.fu.pipelineSituation=null;render(); break;
      case 'pipeline-technical': state.fu.technicalStage = ds.fuStage || null; render(); break;
      case 'pipeline-situation': state.fu.pipelineSituation=ds.fuSituation||null;render();break;
      case 'catalog-stage': state.fu.catalogStage=ds.fuStage;state.fu.catalogEdit=null;state.fu.newStage=false;render();break;
      case 'state-toggle': {
        const key=ds.fuKey,enabled=ds.fuEnabled==='1',stage=state.fu.catalogStage||'contactado';
        const stateRow=(state.fu.n?.units?.[state.unit]?.catalog?.states||[]).find(s=>s.key===key&&s.commercial_stage===stage);
        if(enabled&&stateRow&&!stateRow.maps_to&&!stateRow.product_stage){
          state.fu.catalogEdit={key,base:false,create:false,commercial_stage:stage};
          toast('Primero configurá a qué respuesta o condición del embudo corresponde.',true);render();break;
        }
        if(await fuOp(state.unit,{op:'state-toggle',valores:{key,commercial_stage:stage,enabled}},
          {label:enabled?'Situación habilitada.':'Situación deshabilitada.'})){
          await loadFollowup({quiet:true});render();
        }
        break;
      }
      case 'new-stage': state.fu.newStage=!state.fu.newStage;state.fu.catalogEdit=null;render();break;
      case 'new-situation': state.fu.catalogEdit={key:null,base:false,create:true,commercial_stage:state.fu.catalogStage||'contactado'};render();break;
      case 'edit-situation': state.fu.catalogEdit={key:ds.fuKey,base:ds.fuBase==='1',create:false,commercial_stage:state.fu.catalogStage||'contactado'};render();break;
      case 'catalog-cancel': state.fu.catalogEdit=null;render();break;
      case 'state-restore': {
        const canonical=state.fu.n.units.habita?.labels?.situations||{};
        if(await fuOp('habita',{op:'state-save',valores:{base:true,key:ds.fuKey,label:canonical[ds.fuKey],commercial_stage:state.fu.catalogStage||'contactado',description:'',examples:''}},{label:'Situación restaurada.'})){await loadFollowup({quiet:true});render();}
        break;
      }
      case 'state-delete': {
        if(!window.confirm('¿Eliminar esta situación de la etapa? Se conservan el historial y las reglas guardadas.'))break;
        if(await fuOp(state.unit,{op:'state-delete',valores:{key:ds.fuKey,base:ds.fuBase==='1',commercial_stage:ds.fuCommercial}},{label:'Situación quitada de esta etapa.'})){
          state.fu.catalogEdit=null;await loadFollowup({quiet:true});render();
        }
        break;
      }
      case 'unit': state.fu.f.unit = ds.fuUnit; store('fu-filters', state.fu.f); render(); break;
      case 'reload': loadFollowup(); break;
      case 'comments-reload': if(task)fuCommentsOpen(task,{force:true}); break;
      case 'phone-check': {
        if (state.fu.phoneBusy) break;
        state.fu.phoneBusy = true; render();
        const r = await fuOp('turnia', { op: 'whatsapp-check', limit: 20 });
        state.fu.phoneBusy = false;
        if (r && r.check) { state.fu.phoneCheck = r.check; if (r.check.problem) toast(r.check.problem, true); }
        render();
        loadFollowup({ quiet: true });
        break;
      }
      case 'wa-sync': {
        state.fu.waBusy = true; render();
        const r = await fuOp('turnia', { op: 'whatsapp-sync' });
        state.fu.waBusy = false;
        if (r && r.whatsapp) {
          const t = r.whatsapp.totals || {};
          const bad = (r.whatsapp.lines || []).filter((l) => l.status !== 'ok').map((l) => `${l.line}: ${l.problem || 'sin conectar'}`);
          toast(r.whatsapp.reused ? 'Se leyó hace menos de 10 minutos: es la última lectura.' : `Listo: ${int(t.nuevas)} respuestas nuevas${t.registradas ? ` y ${int(t.registradas)} con pasos registrados` : ''}.`);
          if (bad.length) toast(bad.join(' · '), true);
        }
        loadFollowup();
        break;
      }
      case 'claim': { const x = fuFind(ds.fuKey) || it; if (x) await fuClaim(x); break; }
      // Desde la tarjeta de la cola, después de mandarlo por WhatsApp: se toma la tarea y se guarda el
      // envío con el mismo «Confirmar envío y siguiente» de la tarea tomada (un solo toque).
      case 'preview-confirm': {
        const x = fuFind(ds.fuKey);
        if (!x || state.fu.busy) break;
        t.disabled = true; t.textContent = 'Guardando envío…'; t.setAttribute('aria-busy', 'true');
        if (!(await fuClaim(x))) { if (t.isConnected) { t.disabled = false; t.removeAttribute('aria-busy'); t.textContent = '✓ Confirmar envío y siguiente'; } break; }
        if (state.fu.task?.mode !== 'ejecutar' || state.fu.task?.item?.key !== x.key) break;
        const confirm = main.querySelector('[data-fu="confirm-and-next"]') || main.querySelector('[data-fu="confirm"]');
        if (confirm) confirm.click();
        else toast('La tarea quedó tomada: confirmá el envío desde su ficha.', true);
        break;
      }
      case 'next': await fuNext(t); break;
      case 'back':
        // Back to the queue at once: the release travels in the background and
        // the queue is read again when it lands. While a task is still being
        // reserved, going back cancels it (fuClaim releases it when it arrives).
        if(task?.mode==='abriendo'){state.fu.task=null;render();break;}
        if(task?.mode==='ejecutar'){
          fuCall(task.unit,{op:'release',inmobiliaria:it.id})
            .catch(()=>toast(`${task.name||it.name} queda reservada unos minutos: no se pudo liberar.`,true))
            .finally(()=>{if(!state.fu.task)loadFollowup({quiet:true});});
          state.fu.task=null;render();break;
        }
        state.fu.task=null;render();loadFollowup({quiet:true});break;
      case 'release': if (await fuOp(task.unit, { op: 'release', inmobiliaria: it.id }, { label: 'Quedó libre.' })) { state.fu.task = null; loadFollowup(); } break;
      case 'copy': copy(task.messages[Number(ds.fuIndex)] || task.message); break;
      case 'open-native': {
        // Named browsing context, no noopener: successive actions reuse one tab.
        // On a phone the link is the WhatsApp app itself (whatsapp://): the
        // tap goes straight to the app and no empty browser tab is left behind
        // to close on the way back. The browser follows the link by itself.
        let direct=false;
        try {direct=new URL(t.href).protocol==='whatsapp:';} catch {direct=false;}
        if(!direct){
          e.preventDefault();
          try {
            const u=new URL(t.href);
            if(!['wa.me','web.whatsapp.com','api.whatsapp.com'].includes(u.hostname)||u.protocol!=='https:'){
              toast('Enlace de WhatsApp inválido.',true);break;
            }
            window.open(u.href,'habita-followup-whatsapp');
          } catch {toast('Enlace de WhatsApp inválido.',true);break;}
        }
        if(task?.mode==='ejecutar'&&it){
          fetch(API+'?op=task',{
            method:'POST',credentials:'same-origin',keepalive:true,
            headers:{'Content-Type':'application/json'},
            body:JSON.stringify({unit:task.unit,followup:{op: 'open',...fields()}})
          }).then(r=>{if(!r.ok)console.warn('No se pudo registrar la apertura de WhatsApp:',r.status);})
            .catch(()=>{});
        }
        break;
      }
      case 'open-blank': {
        if(!task?.whatsappUrl){toast('Falta el WhatsApp del prospecto.',true);break;}
        const mobile=window.ProspectingWhatsApp?.isMobileClient(window);
        const native=window.ProspectingWhatsApp?.nativeLink(task.whatsappUrl,task.phone||it.phone,'');
        try {
          const u=new URL(mobile?(native||task.whatsappUrl):task.whatsappUrl);
          if(!['wa.me','web.whatsapp.com','api.whatsapp.com'].includes(u.hostname)||u.protocol!=='https:')throw Error('invalid');
          u.searchParams.delete('text');
          // Phone: straight to the app, in this same tab (no empty tab to close).
          const direct=mobile?window.ProspectingWhatsApp?.appLink(u.href):null;
          if(direct)window.location.href=direct;
          else window.open(u.href,'habita-followup-whatsapp');
          // Recorded in the background: it must not swallow the next tap.
          fuBackground(task.unit,{op:'open',...fields()});
        } catch {toast('Enlace de WhatsApp inválido.',true);}
        break;
      }
      case 'open': {
        const native=window.ProspectingWhatsApp?.nativeLink(task.whatsappUrl,task.phone||it.phone,(task.messages||[]).join('\\n\\n')||task.message||'');
        const mobile=window.ProspectingWhatsApp?.isMobileClient(window);
        const target=mobile?native:task.whatsappUrl;
        if(!target){toast('Número o enlace de WhatsApp inválido.',true);break;}
        const direct=mobile?window.ProspectingWhatsApp?.appLink(target):null;
        if(direct)window.location.href=direct;
        else window.open(target,'habita-followup-whatsapp');
        fuBackground(task.unit,{op:'open',...fields()});
        break;
      }
      case 'handoff-facu':
      case 'handoff-axel': {
        if(!task||task.unit!=='habita'||state.fu.busy)break;
        const to=ds.fu==='handoff-facu'?'Facu':'Axel';
        const reasonField=t.closest('[data-testid="fu-handoff"]')?.querySelector('[name="fu-handoff-motivo"]');
        const motivo=String(reasonField?.value||'').trim();
        // Todo lead que pasa a Facu lleva el porqué en sus comentarios.
        if(to==='Facu'&&!motivo){toast('Escribí por qué se la pasás a Facu: queda en sus comentarios.',true);reasonField?.focus();break;}
        if(await fuOp(task.unit,{op:'handoff',inmobiliaria:it.id,para:to,motivo,nombre:it.name},{label:`Tarea pasada a ${to}.`})){
          if(motivo)delete state.fu.cardComments[`${task.unit}:${it.id}`];
          state.fu.task=null;render();void loadFollowup({quiet:true});
        }
        break;
      }
      case 'confirm-and-next':
      case 'confirm': {
        if(!task||task.mode!=='ejecutar'||state.fu.busy)break;
        const advanceAfterConfirmed=ds.fu==='confirm-and-next';
        // One deliberate tap saves the send. Generic two-tap arming previously
        // swallowed the first tap on mobile; do not arm this action.
        // Only show success after the upstream has persisted status "sent".
        t.disabled=true;
        t.textContent='Guardando envío…';
        t.setAttribute('aria-busy','true');
        // «Confirmar y siguiente»: the next task is reserved while this send
        // is being saved (two requests at once). It is only shown once the
        // send is confirmed; if it is not, that reservation is given back.
        const upcoming=advanceAfterConfirmed?fuNextCandidate(it.key):null;
        const claiming=upcoming?{item:upcoming,result:fuCall(upcoming.unit,{op:'claim',inmobiliaria:upcoming.id}).catch(()=>null)}:null;
        const r = await fuOp(task.unit, { op: 'confirm', ...fields(), texto: (task.messages||[]).join('\\n\\n') || task.message });
        if(r?.execution?.status==='sent'){
          state.fu.task={...task,mode:'confirmado',confirmedAt:r.execution.at||new Date().toISOString()};
          toast('Envío guardado y confirmado.');
          render();
          window.scrollTo({top:0,behavior:'smooth'});
          // Don't make the operator wait for a full-board read. The
          // confirmed item is excluded locally; server verifies the next claim.
          if(state.fu.n) {
            state.fu.n.queue=state.fu.n.queue.filter(x=>x.key!==task.item?.key);
            state.fu.n.scheduled=state.fu.n.scheduled.filter(x=>x.key!==task.item?.key);
          }
          if(advanceAfterConfirmed)await fuNext(t,{claiming});
        }else{
          if(claiming)claiming.result.then(x=>{if(x)fuBackground(upcoming.unit,{op:'release',inmobiliaria:upcoming.id});});
          // A rejected or ambiguous reply is NOT proof of persistence.
          // Keep the task intact to safely inspect before retrying.
          if(r)toast('El servidor no confirmó el guardado. Verificá el historial antes de reintentar.',true);
          if(t.isConnected){t.disabled=false;t.removeAttribute('aria-busy');t.textContent='✓ Confirmar envío';}
        }
        break;
      }
      case 'next-after': await fuNext(t); break;
      case 'priority': if (await fuOp(task.unit, { op: 'priority', inmobiliaria: it.id, prioridad: ds.fuPriority || null }, { label: 'Prioridad guardada.' })) { it.priority = ds.fuPriority || it.priority; it.priorityManual = Boolean(ds.fuPriority); render(); loadFollowup({ quiet: true }); } break;
      case 'snooze-days': {
        const d = new Date(Date.now() + Number(ds.fuDays) * 86400000);
        d.setUTCHours(12, 0, 0, 0);
        if (await fuOp(task.unit, { op: 'snooze', inmobiliaria: it.id, hasta: d.toISOString() }, { label: `Reprogramada para el ${d.toLocaleDateString('es-AR')}.` })) { state.fu.task = null; loadFollowup(); }
        break;
      }
      case 'unsnooze': if (await fuOp(task.unit, { op: 'snooze', inmobiliaria: it.id, volver: true }, { label: 'Volvió a la cola.' })) { state.fu.task = null; loadFollowup(); } break;
      case 'ficha': { const unit = task.unit; state.fu.task = null; go(unit, 'cuentas'); await ensureLoaded(); openDrawer(ds.fuAccount); break; }
      case 'from-ficha': { const x = fuFind(ds.fuKey); closeDrawer(); if (x) { state.fu.task = { unit: x.unit, mode: 'ver', item: x, name: x.name, messages: [], warnings: [], checklist: [], history: [], links: {} }; go(x.unit, 'followup'); } break; }
      case 'version-status': if (await fuOp(ds.fuUnitId, { op: 'version-status', id: ds.fuVersion, estado: ds.fuStatus }, { label: 'Versión actualizada.' })) loadFollowup(); break;
      case 'rules-stage': {
        state.fu.previewVersion=null;
        const ui=fuRulesState(state.unit);
        if(ui.dirty&&!window.confirm('Tenés cambios sin guardar. ¿Descartarlos y cambiar de etapa?'))break;
        ui.commercial=ds.fuStage;ui.selected=null;ui.creating=false;ui.template=null;ui.technical=null;ui.dirty=false;ui.showMenu=false;render();break;
      }
      case 'rules-remove-sit': {
        const form=t.closest('[data-fu-rule-form]');
        const box=[...form?.querySelectorAll('input[name="sit"]')||[]].find(x=>x.value===ds.fuValue);
        if(box){
          box.checked=false;
          const action=form.querySelector('[data-fu-rule-action]');
          if(ds.fuValue==='rechazo'&&action?.value==='encuesta_cierre')action.value='principal';
          const custom=form.querySelector('[data-fu-rule-custom]');
          if(custom)custom.value='';
          syncFuRuleSituationChips(form);
          syncFuLinkedRulePanel(form);
          fuRulesState(state.unit).dirty=true;
        }
        break;
      }
      case 'rules-message-focus': {
        const ui=fuRulesState(state.unit);
        const message=main.querySelector('[data-testid="followup-rule-message"]');
        const id=main.querySelector('[data-fu-rule-version]')?.value||null;
        if(ui.dirty&&!window.confirm('Hay cambios sin guardar en la regla. ¿Descartarlos y editar el mensaje?'))break;
        if(id){
          ui.dirty=false;
          state.fu.versionEdit=id;
          render();
          main.querySelector('[data-fu-version-edit-form]')?.scrollIntoView({block:'center',behavior:'smooth'});
        }else{
          const details=message?.querySelector('.fu-ref-new-message');
          if(details){details.open=true;details.scrollIntoView({block:'center',behavior:'smooth'});}
          else toast('Seleccioná una regla con mensaje para editar sus versiones.',true);
        }
        break;
      }
      case 'rules-version-new': {
        const details=main.querySelector('[data-testid="followup-rule-message"] .fu-ref-new-message');
        if(details){details.open=true;details.scrollIntoView({block:'center',behavior:'smooth'});}
        else toast('Seleccioná la regla y la acción para crear la nueva versión.',true);
        break;
      }
      case 'rules-select': {
        state.fu.previewVersion=null;
        const ui=fuRulesState(state.unit);
        if(ui.dirty&&!window.confirm('Tenés cambios sin guardar. ¿Descartarlos y cambiar de regla?'))break;
        ui.selected=ds.fuKey;ui.creating=false;ui.template=null;ui.dirty=false;ui.showMenu=false;render();break;
      }
      case 'rules-add-menu': {const ui=fuRulesState(state.unit);ui.showMenu=!ui.showMenu;render();break;}
      case 'rules-new': {
        const ui=fuRulesState(state.unit);
        if(ui.dirty&&!window.confirm('Tenés cambios sin guardar. ¿Descartarlos?'))break;
        ui.creating=true;ui.template=null;ui.selected=null;ui.showMenu=false;ui.dirty=false;render();break;
      }
      case 'rules-pick': {const ui=fuRulesState(state.unit);ui.showMenu=false;ui.picking=true;render();break;}
      case 'rules-pick-close': {fuRulesState(state.unit).picking=false;render();break;}
      case 'rules-template': {
        const ui=fuRulesState(state.unit);
        ui.template=ds.fuKey;ui.creating=true;ui.selected=null;ui.picking=false;ui.dirty=false;render();break;
      }
      case 'rules-move': {
        const ui=fuRulesState(state.unit), snap=state.fu.n?.units[state.unit];
        const step=F.commercialStages(state.unit,snap).find(x=>x.key===ui.commercial);
        const list=(snap?.rules||[]).filter(r=>step?.technical?.includes(r.stage)).sort((a,b)=>(a.position??999)-(b.position??999)||String(a.key).localeCompare(String(b.key)));
        const i=list.findIndex(r=>r.key===ds.fuKey),neighbor=list[i+(ds.fuDir==='up'?-1:1)];
        if(neighbor)await fuRulesMove(state.unit,ds.fuKey,neighbor.key);
        break;
      }
      case 'ab-toggle': {
        const panel=t.closest('[data-ab-card]').querySelector('[data-ab-config]');
        panel.hidden=!panel.hidden;
        if(!t.closest('[data-ab-card]').dataset.variant)t.setAttribute('aria-checked',String(!panel.hidden));
        break;
      }
      case 'ab-save': {
        const card=t.closest('[data-ab-card]');
        if(!t.dataset.winner && card.querySelector('[data-ab-version="A"]')?.value===card.querySelector('[data-ab-version="B"]')?.value){toast('Elegí dos versiones distintas.',true);break;}
        const ok=await fuOp('habita',{op:'ab-configure',control:card.querySelector('[data-ab-version="A"]')?.value||card.dataset.control,variant:card.querySelector('[data-ab-version="B"]')?.value||card.dataset.variant,winner:t.dataset.winner||null,
          controlIntent:card.querySelector('[data-ab-intent="A"]')?.value,variantIntent:card.querySelector('[data-ab-intent="B"]')?.value},
          {label:t.dataset.winner?'Test finalizado.':'Test 50/50 iniciado.'});
        if(ok){card.querySelector('[data-ab-config]').hidden=true;await loadFollowup({quiet:true});render();}
        break;
      }
      case 'insert-candidate': {
        const field=t.closest('form')?.querySelector('textarea[name="body"]');
        if(field){field.setRangeText('{{inmueble_candidato}}',field.selectionStart,field.selectionEnd,'end');field.dispatchEvent(new Event('input',{bubbles:true}));field.focus();}
        break;
      }
      case 'rules-preview-copy': {
        const unit=ds.fuUnitId, snap=state.fu.n?.units[unit];
        const versions=F.versionRows(unit,snap).filter(v=>v.stage===ds.fuStage&&v.action===ds.fuRuleAction);
        const version=versions.find(v=>v.id===state.fu.previewVersion)
          ||versions.find(v=>v.status==='active')||versions[0];
        if(version?.body && ds.previewText){copy(ds.previewText);toast('Versión V'+version.version+' copiada sin enviarla.');}
        else toast('No hay una versión del mensaje para copiar.',true);
        break;
      }
      case 'rules-cancel': {const ui=fuRulesState(state.unit);ui.dirty=false;ui.creating=false;ui.template=null;ui.selected=null;render();break;}
      case 'rules-delete': {
        const ui=fuRulesState(state.unit);
        if(ui.dirty){toast('Guardá o cancelá los cambios antes de eliminar.',true);break;}
        if(!window.confirm('¿Eliminar esta regla? Se conserva el historial de envíos y métricas.'))break;
        const result=await fuOp(state.unit,{op:'rule-delete',key:ds.fuKey},{label:'Regla eliminada; historial conservado.'});
        if(result){ui.selected=null;ui.creating=false;await loadFollowup({quiet:true});render();}
        break;
      }
      case 'rule-edit': state.fu.ruleEdit=ds.fuRule||null;fuRulesState(state.unit).dirty=false;render();break;
      case 'rule-create': state.fu.ruleEdit='__new'; state.fu.ruleDraftStage=ds.fuStage;state.fu.ruleTemplate=null;render(); break;
      case 'version-edit': state.fu.versionEdit = ds.fuVersion || null; render(); break;
      case 'rule-toggle': {
        const snap = state.fu.n.units[ds.fuUnitId];
        const rule = snap && (snap.rules || []).find((r) => r.key === ds.fuRule);
        if (rule && await fuOp(ds.fuUnitId, { op: 'rule-save', key: rule.key, valores: { ...rule, enabled: !rule.enabled } }, { label: rule.enabled ? 'Regla apagada.' : 'Regla prendida.' })) loadFollowup();
        break;
      }
      default: break;
    }
  });
  document.addEventListener('pointerover',(e)=>{
    if(e.pointerType==='touch')return;
    const row=e.target.closest?.('.os-fu-queue-table tr[data-fu-open]');
    if(!row||row.contains(e.relatedTarget)||row.dataset.fuOpen===state.fu.selectedQueueKey)return;
    state.fu.selectedQueueKey=row.dataset.fuOpen;
    const q=fuQueueSelection(fuScope());
    const side=main.querySelector('.os-fu-queue-grid > .os-fu-side');
    if(side)side.outerHTML=fuRecommended(fuScope(),q.rows,q.current,q.q);
    main.querySelectorAll('.os-fu-queue-table tr[data-fu-open]').forEach(tr=>{
      const on=tr.dataset.fuOpen===state.fu.selectedQueueKey;
      tr.classList.toggle('is-selected',on);tr.setAttribute('aria-selected',String(on));
    });
  });
  document.addEventListener('toggle', (e) => {
    const d=e.target;
    if(d?.matches?.('[data-testid="fu-queue-advanced"]'))fuQueueState().advancedOpen=d.open;
    if(d?.matches?.('[data-testid="fu-queue-sort-options"]'))fuQueueState().sortOpen=d.open;
    if(d?.matches?.('[data-fu-card-more]')){
      const key=d.dataset.fuCardMore;
      if(d.open){state.fu.cardOpen=key;void fuCardCommentsLoad(key);}
      else if(state.fu.cardOpen===key)state.fu.cardOpen=null;
    }
  }, true);
  document.addEventListener('submit', async (e) => {
    const form = e.target;
    if (!form.matches('[data-fu-chart-range], [data-fu-turnia-rule-form], [data-fu-change-stage], [data-fu-change-situation], [data-fu-funnel-review], [data-fu-situation], [data-fu-reply], [data-fu-owner], [data-fu-fail], [data-fu-snooze], [data-fu-version-form], [data-fu-rule-form], [data-fu-version-edit-form], [data-fu-stage-form], [data-fu-state-form], [data-fu-inbox-form], [data-fu-manual-reply-form], [data-fu-comment-form], [data-fu-card-comment-form]')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if(form.matches('[data-fu-comment-form]')){await fuCommentSend(form);return;}
    if(form.matches('[data-fu-card-comment-form]')){await fuCardCommentSend(form);return;}
    if(form.matches('[data-fu-chart-range]')){
      const fd=new FormData(form),p=fuChartPeriod(),from=String(fd.get('desde')||''),to=String(fd.get('hasta')||'');
      if(from&&to&&to<from){toast('La fecha Hasta debe ser igual o posterior a Desde.',true);return;}
      p.preset='todo';p.from=from;p.to=to;state.fu.chartFocus=null;
      await loadFollowup({quiet:true});render();return;
    }
    if(form.matches('[data-fu-turnia-rule-form]')){
      const fd=new FormData(form);
      const val={stage:form.dataset.fuStage,name:String(fd.get('name')||''),enabled:fd.has('enabled'),
        situations:fd.getAll('sit').map(String),days:fd.getAll('days').map(Number),
        after_hours:Number(fd.get('after_hours')),hours_from:Number(fd.get('hours_from')),hours_to:Number(fd.get('hours_to'))};
      if(await fuOp('turnia',{op:'rule-save',key:form.dataset.fuStage,valores:val},{label:'Restricciones de Turnia guardadas.'})){
        fuRulesState('turnia').dirty=false;await loadFollowup({quiet:true});render();
      }
      return;
    }
    if(form.matches('[data-fu-inbox-form], [data-fu-manual-reply-form]')) { await fuReplySubmit(form,e.submitter);return; }
    if (form.matches('[data-fu-rule-form], [data-fu-version-edit-form]')) { await handleFuEditorSubmit(form); return; }
    if(form.matches('[data-fu-stage-form], [data-fu-state-form]')){await submitCatalog(form);return;}
    if(form.matches('[data-fu-funnel-review]')){
      const id=String(form.dataset.fuReviewId||'');
      const unit=form.dataset.fuReviewUnit==='turnia'?'turnia':'habita', snap=state.fu.n?.units?.[unit];
      const data=new FormData(form);
      const stage=String(data.get('etapa')||'');
      const situation=String(data.get('situacion')||'');
      const oldStage=String(form.dataset.fuReviewStage||'');
      const oldSituation=String(form.dataset.fuReviewSituation||'');
      const changeStage=Boolean(stage&&stage!==oldStage);
      const changeSituation=Boolean(situation&&situation!==oldSituation);
      if(!changeStage&&!changeSituation){toast('No hay cambios para guardar.');return;}
      if(changeStage&&!F.commercialStages(unit,snap).some(v=>!v.situation&&v.technical?.includes(stage))){
        toast('La etapa elegida no corresponde al embudo comercial.',true);return;
      }
      if(changeSituation&&!Object.prototype.hasOwnProperty.call(snap?.labels?.situations||{},situation)){
        toast('La situación elegida no es válida.',true);return;
      }
      if(changeSituation&&situation.startsWith('recontactar_')&&
          (stage||oldStage)==='no-contactado'){
        toast('Recontactar se habilita desde Contactado en adelante.',true);return;
      }
      const btn=form.querySelector('button[type="submit"]');
      if(btn?.disabled)return;
      if(btn){btn.disabled=true;btn.textContent='Guardando…';}
      let updated=false;
      try{
        if(changeStage){
          const saved=await fuOp(unit,{op:'stage',inmobiliaria:id,etapa:stage});
          if(!saved||saved.stage!==stage){toast('No se pudo confirmar la etapa comercial.',true);return;}
          updated=true;
        }
        if(changeSituation){
          const saved=await fuOp(unit,{op:'situation',inmobiliaria:id,situacion:situation});
          if(!saved||saved.situation!==situation){toast('No se pudo confirmar la situación.',true);return;}
          updated=true;
        }
        toast('Reclasificación guardada.');
      }finally{
        if(updated){
          if(state.fu.task?.unit===unit&&state.fu.task?.item?.id===id){
            await fuOp(unit,{op:'release',inmobiliaria:id});
            state.fu.task=null;
          }
          await loadFollowup({quiet:true});
          render();
        }
        if(btn?.isConnected){btn.disabled=false;btn.textContent='Guardar cambios';}
      }
      return;
    }
    const fd = Object.fromEntries(new FormData(form));
    const task = state.fu.task;
    const it = task && task.item;
    if (form.matches('[data-fu-version-form]')) {
      const unit = form.dataset.fuUnitId;
      const valores = { stage: form.dataset.fuStage, action: fd.action || 'principal', channel: 'whatsapp', trigger: '', body: fd.body, notes: String(fd.notes||''), ctas: ['whatsapp', 'demo', 'copy'], status: fd.status };
      if (await fuOp(unit, { op: 'version-create', valores }, { label: 'Versión guardada.' })) {
        const details=form.closest('details');if(details)details.open=false;
        await loadFollowup();
      }
      return;
    }
    if (!task) return;
    if (form.matches('[data-fu-change-stage]')) {
      if(task.unit!=='habita')return;
      const stage=String(fd.etapa||'');
      const stages=F.commercialStages('habita',state.fu.n?.units?.habita);
      // UI labels are commercial stages. Backend expects the technical
      // representative key, never a situation or composite stage key.
      if(!stages.some(v=>v.technical.includes(stage)&&!v.situation)){
        toast('La etapa elegida no es válida para Habita.',true);return;
      }
      const result=await fuOp(task.unit,{op:'stage',inmobiliaria:it.id,etapa:stage});
      if(!result)return;
      if(result.stage!==stage){
        toast('El servidor no confirmó la etapa. Revisá el estado antes de continuar.',true);return;
      }
      toast('Etapa comercial guardada.');
      // Classification changes invalidate a claimed execution: free it so the
      // next operator sees the corrected queue state immediately.
      await fuOp(task.unit,{op:'release',inmobiliaria:it.id});
      // Action/claim was prepared for previous stage. Avoid a stale send.
      state.fu.task=null;
      render();
      void loadFollowup({quiet:true});
    } else if (form.matches('[data-fu-change-situation]')) {
      const situation=String(fd.situacion||'');
      const known=state.fu.n?.units?.[task.unit]?.labels?.situations||{};
      if(!Object.prototype.hasOwnProperty.call(known,situation)){
        toast('La situación seleccionada no es válida.',true);return;
      }
      const result=await fuOp(task.unit,{op:'situation',inmobiliaria:it.id,situacion:situation,texto:fd.texto});
      if(!result)return;
      if(result.situation!==situation){
        toast('El servidor no confirmó la situación. Revisá el estado antes de continuar.',true);return;
      }
      toast('Situación guardada.');
      await fuOp(task.unit,{op:'release',inmobiliaria:it.id});
      // A new situation can invalidate the proposed action; refresh queue.
      state.fu.task=null;
      render();
      void loadFollowup({quiet:true});
    } else if (form.matches('[data-fu-situation]')) {
      if (await fuOp(task.unit, { op: 'situation', inmobiliaria: it.id, situacion: fd.situacion, texto: fd.texto }, { label: 'Situación guardada.' })) { state.fu.task = null; loadFollowup(); }
    } else if (form.matches('[data-fu-reply]')) {
      if (await fuOp(task.unit, { op: 'reply', inmobiliaria: it.id, texto: fd.texto, ...(fd.clasificacion ? { clasificacion: fd.clasificacion, confianza: 1 } : {}) }, { label: 'Respuesta registrada.' })) { state.fu.task = null; loadFollowup(); }
    } else if (form.matches('[data-fu-owner]')) {
      if (await fuOp(task.unit, { op: 'owner', inmobiliaria: it.id, responsable: fd.responsable }, { label: 'Responsable asignado.' })) { it.owner = fd.responsable; render(); loadFollowup({ quiet: true }); }
    } else if (form.matches('[data-fu-fail]')) {
      if (!fd.motivo && !fd.tipo) { toast('Contá por qué no salió.', true); return; }
      const f = { ...F.taskFields(it), ...(task.versionId ? { version: task.versionId } : {}), ...(task.actionKey ? { tarea: task.actionKey } : {}), ...(task.stage ? { etapa: task.stage } : {}) };
      if (await fuOp(task.unit, { op: 'fail', ...f, motivo: fd.motivo, ...(fd.tipo ? { tipo: fd.tipo } : {}) }, { label: 'Registrado: no salió.' })) { state.fu.task = null; loadFollowup(); }
    } else if (form.matches('[data-fu-snooze]')) {
      if (!fd.hasta) { toast('Elegí la fecha.', true); return; }
      const until = new Date(`${fd.hasta}T09:00:00-03:00`).toISOString();
      if (await fuOp(task.unit, { op: 'snooze', inmobiliaria: it.id, hasta: until, motivo: fd.motivo }, { label: 'Reprogramada.' })) { state.fu.task = null; loadFollowup(); }
    }
  }, true);
  document.addEventListener('change', async (e) => {
    // Resultados: las fechas del período y los pesos del score.
    if(e.target.matches('[data-fu-results-date]')&&window.ProspectingResults){
      const r=fuResultsView();r[e.target.dataset.fuResultsDate]=e.target.value||null;r.day=null;render();return;
    }
    if(e.target.matches('[data-fu-results-weight]')&&window.ProspectingResults){
      const r=fuResultsView();r[e.target.dataset.fuResultsWeight]=Number(e.target.value)||0;r.weightsOpen=true;render();return;
    }
    if(!e.target.matches('[data-fu-rule-version]')&& !e.target.closest('[data-ab-card]') &&
      Boolean(e.target.closest('[data-fu-rule-form], [data-fu-turnia-rule-form], [data-fu-new-rule-message]')))
      fuRulesState(state.unit).dirty=true;
    if(e.target.matches('[data-fu-rule-add-sit]')){
      const form=e.target.closest('[data-fu-rule-form]');
      const selection=e.target.value;
      const boxes=[...form?.querySelectorAll('input[name="sit"]')||[]];
      const box=boxes.find(x=>x.value===selection);
      if(box && !box.disabled){
        box.checked=true;
        const custom=form.querySelector('[data-fu-rule-custom]');
        if(custom)custom.value='';
        const action=form.querySelector('[data-fu-rule-action]');
        if(selection==='rechazo'){
          boxes.forEach(other=>{if(other!==box)other.checked=false;});
          if(action&&[...action.options].some(o=>o.value==='encuesta_cierre'))action.value='encuesta_cierre';
          const wait=form.querySelector('input[name="after_hours"]');
          if(wait)wait.value='0';
          const previous=form.querySelector('select[name="after_action"]');
          if(previous)previous.value='';
        }else{
          const reject=boxes.find(x=>x.value==='rechazo');
          if(reject?.checked)reject.checked=false;
          if(action?.value==='encuesta_cierre')action.value='principal';
        }
        syncFuRuleSituationChips(form);
        fuRulesState(state.unit).dirty=true;
      }
    }
    if(e.target.matches('[data-fu-rule-custom]')){
      const form=e.target.closest('[data-fu-rule-form]');
      const catalog=state.fu.n?.units?.habita?.catalog;
      const chosen=(catalog?.states||[]).find(s=>s.key===e.target.value);
      if(form){
        const boxes=[...form.querySelectorAll('input[name="sit"]')];
        if(chosen){
          const mapped=chosen.source==='product'?null:chosen.maps_to;
          for(const cb of boxes)cb.checked=Boolean(mapped&&cb.value===mapped);
          const action=form.querySelector('select[name="action"]');
          if(action&&mapped==='rechazo'&&[...action.options].some(o=>o.value==='encuesta_cierre')){
            action.value='encuesta_cierre';
            form.querySelector('input[name="after_hours"]').value='0';
            form.querySelector('select[name="after_action"]').value='';
          }else if(action&&action.value==='encuesta_cierre'&&mapped!=='rechazo'){
            action.value='principal';
          }
        }
        syncFuRuleSituationChips(form);
        fuRulesState(state.unit).dirty=true;
      }
    }
    if(e.target.matches('[data-fu-rule-form] input[name="sit"]')){
      const form=e.target.closest('[data-fu-rule-form]');
      const custom=form?.querySelector('[data-fu-rule-custom]');
      if(custom)custom.value='';
    }
    if(e.target.matches('[data-fu-rule-form] input[name="sit"][value="rechazo"]')){
      const form=e.target.closest('[data-fu-rule-form]');
      if(form){
        const action=form.querySelector('select[name="action"]');
        if(e.target.checked){
          if(action&&[...action.options].some(x=>x.value==='encuesta_cierre'))action.value='encuesta_cierre';
          for(const checkbox of form.querySelectorAll('input[name="sit"]'))if(checkbox!==e.target)checkbox.checked=false;
          const wait=form.querySelector('input[name="after_hours"]');if(wait)wait.value='0';
          const previous=form.querySelector('select[name="after_action"]');if(previous)previous.value='';
        }else if(action&&action.value==='encuesta_cierre')action.value='principal';
        fuRulesState(state.unit).dirty=true;
      }
    }
    if(e.target.matches('[data-fu-rule-days-presets]')){
      const form=e.target.closest('[data-fu-rule-form]');
      if(form&&e.target.value!=='custom'){
        const days=e.target.value.split(',').map(Number);
        for(const box of form.querySelectorAll('input[name="days"]'))
          box.checked=days.includes(Number(box.value));
      }
    }
    if(e.target.matches('[data-fu-rule-hours-presets]')){
      const form=e.target.closest('[data-fu-rule-form]');
      const [from,to]=e.target.value.split('-').map(Number);
      if(form&&Number.isInteger(from)&&Number.isInteger(to)){
        form.querySelector('input[name="hours_from"]').value=String(from);
        form.querySelector('input[name="hours_to"]').value=String(to);
      }
    }
    if(e.target.matches('[data-fu-rule-version]')){
      const form=e.target.closest('[data-fu-rule-form]');
      state.fu.previewVersion=e.target.value||null;
      const snap=state.fu.n?.units?.habita;
      const preview=main.querySelector('[data-testid="followup-preview"]');
      if(form&&snap&&preview){
        const original=(snap.rules||[]).find(r=>r.key===form.dataset.fuRuleKey);
        const updated={...(original||{}),action:form.querySelector('[data-fu-rule-action]')?.value||'principal'};
        preview.outerHTML=fuRulePreview('habita',snap,updated,form.dataset.fuStage,!form.dataset.fuRuleKey);
      }
    }
    if(e.target.matches('[data-fu-rule-action]')){
      const form=e.target.closest('[data-fu-rule-form]');
      if(form){
        const survey=e.target.value==='encuesta_cierre',reject=form.querySelector('input[name="sit"][value="rechazo"]');
        const previous=form.querySelector('select[name="after_action"]');
        if(previous&&previous.value===e.target.value)previous.value='';
        if(reject){reject.checked=survey;if(survey)for(const other of form.querySelectorAll('input[name="sit"]'))if(other!==reject)other.checked=false;}
        const wait=form.querySelector('input[name="after_hours"]');
        if(survey && wait)wait.value='0';
        if(survey && previous)previous.value='';
        syncFuRuleSituationChips(form);
        fuRulesState(state.unit).dirty=true;
      }
    }
    if(e.target.matches('[data-ab-version]')){
      const card=e.target.closest('[data-ab-card]');
      const intent=card.querySelector('[data-ab-intent="'+e.target.dataset.abVersion+'"]');
      const saved=e.target.selectedOptions[0]?.dataset.intent;
      intent.disabled=Boolean(saved);
      if(saved)intent.value=saved;
      card.querySelector('[data-fu="ab-save"]').disabled=card.querySelector('[data-ab-version="A"]').value===card.querySelector('[data-ab-version="B"]').value;
      return;
    }
    if(e.target.matches('[data-fu-rules-tech]')){
      const ui=fuRulesState(state.unit);
      if(ui.dirty&&!window.confirm('Tenés cambios sin guardar. ¿Descartarlos?')){render();return;}
      ui.technical=e.target.value;ui.dirty=false;render();return;
    }
    if(e.target.matches('[data-fu-rule-template]')){
      state.fu.ruleTemplate=e.target.value||null;render();return;
    }
    if(e.target.matches('[data-fu-catalog-source]')){
      const form=e.target.closest('[data-fu-state-form]'), product=e.target.value==='product';
      if(form?.querySelector('[data-catalog-products]'))form.querySelector('[data-catalog-products]').hidden=!product;
      if(form?.querySelector('[data-catalog-mapping]'))form.querySelector('[data-catalog-mapping]').hidden=product;
    }
    if(e.target.matches('[data-fu-inbox-form] input[name="clase"]')){
      const selected=e.target.value, form=e.target.closest('[data-fu-inbox-form]');
      for(const block of form.querySelectorAll('[data-reply-condition]'))
        block.hidden=block.dataset.replyCondition!==selected;
      const save=form.querySelector('[data-testid="followup-reply-save"]');
      if(save)save.disabled=!selected||form.dataset.fuReplyHasBody!=='1';
      for(const label of form.querySelectorAll('.os-fu-reply-classes label'))
        label.classList.toggle('is-on',Boolean(label.querySelector('input:checked')));
    }
    if (e.target.matches('[data-fu-filter]')) { state.fu.f[e.target.dataset.fuFilter] = e.target.value; store('fu-filters', state.fu.f); render(); }
    if(e.target.matches('[data-fu-row-field]')){
      const el=e.target,x=fuFind(el.dataset.fuKey),field=el.dataset.fuRowField,selected=el.value;
      if(!x)return;
      const op=field==='stage'?'stage':field==='situation'?'situation':'owner';
      const original=field==='stage'?x.stage:field==='situation'?x.situation:(x.owner||'Todos');
      if(selected===original)return;
      el.disabled=true;
      const body={op,inmobiliaria:x.id,...(op==='stage'?{etapa:selected}:op==='situation'?{situacion:selected}:{responsable:selected})};
      const result=await fuOp(x.unit,body);
      const confirmed=op==='stage'?result?.stage===selected:op==='situation'?result?.situation===selected:result?.owner===selected;
      if(!confirmed){toast('No se confirmó el cambio. Revisá la fila.',true);el.value=original;el.disabled=false;return;}
      state.fu.selectedQueueKey=x.key;
      if(state.fu.task?.item?.key===x.key)state.fu.task=null;
      await loadFollowup({quiet:true});render();return;
    }
    if(e.target.matches('[data-fu-row-field]')){
      const el=e.target,x=fuFind(el.dataset.fuKey),field=el.dataset.fuRowField,selected=el.value;
      if(!x)return;
      const op=field==='stage'?'stage':field==='situation'?'situation':'owner';
      const original=field==='stage'?x.stage:field==='situation'?x.situation:(x.owner||'Todos');
      if(selected===original)return;
      el.disabled=true;
      const body={op,inmobiliaria:x.id,...(op==='stage'?{etapa:selected}:op==='situation'?{situacion:selected}:{responsable:selected})};
      const result=await fuOp(x.unit,body);
      const confirmed=op==='stage'?result?.stage===selected:op==='situation'?result?.situation===selected:result?.owner===selected;
      if(!confirmed){toast('No se confirmó el cambio. Revisá la fila.',true);el.value=original;el.disabled=false;return;}
      state.fu.selectedQueueKey=x.key;
      if(state.fu.task?.item?.key===x.key)state.fu.task=null;
      await loadFollowup({quiet:true});render();return;
    }
    if(e.target.matches('[data-fu-queue-select]')){
      const q=fuQueueState();q[e.target.dataset.fuQueueSelect]=e.target.value||null;q.limit=25;render();
    }
    if(e.target.matches('[data-fu-rule-action], [data-fu-rule-custom], [data-fu-rule-add-sit]'))
      syncFuLinkedRulePanel(e.target.closest('[data-fu-rule-form]'));
  });
  document.addEventListener('toggle', (e) => {
    if (e.target.matches && e.target.matches('[data-fu-details]')) state.fu.open[e.target.dataset.fuDetails] = e.target.open;
  }, true);
  document.addEventListener('input', (e) => {
    if(!e.target.matches('[data-fu-rule-version]')&& !e.target.closest('[data-ab-card]') &&
      Boolean(e.target.closest('[data-fu-rule-form], [data-fu-turnia-rule-form], [data-fu-new-rule-message]')))
      fuRulesState(state.unit).dirty=true;
    if(e.target.matches('[data-fu-tp-search]')){
      const target=e.target,tp=state.fu.tp||(state.fu.tp={status:'',q:''});tp.q=target.value;state.more['fu-prospectos']=false;
      clearTimeout(target._t);
      target._t=setTimeout(()=>{const pos=target.selectionStart;render();const next=$('[data-fu-tp-search]');if(next){next.focus();next.setSelectionRange(pos,pos)}},230);
      return;
    }
    if(e.target.matches('[data-fu-queue-search]')){
      const target=e.target,q=fuQueueState();q.search=target.value;q.limit=25;
      clearTimeout(target._t);
      target._t=setTimeout(()=>{const pos=target.selectionStart;render();const next=$('[data-fu-queue-search]');if(next){next.focus();next.setSelectionRange(pos,pos)}},230);
      return;
    }
    if (!e.target.matches('[data-fu-search]')) return;
    state.fu.f.q = e.target.value;
    clearTimeout(e.target._t);
    e.target._t = setTimeout(() => { const pos = e.target.selectionStart; render(); const s = $('[data-fu-search]'); if (s) { s.focus(); s.setSelectionRange(pos, pos); } }, 200);
  });
  // La cola se relee cada 5 minutos, y solo con la pestaña a la vista (así se ve lo que toma la
  // otra persona sin gastar el egreso de Supabase de habita.: cada lectura recalcula el tablero).
  // Las acciones (tomar, confirmar…) la releen al momento; «↻ Actualizar» también.
  setInterval(() => {
    if (document.visibilityState === 'visible' && isFu() && !state.fu.task && !state.fu.busy && !state.demo && fuStale()) loadFollowup({ quiet: true });
  }, 30_000);


  // Igual que Habita: prioridad drag & drop (con flechas accesibles como alternativa).
  document.addEventListener('dragstart',(e)=>{
    const target=e.target.closest?.('[data-fu-drag-key]');
    if(!target)return;
    const ui=fuRulesState(state.unit);
    if(state.unit!=='habita'||ui.dirty||ui.moving){e.preventDefault();return;}
    state.fu.dragRuleKey=target.dataset.fuDragKey;
    e.dataTransfer?.setData('text/plain',state.fu.dragRuleKey);
    if(e.dataTransfer)e.dataTransfer.effectAllowed='move';
  });
  document.addEventListener('dragover',(e)=>{
    const target=e.target.closest?.('[data-fu-drag-key]');
    if(!target||!state.fu.dragRuleKey||target.dataset.fuDragKey===state.fu.dragRuleKey)return;
    e.preventDefault();
    document.querySelectorAll('.fu-ref-rule.drag-target').forEach(x=>x.classList.remove('drag-target'));
    target.classList.add('drag-target');
  });
  document.addEventListener('drop',async(e)=>{
    const target=e.target.closest?.('[data-fu-drag-key]');
    const key=state.fu.dragRuleKey;
    if(!target||!key)return;
    e.preventDefault();state.fu.dragRuleKey=null;
    document.querySelectorAll('.fu-ref-rule.drag-target').forEach(x=>x.classList.remove('drag-target'));
    if(target.dataset.fuDragKey!==key)await fuRulesMove(state.unit,key,target.dataset.fuDragKey);
  });
  document.addEventListener('dragend',()=>{
    state.fu.dragRuleKey=null;
    document.querySelectorAll('.fu-ref-rule.drag-target').forEach(x=>x.classList.remove('drag-target'));
  });

  // ─── Eventos ────────────────────────────────────────────────
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('button, [data-open-account], [data-goto], a');
    if (!t) return;
    const ds = t.dataset;
    if (ds.copyText !== undefined) { copy(ds.copyText); return; }
    // Confirmación en la misma página (sin ventanas del navegador, que traban a los agentes de IA):
    // el primer clic pide confirmar y el segundo, dentro de 5 s, ejecuta.
    if (ds.arm && ds.armed !== '1') {
      ds.armed = '1';
      ds.label = t.innerHTML;
      t.textContent = ds.arm;
      t.classList.add('armed');
      setTimeout(() => { if (t.isConnected && ds.armed === '1') { ds.armed = ''; t.innerHTML = ds.label; t.classList.remove('armed'); } }, 5000);
      return;
    }
    if (ds.unit && t.closest('#units')) { switchUnit(ds.unit); return; }
    if (ds.view) { go(state.unit, ds.view); return; }
    if (ds.goto) { go(ds.goto, ds.viewTo || 'hoy'); ensureLoaded(); return; }
    if (ds.period) { state.period = ds.period; render(); loadMetrics().then(render); return; }
    if (ds.fold) {
      const folds = store(`folds-${state.unit}`) || {};
      const block = t.closest('.block');
      const open = block.dataset.open !== 'true';
      folds[ds.fold] = open;
      store(`folds-${state.unit}`, folds);
      block.dataset.open = String(open);
      t.setAttribute('aria-expanded', String(open));
      return;
    }
    if (ds.dim && !t.closest('#units')) { state.breakdownDim[state.unit] = ds.dim; render(); return; }
    if (ds.drillStage) {
      const map = { prospectados: 'all', contactados: 'contactados', respondieron: 'respondieron', interesados: 'interesados', reuniones: 'reuniones', clientes: 'clientes' };
      filt(state.unit).stage = map[ds.drillStage] || 'all';
      go(state.unit, 'cuentas');
      return;
    }
    if (ds.undim) {
      const f = filt(state.unit);
      if (ds.undim === '*') f.dims = {}; else delete f.dims[ds.undim];
      render();
      return;
    }
    if (ds.agent) {
      const card = $('#agent');
      const id = card && card.dataset.accountId;
      const key = card && card.dataset.template;
      switch (ds.agent) {
        case 'open': if (id) startSend(id, 'whatsapp', key, null, { inline: true }); break;
        case 'sent': await confirmSend(true); break;
        case 'not-sent': await confirmSend(false); break;
        case 'no-wa': {
          state.pending = null;
          savePending(null);
          await act(id, { type: 'outcome', outcome: 'invalido', detail: 'WhatsApp dice que el número no es válido' }, { label: 'Marcado: no tiene WhatsApp' });
          render();
          break;
        }
        case 'skip': skipAgent(id); state.agent.replied = null; render(); break;
        case 'chat': { const a = findAccount(id); if (a) openWhatsApp(a.phone, ''); break; }
        case 'replied': state.agent.replied = id; render(); break;
        case 'override': store(`override-${state.unit}`, C.today()); render(); break;
        default: break;
      }
      return;
    }
    if (ds.editTpl) {
      const t = templatesOf(state.unit)[ds.editTpl];
      state.editing = { unit: state.unit, key: ds.editTpl, text: t.text, subject: t.subject || '' };
      render();
      const ta = main.querySelector('[data-tpl-text]');
      if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
      return;
    }
    if (ds.insertVar) {
      const ta = main.querySelector('[data-tpl-text]');
      if (ta) {
        const [a0, b0] = [ta.selectionStart, ta.selectionEnd];
        ta.setRangeText(ds.insertVar, a0, b0, 'end');
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        ta.focus();
      }
      return;
    }
    if (ds.moreBlock) { state.more[ds.moreBlock] = true; render(); return; }
    // Responder
    const accOf = (k) => String(k || '').slice(String(k || '').indexOf(':') + 1);
    if (ds.openLine !== undefined && t.closest('main')) { store(`open-line-${state.unit}`, ds.openLine); render(); return; }
    if (ds.replyOpen) {
      const row = inboxOf(state.unit).rows.find((r) => r.a.id === accOf(ds.replyOpen));
      if (row) { const v = replyView(row, state.unit); openWhatsApp(row.a.phone, v.parts[0] || v.text); }
      return;
    }
    if (ds.replySent) { await replySent(state.unit, accOf(ds.replySent)); return; }
    if (ds.replyRefer) { state.referOpen = state.referOpen === ds.replyRefer ? null : ds.replyRefer; render(); const f = main.querySelector('[data-refer-form] input[name="phone"]'); if (f) f.focus(); return; }
    if (ds.manualSent) { await manualSent(ds.manualSent, ds.manualKind, ds.key); return; }
    if (ds.stageFilter) { filt(state.unit).stage = ds.stageFilter; state.shown = 100; render(); return; }
    if (ds.send) { e.stopPropagation(); const a = findAccount(ds.send); const next = a && C.nextTemplate(a, unitOf(state.unit)); startSend(ds.send, next ? next.channel : 'whatsapp', ds.key); return; }
    if (ds.chat) { e.stopPropagation(); const a = findAccount(ds.chat); if (a) openWhatsApp(a.phone, ''); return; }
    if (ds.confirm) { confirmSend(ds.confirm === 'yes'); return; }
    if (ds.openAccount && !e.target.closest('button, a')) { openDrawer(ds.openAccount); return; }
    if (ds.sendDrawer) {
      const dr = $('#drawer');
      startSend(state.drawer, ds.sendDrawer, dr.dataset.key, dr.querySelector('[data-text]').value);
      return;
    }
    const detail = () => { const i = $('#drawer [data-detail]'); return i ? i.value.trim() : ''; };
    if (ds.log) { await act(state.drawer, { type: ds.log, detail: detail() }, { label: ds.log === 'call' ? 'Llamada registrada' : 'Visita registrada', undoable: true }); return; }
    if (ds.outcome) {
      const u = unitOf(state.unit);
      await act(state.drawer, { type: 'outcome', outcome: ds.outcome, detail: detail() }, { label: `Marcado: ${u.stageLabel(ds.outcome)}`, undoable: true });
      return;
    }
    if (ds.accountLink !== undefined) {
      const sel = $('#drawer [data-account-select]');
      if (!sel || !sel.value) { toast('Elegí la clínica.', true); return; }
      const name = sel.options[sel.selectedIndex].textContent;
      await act(state.drawer, { type: 'account', clinicId: sel.value, clinicName: name }, { label: `Cuenta vinculada: ${name}` });
      return;
    }
    if (ds.account !== undefined && t.closest('#drawer')) {
      await act(state.drawer, { type: 'account', clinicId: null }, { label: 'Cuenta desvinculada' });
      return;
    }
    if (ds.demo) { await act(state.drawer, { type: 'demo', tried: ds.demo === 'tried' }, { label: ds.demo === 'tried' ? 'Probó la demo' : 'Abrió la demo', undoable: true }); return; }
    // habita. · Inmobiliarias
    if (ds.agSet !== undefined) { const ch = Object.fromEntries(new URLSearchParams(ds.agSet)); agSet(ch); return; }
    if (ds.agMenu !== undefined) {
      // Fijo debajo del botón, para que el scroll de la tabla no lo corte (como en la lista original).
      const r = t.getBoundingClientRect();
      state.agMenuAt = { top: Math.min(r.bottom + 6, innerHeight - 300), left: Math.min(r.left, innerWidth - 300), y: scrollY };
      state.agMenu = ds.agMenu && state.agMenu !== ds.agMenu ? ds.agMenu : null;
      state.agMore = null;
      agPop();
      return;
    }
    if (ds.agMore !== undefined) {
      const r = t.getBoundingClientRect();
      state.agMenuAt = { top: Math.min(r.bottom + 6, innerHeight - 260), left: Math.min(r.right, innerWidth - 48), y: scrollY };
      state.agMore = state.agMore !== ds.agMore ? ds.agMore : null;
      state.agMenu = null;
      agPop();
      return;
    }
    if (ds.agWa) { openWhatsApp(ds.agWa, '¡Buenas!'); return; }
    if (ds.agCopy !== undefined) { copy(ds.agCopy); return; }
    if (ds.agAudio) {
      if (state.demo) { toast('En el ejemplo no se cambia nada.', true); return; }
      await act(ds.agAudio, { type: 'sent', channel: 'whatsapp', format: 'audio' }, { label: 'Audio registrado · tocá 🎤 ✓ para desmarcarlo' });
      return;
    }
    if (ds.agUnaudio) {
      if (state.demo) { toast('En el ejemplo no se cambia nada.', true); return; }
      await act(ds.agUnaudio, { type: 'unaudio' }, { label: 'Audio desmarcado' });
      return;
    }
    if (ds.agWaAccount) {
      // Turnia: el mensaje que le toca (saludo, demo o seguimiento) y después la confirmación de que salió.
      const a = findAccount(ds.agWaAccount);
      const next = a && C.nextTemplate(a, unitOf(state.unit));
      if (next && next.channel === 'whatsapp') startSend(a.id, 'whatsapp', next.key);
      else if (a) openWhatsApp(a.phone, '');
      return;
    }
    if (ds.openAccount && t.matches('a, button')) { e.preventDefault(); state.agMore = null; state.agMenu = null; agPop(); openDrawer(ds.openAccount); return; }
    if (ds.agSent !== undefined && !fromApi(state.unit)) {
      // Turnia: «Enviada» registra el saludo (si faltaba) y la demo, como el registro en lote.
      const a = findAccount(ds.id);
      if (ds.agSent === '0') { toast('Para deshacer un envío, usá «Deshacer» en la ficha.', true); return; }
      if (!a) return;
      if (state.demo) { toast('En el ejemplo no se cambia nada.', true); return; }
      const steps = [...(!a.greetingSent && !a.touches && unitOf(state.unit).greetingFirst ? [0] : []), 1];
      t.disabled = true;
      try {
        const r = await api('bulk', { method: 'POST', body: { unit: state.unit, items: [{ id: a.id, actions: steps.map((step) => ({ type: 'sent', step, channel: 'whatsapp' })) }] } });
        const x = r.results && r.results[0];
        if (!x || !x.ok) throw new Error((x && x.error) || 'No se pudo registrar.');
        if (x.account) replaceAccount(state.unit, x.account);
        state.agMenu = null;
        toast(`Demo de ${a.name} registrada como enviada`);
        render();
      } catch (err) { toast(err.message, true); t.disabled = false; }
      return;
    }
    if (ds.agSent !== undefined) {
      t.disabled = true;
      try {
        const r = await agencyAction({ inmobiliaria: ds.id, accion: 'demo-estado', enviada: ds.agSent === '1' });
        state.agMenu = null;
        if (r) { toast(ds.agSent === '1' ? 'Demo marcada como enviada' : 'Demo marcada como creada'); await loadAgencies(state.unit, { quiet: true }); }
        render();
      } catch (err) { toast(err.message, true); t.disabled = false; }
      return;
    }
    if (ds.agLink) {
      const label = t.querySelector('span');
      const before = label ? label.textContent : '';
      t.disabled = true;
      if (label) label.textContent = '…';
      try {
        const r = await agencyAction({ inmobiliaria: ds.id, accion: ds.agLink === 'demo' ? 'link-demo' : 'link-panel' });
        if (r && r.url) { await navigator.clipboard.writeText(r.url); t.classList.add('is-done'); if (label) label.textContent = 'Copiado'; }
      } catch (err) { t.classList.add('is-error'); if (label) label.textContent = 'No se pudo'; toast(err.message, true); }
      setTimeout(() => { if (!t.isConnected) return; t.disabled = false; t.classList.remove('is-done', 'is-error'); if (label) label.textContent = before; }, 2000);
      return;
    }
    switch (ds.action) {
      case 'close': closeDrawer(); break;
      case 'copy': copy($('#drawer [data-text]').value); break;
      case 'undo': {
        const u = state.undo[state.drawer];
        if (u) await act(state.drawer, { type: 'undo', previous: u.previous, detail: u.label }, { label: 'Deshecho' });
        break;
      }
      case 'reopen': await act(state.drawer, { type: 'reopen' }, { label: 'Cuenta reabierta' }); break;
      case 'schedule': {
        const dr = $('#drawer');
        await act(state.drawer, { type: 'schedule', nextAt: dr.querySelector('[data-next-at]').value, nextStep: dr.querySelector('[data-next-step]').value }, { label: 'Próximo paso guardado' });
        break;
      }
      case 'more': state.shown += 100; render(); break;
      case 'ag-reload': if (fromApi(state.unit)) { state.ag[state.unit] = null; render(); } else { await loadUnit(state.unit, { quiet: true }); render(); toast('Actualizado'); } break;
      case 'ag-recalc': {
        if (state.agRecalc === 'busy') break;
        state.agRecalc = 'busy'; render();
        try { const r = await agencyAction({ accion: 'recalcular-scores' }); state.agRecalc = r ? 'Lead scores recalculados.' : ''; if (r) await loadAgencies(state.unit, { quiet: true }); } catch (err) { state.agRecalc = err.message; }
        render();
        break;
      }
      case 'sync': toast('Trayendo la planilla…'); await maybeSync(state.unit, { force: true }); break;
      case 'bulk-open': state.bulk = { unit: state.unit, text: '', picks: {}, reviewed: false }; render(); { const ta = $('[data-bulk-text]'); if (ta) ta.focus(); } break;
      case 'bulk-close': if (!state.bulk || !state.bulk.running) { state.bulk = null; render(); } break;
      case 'bulk-review': if (state.bulk) { state.bulk.reviewed = true; state.bulk.results = null; render(); } break;
      case 'bulk-run': if (state.bulk && !state.bulk.running) { if (!state.bulk.reviewed) { state.bulk.reviewed = true; render(); } else await runBulk(state.unit); } break;
      case 'cancel-tpl': state.editing = null; render(); break;
      case 'edit-targets': state.editingTargets = state.unit; render(); break;
      case 'cancel-targets': state.editingTargets = null; render(); break;
      case 'reset-targets': await saveTargets({ reset: true }); break;
      case 'copy-instructions': copy(agentInstructions(unitOf(state.unit))); break;
      case 'copy-reply-instructions': copy(replyInstructions(unitOf(state.unit))); break;
      case 'manual-drawer': {
        const key = $('#drawer').dataset.key;
        await manualSent(state.drawer, key === 'libre' ? 'conversation' : 'sent', key);
        break;
      }
      case 'resp-sync': {
        if (state.respSync) break;
        state.respSync = true; render();
        try {
          const { result } = await api('task', { method: 'POST', body: { unit: state.unit, followup: { op: 'whatsapp-sync' } } });
          const w = result && result.whatsapp;
          toast(w && w.reused ? 'Se leyó hace menos de 10 minutos: es la última lectura.' : `Listo: ${int(w && w.totals ? w.totals.nuevas : 0)} respuestas nuevas.`);
        } catch (err) { toast(err.message, true); }
        state.respSync = false;
        await loadUnit(state.unit, { quiet: true, noSync: true });
        render();
        break;
      }
      case 'resp-reload': await loadFollowup({ quiet: true }); render(); break;
      case 'factory-tpl': {
        const t = templatesOf(state.unit)[state.editing.key];
        state.editing.text = t.factory;
        state.editing.subject = t.factorySubject || state.editing.subject;
        render();
        break;
      }
      case 'demo': await startDemo(); break;
      case 'exit-demo': state.demo = false; state.data = {}; go(state.unit, state.view, { replace: true }); boot(); break;
      case 'reload': state.data[state.unit] = null; ensureLoaded(true); break;
      case 'setup': {
        try { await api('setup', { method: 'POST', body: { unit: state.unit } }); toast('Planilla preparada'); } catch (err) { toast(err.message, true); }
        await loadUnit(state.unit); render();
        break;
      }
      default: break;
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (state.pending && !state.pending.inline) { confirmSend(false); return; }
      if (state.drawer) closeDrawer();
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-open-account], tr[data-drill-dim]')) {
      e.preventDefault();
      e.target.click();
    }
  });
  document.addEventListener('click', (e) => {
    const row = e.target.closest('tr[data-drill-dim]');
    if (!row) return;
    filt(state.unit).dims[row.dataset.drillDim] = row.dataset.drillValue;
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  $('#scrim').addEventListener('click', closeDrawer);

  document.addEventListener('input', (e) => {
    if (e.target.matches('[data-tpl-text]') && state.editing) {
      state.editing.text = e.target.value;
      const d = state.data[state.unit];
      const sample = d.accounts.find((a) => a.stage === 'por_contactar' && a.name) || d.accounts[0] || { name: 'Ana Ejemplo', greeting: 'Ana' };
      const pv = main.querySelector('[data-tpl-preview]');
      if (pv) pv.textContent = C.renderTemplate(state.editing.text, sample, unitOf(state.unit));
      return;
    }
    if (e.target.matches('[data-tpl-form] input[name="subject"]') && state.editing) { state.editing.subject = e.target.value; return; }
    if (e.target.matches('[data-bulk-text]') && state.bulk) { state.bulk.text = e.target.value; state.bulk.reviewed = false; return; }
    if (e.target.matches('[data-ag-search]')) {
      clearTimeout(e.target._t);
      const el = e.target;
      el._t = setTimeout(() => { const pos = el.selectionStart; agSet({ q: el.value }, { push: false }); const s = $('[data-ag-search]'); if (s) { s.focus(); s.setSelectionRange(pos, pos); } }, 250);
      return;
    }
    if (e.target.matches('[data-search]')) {
      filt(state.unit).q = e.target.value;
      clearTimeout(e.target._t);
      e.target._t = setTimeout(() => { const pos = e.target.selectionStart; render(); const s = $('[data-search]'); if (s) { s.focus(); s.setSelectionRange(pos, pos); } }, 180);
    }
  });
  document.addEventListener('change', (e) => {
    if (e.target.matches('[data-dim-select]')) {
      const f = filt(state.unit);
      if (e.target.value) f.dims[e.target.dataset.dimSelect] = e.target.value; else delete f.dims[e.target.dataset.dimSelect];
      render();
    }
    if (e.target.matches('[data-send-whatsapp-line]')) {
      store('send-whatsapp-line', e.target.value);
      state.agent.replied = null;
      render();
      $('[data-send-whatsapp-line]')?.focus();
    }
    if (e.target.matches('[data-tpl]')) { $('#drawer').dataset.key = e.target.value; renderDrawer(); }
    if (e.target.matches('[data-reply-pick]')) {
      state.replyPick = state.replyPick || {};
      state.replyPick[e.target.dataset.replyPick] = e.target.value;
      const key = e.target.dataset.replyPick;
      render();
      const sel = main.querySelector(`[data-reply-pick="${CSS.escape(key)}"]`);
      if (sel) sel.focus();
    }
    if (e.target.matches('[data-bulk-pick]') && state.bulk) { state.bulk.picks[e.target.dataset.bulkPick] = e.target.value; render(); }
  });
  document.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    if (form.matches('[data-history-search]')) {
      const h = state.hist;
      const q = String(new FormData(form).get('q') || '').trim();
      if (!h || h.busy || !q) return;
      h.q = q; h.busy = true; render();
      try {
        if (state.demo) h.result = demoHistory(q);
        else {
          const { result } = await api('task', { method: 'POST', body: { unit: state.unit, followup: { op: 'whatsapp-search', q } } });
          h.result = result && result.search ? result.search : null;
        }
        h.unit = state.unit;
      } catch (err) { toast(err.message, true); }
      h.busy = false;
      render();
      return;
    }
    if (form.id === 'login') {
      const fd = new FormData(form);
      const err = $('#login-error');
      err.textContent = '';
      try {
        const r = await api('login', { method: 'POST', body: { name: fd.get('name'), password: fd.get('password') } });
        store('name', fd.get('name'));
        state.session.user = r.user;
        render();
        ensureLoaded();
      } catch (x) { err.textContent = x.message; }
    }
    if (form.matches('[data-ag-range]')) {
      const fd = new FormData(form);
      agSet({ periodo: '', desde: fd.get('desde') || '', hasta: fd.get('hasta') || '' });
      return;
    }
    if (form.matches('[data-ag-filters]')) {
      const fd = new FormData(form);
      agSet({ cuenta: fd.get('cuenta') || '', score: fd.get('score') || '', actividad: fd.get('actividad') || '' });
      return;
    }
    if (form.matches('[data-edit]')) {
      const fields = Object.fromEntries(new FormData(form).entries());
      await act(state.drawer, { type: 'edit', fields }, { label: 'Datos guardados' });
    }
    if (form.matches('[data-targets-form]')) {
      const fd = new FormData(form);
      const rates = {};
      for (const t of unitOf(state.unit).targets.slice(1)) rates[t.key] = Number(fd.get(`rate-${t.key}`)) / 100;
      await saveTargets({ perWeek: Number(fd.get('perWeek')), rates });
      return;
    }
    if (form.matches('[data-tpl-form]')) {
      const ed = state.editing;
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      try {
        const r = state.demo
          ? { template: { title: templatesOf(ed.unit)[ed.key].title, text: ed.text, subject: ed.subject } }
          : await api('template', { method: 'POST', body: { unit: ed.unit, key: ed.key, text: ed.text, subject: ed.subject } });
        const d = state.data[ed.unit];
        if (r.templates) d.templates = r.templates;
        else d.templates = { ...(d.templates || {}), [ed.key]: r.template };
        state.editing = null;
        toast('Mensaje guardado');
        render();
      } catch (err) {
        btn.disabled = false;
        toast(err.message, true);
      }
      return;
    }
    if (form.matches('[data-refer-form], [data-refer-drawer]')) {
      const fd = new FormData(form);
      const phone = String(fd.get('phone') || '').trim();
      const name = String(fd.get('name') || '').trim();
      const fromRow = form.matches('[data-refer-form]');
      const key = form.dataset.referForm || '';
      const accId = fromRow ? key.slice(key.indexOf(':') + 1) : state.drawer;
      const u = unitOf(state.unit);
      if (u.inbox === 'bandeja') {
        const row = inboxOf(state.unit).rows.find((r) => r.a.id === accId);
        if (state.demo) { toast('En el ejemplo no se cambia nada.', true); return; }
        if (!row || !row.inbound.replyId) { toast('No encontramos la respuesta en la bandeja.', true); return; }
        const r = await fuOp(state.unit, { op: 'reply', id: row.inbound.replyId, clasificacion: 'derivo', contactoNombre: name, contactoWhatsapp: phone }, { label: 'Derivación guardada: el contacto nuevo quedó en la inmobiliaria.' });
        if (r) { state.referOpen = null; await loadFollowup({ quiet: true }); render(); }
        return;
      }
      const res = await act(accId, { type: 'refer', phone, name }, { label: 'Número nuevo guardado en la cuenta (el anterior quedó en las notas)' });
      if (res) { state.referOpen = null; render(); }
      return;
    }
    if (form.matches('[data-note]')) {
      const text = new FormData(form).get('note');
      if (String(text || '').trim()) await act(state.drawer, { type: 'note', text }, { label: 'Nota agregada' });
    }
  });

  $('#user').addEventListener('click', async () => {
    if (state.demo) { state.demo = false; state.data = {}; boot(); return; }
    const u = $('#user');
    if (u.dataset.armed !== '1') {
      u.dataset.armed = '1';
      toast('Tocá de nuevo para cerrar la sesión');
      setTimeout(() => { u.dataset.armed = ''; }, 5000);
      return;
    }
    u.dataset.armed = '';
    await api('logout', { method: 'POST', body: {} }).catch(() => {});
    state.session.user = null;
    state.data = {};
    render();
  });

  // Foto de fondo: si está prospecting/fondo.jpg, se usa; si no, queda la luz de color.
  const photo = new Image();
  photo.onload = () => {
    const el = document.querySelector('.ambient .photo');
    if (el) el.style.backgroundImage = `url(${photo.src})`;
    document.documentElement.classList.add('has-photo');
  };
  photo.src = '/prospecting/fondo.jpg';

  // Tema compartido con el tablero.
  const root = document.documentElement;
  try { const saved = localStorage.getItem('chapa-theme'); if (saved) root.dataset.theme = saved; } catch { /* sin storage */ }
  $('#theme').addEventListener('click', () => {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('chapa-theme', root.dataset.theme); } catch { /* sin storage */ }
  });
  let resizeTimer = 0;
  let lastWidth = innerWidth;
  window.addEventListener('resize', () => {
    document.querySelectorAll('.seg').forEach(moveThumb);
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (Math.abs(innerWidth - lastWidth) > 40 && main.querySelector('.chart')) { lastWidth = innerWidth; render(); } }, 250);
  });

  // ─── Arranque ───────────────────────────────────────────────
  async function startDemo() {
    if (!window.ProspectingFixture) {
      await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = '/prospecting/fixture.js'; s.onload = ok; s.onerror = ko; document.body.appendChild(s); });
    }
    state.demo = true;
    state.session = state.session || { auth: false, google: false, units: [] };
    for (const u of units()) await loadUnit(u.id);
    go(state.unit, state.view, { replace: true });
    loadMetrics().then(render);
  }

  async function ensureLoaded(force) {
    if (state.demo || !state.session || !state.session.user || isFu() || state.view==='script') return;
    // Legacy planillas are loaded on demand. Follow-up reads its own product
    // snapshot and must not trigger a second concurrent scan of both databases.
    const id = state.unit;
    if (id === 'todas') return;
    if (!force && state.data[id]?.accounts) return;
    await loadUnit(id);
    render();
  }

  async function boot() {
    readRoute();
    renderTop();
    try {
      state.session = await api('session');
    } catch {
      state.session = { auth: false, google: false, units: units().map((u) => ({ id: u.id, sheet: false, sheetEnv: u.sheetEnv })), offline: true };
    }
    if (new URLSearchParams(location.search).get('ejemplo') === '1') { await startDemo(); return; }
    render();
    await ensureLoaded();
    if (!isFu() && state.view!=='script') await loadMetrics();
    render();
  }

  // Al volver a la pestaña, se relee la planilla (alguien pudo cambiarla).
  window.addEventListener('turnia-voice-sent', () => {
    if (state.unit === 'turnia' && !state.demo) loadUnit('turnia', { quiet: true }).then(render);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !state.demo && state.session && state.session.user && !state.drawer && !state.pending) {
      // Al volver a la pestaña se relee solo si lo que se ve tiene 5 minutos o más.
      if (isFu()) {
        if (!state.fu.task && fuStale()) loadFollowup({ quiet: true });
      } else if (state.view==='script') {
        const x=state.scripts[state.unit];
        if(x && state.scriptDrafts[state.unit]===(x.body||''))loadScript(state.unit,{quiet:true});
      } else if (state.unit !== 'todas' && Date.now() - (unitLoadedAt[state.unit] || 0) >= FU_REFRESH_MS) {
        loadUnit(state.unit, { quiet: true }).then(render);
      }
    }
  });

  boot();
})();
