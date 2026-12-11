// Plan 2027: tablero del plan anual (tres accionables al día, hábitos, semana con revisión y resumen,
// entregables por mes, métricas con ritmo y ruta de aprendizaje).
// Datos en plan_data (kind/key/data jsonb, sql/2026-12-11-plan-2027.sql). Los hábitos son los de Flowday
// (habits + habit_weeks): se marcan con toggleHabitDay, que solo escribe la semana actual.
import { dbUpsert, safeGet } from '../db.js?v=202612111744';
import { escapeHTML, localDate, weekKey, showToast, icon } from '../util.js?v=202612111744';
import { toggleHabitDay } from '../habitos.js?v=202612111744';

const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const CIERRE = 'Cierre de finanzas SALPER del mes anterior';
const DEF = {
  '2026-12': ['Medir peso y % de grasa (punto de partida)', 'Confirmar ahorro real de hoy', 'Pedirle a Renata ser testigo del resumen dominical', 'Apartar en el calendario 2 mañanas de 10 a 2 para AAPP', 'Poner fecha y presupuesto a los 2 viajes'],
  '2027-01': ['Definir oferta y precio de AAPP (desarrollo + mantenimiento)', 'Gym 3 veces por semana a las 6 am', 'Empezar curso 1: IA con Anthropic', CIERRE],
  '2027-02': ['Caso de éxito de MSG en una página', 'Lista de 30 prospectos para AAPP', 'Borrador de organigrama de SALPER', 'Terminar curso 1', CIERRE],
  '2027-03': ['2.º cliente de AAPP firmado', 'Revisión del trimestre 1', CIERRE],
  '2027-04': ['Contrato de mantenimiento con soporte definido', 'Gym 4 veces por semana', 'Empezar curso 2: finanzas', CIERRE],
  '2027-05': ['3.er cliente de AAPP', 'Organigrama de SALPER aprobado', 'Curso 3: ventas B2B', CIERRE],
  '2027-06': ['Tareas diarias de la tienda con dueño', 'Viaje 1', 'Revisión del trimestre 2', CIERRE],
  '2027-07': ['Probar precio más alto con prospectos nuevos', 'Empezar curso 4: certificado de IA', CIERRE],
  '2027-08': ['4.º cliente de AAPP', 'Propuesta a un cliente grande para SALPER', CIERRE],
  '2027-09': ['Cliente grande de SALPER cerrado', 'Decidir si B-Project sale de pausa', 'Revisión del trimestre 3', CIERRE],
  '2027-10': ['Curso 5: organización y delegar', 'Semana de prueba: SALPER funcionando sin ti', CIERRE],
  '2027-11': ['5.º cliente de AAPP', 'Curso 6', CIERRE],
  '2027-12': ['Ahorro de $200k', 'Viaje grande', 'Revisión anual y plan 2028', CIERRE]
};
const MKEYS = Object.keys(DEF);
const Q = ['Arranque: los datos de partida y el testigo antes del 1 de enero.',
  'T1 · Base: oferta y precio de AAPP, 30 prospectos, 2.º cliente. Organigrama en borrador y primer cierre de finanzas.',
  'T2 · Tracción: 3.er cliente con contrato de soporte. Organigrama aprobado, gym 4 por semana, viaje 1.',
  'T3 · Escala: 4.º cliente y precio más alto. Un cliente grande para SALPER. Decidir B-Project.',
  'T4 · Cierre: 5.º cliente, ingresos de $40k o más, ahorro de $200k, viaje grande y plan 2028.'];
const ROUTE = [['Ene–feb', 'IA', 'Cursos gratuitos de Anthropic sobre Claude', 'cómo construyes y cotizas apps'], ['Mar–abr', 'Negocio', 'Finanzas para no financieros', 'los cierres de SALPER'], ['May–jun', 'Negocio', 'Ventas B2B y propuestas', 'tus prospectos de AAPP'], ['Jul–ago', 'IA', 'Certificado de IA de una empresa grande', 'más servicios en AAPP'], ['Sep–oct', 'Negocio', 'Organización, procesos y delegar', 'SALPER sin ti'], ['Nov–dic', 'IA', 'El tema que más te faltó', 'el plan 2028']];
const MDEF = [{ k: 'clientes', n: 'Clientes AAPP', ini: 1, meta: 5 }, { k: 'ingreso', n: 'Ingreso mensual', ini: 28000, meta: 40000, u: '$' }, { k: 'ahorro', n: 'Ahorro', ini: 100000, meta: 200000, u: '$' }, { k: 'peso', n: 'Peso (kg)', ini: null, meta: 70 }, { k: 'grasa', n: 'Grasa corporal (%)', ini: null, meta: 20 }, { k: 'cierres', n: 'Cierres de finanzas SALPER', ini: 0, meta: 12 }];
const Y0 = new Date(2027, 0, 1), Y1 = new Date(2027, 11, 31);

let root = null, P = {}, habits = [], hdata = { weeks: [] }, noTable = false;
let day, wk, mk, tab;
const T = {};
const pd = s => { const [a, b, c] = s.split('-').map(Number); return new Date(a, b - 1, c); };
const add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fmtD = d => d.getDate() + ' ' + MES[d.getMonth()].slice(0, 3);
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const clone = o => JSON.parse(JSON.stringify(o || {}));
const money = (v, u) => v == null || v === '' ? '—' : (u === '$' ? '$' + Number(v).toLocaleString('es-MX') : String(v));
const autosize = ta => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
const get = (k, key) => (P[k] || {})[key];
const ls = { get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* sin storage */ } } };

const dayDoc = k => { const d = clone(get('dia', k)); d.a = d.a || [{ t: '', d: false }, { t: '', d: false }, { t: '', d: false }]; return d; };
const wkDoc = k => { const d = clone(get('semana', k)); d.acc = d.acc || []; return d; };
const moDoc = k => { const d = clone(get('mes', k)); if (!d.ent) d.ent = (DEF[k] || []).map(t => ({ t, d: false })); return d; };
const learned = () => (get('config', 'aprendizaje') || {}).d || [];

function save(kind, key, data, slow) {
  if (noTable) { showToast('Falta correr el SQL del Plan en Supabase', 'error'); return; }
  (P[kind] = P[kind] || {})[key] = data;
  const id = kind + key; clearTimeout(T[id]);
  T[id] = setTimeout(async () => {
    delete T[id];
    try { await dbUpsert('plan_data', { kind, key, data, updated_at: new Date().toISOString() }, 'user_id,kind,key'); }
    catch { showToast('No se pudo guardar el plan', 'error'); }
  }, slow ? 700 : 100);
}

export async function show(el, isCurrent = () => true) {
  const [rows, hs, weeks] = await Promise.all([
    safeGet('plan_data', '?select=kind,key,data'),
    safeGet('habits', '?order=created_at.asc'),
    safeGet('habit_weeks', `?week_key=gte.${localDate(add(today(), -60))}`)
  ]);
  if (!isCurrent()) return;
  root = el; noTable = rows === null; P = {};
  (rows || []).forEach(r => { (P[r.kind] = P[r.kind] || {})[r.key] = r.data; });
  habits = hs || []; hdata = { weeks: weeks || [] };
  const t = today(), tm = localDate(t).slice(0, 7);
  day = t; wk = pd(weekKey(t)); mk = MKEYS.includes(tm) ? tm : (t < pd('2026-12-01') ? '2026-12' : '2027-12');
  tab = ls.get('v2PlanTab', 'hoy');
  paint();
}

// ── Piezas ───────────────────────────────────────────
function habitDays(h, wkey) {
  const r = hdata.weeks.find(w => String(w.habit_id) === String(h.id) && w.week_key === wkey);
  return r && Array.isArray(r.days) ? r.days : [];
}
const dIdx = d => (d.getDay() + 6) % 7;

function yearBar() {
  const t = today();
  if (t < Y0) { const n = Math.round((Y0 - t) / 864e5); return `<div class="small">Faltan ${n} días para arrancar 2027</div><div class="pl-track"><i style="width:0"></i></div>`; }
  const f = Math.min(1, (t - Y0) / (Y1 - Y0));
  return `<div class="small">Avance de 2027 · ${Math.round(f * 100)}%</div><div class="pl-track"><i style="width:${f * 100}%"></i></div>`;
}

function hoyHTML() {
  const t = today(), k = localDate(day), d = dayDoc(k), isT = k === localDate(t);
  const curWk = weekKey(day) === weekKey(t), future = day > t;
  const done = d.a.filter(a => a.d).length;
  const hDone = habits.filter(h => habitDays(h, weekKey(day)).includes(dIdx(day))).length;
  return `<div class="day-nav"><button type="button" class="icon-btn" data-dnav="-1" aria-label="Día anterior">‹</button>
      <span class="day-nav-label" style="cursor:default">${isT ? 'Hoy · ' : ''}${DIA[day.getDay()]} ${fmtD(day)}</span>
      <button type="button" class="icon-btn" data-dnav="1" aria-label="Día siguiente">›</button>${isT ? '' : '<button type="button" class="btn-ghost sm" data-dnav="0">Hoy</button>'}</div>
    <section class="card">
      <div class="card-head"><h2>Tres accionables</h2><span class="pl-score">${done}/3</span></div>
      ${d.a.map((a, i) => `<div class="pl-acc${a.d ? ' done' : ''}"><button type="button" class="pl-num${a.d ? ' on' : ''}" data-a="${i}" aria-pressed="${a.d}" aria-label="Marcar accionable ${i + 1}">${a.d ? icon('check', 3) : i + 1}</button>
        <label class="sr-only" for="plA${i}">Accionable ${i + 1}</label><textarea class="pl-in" rows="1" id="plA${i}" data-at="${i}" placeholder="${['Lo más importante del día', 'Segundo accionable', 'Tercero (opcional)'][i]}" maxlength="160">${escapeHTML(a.t)}</textarea></div>`).join('')}
    </section>
    <section class="card">
      <div class="card-head"><h2>Hábitos</h2><span class="small">${hDone}/${habits.length} · <a href="#objetivos">Editar</a></span></div>
      ${!habits.length ? '<div class="small">Todavía no tienes hábitos. Agrégalos en Objetivos y hábitos.</div>' : `<div class="pl-habs">${habits.map(h => { const on = habitDays(h, weekKey(day)).includes(dIdx(day));
        return `<button type="button" class="pl-hab${on ? ' on' : ''}" data-hab="${escapeHTML(h.id)}" aria-pressed="${on}"${!curWk || future ? ' disabled' : ''}><span>${escapeHTML(h.title)}</span><small>${on ? 'Hecho' : 'Pendiente'}</small></button>`; }).join('')}</div>`}
      ${!curWk && habits.length ? '<div class="small">Los hábitos solo se marcan en la semana actual.</div>' : ''}
    </section>`;
}

function semanaHTML() {
  const t = today(), k = localDate(wk), w = wkDoc(k), days = [...Array(7)].map((_, i) => add(wk, i)), curWk = k === weekKey(t);
  return `<div class="day-nav"><button type="button" class="icon-btn" data-wnav="-1" aria-label="Semana anterior">‹</button>
      <span class="day-nav-label" style="cursor:default">${fmtD(days[0])} – ${fmtD(days[6])}</span>
      <button type="button" class="icon-btn" data-wnav="1" aria-label="Semana siguiente">›</button></div>
    <section class="card">
      <h2 style="font-size:16px">Resultado de la semana</h2>
      <label class="sr-only" for="plRes">Resultado de la semana</label><input class="field" id="plRes" data-wf="res" value="${escapeHTML(w.res || '')}" placeholder="Si solo logras una cosa esta semana, ¿cuál?" maxlength="200" autocomplete="off">
      <h2 style="font-size:16px;margin-top:6px">Accionables de la semana</h2>
      <div>${w.acc.length ? w.acc.map((a, i) => `<div class="goal${a.d ? ' done' : ''}"><button type="button" class="check ${a.d ? 'done' : ''}" data-wa="${i}" aria-label="${a.d ? 'Reabrir' : 'Completar'}">${a.d ? icon('check', 3) : ''}</button>
        <div class="task-main"><label class="sr-only" for="plW${i}">Accionable</label><textarea class="pl-in sm" rows="1" id="plW${i}" data-wt="${i}" maxlength="160">${escapeHTML(a.t)}</textarea></div>
        <button type="button" class="icon-btn sm" data-wdel="${i}" aria-label="Quitar">${icon('trash')}</button></div>`).join('') : '<div class="small">Elige de 2 a 4 en tu revisión del domingo.</div>'}</div>
      <form class="qadd" data-wadd><label class="sr-only" for="plWnew">Agregar accionable de la semana</label><input class="field" id="plWnew" placeholder="Agregar accionable…" maxlength="160" autocomplete="off"><button type="submit" class="btn-primary sm" aria-label="Agregar">${icon('plus', 2.4)}</button></form>
    </section>
    <section class="card">
      <div class="card-head"><h2>Hábitos de la semana</h2>${curWk ? '' : '<span class="small">Solo lectura</span>'}</div>
      ${habits.length ? `<div class="pl-grid-wrap"><table class="pl-grid"><tr><th></th>${days.map(d => `<th class="${localDate(d) === localDate(t) ? 'today' : ''}">${DIA[d.getDay()].slice(0, 2)}<br>${d.getDate()}</th>`).join('')}<th></th></tr>
        ${habits.map(h => { const ds = habitDays(h, k); return `<tr><td>${escapeHTML(h.title)}</td>${days.map((d, i) => `<td><button type="button" class="dot${ds.includes(i) ? ' on' : ''}" data-gh="${escapeHTML(h.id)}" data-gi="${i}" aria-pressed="${ds.includes(i)}" aria-label="${escapeHTML(h.title)} ${fmtD(d)}"${!curWk || d > t ? ' disabled' : ''}></button></td>`).join('')}<td class="small"><b>${ds.length}</b>/7</td></tr>`; }).join('')}</table></div>` : '<div class="small">Sin hábitos.</div>'}
    </section>
    <section class="card">
      <h2 style="font-size:16px">Revisión semanal · 30 minutos</h2>
      <div class="small">El domingo: contesta, elige los accionables de la próxima semana y manda el resumen a tu testigo.</div>
      ${[['b', '¿Qué salió bien?'], ['m', '¿Qué falló y por qué?'], ['a', '¿Qué ajusto la próxima semana?']].map(([f, l]) => `<label class="flabel" for="plR${f}">${l}</label><textarea class="field pl-ta" id="plR${f}" data-wf="${f}" rows="3">${escapeHTML(w[f] || '')}</textarea>`).join('')}
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn-primary" style="padding:0 18px" data-copy>Copiar resumen</button><button type="button" class="btn-ghost" style="padding:0 16px" data-showsum>Ver texto</button></div>
      <textarea class="field pl-ta" id="plSum" rows="12" readonly hidden aria-label="Resumen de la semana"></textarea>
    </section>`;
}

function mesHTML() {
  const t = today(), [y, mm] = mk.split('-'), qn = y === '2026' ? 0 : Math.ceil(mm / 3), m = moDoc(mk);
  return `<section class="card">
      <div class="pl-months">${MKEYS.map(k => { const x = moDoc(k), n = x.ent.length, dn = x.ent.filter(e => e.d).length, [yy, m2] = k.split('-');
        return `<button type="button" class="pl-mo${k === localDate(t).slice(0, 7) ? ' cur' : ''}${k === mk ? ' sel' : ''}" data-mo="${k}" aria-label="${MES[m2 - 1]} ${yy}"><span class="b"><i style="height:${n ? dn / n * 100 : 0}%"></i></span>${MES[m2 - 1].slice(0, 3)}${yy === '2026' ? ' 26' : ''}</button>`; }).join('')}</div>
    </section>
    <section class="card">
      <div class="card-head"><h2>${MES[mm - 1][0].toUpperCase() + MES[mm - 1].slice(1)} ${y}</h2><span class="chip chip-soft">${qn ? 'T' + qn : 'Arranque'}</span></div>
      <div class="small">${Q[qn]}</div>
      <div>${m.ent.map((e, i) => `<div class="goal${e.d ? ' done' : ''}"><button type="button" class="check ${e.d ? 'done' : ''}" data-me="${i}" aria-label="${e.d ? 'Reabrir' : 'Completar'}">${e.d ? icon('check', 3) : ''}</button>
        <div class="task-main"><label class="sr-only" for="plM${i}">Entregable</label><textarea class="pl-in sm" rows="1" id="plM${i}" data-mt="${i}" maxlength="200">${escapeHTML(e.t)}</textarea></div>
        <button type="button" class="icon-btn sm" data-mdel="${i}" aria-label="Quitar">${icon('trash')}</button></div>`).join('') || '<div class="small">Sin entregables.</div>'}</div>
      <form class="qadd" data-madd><label class="sr-only" for="plMnew">Agregar entregable</label><input class="field" id="plMnew" placeholder="Agregar entregable…" maxlength="200" autocomplete="off"><button type="submit" class="btn-primary sm" aria-label="Agregar">${icon('plus', 2.4)}</button></form>
    </section>`;
}

function metVal(m) { const s = get('metrica', m.k) || {}; return { ini: s.ini ?? m.ini, meta: s.meta ?? m.meta, act: s.act ?? s.ini ?? m.ini ?? null }; }
function anoHTML() {
  const t = today(), f = Math.max(0, Math.min(1, (t - Y0) / (Y1 - Y0)));
  const list = MDEF.map(m => ({ ...m, ...metVal(m) }));
  list.push({ k: 'cursos', n: 'Cursos terminados', ini: 0, meta: 6, act: learned().filter(Boolean).length, auto: 1 });
  return `<div class="small">La raya marca dónde deberías ir hoy si avanzaras parejo de enero a diciembre.</div>
    <div class="pl-mets">${list.map(m => {
      const ok = m.ini != null && m.meta != null && m.act != null && m.ini !== m.meta;
      let pct = 0, txt = 'Falta el punto de partida', bad = true;
      if (ok) {
        pct = Math.max(0, Math.min(1, (m.act - m.ini) / (m.meta - m.ini)));
        const exp = m.ini + (m.meta - m.ini) * f, ahead = m.meta > m.ini ? m.act >= exp : m.act <= exp;
        if (pct >= 1) { txt = 'Meta cumplida'; bad = false; } else if (f === 0) { txt = 'Arranca en enero'; bad = false; } else if (ahead) { txt = 'En ritmo'; bad = false; }
        else txt = 'Atrás: hoy deberías ir en ' + money(Math.round(exp * 10) / 10, m.u);
      }
      return `<section class="card" style="gap:6px"><h2 style="font-size:15px">${escapeHTML(m.n)}</h2>
        <div class="pl-fig">${escapeHTML(money(m.act, m.u))}</div><div class="small">de ${escapeHTML(money(m.ini, m.u))} a ${escapeHTML(money(m.meta, m.u))}</div>
        <div class="pl-track"><i style="width:${pct * 100}%"></i><b style="left:calc(${f * 100}% - 1px)"></b></div>
        <div class="pl-st${bad ? ' bad' : ''}">${escapeHTML(txt)}</div>
        ${m.auto ? '<div class="small">Se cuenta solo con la ruta de aprendizaje.</div>' : `<div class="pl-in3">${[['ini', 'Inicio'], ['act', 'Hoy'], ['meta', 'Meta']].map(([x, l]) => `<div><label class="small" for="plK_${m.k}_${x}">${l}</label><input class="field" type="number" inputmode="decimal" id="plK_${m.k}_${x}" data-mk="${m.k}" data-mx="${x}" value="${m[x] ?? ''}"></div>`).join('')}</div>`}
      </section>`; }).join('')}</div>`;
}

function rutaHTML() {
  const t = today(), d = learned(), now = t < Y0 ? 0 : Math.min(5, Math.floor(t.getMonth() / 2));
  return `<div class="small">Un curso cada dos meses, mitad IA y mitad negocio, más 15 min de lectura diaria. Toca un curso al terminarlo.</div>
    <div class="pl-route">${ROUTE.map((r, i) => `<button type="button" class="pl-step${d[i] ? ' on' : ''}${i === now && !d[i] ? ' now' : ''}" data-r="${i}" aria-pressed="${!!d[i]}">
      <span class="pl-fig" style="font-size:26px">${d[i] ? icon('check', 3) : i + 1}</span><b>${escapeHTML(r[2])}</b><small>${r[0]} · ${r[1]} · lo aplicas en ${escapeHTML(r[3])}</small></button>`).join('')}</div>`;
}

const TABS = { hoy: ['Hoy', hoyHTML], semana: ['Semana', semanaHTML], mes: ['Mes', mesHTML], ano: ['Año', anoHTML], ruta: ['Cursos', rutaHTML] };

function paint() {
  const y = window.scrollY;
  root.innerHTML = `<div class="page plan">
    <header class="head"><div><div class="eyebrow">Tu plan de acción</div><h1 class="hello">Plan <em>2027</em></h1></div></header>
    <div class="pl-year">${yearBar()}</div>
    <div class="pl-tesis small">AAPP Soluciones IA pasa de 1 a 5 clientes y paga tu crecimiento, mientras SALPER aprende a funcionar sin que tú hagas todo.</div>
    ${noTable ? '<div class="error-box">Falta correr <b>v2/sql/2026-12-11-plan-2027.sql</b> en Supabase. Mientras, no se guarda nada del plan.</div>' : ''}
    <div class="seg pl-tabs" role="group" aria-label="Vista del plan">${Object.entries(TABS).map(([k, [l]]) => `<button type="button" data-tab="${k}" aria-pressed="${k === tab}">${l}</button>`).join('')}</div>
    <div id="plBody" style="display:flex;flex-direction:column;gap:14px">${TABS[tab][1]()}</div>
  </div>`;
  root.querySelectorAll('textarea.pl-in').forEach(autosize);
  window.scrollTo(0, y);
}

// ── Resumen ──────────────────────────────────────────
function summary() {
  const k = localDate(wk), w = wkDoc(k), days = [...Array(7)].map((_, i) => add(wk, i));
  let da = 0, dd = 0; days.forEach(d => dayDoc(localDate(d)).a.forEach(a => { if (a.t.trim() || a.d) { da++; if (a.d) dd++; } }));
  let o = `Resumen de mi semana (${fmtD(days[0])} – ${fmtD(days[6])})\n\nResultado de la semana: ${w.res || '(sin definir)'}\n\nAccionables diarios: ${dd} de ${da} hechos\n`;
  if (w.acc.length) o += `Accionables de la semana: ${w.acc.filter(a => a.d).length} de ${w.acc.length}\n` + w.acc.map(a => `  ${a.d ? '✓' : '✗'} ${a.t}`).join('\n') + '\n';
  if (habits.length) o += '\nHábitos:\n' + habits.map(h => `  ${h.title}: ${habitDays(h, k).length}/7`).join('\n') + '\n';
  o += '\nMétricas del año:\n' + MDEF.map(m => { const v = metVal(m); return `  ${m.n}: ${money(v.act, m.u)} (meta ${money(v.meta, m.u)})`; }).join('\n') + `\n  Cursos: ${learned().filter(Boolean).length}/6\n`;
  o += `\nQué salió bien: ${w.b || '-'}\nQué falló: ${w.m || '-'}\nQué ajusto: ${w.a || '-'}\n`;
  return o;
}

// ── Eventos (una sola vez; root cambia de contenido) ─
document.addEventListener('click', async e => {
  if (!root || !e.target.closest?.('.plan')) return;
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const ds = b.dataset;
  if (ds.tab) { tab = ds.tab; ls.set('v2PlanTab', tab); paint(); }
  else if (ds.dnav) { day = ds.dnav === '0' ? today() : add(day, Number(ds.dnav)); paint(); }
  else if (ds.wnav) { wk = add(wk, 7 * Number(ds.wnav)); paint(); }
  else if (ds.a) { const k = localDate(day), d = dayDoc(k); d.a[ds.a].d = !d.a[ds.a].d; save('dia', k, d); paint(); }
  else if (ds.hab) toggleHabitDay(hdata, ds.hab, dIdx(day), paint);
  else if (ds.gh) toggleHabitDay(hdata, ds.gh, Number(ds.gi), paint);
  else if (ds.wa) { const k = localDate(wk), w = wkDoc(k); w.acc[ds.wa].d = !w.acc[ds.wa].d; save('semana', k, w); paint(); }
  else if (ds.wdel) { const k = localDate(wk), w = wkDoc(k); w.acc.splice(ds.wdel, 1); save('semana', k, w); paint(); }
  else if (ds.mo) { mk = ds.mo; paint(); }
  else if (ds.me) { const m = moDoc(mk); m.ent[ds.me].d = !m.ent[ds.me].d; save('mes', mk, m); paint(); }
  else if (ds.mdel) { const m = moDoc(mk); m.ent.splice(ds.mdel, 1); save('mes', mk, m); paint(); }
  else if (ds.r) { const a = clone(get('config', 'aprendizaje')); a.d = a.d || []; a.d[ds.r] = !a.d[ds.r]; save('config', 'aprendizaje', a); paint(); }
  else if ('copy' in ds) {
    const txt = summary();
    try { await navigator.clipboard.writeText(txt); showToast('Resumen copiado. Mándaselo a tu testigo.'); }
    catch { const o = document.getElementById('plSum'); o.hidden = false; o.value = txt; o.select(); showToast('Selecciona el texto y cópialo.'); }
  } else if ('showsum' in ds) { const o = document.getElementById('plSum'); o.hidden = !o.hidden; o.value = summary(); }
});

document.addEventListener('input', e => {
  if (!root || !e.target.closest?.('.plan')) return;
  const t = e.target, ds = t.dataset;
  if (t.matches('textarea.pl-in')) autosize(t);
  if (ds.at) { const k = localDate(day), d = dayDoc(k); d.a[ds.at].t = t.value; save('dia', k, d, 1); }
  else if (ds.wt) { const k = localDate(wk), w = wkDoc(k); w.acc[ds.wt].t = t.value; save('semana', k, w, 1); }
  else if (ds.wf) { const k = localDate(wk), w = wkDoc(k); w[ds.wf] = t.value; save('semana', k, w, 1); }
  else if (ds.mt) { const m = moDoc(mk); m.ent[ds.mt].t = t.value; save('mes', mk, m, 1); }
  else if (ds.mk) { const s = clone(get('metrica', ds.mk)); s[ds.mx] = t.value === '' ? null : Number(t.value); save('metrica', ds.mk, s, 1); }
});
// Las métricas repintan al salir del campo (para recalcular el ritmo sin brincar mientras escribes).
document.addEventListener('change', e => { if (root && e.target.closest?.('.plan') && e.target.dataset.mk) paint(); });

document.addEventListener('submit', e => {
  if (!root || !e.target.closest?.('.plan')) return;
  const f = e.target;
  if (!('wadd' in f.dataset) && !('madd' in f.dataset)) return;
  e.preventDefault();
  const inp = f.querySelector('input'), v = inp.value.trim(); if (!v) return;
  if ('wadd' in f.dataset) { const k = localDate(wk), w = wkDoc(k); w.acc.push({ t: v, d: false }); save('semana', k, w); }
  else { const m = moDoc(mk); m.ent.push({ t: v, d: false }); save('mes', mk, m); }
  paint();
  const again = root.querySelector('wadd' in f.dataset ? '#plWnew' : '#plMnew'); if (again) again.focus();
});
