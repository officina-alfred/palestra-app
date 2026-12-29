/* Ferro: dati conservati esclusivamente in IndexedDB sul dispositivo. */
const DB_NAME = 'ferro-workout';
const DB_VERSION = 1;
const PLAN_COLORS = [
  { hex: '#d5fa56', label: 'Lime' },
  { hex: '#69a8ff', label: 'Blu' },
  { hex: '#ff7b71', label: 'Corallo' },
  { hex: '#b49bff', label: 'Viola' },
  { hex: '#4dd7c2', label: 'Turchese' },
  { hex: '#ffb84d', label: 'Arancio' }
];
const safePlanColor = value => /^#[0-9a-f]{6}$/i.test(String(value || '')) ? value : PLAN_COLORS[0].hex;
const CATALOG = [
  ['Quadricipiti', 'Squat|bilanciere,multipower,piegamenti,sissy{posteriore,anteriore};Leg press|orizzontale,45°,hack squat;Leg extension|contemporaneo,alternato,singolo'],
  ['Femorali', 'Stacchi|bilanciere,manubri,good morning{gambe tese,gambe flesse};Affondi|manubri,bilanciere,multipower,scalino{alternati,consecutivi};Leg curl|sdraiato,seduto,singolo'],
  ['Glutei e cosce', 'Gluteus machine|multi hip,cavi;Adductor/Abductor|macchina,cavi,multi hip{adduzione,abduzione}'],
  ['Polpacci', 'Calf|seduto,rotary,in piedi,alla pressa'],
  ['Pettorali', 'Distensioni bilanciere su panca|piana,inclinata,declinata,multipower;Distensioni manubri su panca|piana,inclinata,declinata;Aperture manubri|piana,inclinata,declinata;Pectoral machine|standard,braccia tese{singolo};Chest press|seduto,inclinata,wide{stretto};Cavi|panca piana,panca inclinata,80°,crossover{singolo,incrocio};Parallele;Pullover|manubrio,bilanciere,cavi{panca,ponte};Push-up'],
  ['Dorsali', 'Lat machine|avanti,indietro,inversa{T-bar};Sbarra|avanti,indietro,inversa;Lat stretto|inversa,largo,stretto{T-bar};Pulley|stretto,largo,inverso,T-bar{alto};Vertical row|stretto,largo,singolo;Rematore|manubrio,bilanciere,bilanciere presa inversa,cavo;Easy power;Hyperextension;Stacchi per la schiena|bilanciere,manubri{gambe tese,gambe flesse};Cavo alto singolo;Pull down'],
  ['Spalle', 'Distensioni bilanciere|multipower,dietro,avanti;Distensioni manubri|dietro,avanti,Arnold;Shoulder press|largo,stretto,singolo,alternato;Alzate laterali|seduto,in piedi,cavo anteriore,cavo posteriore,singolo;Alzate frontali|manubri,bilanciere,cavo,multipower,alternate,singole;Tirate|bilanciere dritto,EZ,cavo,multipower,al mento,al petto;Alzate 90°|seduto,prono,cavi;Upper back;Trazioni manubri 90°;Cavi alti incrociati;Cavo singolo 90°;Vertical row presa larga;Scrollate'],
  ['Bicipiti', 'Curl in piedi|bilanciere dritto,EZ,cavi,impugnatura inversa;Panca Scott|EZ,bilanciere dritto,manubri,cavi,impugnatura inversa;Curl manubri|in piedi,seduto,panca inclinata,hammer,alternato;Curl al cavo|dritto,triangolo,corda;Concentrato|seduto,in piedi,cavo,panca Scott;Curl seduto al cavo;Curl cavo alto singolo;Curl avambracci con bilanciere'],
  ['Tricipiti', 'French press|bilanciere dritto,EZ,impugnatura inversa,manubri,seduto,cavi;Push down|dritto,triangolo,inverso,corda;Concentrato manubrio|seduto,in piedi,90°,sdraiato;Cavi 90°|dietro,avanti,seduto;Cavo basso;Panca piana presa stretta;Parallele|standard,tra due panche'],
  ['Addominali', 'Crunch machine;Leg raise|parallele,sbarra,sulle braccia,gambe piegate,gambe tese;Crunch|panca,a terra;Crunch inverso|panca,a terra,slancio;Rotary torso|macchina,barra obliqui;Sit up'],
  ['Cardio', 'Cyclette;Cyclette recline;Tapis roulant;Step;Ellittica;Fitball;Scalino']
];

const dbPromise = new Promise((resolve, reject) => {
  const request = indexedDB.open(DB_NAME, DB_VERSION);
  request.onupgradeneeded = () => {
    const db = request.result;
    ['catalog', 'plans', 'sessions', 'settings'].forEach(name => { if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' }); });
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

const $ = (selector, root = document) => root.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const id = () => crypto.randomUUID();
const today = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; };
const tx = async (store, mode, action) => {
  const db = await dbPromise;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, mode);
    const request = action(transaction.objectStore(store));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};
const all = store => tx(store, 'readonly', os => os.getAll());
const get = (store, key) => tx(store, 'readonly', os => os.get(key));
const put = (store, value) => tx(store, 'readwrite', os => os.put(value));
const remove = (store, key) => tx(store, 'readwrite', os => os.delete(key));
const clear = store => tx(store, 'readwrite', os => os.clear());

function parseCatalog() {
  return CATALOG.flatMap(([group, raw]) => raw.split(';').map(entry => {
    const [name, rawVariants = ''] = entry.split('|');
    const match = rawVariants.match(/^(.*?)(?:\{(.*?)\})?$/);
    const variants = (match?.[1] || '').split(',').map(s => s.trim()).filter(Boolean);
    const options = (match?.[2] || '').split(',').map(s => s.trim()).filter(Boolean);
    if (options.length) variants.push(...options);
    return { id: id(), group, name: name.trim(), variants: (variants.length ? variants : ['Standard']).map(label => ({ id: id(), label, hidden: false })), hidden: false, custom: false };
  }));
}
async function seedCatalog() {
  if ((await all('catalog')).length) return;
  const entries = parseCatalog();
  const db = await dbPromise;
  await new Promise((resolve, reject) => {
    const transaction = db.transaction('catalog', 'readwrite');
    const store = transaction.objectStore('catalog');
    entries.forEach(entry => store.put(entry));
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
}
const catalogEntry = async (exerciseId, variantId) => {
  const exercise = (await all('catalog')).find(item => item.id === exerciseId);
  const variant = exercise?.variants.find(item => item.id === variantId);
  return { exercise, variant };
};
function variantName(entry, variantId) { return entry?.variants.find(v => v.id === variantId)?.label || 'Variante rimossa'; }
function fullName(exercise, variant) { return variant && variant !== 'Standard' ? `${exercise} · ${variant}` : exercise; }
function dateLabel(date) { const [year, month, day] = String(date || today()).split('-'); return `${day}/${month}/${year}`; }
function sessionNameFor(planName, color, date) {
  const colorName = color ? PLAN_COLORS.find(item => item.hex.toLowerCase() === safePlanColor(color).toLowerCase())?.label || 'Personalizzato' : '';
  return [planName || 'Allenamento', colorName, dateLabel(date)].filter(Boolean).join(' · ');
}
function toRepTargets(raw, count) {
  const value = String(raw || '10').trim();
  if (value.includes('/') || value.toUpperCase() === 'MAX') return Array.from({ length: count }, () => value.toUpperCase());
  const pieces = value.split('-').map(s => s.trim()).filter(Boolean);
  return Array.from({ length: count }, (_, i) => pieces[Math.min(i, pieces.length - 1)] || '10');
}

let route = location.hash.slice(1) || 'home';
let catalogFilter = 'Tutti';
let catalogQuery = '';
let activeSessionId = null;
let restState = { endsAt: 0, remaining: 0, paused: false, wakeLock: null };
let installPrompt = null;
let toastTimer;

function toast(message) {
  const node = $('#toast'); node.textContent = message; node.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove('show'), 2200);
}
function bindActions(root) {
  root.querySelectorAll('[data-action]').forEach(button => {
    if (button.dataset.action === 'plan-add-exercise') return;
    button.addEventListener('click', event => {
    event.preventDefault(); event.stopPropagation();
    handleAction(button).catch(error => { console.error(error); toast('Non è stato possibile completare l’azione'); });
    });
  });
}
function showModal(title, body, buttons = [{ label: 'Chiudi', action: 'close' }]) {
  const modal = $('#modal');
  if (modal.open) modal.close();
  modal.innerHTML = `<form novalidate><div class="row between"><h2>${esc(title)}</h2><button type="button" class="icon-action" data-modal-close aria-label="Chiudi">×</button></div>${body}<div class="modal-actions">${buttons.map(button => button.action === 'close' ? `<button type="button" class="btn ${button.primary ? 'primary' : ''} ${button.danger ? 'danger' : ''}" data-modal-close>${esc(button.label)}</button>` : `<button type="button" class="btn ${button.primary ? 'primary' : ''} ${button.danger ? 'danger' : ''}" value="${esc(button.action)}">${esc(button.label)}</button>`).join('')}</div></form>`;
  modal.querySelectorAll('[data-modal-close]').forEach(button => button.addEventListener('click', event => { event.preventDefault(); modal.close(); }));
  bindActions(modal);
  modal.showModal(); return modal;
}
function setRoute(next) {
  route = next; if (location.hash !== `#${next}`) location.hash = next; render();
}
function navActive() {
  document.querySelectorAll('.bottom-nav a').forEach(link => link.classList.toggle('active', link.dataset.route === route));
}

async function render() {
  await seedCatalog(); navActive();
  const app = $('#app');
  if (route === 'catalogo') app.innerHTML = await renderCatalog();
  else if (route === 'schede') app.innerHTML = await renderPlans();
  else if (route === 'sessione') app.innerHTML = await renderSession();
  else if (route === 'backup') app.innerHTML = renderBackup();
  else app.innerHTML = await renderHome();
  bindActions(app);
  renderRestBar();
}
async function renderHome() {
  const sessions = (await all('sessions')).sort((a, b) => b.date.localeCompare(a.date));
  const last = sessions[0];
  const plans = await all('plans');
  const active = activeSessionId && sessions.find(item => item.id === activeSessionId);
  return `<div class="page-head"><div><div class="eyebrow">Diario personale</div><h1>Oggi</h1><p class="subtitle">${new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}</p></div></div>
    ${active ? `<section class="hero-card card"><div class="eyebrow">Sessione in corso</div><h2>${esc(active.name || 'Allenamento')}</h2><p class="subtitle">${esc(new Date(`${active.date}T12:00:00`).toLocaleDateString('it-IT'))} · salvataggio automatico</p><button class="btn primary" data-action="resume-session">Continua sessione →</button></section>` : `<section class="hero-card card"><div class="eyebrow">Pronto quando vuoi</div><h2>Fai contare ogni serie.</h2><p class="subtitle">Le tue schede e i tuoi progressi restano sul dispositivo.</p><button class="btn primary" data-action="choose-session-plan">+ Inizia allenamento</button></section>`}
    <div class="grid2"><article class="card"><div class="eyebrow">Allenamenti salvati</div><div style="font-size:27px;font-weight:850;margin-top:8px">${sessions.length}</div></article><article class="card"><div class="eyebrow">Le tue schede</div><div style="font-size:27px;font-weight:850;margin-top:8px">${plans.length}</div></article></div>
    <h2 class="section-title">Ultima attività</h2>${last ? `<article class="card row between"><div><strong>${esc(last.name || 'Allenamento')}</strong><div class="tiny muted">${esc(new Date(`${last.date}T12:00:00`).toLocaleDateString('it-IT'))}</div></div><button class="btn small" data-action="open-session" data-id="${last.id}">Apri</button></article>` : `<div class="empty">Ancora nessuna sessione. Crea una scheda o inizia un allenamento libero.</div>`}`;
}

async function renderCatalog() {
  const entries = await all('catalog');
  const groups = ['Tutti', ...new Set(entries.map(entry => entry.group))];
  const filtered = entries.filter(entry => (catalogFilter === 'Tutti' || catalogFilter === '__nascosti' || entry.group === catalogFilter) && `${entry.name} ${entry.group} ${entry.variants.map(v => v.label).join(' ')}`.toLowerCase().includes(catalogQuery.toLowerCase()));
  return `<div class="page-head"><div><div class="eyebrow">Movimenti e varianti</div><h1>Esercizi</h1></div><button class="btn primary small" data-action="add-exercise">+ Aggiungi</button></div>
    <div class="toolbar"><input class="input" id="catalogSearch" type="search" placeholder="Cerca esercizio o variante" value="${esc(catalogQuery)}"><button class="btn small" data-action="toggle-hidden">${catalogFilter === '__nascosti' ? 'Mostra visibili' : 'Mostra nascosti'}</button></div>
    <div class="filters">${groups.map(group => `<button class="filter ${catalogFilter === group ? 'active' : ''}" data-action="filter-group" data-value="${esc(group)}">${esc(group)}</button>`).join('')}</div>
    <div class="stack">${filtered.filter(entry => catalogFilter === '__nascosti' ? entry.hidden : !entry.hidden).map(entry => `<article class="card"><div class="row between"><div><div class="eyebrow">${esc(entry.group)}${entry.hidden ? ' · nascosto' : ''}</div><strong>${esc(entry.name)}</strong></div><div class="row"><button class="icon-action" data-action="edit-exercise" data-id="${entry.id}" aria-label="Modifica">✎</button><button class="icon-action" data-action="hide-exercise" data-id="${entry.id}" aria-label="${entry.hidden ? 'Mostra' : 'Nascondi'}">${entry.hidden ? '◉' : '⊘'}</button></div></div><div class="filters">${entry.variants.map(variant => `<button class="filter" data-action="edit-variant" data-id="${entry.id}" data-variant="${variant.id}">${esc(variant.label)}${variant.hidden ? ' · nascosta' : ''}</button>`).join('')}<button class="filter" data-action="add-variant" data-id="${entry.id}">+ Variante</button></div></article>`).join('') || `<div class="empty">Nessun esercizio trovato.</div>`}</div>`;
}

async function renderPlans() {
  const [plans, catalog] = await Promise.all([all('plans'), all('catalog')]);
  const byId = new Map(catalog.map(item => [item.id, item]));
  return `<div class="page-head"><div><div class="eyebrow">Programmazione</div><h1>Schede</h1></div><button class="btn primary small" data-action="add-plan">+ Crea</button></div>
    ${plans.length ? plans.map(plan => `<article class="card"><div class="row between"><div class="row"><span class="dot" style="background:${safePlanColor(plan.color)}"></span><div><strong>${esc(plan.name)}</strong><div class="tiny muted">${plan.exercises.length} esercizi · ${plan.exercises.reduce((n, item) => n + item.sets.length, 0)} serie</div></div></div><div class="row"><button class="icon-action" data-action="edit-plan" data-id="${plan.id}" aria-label="Modifica scheda">✎</button><button class="icon-action" data-action="delete-plan" data-id="${plan.id}" aria-label="Elimina scheda">×</button></div></div><div class="stack" style="margin-top:12px">${plan.exercises.map((item, index) => { const exercise = byId.get(item.exerciseId); return `<div class="plan-item"><span class="pill">${index + 1}</span><div class="details"><strong>${esc(exercise?.name || 'Esercizio rimosso')}</strong><span class="tiny muted">${esc(variantName(exercise, item.variantId))} · ${item.sets.map(esc).join(' / ')} rip · recupero ${item.restSec}s</span></div><div class="stack" style="gap:3px"><button class="icon-action" data-action="move-plan-item" data-id="${plan.id}" data-index="${index}" data-delta="-1" aria-label="Sposta su">↑</button><button class="icon-action" data-action="move-plan-item" data-id="${plan.id}" data-index="${index}" data-delta="1" aria-label="Sposta giù">↓</button></div></div>`; }).join('')}</div><button class="btn primary full" style="margin-top:14px" data-action="start-plan" data-id="${plan.id}">Avvia questa scheda →</button></article>`).join('') : `<div class="empty">Crea la prima scheda e scegli esercizi e serie.</div>`}`;
}

async function renderSession() {
  const [savedSessions, plans] = await Promise.all([all('sessions'), all('plans')]);
  const sessions = savedSessions.sort((a, b) => b.date.localeCompare(a.date));
  const current = activeSessionId ? sessions.find(session => session.id === activeSessionId) : null;
  if (!current) return `<div class="page-head"><div><div class="eyebrow">Programmi e storico</div><h1>Sessione</h1></div></div>
    <h2 class="section-title" style="margin-top:0">Le mie schede</h2>${plans.length ? `<div class="stack">${plans.map(plan => `<article class="card row between"><div class="row"><span class="dot" style="background:${safePlanColor(plan.color)}"></span><div><strong>${esc(plan.name)}</strong><div class="tiny muted">${plan.exercises.length} esercizi · ${plan.exercises.reduce((total, item) => total + item.sets.length, 0)} serie</div></div></div><button class="btn primary small" data-action="start-plan" data-id="${plan.id}">Avvia</button></article>`).join('')}</div>` : `<div class="empty">Non hai ancora schede. Creane una dalla sezione Schede.</div>`}
    <button class="btn full" style="margin-top:12px" data-action="new-session">＋ Allenamento libero</button>
    <h2 class="section-title">Sessioni recenti</h2>${sessions.length ? `<div class="stack">${sessions.map(session => `<article class="card"><strong>${esc(session.name || 'Allenamento')}</strong><div class="tiny muted">${esc(dateLabel(session.date))} · ${(session.items || []).length} esercizi</div><div class="row" style="flex-wrap:wrap;margin-top:12px"><button class="btn primary small" data-action="repeat-session" data-id="${session.id}">Ripeti</button><button class="btn small" data-action="session-as-plan" data-id="${session.id}">Salva come scheda</button><button class="btn small" data-action="open-session" data-id="${session.id}">Apri</button><button class="icon-action" data-action="delete-session" data-id="${session.id}" aria-label="Elimina sessione">×</button></div></article>`).join('')}</div>` : `<div class="empty">Le sessioni che salvi compariranno qui.</div>`}`;
  const catalog = await all('catalog'); const byId = new Map(catalog.map(item => [item.id, item]));
  return `<div class="page-head"><div><div class="eyebrow">${esc(current.sourcePlanName ? `Copia di ${current.sourcePlanName}` : 'Allenamento libero')} · salvataggio automatico</div><h1>Allenamento</h1></div><button class="btn small" data-action="finish-session">Fine</button></div>
    <div class="grid2"><div class="field"><label for="sessionName">Nome</label><input class="input" id="sessionName" value="${esc(current.name)}" placeholder="Es. Push day"></div><div class="field"><label for="sessionDate">Data</label><input class="input" id="sessionDate" type="date" value="${esc(current.date)}"></div></div>
    <h2 class="section-title">Esercizi</h2>${current.items.map((item, itemIndex) => { const exercise = byId.get(item.exerciseId); const variant = variantName(exercise, item.variantId); return `<article class="card"><div class="row between"><div><div class="eyebrow">${itemIndex + 1} · ${esc(exercise?.group || 'Esercizio')}</div><strong>${esc(fullName(exercise?.name || item.exerciseName || 'Esercizio rimosso', variant))}</strong></div><div class="row"><button class="icon-action" data-action="move-session-item" data-item="${itemIndex}" data-delta="-1" aria-label="Sposta esercizio su" ${itemIndex === 0 ? 'disabled' : ''}>↑</button><button class="icon-action" data-action="move-session-item" data-item="${itemIndex}" data-delta="1" aria-label="Sposta esercizio giù" ${itemIndex === current.items.length - 1 ? 'disabled' : ''}>↓</button><button class="icon-action" data-action="edit-session-item" data-item="${itemIndex}" aria-label="Modifica esercizio e serie">✎</button><button class="icon-action" data-action="remove-session-item" data-item="${itemIndex}" aria-label="Rimuovi esercizio">×</button></div></div><div class="series-head" style="margin-top:14px"><span>#</span><span>Kg</span><span>Rip</span><span>✓</span></div>${item.sets.map((set, setIndex) => `<div class="series"><span class="tiny muted">${setIndex + 1}<small>/${esc(set.target || 'MAX')}</small></span><input class="input" type="number" min="0" step="0.25" inputmode="decimal" placeholder="kg" value="${esc(set.weight)}" data-session-item="${itemIndex}" data-set="${setIndex}" data-field="weight" aria-label="Peso serie ${setIndex + 1}"><input class="input" type="text" inputmode="numeric" placeholder="${esc(set.target || 'MAX')}" value="${esc(set.reps)}" data-session-item="${itemIndex}" data-set="${setIndex}" data-field="reps" aria-label="Ripetizioni serie ${setIndex + 1}"><input class="check" type="checkbox" ${set.done ? 'checked' : ''} data-session-item="${itemIndex}" data-set="${setIndex}" data-field="done" aria-label="Completa serie ${setIndex + 1}"></div>`).join('')}<div class="tiny muted">Recupero: ${item.restSec || 90} secondi</div></article>`; }).join('') || `<div class="empty">Aggiungi esercizi a questa sessione.</div>`}
    <button class="btn full" data-action="session-add-exercise">＋ Aggiungi esercizio</button><div class="field" style="margin-top:18px"><label for="sessionNotes">Note</label><textarea id="sessionNotes" placeholder="Come ti sei sentito?">${esc(current.notes || '')}</textarea></div><p class="tiny muted">Modifiche salvate automaticamente sul dispositivo. Le modifiche valgono solo per questa sessione.</p>`;
}
function renderBackup() {
  return `<div class="page-head"><div><div class="eyebrow">I tuoi dati restano tuoi</div><h1>Backup</h1></div></div><div class="card"><h2 style="margin:0 0 7px">Esporta tutto</h2><p class="subtitle">Scarica catalogo, schede, sessioni e preferenze in un file JSON.</p><button class="btn primary full" data-action="export">Esporta backup JSON</button></div><div class="card"><h2 style="margin:0 0 7px">Importa backup</h2><p class="subtitle">L’importazione sostituisce i dati presenti sul dispositivo. Prima verrà chiesta conferma.</p><label class="btn full" for="importFile">Scegli file JSON</label><input id="importFile" type="file" accept="application/json,.json" class="hidden"></div><div class="card warning"><div class="eyebrow">Dove sono i dati?</div><p class="subtitle">Allenamenti e impostazioni vengono salvati in IndexedDB su questo dispositivo. Il repository contiene solo l’app e il catalogo iniziale.</p></div>`;
}

function renderRestBar() {
  let bar = $('#restBar');
  if (!restState.endsAt && !restState.paused) { bar?.remove(); return; }
  if (!bar) { bar = document.createElement('aside'); bar.id = 'restBar'; bar.className = 'restbar'; document.body.append(bar); }
  const seconds = restState.paused ? restState.remaining : Math.max(0, Math.ceil((restState.endsAt - Date.now()) / 1000));
  bar.innerHTML = `<div class="timer"><div><div class="eyebrow">Recupero</div><div class="timer-clock">${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}</div></div><div class="timer-actions"><button class="btn small" data-action="timer-pause">${restState.paused ? 'Riprendi' : 'Pausa'}</button><button class="btn small" data-action="timer-add">+15</button><button class="btn small" data-action="timer-skip">Salta</button></div></div>`;
}
setInterval(() => {
  if (!restState.paused && restState.endsAt) {
    const remaining = restState.endsAt - Date.now();
    if (remaining <= 0) finishTimer(); else renderRestBar();
  }
}, 500);
async function startTimer(seconds) {
  restState.endsAt = Date.now() + Math.max(1, Number(seconds) || 90) * 1000; restState.paused = false; renderRestBar();
  try { if ('wakeLock' in navigator) restState.wakeLock = await navigator.wakeLock.request('screen'); } catch { /* supporto o permesso non disponibile */ }
}
async function releaseWakeLock() { try { await restState.wakeLock?.release(); } catch {} restState.wakeLock = null; }
function finishTimer() {
  restState = { endsAt: 0, remaining: 0, paused: false, wakeLock: null }; $('#restBar')?.remove(); releaseWakeLock();
  try { navigator.vibrate?.([180, 90, 180]); const audio = new (window.AudioContext || window.webkitAudioContext)(); const oscillator = audio.createOscillator(); const gain = audio.createGain(); oscillator.frequency.value = 880; gain.gain.value = .12; oscillator.connect(gain); gain.connect(audio.destination); oscillator.start(); oscillator.stop(audio.currentTime + .28); oscillator.onended = () => audio.close(); } catch {}
  toast('Recupero terminato');
}

async function previousSet(exerciseId, variantId, setIndex) {
  const sessions = (await all('sessions')).sort((a, b) => b.date.localeCompare(a.date));
  for (const session of sessions) {
    const item = session.items.find(row => row.exerciseId === exerciseId && row.variantId === variantId);
    if (item?.sets?.[setIndex]) return item.sets[setIndex];
  }
  return null;
}
async function newSession(planId = null) {
  let plan = planId ? await get('plans', planId) : null;
  const date = today();
  const sourcePlanName = plan?.name || 'Allenamento libero';
  const planColor = plan?.color ? safePlanColor(plan.color) : null;
  const name = sessionNameFor(sourcePlanName, planColor, date);
  const session = { id: id(), name, autoName: name, date, notes: '', sourcePlanId: plan?.id || null, sourcePlanName, planColor, items: [] };
  if (plan) {
    for (const item of plan.exercises) {
      session.items.push({ exerciseId: item.exerciseId, variantId: item.variantId, exerciseName: item.exerciseName, restSec: item.restSec || 90, sets: await Promise.all(item.sets.map(async target => { const prev = await previousSet(item.exerciseId, item.variantId, 0); return { target, weight: prev?.weight ?? '', reps: prev?.reps ?? '', done: false }; })) });
    }
    // Per ogni serie usa il corrispondente valore precedente, quando disponibile.
    for (const item of session.items) item.sets = await Promise.all(item.sets.map(async (set, index) => { const prev = await previousSet(item.exerciseId, item.variantId, index); return { ...set, weight: prev?.weight ?? '', reps: prev?.reps ?? '' }; }));
  }
  await put('sessions', session); activeSessionId = session.id; setRoute('sessione');
}
async function saveSessionFromUI() {
  const session = await get('sessions', activeSessionId); if (!session) return;
  const nameInput = $('#sessionName');
  const dateInput = $('#sessionDate');
  const nextDate = dateInput?.value || today();
  if (nextDate !== session.date && session.autoName && session.name === session.autoName) {
    session.name = sessionNameFor(session.sourcePlanName, session.planColor, nextDate);
    session.autoName = session.name;
    if (nameInput) nameInput.value = session.name;
  } else {
    session.name = nameInput?.value || '';
  }
  session.date = nextDate; session.notes = $('#sessionNotes')?.value || '';
  await put('sessions', session);
}

async function repeatSession(sessionId) {
  const source = await get('sessions', sessionId); if (!source) return;
  const date = today();
  const sourcePlanName = source.sourcePlanName || source.name || 'Allenamento';
  const planColor = source.planColor ? safePlanColor(source.planColor) : null;
  const name = sessionNameFor(sourcePlanName, planColor, date);
  const session = {
    id: id(), name, autoName: name, date, notes: '', sourcePlanId: source.sourcePlanId || null,
    sourcePlanName, planColor,
    items: (source.items || []).map(item => ({
      ...structuredClone(item),
      sets: (item.sets || []).map(set => ({ target: set.target || set.reps || '10', weight: set.weight || '', reps: set.reps || '', done: false }))
    }))
  };
  await put('sessions', session); activeSessionId = session.id; setRoute('sessione');
}

async function saveSessionAsPlan(sessionId) {
  const session = await get('sessions', sessionId); if (!session) return;
  const plan = {
    id: id(), name: session.sourcePlanName || session.name || 'Scheda da sessione',
    color: session.planColor ? safePlanColor(session.planColor) : PLAN_COLORS[0].hex,
    exercises: (session.items || []).map(item => ({
      exerciseId: item.exerciseId, variantId: item.variantId,
      exerciseName: item.exerciseName, variantName: item.variantName,
      sets: (item.sets || []).map(set => set.target || set.reps || '10'), restSec: item.restSec || 90
    }))
  };
  return showPlanEditor(plan);
}

async function showSessionItemEditor(itemIndex) {
  const session = await get('sessions', activeSessionId); const item = session?.items[itemIndex]; if (!item) return;
  const targetValues = item.sets.map(set => set.target || '10');
  const targetText = targetValues.every(value => value === targetValues[0]) ? (targetValues[0] || '10') : targetValues.join('-');
  const modal = showModal('Modifica esercizio della sessione', `<p class="subtitle">Le modifiche valgono solo per questa sessione, la scheda originale resta invariata.</p><div class="grid2"><div class="field"><label>Numero di serie</label><input class="input" id="editSessionSetCount" type="number" min="1" max="20" value="${item.sets.length}"></div><div class="field"><label>Ripetizioni per serie</label><input class="input" id="editSessionTargets" value="${esc(targetText)}" placeholder="10-10-8-8, 10/15 o MAX"></div></div><div class="field" style="margin-top:10px"><label>Recupero in secondi</label><input class="input" id="editSessionRest" type="number" min="0" max="900" value="${Number(item.restSec) || 90}"></div>`, [{ label: 'Annulla', action: 'close' }, { label: 'Salva modifiche', action: 'save-session-item', primary: true }]);
  modal.querySelector('[value="save-session-item"]').addEventListener('click', async event => {
    event.preventDefault();
    const count = Math.max(1, Math.min(20, Number($('#editSessionSetCount', modal).value) || 1));
    const targets = toRepTargets($('#editSessionTargets', modal).value, count);
    item.sets = targets.map((target, index) => ({ ...(item.sets[index] || {}), target, weight: item.sets[index]?.weight || '', reps: item.sets[index]?.reps || '', done: item.sets[index]?.done || false }));
    item.restSec = Number($('#editSessionRest', modal).value) || 90;
    await put('sessions', session); modal.close(); await render();
  });
}

let editingPlan = null;
let pendingImport = null;
let pendingDeletion = null;
function showExerciseEditor(entry = null) {
  const body = `<div class="stack"><div class="field"><label>Nome</label><input class="input" name="name" required value="${esc(entry?.name || '')}" placeholder="Es. Rematore"></div><div class="field"><label>Gruppo muscolare</label><input class="input" name="group" required list="groupsList" value="${esc(entry?.group || '')}" placeholder="Es. Dorsali"><datalist id="groupsList">${CATALOG.map(([group]) => `<option value="${esc(group)}">`).join('')}</datalist></div><div class="field"><label>Varianti (separate da virgola)</label><input class="input" name="variants" value="${esc(entry?.variants.map(v => v.label).join(', ') || '')}" placeholder="Es. bilanciere, manubri"></div></div>`;
  const modal = showModal(entry ? 'Modifica esercizio' : 'Nuovo esercizio', body, [{ label: 'Annulla', action: 'close' }, { label: 'Salva', action: 'save-exercise', primary: true }]);
  modal.querySelector('[value="save-exercise"]').dataset.id = entry?.id || '';
  modal.querySelector('[value="save-exercise"]').addEventListener('click', async event => {
    event.preventDefault(); const form = modal.querySelector('form'); const name = form.elements.name.value.trim(); const group = form.elements.group.value.trim();
    if (!name || !group) return toast('Inserisci nome e gruppo');
    const labels = form.elements.variants.value.split(',').map(value => value.trim()).filter(Boolean);
    const item = entry ? { ...entry, name, group, variants: labels.length ? labels.map(label => entry.variants.find(v => v.label === label) || { id: id(), label, hidden: false }) : entry.variants } : { id: id(), name, group, variants: (labels.length ? labels : ['Standard']).map(label => ({ id: id(), label, hidden: false })), hidden: false, custom: true };
    await put('catalog', item); modal.close(); await render(); toast('Catalogo aggiornato');
  });
}
async function showVariantEditor(exerciseId, variantId = null) {
  const entry = await get('catalog', exerciseId); if (!entry) return;
  const variant = entry.variants.find(v => v.id === variantId);
  const modal = showModal(variant ? 'Modifica variante' : 'Aggiungi variante', `<div class="field"><label>Nome variante</label><input class="input" name="label" required value="${esc(variant?.label || '')}" placeholder="Es. manubri"></div>`, [{ label: 'Annulla', action: 'close' }, { label: variant?.hidden ? 'Rendi visibile' : 'Salva', action: 'save-variant', primary: true }]);
  modal.querySelector('[value="save-variant"]').addEventListener('click', async event => { event.preventDefault(); const label = modal.querySelector('[name="label"]').value.trim(); if (!label) return; if (variant) variant.label = label; else entry.variants.push({ id: id(), label, hidden: false }); await put('catalog', entry); modal.close(); await render(); });
  if (variant) {
    const hide = document.createElement('button'); hide.type = 'button'; hide.className = 'btn ghost full'; hide.textContent = variant.hidden ? 'Mostra variante' : 'Nascondi variante';
    hide.onclick = async () => { variant.hidden = !variant.hidden; await put('catalog', entry); modal.close(); await render(); }; modal.querySelector('.modal-actions').before(hide);
  }
}
async function showPlanEditor(plan = null) {
  editingPlan = plan ? structuredClone(plan) : { id: id(), name: '', color: '#d5fa56', exercises: [] };
  editingPlan.color = safePlanColor(editingPlan.color);
  return renderPlanEditorModal();
}
async function renderPlanEditorModal() {
  const existingModal = $('#modal'); if (existingModal.open) { existingModal.close(); await new Promise(resolve => setTimeout(resolve, 0)); }
  const catalog = await all('catalog'); const byId = new Map(catalog.map(item => [item.id, item]));
  const isPresetColor = PLAN_COLORS.some(color => color.hex === editingPlan.color);
  const colors = isPresetColor ? PLAN_COLORS : [{ hex: editingPlan.color, label: 'Attuale' }, ...PLAN_COLORS];
  const colorOptions = colors.map(color => `<button type="button" class="color-choice ${color.hex === editingPlan.color ? 'selected' : ''}" data-action="choose-plan-color" data-color="${color.hex}" aria-label="Colore ${esc(color.label)}" aria-pressed="${color.hex === editingPlan.color}"><span class="swatch" style="--swatch:${color.hex}"></span><small>${esc(color.label)}</small></button>`).join('');
  const modal = showModal(editingPlan.name ? 'Modifica scheda' : 'Nuova scheda', `<div class="stack"><div class="field"><label>Nome scheda</label><input class="input" id="planName" required value="${esc(editingPlan.name)}" placeholder="Es. Gambe A"></div><div class="field"><span class="label">Colore scheda</span><div class="palette" role="group" aria-label="Colori disponibili">${colorOptions}</div></div><div><div class="row between"><strong>Esercizi (${editingPlan.exercises.length})</strong><button type="button" class="btn small" data-action="plan-add-exercise">+ Aggiungi</button></div><div class="stack" style="margin-top:8px">${editingPlan.exercises.map((item, index) => `<div class="plan-item"><div class="details"><strong>${esc(byId.get(item.exerciseId)?.name || item.exerciseName || 'Esercizio')}</strong><span class="tiny muted">${esc(variantName(byId.get(item.exerciseId), item.variantId))} · ${item.sets.map(esc).join(' / ')}</span></div><button type="button" class="icon-action" data-action="plan-remove-item" data-index="${index}">×</button></div>`).join('') || '<p class="tiny muted">Aggiungi il primo esercizio.</p>'}</div></div></div>`, [{ label: 'Annulla', action: 'close' }, { label: 'Salva scheda', action: 'save-plan', primary: true }]);
  modal.querySelector('[value="save-plan"]').addEventListener('click', async event => {
    event.preventDefault();
    try {
      const name = $('#planName', modal)?.value.trim(); if (!name) { toast('Dai un nome alla scheda'); $('#planName', modal)?.focus(); return; }
      editingPlan.name = name; editingPlan.color = safePlanColor(editingPlan.color); await put('plans', editingPlan); modal.close(); editingPlan = null; await render(); toast('Scheda salvata');
    } catch (error) { console.error(error); toast('Non sono riuscito a salvare la scheda. Riprova.'); }
  });
  const addExerciseButton = modal.querySelector('[data-action="plan-add-exercise"]');
  addExerciseButton?.addEventListener('click', async event => {
    event.preventDefault(); event.stopPropagation();
    addExerciseButton.disabled = true; addExerciseButton.textContent = 'Apro catalogo…';
    try { await showCatalogPicker('plan'); }
    catch (error) { console.error(error); toast('Non riesco ad aprire il catalogo. Riprova.'); }
    finally { addExerciseButton.disabled = false; addExerciseButton.textContent = '+ Aggiungi'; }
  });
}
async function showCatalogPicker(target, itemIndex = null) {
  const previousModal = $('#modal');
  if (previousModal.open) { previousModal.close(); await new Promise(resolve => setTimeout(resolve, 0)); }
  const catalog = (await all('catalog')).filter(exercise => !exercise.hidden);
  const entries = catalog.flatMap(exercise => exercise.variants.filter(variant => !variant.hidden).map(variant => ({ value: `${exercise.id}|${variant.id}`, search: `${exercise.group} ${exercise.name} ${variant.label}`.toLocaleLowerCase('it-IT'), label: `${exercise.group} · ${fullName(exercise.name, variant.label)}` })));
  let selectedExercise = '';
  const optionsFor = query => {
    const matches = entries.filter(item => item.search.includes(query));
    return matches.length ? matches.map(item => `<button type="button" class="exercise-option ${item.value === selectedExercise ? 'selected' : ''}" role="option" aria-selected="${item.value === selectedExercise}" data-exercise-value="${item.value}">${esc(item.label)}</button>`).join('') : '<div class="exercise-search-empty">Nessun esercizio trovato</div>';
  };
  const modal = showModal('Scegli esercizio', `<div class="field"><label for="pickSearch">Cerca esercizio</label><input class="input" id="pickSearch" type="search" placeholder="Es. squat, pettorali…" autocomplete="off"><span class="tiny muted" id="pickSearchCount" aria-live="polite">${entries.length} risultati</span></div><div class="field" style="margin-top:10px"><span class="label">Esercizio e variante</span><div class="exercise-picker-list" id="pickExerciseList" role="listbox" aria-label="Esercizi disponibili">${optionsFor('')}</div></div><div class="grid2" style="margin-top:10px"><div class="field"><label>Serie</label><input class="input" id="pickSetCount" type="number" min="1" max="20" value="4"></div><div class="field"><label>Ripetizioni per serie</label><input class="input" id="pickReps" value="10-10-8-8" placeholder="10-10-8-8, 10/15 o MAX"></div></div><div class="field" style="margin-top:10px"><label>Recupero in secondi</label><input class="input" id="pickRest" type="number" min="0" max="900" value="90"></div>`, [{ label: 'Annulla', action: 'close' }, { label: 'Aggiungi', action: 'choose-catalog-item', primary: true }]);
  const search = $('#pickSearch', modal); const exerciseList = $('#pickExerciseList', modal); const searchCount = $('#pickSearchCount', modal);
  const updateExerciseList = () => {
    const query = search.value.trim().toLocaleLowerCase('it-IT'); const matches = entries.filter(item => item.search.includes(query));
    exerciseList.innerHTML = optionsFor(query);
    searchCount.textContent = `${matches.length} ${matches.length === 1 ? 'risultato' : 'risultati'}`;
  };
  search.addEventListener('input', updateExerciseList);
  exerciseList.addEventListener('click', event => {
    const option = event.target.closest('[data-exercise-value]'); if (!option) return;
    selectedExercise = option.dataset.exerciseValue; updateExerciseList();
    exerciseList.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  });
  let pickerCompleted = false;
  if (target === 'plan') modal.addEventListener('close', () => { if (!pickerCompleted && editingPlan) renderPlanEditorModal(); }, { once: true });
  const addButton = modal.querySelector('[value="choose-catalog-item"]');
  addButton.addEventListener('click', async event => {
    event.preventDefault(); addButton.disabled = true; addButton.textContent = 'Aggiungo…';
    try {
      const [exerciseId, variantId] = selectedExercise.split('|');
      if (!exerciseId) { toast('Seleziona un esercizio prima di aggiungerlo'); search.focus(); return; }
      const count = Math.max(1, Math.min(20, Number($('#pickSetCount', modal)?.value) || 4)); const targets = toRepTargets($('#pickReps', modal)?.value, count); const restSec = Number($('#pickRest', modal)?.value) || 90; const exercise = catalog.find(item => item.id === exerciseId); if (!exercise) throw new Error('Esercizio non trovato'); const label = variantName(exercise, variantId);
      if (target === 'plan') { pickerCompleted = true; editingPlan.exercises.push({ exerciseId, variantId, exerciseName: exercise.name, variantName: label, sets: targets, restSec }); await renderPlanEditorModal(); }
      else {
        const session = await get('sessions', activeSessionId); if (!session) throw new Error('Sessione non trovata');
        const sets = await Promise.all(targets.map(async (rep, index) => { const previous = await previousSet(exerciseId, variantId, index); return { target: rep, weight: previous?.weight ?? '', reps: previous?.reps ?? '', done: false }; }));
        session.items.push({ exerciseId, variantId, exerciseName: exercise.name, variantName: label, restSec, sets }); await put('sessions', session); modal.close(); await render();
      }
    } catch (error) { console.error(error); toast('Non sono riuscito ad aggiungere l’esercizio. Riprova.'); }
    finally { addButton.disabled = false; addButton.textContent = 'Aggiungi'; }
  });
}

async function exportBackup() {
  const backup = { app: 'Ferro', version: 1, exportedAt: new Date().toISOString(), catalog: await all('catalog'), plans: await all('plans'), sessions: await all('sessions'), settings: await all('settings') };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = `ferro-backup-${today()}.json`; link.click(); URL.revokeObjectURL(url); toast('Backup esportato');
}
async function importBackup(file) {
  try {
    const data = JSON.parse(await file.text());
    if (!data || !Array.isArray(data.catalog) || !Array.isArray(data.plans) || !Array.isArray(data.sessions)) throw new Error('Formato non valido');
    pendingImport = data;
    const modal = showModal('Sostituire i dati?', `<p class="subtitle">Il backup contiene ${data.catalog.length} esercizi, ${data.plans.length} schede e ${data.sessions.length} sessioni. I dati attualmente presenti verranno sostituiti.</p><p class="tiny muted">Questa azione non può essere annullata senza un backup.</p>`, [{ label: 'Annulla', action: 'close' }, { label: 'Sostituisci tutto', action: 'confirm-import', danger: true }]);
    modal.querySelector('[value="confirm-import"]').addEventListener('click', async event => { event.preventDefault(); const importing = pendingImport; pendingImport = null; for (const store of ['catalog', 'plans', 'sessions', 'settings']) await clear(store); for (const store of ['catalog', 'plans', 'sessions', 'settings']) for (const record of importing[store] || []) await put(store, record); activeSessionId = null; modal.close(); await render(); toast('Backup importato'); });
  } catch (error) { toast(`Backup non valido: ${error.message}`); }
}

async function handleAction(button) {
  const action = button.dataset.action;
  if (action === 'new-session') return newSession();
  if (action === 'choose-session-plan') return setRoute('sessione');
  if (action === 'resume-session') return setRoute('sessione');
  if (action === 'start-plan') return newSession(button.dataset.id);
  if (action === 'repeat-session') return repeatSession(button.dataset.id);
  if (action === 'session-as-plan') return saveSessionAsPlan(button.dataset.id);
  if (action === 'open-session') { activeSessionId = button.dataset.id; return setRoute('sessione'); }
  if (action === 'finish-session') { await saveSessionFromUI(); activeSessionId = null; setRoute('home'); toast('Sessione salvata'); return; }
  if (action === 'add-exercise') return showExerciseEditor();
  if (action === 'edit-exercise') return showExerciseEditor(await get('catalog', button.dataset.id));
  if (action === 'add-variant') return showVariantEditor(button.dataset.id);
  if (action === 'edit-variant') return showVariantEditor(button.dataset.id, button.dataset.variant);
  if (action === 'hide-exercise') { const entry = await get('catalog', button.dataset.id); entry.hidden = !entry.hidden; await put('catalog', entry); await render(); return; }
  if (action === 'filter-group') { catalogFilter = button.dataset.value; return render(); }
  if (action === 'toggle-hidden') { catalogFilter = catalogFilter === '__nascosti' ? 'Tutti' : '__nascosti'; return render(); }
  if (action === 'add-plan') return showPlanEditor();
  if (action === 'edit-plan') return showPlanEditor(await get('plans', button.dataset.id));
  if (action === 'choose-plan-color') { if (editingPlan) { const color = safePlanColor(button.dataset.color); editingPlan.color = color; await renderPlanEditorModal(); } return; }
  if (action === 'delete-plan') { pendingDeletion = { type: 'plan', id: button.dataset.id }; const modal = showModal('Eliminare la scheda?', '<p class="subtitle">Le sessioni già salvate restano nel diario.</p>', [{ label: 'Annulla', action: 'close' }, { label: 'Elimina', action: 'confirm-delete', danger: true }]); modal.querySelector('[value="confirm-delete"]').addEventListener('click', async event => { event.preventDefault(); await remove('plans', pendingDeletion.id); pendingDeletion = null; modal.close(); await render(); }); return; }
  if (action === 'move-plan-item') { const plan = await get('plans', button.dataset.id); const from = Number(button.dataset.index); const to = from + Number(button.dataset.delta); if (to >= 0 && to < plan.exercises.length) { [plan.exercises[from], plan.exercises[to]] = [plan.exercises[to], plan.exercises[from]]; await put('plans', plan); await render(); } return; }
  if (action === 'plan-add-exercise') return showCatalogPicker('plan');
  if (action === 'plan-remove-item') { editingPlan.exercises.splice(Number(button.dataset.index), 1); return renderPlanEditorModal(); }
  if (action === 'edit-session-item') return showSessionItemEditor(Number(button.dataset.item));
  if (action === 'move-session-item') {
    const session = await get('sessions', activeSessionId); const from = Number(button.dataset.item); const to = from + Number(button.dataset.delta);
    if (session && to >= 0 && to < session.items.length) { [session.items[from], session.items[to]] = [session.items[to], session.items[from]]; await put('sessions', session); await render(); }
    return;
  }
  if (action === 'remove-session-item') {
    const itemIndex = Number(button.dataset.item); const session = await get('sessions', activeSessionId); if (!session?.items[itemIndex]) return;
    const modal = showModal('Rimuovere esercizio?', '<p class="subtitle">Verrà rimosso solo da questa sessione. La scheda salvata non cambia.</p>', [{ label: 'Annulla', action: 'close' }, { label: 'Rimuovi', action: 'confirm-remove-session-item', danger: true }]);
    modal.querySelector('[value="confirm-remove-session-item"]').addEventListener('click', async event => { event.preventDefault(); session.items.splice(itemIndex, 1); await put('sessions', session); modal.close(); await render(); });
    return;
  }
  if (action === 'session-add-exercise') return showCatalogPicker('session');
  if (action === 'session-rest') { const session = await get('sessions', activeSessionId); const item = session.items[Number(button.dataset.item)]; const modal = showModal('Recupero', `<div class="field"><label>Secondi dopo ogni serie</label><input class="input" id="restSeconds" type="number" min="0" max="900" value="${Number(item.restSec) || 90}"></div>`, [{ label: 'Annulla', action: 'close' }, { label: 'Salva', action: 'save-rest', primary: true }]); modal.querySelector('[value="save-rest"]').addEventListener('click', async event => { event.preventDefault(); item.restSec = Number($('#restSeconds', modal).value) || 90; await put('sessions', session); modal.close(); await render(); }); return; }
  if (action === 'delete-session') { pendingDeletion = { type: 'session', id: button.dataset.id }; const modal = showModal('Eliminare la sessione?', '<p class="subtitle">La sessione verrà rimossa da questo dispositivo.</p>', [{ label: 'Annulla', action: 'close' }, { label: 'Elimina', action: 'confirm-delete', danger: true }]); modal.querySelector('[value="confirm-delete"]').addEventListener('click', async event => { event.preventDefault(); await remove('sessions', pendingDeletion.id); if (activeSessionId === pendingDeletion.id) activeSessionId = null; pendingDeletion = null; modal.close(); await render(); }); return; }
  if (action === 'export') return exportBackup();
  if (action === 'timer-skip') return finishTimer();
  if (action === 'timer-add') { if (restState.paused) restState.remaining += 15; else restState.endsAt += 15000; return renderRestBar(); }
  if (action === 'timer-pause') { if (restState.paused) { restState.endsAt = Date.now() + restState.remaining * 1000; restState.paused = false; } else { restState.remaining = Math.max(0, Math.ceil((restState.endsAt - Date.now()) / 1000)); restState.paused = true; releaseWakeLock(); } return renderRestBar(); }
  if (action === 'install') { if (installPrompt) { await installPrompt.prompt(); installPrompt = null; $('#installBtn').hidden = true; } return; }
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]'); if (!button) return;
  if (button.dataset.action === 'choose-catalog-item' || button.dataset.action.startsWith('save-') || ['save-plan', 'save-rest', 'confirm-import', 'confirm-delete'].includes(button.dataset.action)) return;
  handleAction(button).catch(error => { console.error(error); toast('Non è stato possibile completare l’azione'); });
});
document.addEventListener('input', event => {
  if (event.target.id === 'catalogSearch') { const cursor = event.target.selectionStart; catalogQuery = event.target.value; render().then(() => { const search = $('#catalogSearch'); search?.focus(); search?.setSelectionRange(cursor, cursor); }); }
  if (event.target.id === 'sessionName' || event.target.id === 'sessionDate' || event.target.id === 'sessionNotes') saveSessionFromUI();
  if (event.target.dataset.sessionItem !== undefined) updateSessionField(event.target);
});
document.addEventListener('change', event => {
  if (event.target.id === 'importFile' && event.target.files?.[0]) importBackup(event.target.files[0]);
  if (event.target.dataset.sessionItem !== undefined) updateSessionField(event.target);
});
async function updateSessionField(input) {
  const session = await get('sessions', activeSessionId); if (!session) return;
  const itemIndex = Number(input.dataset.sessionItem); const setIndex = Number(input.dataset.set); const field = input.dataset.field; const set = session.items[itemIndex]?.sets[setIndex]; if (!set) return;
  set[field] = field === 'done' ? input.checked : input.value; await put('sessions', session);
  if (field === 'done' && input.checked) startTimer(session.items[itemIndex].restSec || 90);
}
window.addEventListener('hashchange', () => { route = location.hash.slice(1) || 'home'; render(); });
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; $('#installBtn').hidden = false; });
$('#installBtn').addEventListener('click', () => handleAction({ dataset: { action: 'install' } }));
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});
render().catch(error => { console.error(error); $('#app').innerHTML = '<div class="empty">Non riesco ad aprire i dati locali. Ricarica l’app o esporta un backup da un altro dispositivo.</div>'; });
