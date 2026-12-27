const stylesReady = Promise.all([import('./style.css'), import('./admin.css')]);
import { dbA, dbB, dbC, ref, get, set, update, push, onValue, runTransaction, upload, KEYS, sha } from './firebase.js';
import { TB, extract, settle, revertMatch, OCR_ERRORS } from './match.js';
import { avatar, flag, esc, picUrl, LOGO } from './assets.js';

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const BDT = n => '৳' + Number(n || 0).toLocaleString();
const fmtD = d => d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const fmtT = d => d ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const val = async (db, p) => (await get(ref(db, p))).val();
const toast = (m, k = '') => { const t = Object.assign(document.createElement('div'), { className: 'toast ' + k, textContent: m }); $('#toasts').append(t); setTimeout(() => t.remove(), 4200); };
const modal = (html, big) => { const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="card ${big ? 'big' : ''}">${html}</div>`; m.onclick = e => { if (e.target === m) m.remove(); }; document.body.append(m); m.close = () => m.remove(); return m; };
const shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '_');
const tList = o => Object.entries(o || {}).map(([id, t]) => ({ id, ...t })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
const SL = { goals: 'Goals', shots: 'Shots Taken', shotsOn: 'Shots on Target', fouls: 'Fouls', offsides: 'Offsides', corners: 'Corner Kicks', passes: 'Passes', passesOk: 'Successful Passes', crosses: 'Crosses', interceptions: 'Interceptions', tackles: 'Tackles', saves: 'Saves' };
const STAGE = { group: 'Group Stage', r16: 'Round of 16', qf: 'Quarter Final', semi: 'Semi Final', final: 'Final' };
const CARDS = 'Tournament_Information/cards', UIDX = 'Tournament_Information/userIndex';
const cardOf = t => ({ name: t.name, capacity: t.capacity, entryFee: t.entryFee, playerCount: t.playerCount || 0, startDate: t.startDate || null, endDate: t.endDate || null, status: t.status, prizes: t.prizes || null, totalPrize: t.totalPrize || 0, league: t.league || null, banner: t.banner || null, result: t.result || null, rules: t.rules || null, createdAt: t.createdAt });
const syncCard = async id => { const t = await val(dbB, `${TB}/${id}`); await set(ref(dbB, `${CARDS}/${id}`), t ? cardOf(t) : null); };
let PR = {}, MOB = {};
const loadPeople = async () => { [PR, MOB] = await Promise.all([val(dbA, 'profiles').then(x => x || {}), val(dbA, 'mobile_index').then(x => Object.fromEntries(Object.entries(x || {}).map(([m, u]) => [u, m])))]); };
const nameOf = u => PR[u]?.name || u;
const addTx = async (uid, o) => { const id = push(ref(dbA, 'userPayments/' + uid)).key; await set(ref(dbA, `userPayments/${uid}/${id}`), { ...o, at: Date.now() }); return id; };
const bal = (uid, d) => runTransaction(ref(dbA, `wallets/${uid}/balance`), c => c === null ? 0 : Math.max(0, c + d));

/* ---------- gate ---------- */
const HASH = import.meta.env.VITE_ADMIN_HASH, app = $('#app'), KEY = 'cb_admin';
function gate() {
  app.innerHTML = `<form class="gate card"><h2>Admin</h2><label>Passkey</label><input type="password" name="p" inputmode="numeric" autocomplete="off" autofocus><button class="btn" style="width:100%;margin-top:16px">Enter</button></form>`;
  $('form').onsubmit = async e => { e.preventDefault(); if (await sha('crossball-admin:' + e.target.p.value) === HASH) { sessionStorage[KEY] = HASH; shell(); } else { toast('Wrong passkey', 'er'); e.target.p.value = ''; } };
}
const NAV = [['dashboard', 'Dashboard'], ['tournaments', 'Tournaments'], ['matches', 'Matches'], ['payments', 'Payments & Funding'], ['users', 'Users'], ['analytics', 'Analytics']];
let cleanups = [];
const listen = (db, p, cb) => { cleanups.push(onValue(ref(db, p), s => cb(s.val()))); };
function shell() {
  app.innerHTML = `<div class="ad"><aside class="side" id="sd"><a class="logo" href="#/dashboard">${LOGO ? `<img src="${LOGO}" alt="">` : ''}Cross<b>Ball</b> <small class="mut">admin</small></a>${NAV.map(([h, l]) => `<a href="#/${h}" data-n="${h}">${l}</a>`).join('')}<a class="out" id="out">Log out</a></aside><div><div class="mbar"><button id="bg" class="btn sm ghost">☰</button><b>Cross Ball Admin</b></div><main id="pg"></main></div></div>`;
  $('#bg').onclick = () => $('#sd').classList.toggle('open'); $('#out').onclick = () => { delete sessionStorage[KEY]; gate(); };
  $('#sd').onclick = e => e.target.closest('a[href]') && $('#sd').classList.remove('open');
  addEventListener('hashchange', route); route();
}
const pg = () => $('#pg');
async function route() {
  if (!$('#pg')) return; cleanups.forEach(f => f()); cleanups = []; scrollTo(0, 0);
  const [seg = 'dashboard', a, b] = (location.hash.slice(2) || 'dashboard').split('/');
  $$('[data-n]').forEach(n => n.classList.toggle('on', n.dataset.n === seg));
  pg().innerHTML = '<p class="mut">Loading…</p>';
  try { await loadPeople(); await ({ dashboard, tournaments: () => tournamentsPage(a, b), matches: () => matchesPage(a), payments: () => paymentsPage(a), users: () => usersPage(a), analytics }[seg] || dashboard)(); } catch (e) { console.error(e); pg().innerHTML = `<h2>Something went wrong</h2><p class="mut">${esc(e.message)}</p>`; }
}

/* ---------- dashboard ---------- */
async function dashboard() {
  const [cards, pay, site, up] = await Promise.all([val(dbB, CARDS), val(dbA, 'payments'), val(dbB, 'Site_information'), val(dbA, 'uploads')]);
  const P = Object.values(pay || {}), T = tList(cards), pend = t => P.filter(p => p.type === t && p.status === 'Pending').length, nUp = Object.values(up || {}).reduce((n, o) => n + Object.keys(o).length, 0);
  const tile = (l, v, h) => `<a class="card" ${h ? `href="#/${h}"` : ''}><b>${v}</b><span class="mut">${l}</span></a>`;
  pg().innerHTML = `<h2>Dashboard</h2><div class="tiles">${tile('Users', Object.keys(PR).length, 'users')}${tile('Tournaments', T.length, 'tournaments')}${tile('Running', T.filter(t => t.status === 'Ongoing').length, 'tournaments')}${tile('Pending deposits', pend('deposit'), 'payments/deposits')}${tile('Pending withdrawals', pend('withdraw'), 'payments/withdrawals')}${tile('Matches verified', site?.totalMatches || 0, 'matches')}${tile('Goals scored', site?.totalGoals || 0)}${tile('Uploads logged', nUp, 'users/uploads')}</div><h3>Latest tournaments</h3><div class="card tbl" style="margin-top:10px"><table><tr><th>Name</th><th>Status</th><th>Players</th><th></th></tr>${T.slice(0, 6).map(t => `<tr><td>${esc(t.name)}</td><td><span class="pill ${t.status}">${t.status}</span></td><td>${t.playerCount || 0}/${t.capacity}</td><td><a class="btn sm ghost" href="#/tournaments/${t.id}">Manage</a></td></tr>`).join('') || '<tr><td colspan="4" class="mut">None yet</td></tr>'}</table></div>`;
}

/* ---------- tournaments ---------- */
const LEAGUES = {
  Europe: [['Scottish Premiership', 'Scottish Premier League'], ['Danish League', 'Danish Superliga'], ['VriendenLoterij Eredivisie', 'Dutch Eredivisie'], ['English League', 'English Premier League'], ['English League 2nd Division', 'English League Championship'], ['Belgian League', 'Belgian First Division A'], ["Ligue 1 McDonald's", 'French Ligue 1'], ['Ligue 2 BKT', 'French Ligue 2'], ['Swiss League', 'Swiss Super League'], ['Italian League', 'Italian Serie A'], ['Italian League 2nd Division', 'Italian Serie B'], ['Spanish League', 'Spanish La Liga'], ['Spanish League 2nd Division', 'Spanish La Liga 2'], ['German Bundesliga', 'German Bundesliga'], ['Trendyol Super Lig', 'Turkish Super Lig'], ['Liga Portugal Betclic', 'Portuguese Primeira Liga'], ['Others', '']],
  'South America': [['Brazilian Serie A', 'Brazilian Serie A'], ['Argentine Primera', 'Argentinian Primera Division'], ['Others', '']],
  'North & Central America': [['Major League Soccer', 'American Major League Soccer'], ['Liga MX', 'Mexican Primera League'], ['Others', '']],
  'Asia-Oceania': [['Saudi Pro League', 'Saudi-Arabian Pro League'], ['J1 League', 'Japanese J1 League'], ['K League 1', 'South Korean K League 1'], ['A-League', 'Australian A-League Men'], ['Chinese Super League', 'Chinese Super League'], ['Indian Super League', 'Indian Super League'], ['Others', '']],
  Africa: [['Egyptian Premier League', 'Egyptian Premier League'], ['South African Premiership', 'South African Premier Division'], ['Others', '']],
};
const TSDB = `https://www.thesportsdb.com/api/v1/json/${import.meta.env.VITE_THESPORTSDB_KEY || '123'}/`;
let NAT = null;
const CONTINENT_CODES = {
  Africa: 'DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW',
  Asia: 'AF AM AZ BH BD BT BN KH CN CY GE IN ID IR IQ IL JP JO KZ KW KG LA LB MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TR TM AE UZ VN YE',
  Europe: 'AL AD AT BY BE BA BG HR CZ DK EE FI FR DE GR HU IS IE IT XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB VA',
  'North America': 'AG BS BB BZ CA CR CU DM DO SV GD GT HT HN JM MX NI PA KN LC VC TT US',
  Oceania: 'AU FJ KI MH FM NR NZ PW PG WS SB TO TV VU',
  'South America': 'AR BO BR CL CO EC GY PY PE SR UY VE',
};
async function nations() {
  if (NAT) return NAT;
  const dn = new Intl.DisplayNames(['en'], { type: 'region' });
  NAT = Object.entries(CONTINENT_CODES).flatMap(([region, list]) => list.split(' ').map(cc => ({ cc, region, name: dn.of(cc) })))
    .filter(c => c.name && c.name !== c.cc).sort((a, b) => a.name.localeCompare(b.name))
    .map(c => ({ ...c, logo: `https://flagcdn.com/w80/${c.cc.toLowerCase()}.png` }));
  return NAT;
}
async function newTournament() {
  const S = { mode: 'national', pool: [], picked: new Set(), league: null, region: 'All' };
  pg().innerHTML = `<h2>Create tournament</h2><form id="f" class="card" style="margin-top:16px"><div class="f2"><div><label>Tournament name</label><input name="name" required></div><div><label>Tournament ID (auto)</label><input name="id" readonly></div><div><label>Capacity (players)</label><input name="cap" type="number" min="2" max="128" required></div><div><label>Entry fee (BDT)</label><input name="fee" type="number" min="0" required></div><div><label>Start date</label><input name="start" type="date" required></div><div><label>End date</label><input name="end" type="date" required></div><div><label>Number of prizes</label><select name="np"><option>2</option><option>3</option><option>4</option><option>5</option></select></div></div><label for="bn">Tournament banner</label><input id="bn" type="file" accept="image/*"><div class="tournament-banner banner-preview" id="bp" hidden></div><div class="bar banner-progress" id="bprog" hidden><i></i></div><div id="pz" class="f2"></div><p>Total prize pool: <b id="tp">৳0</b></p><hr style="border:0;border-top:1px solid var(--line);margin:20px 0"><h3>League</h3><div class="chips" id="md"><button type="button" class="on" data-m="national">National teams</button><button type="button" data-m="league">International leagues</button></div><div id="lg"></div><div class="row sp" style="margin-top:14px"><b id="cnt"></b><div class="row"><button type="button" class="btn sm ghost" id="rnd">Random pick</button><button type="button" class="btn sm ghost" id="clr">Clear</button></div></div><div class="tgrid" id="tg"></div><label>Add custom teams (one per line)</label><textarea id="cu" rows="3" placeholder="Optional — added to the pool"></textarea><button class="btn" id="create" style="margin-top:18px">Create tournament</button></form>`;
  const f = $('#f'); f.id.value = String(Math.floor(1e7 + Math.random() * 9e7));
  let bannerPreviewUrl = '';
  $('#bn').onchange = e => {
    if (bannerPreviewUrl) URL.revokeObjectURL(bannerPreviewUrl);
    const file = e.target.files[0], preview = $('#bp');
    if (!file) { preview.hidden = true; preview.innerHTML = ''; return; }
    bannerPreviewUrl = URL.createObjectURL(file);
    preview.innerHTML = `<img src="${bannerPreviewUrl}" alt="Tournament banner preview">`;
    preview.hidden = false;
  };
  const pz = () => { const n = +f.np.value; $('#pz').innerHTML = Array.from({ length: n }, (_, i) => `<div><label>Prize — place ${i + 1} (BDT)</label><input type="number" min="0" data-pz="${i + 1}" required></div>`).join(''); tot(); };
  const tot = () => $('#tp').textContent = BDT($$('[data-pz]').reduce((a, i) => a + (+i.value || 0), 0));
  f.np.onchange = pz; $('#pz').oninput = tot; pz();
  const paint = () => { const cap = +f.cap.value || 0; $('#cnt').textContent = `Selected ${S.picked.size} / ${cap || '—'} · pool ${S.pool.length}`; $('#tg').innerHTML = S.pool.filter(t => S.region === 'All' || t.region === S.region).map(t => `<div class="tm ${S.picked.has(t.name) ? 'sel' : ''}" data-t="${esc(t.name)}">${t.cc ? flag(t.cc) : t.logo ? `<img src="${esc(t.logo)}" alt="" loading="lazy">` : ''}${esc(t.name)}</div>`).join('') || '<p class="mut">Pick a league or nation group above.</p>'; };
  const lgUI = async () => {
    if (S.mode === 'national') { const n = await nations(); S.pool = n; const regs = ['All', 'Africa', 'Antarctica', 'Asia', 'Europe', 'North America', 'Oceania', 'South America']; $('#lg').innerHTML = `<label>Continent</label><div class="chips" id="rg">${regs.map(r => `<button type="button" class="${r === S.region ? 'on' : ''}" data-r="${esc(r)}">${esc(r)}</button>`).join('')}</div>`; S.league = { type: 'national', name: 'National Teams', logo: '' }; paint(); }
    else { $('#lg').innerHTML = Object.entries(LEAGUES).map(([r, l]) => `<label>${r}</label><div class="chips">${l.map(([n, q]) => `<button type="button" data-l="${esc(n)}" data-q="${esc(q)}">${esc(n)}</button>`).join('')}</div>`).join(''); S.pool = []; S.region = 'All'; paint(); }
  };
  $('#md').onclick = e => { const m = e.target.dataset.m; if (!m) return; S.mode = m; S.picked.clear(); S.region = 'All'; $$('#md button').forEach(b => b.classList.toggle('on', b.dataset.m === m)); lgUI(); };
  $('#lg').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.r) { S.region = b.dataset.r; const visible = new Set(S.pool.filter(t => S.region === 'All' || t.region === S.region).map(t => t.name)); S.picked = new Set([...S.picked].filter(n => visible.has(n))); $$('#rg button').forEach(x => x.classList.toggle('on', x === b)); return paint(); }
    if (b.dataset.l) {
      $$('#lg .chips button').forEach(x => x.classList.toggle('on', x === b)); S.picked.clear(); let q = b.dataset.q;
      if (!q) { q = prompt('League name as listed on thesportsdb.com (e.g. "Dutch Eredivisie")'); if (!q) return; }
      $('#tg').innerHTML = '<p class="mut">Loading teams…</p>';
      try {
        const cacheKey = `cb_teams_${q}`;
        let teams = null;
        try { teams = JSON.parse(sessionStorage.getItem(cacheKey) || 'null'); } catch { teams = null; }
        if (!Array.isArray(teams) || !teams.length) {
          const response = await fetch(TSDB + 'search_all_teams.php?l=' + encodeURIComponent(q));
          if (!response.ok) throw new Error(`Teams service returned ${response.status}`);
          const result = await response.json();
          teams = (result.teams || []).map(t => ({ name: t.strTeam, logo: t.strBadge || t.strTeamBadge || '', lid: t.idLeague })).filter(t => t.name);
          if (teams.length) sessionStorage.setItem(cacheKey, JSON.stringify(teams));
        }
        S.pool = teams;
        let logo = '';
        if (S.pool[0]?.lid) {
          const response = await fetch(TSDB + 'lookupleague.php?id=' + S.pool[0].lid);
          if (response.ok) logo = (await response.json()).leagues?.[0]?.strBadge || '';
        }
        S.league = { type: 'league', name: b.dataset.l, logo };
        if (!S.pool.length) toast('No teams returned — add them in the custom box.', 'er');
      } catch (error) { S.pool = []; console.error('Could not load league teams.', error); toast('Could not reach the teams service — add teams in the custom box.', 'er'); S.league = { type: 'league', name: b.dataset.l, logo: '' }; }
      paint();
    }
  };
  $('#tg').onclick = e => { const n = e.target.closest('[data-t]')?.dataset.t; if (!n) return; S.picked.has(n) ? S.picked.delete(n) : S.picked.add(n); paint(); };
  $('#rnd').onclick = () => { const cap = +f.cap.value; if (!cap) return toast('Enter the capacity first', 'er'); const av = S.pool.filter(t => S.region === 'All' || t.region === S.region); if (av.length < cap) return toast(`Only ${av.length} teams available`, 'er'); S.picked = new Set(shuffle(av).slice(0, cap).map(t => t.name)); paint(); };
  $('#clr').onclick = () => { S.picked.clear(); paint(); }; f.cap.oninput = paint;
  f.onsubmit = async e => {
    e.preventDefault(); const cap = +f.cap.value;
    const custom = $('#cu').value.split('\n').map(x => x.trim()).filter(Boolean).map(name => ({ name, logo: '' }));
    const teams = [...S.pool.filter(t => S.picked.has(t.name)).map(({ name, logo }) => ({ name, logo })), ...custom];
    if (!S.league) return toast('Choose a league or national teams', 'er');
    if (teams.length < cap) return toast(`Select at least ${cap} teams (have ${teams.length})`, 'er');
    if (f.end.value < f.start.value) return toast('End date is before the start date', 'er');
    const prizes = Object.fromEntries($$('[data-pz]').map(i => [i.dataset.pz, +i.value]));
    const id = f.id.value, submit = $('#create'), bannerProgress = $('#bprog');
    submit.disabled = true;
    try {
      const banner = $('#bn').files[0] ? await upload($('#bn').files[0], p => { bannerProgress.hidden = false; $('i', bannerProgress).style.width = p + '%'; }) : '';
      const t = { name: f.name.value.trim(), capacity: cap, entryFee: +f.fee.value, startDate: f.start.value, endDate: f.end.value, prizes, totalPrize: Object.values(prizes).reduce((a, b) => a + b, 0), league: S.league, teams, banner, status: 'Starting', playerCount: 0, result: { status: 'Missing' }, createdAt: Date.now() };
      await set(ref(dbB, `${TB}/${id}`), t); await set(ref(dbB, `${CARDS}/${id}`), cardOf(t)); await runTransaction(ref(dbB, 'Site_information/totalTournaments'), c => (c || 0) + 1);
      if (bannerPreviewUrl) URL.revokeObjectURL(bannerPreviewUrl);
      toast('Tournament created', 'ok'); location.hash = '#/tournaments/' + id;
    } catch (error) { console.error('Could not create tournament.', error); toast(error.message || 'Could not create tournament.', 'er'); submit.disabled = false; }
  };
  lgUI();
}
function editTournament(id, t) {
  const pr = Object.entries(t.prizes || {}), R = t.result || {}, P = Object.entries(t.players || {});
  const sel = k => `<select name="r_${k}"><option value="">—</option>${P.map(([u, p]) => `<option value="${esc(p.name)}" ${R[k] === p.name ? 'selected' : ''}>${esc(p.name)} (${esc(p.team)})</option>`).join('')}</select>`;
  const m = modal(`<h3>Edit tournament</h3><form id="ef"><div class="f2"><div><label>Name</label><input name="name" value="${esc(t.name)}" required></div><div><label>Capacity (min ${t.playerCount || 0})</label><input name="cap" type="number" min="${t.playerCount || 2}" value="${t.capacity}"></div><div><label>Entry fee</label><input name="fee" type="number" value="${t.entryFee}"></div><div><label>Status</label><select name="st">${['Starting', 'Ongoing', 'Completed'].map(s => `<option ${t.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div><div><label>Start</label><input name="start" type="date" value="${t.startDate || ''}"></div><div><label>End</label><input name="end" type="date" value="${t.endDate || ''}"></div></div><label>Prizes (BDT)</label><div class="f2">${pr.map(([k, v]) => `<input type="number" data-pz="${k}" value="${v}" title="Place ${k}">`).join('')}</div><label>Rules (Bengali / one per line)</label><textarea name="rules" rows="4">${esc((Array.isArray(t.rules) ? t.rules : []).join('\n'))}</textarea><h3 style="margin-top:18px">Result</h3><label>Status</label><select name="rs"><option ${R.status !== 'Published' ? 'selected' : ''}>Missing</option><option ${R.status === 'Published' ? 'selected' : ''}>Published</option></select><div class="f2"><div><label>Winner</label>${sel('winner')}</div><div><label>Runners up</label>${sel('runnersUp')}</div><div><label>Third</label>${sel('third')}</div><div><label>Fourth</label>${sel('fourth')}</div></div><button class="btn" style="margin-top:16px">Save</button></form>`, true);
  $('#ef', m).onsubmit = async e => { e.preventDefault(); const f = e.target, prizes = Object.fromEntries($$('[data-pz]', f).map(i => [i.dataset.pz, +i.value])); const rules = f.rules.value.split('\n').map(x => x.trim()).filter(Boolean);
    await update(ref(dbB, `${TB}/${id}`), { name: f.name.value.trim(), capacity: +f.cap.value, entryFee: +f.fee.value, status: f.st.value, startDate: f.start.value, endDate: f.end.value, prizes, totalPrize: Object.values(prizes).reduce((a, b) => a + b, 0), rules: rules.length ? rules : null, result: { status: f.rs.value, winner: f.r_winner.value, runnersUp: f.r_runnersUp.value, third: f.r_third.value, fourth: f.r_fourth.value } });
    await syncCard(id); m.close(); toast('Saved', 'ok'); };
}
async function tournamentsPage(id, sub) {
  if (id === 'new') return newTournament();
  if (id) return managePage(id);
  pg().innerHTML = `<div class="row sp"><h2>Tournaments</h2><a class="btn" href="#/tournaments/new">Create tournament</a></div><div class="card tbl" style="margin-top:16px" id="tl"></div>`;
  listen(dbB, CARDS, o => { const l = tList(o); $('#tl').innerHTML = `<table><tr><th>Name</th><th>ID</th><th>Status</th><th>Players</th><th>Fee</th><th>Prize pool</th><th>Dates</th><th></th></tr>${l.map(t => `<tr><td>${esc(t.name)}</td><td>${t.id}</td><td><span class="pill ${t.status}">${t.status}</span></td><td>${t.playerCount || 0}/${t.capacity}</td><td>${BDT(t.entryFee)}</td><td>${BDT(t.totalPrize)}</td><td>${fmtD(t.startDate)} – ${fmtD(t.endDate)}</td><td><a class="btn sm ghost" href="#/tournaments/${t.id}">Manage</a> <button class="btn sm ghost" data-del="${t.id}" data-n="${t.playerCount || 0}">Delete</button></td></tr>`).join('') || '<tr><td colspan="8" class="mut">No tournaments yet.</td></tr>'}</table>`; });
  $('#tl').onclick = async e => { const d = e.target.dataset.del; if (!d) return; if (+e.target.dataset.n) return toast('Remove all players before deleting.', 'er'); if (!confirm('Delete this tournament?')) return; await set(ref(dbB, `${TB}/${d}`), null); await set(ref(dbB, `${CARDS}/${d}`), null); toast('Deleted', 'ok'); };
}

/* match structure helpers */
function groupTables(t) {
  const rows = {}; Object.entries(t.groups || {}).forEach(([g, ids]) => (Array.isArray(ids) ? ids : Object.values(ids)).forEach(u => rows[u] = { u, g, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }));
  Object.values(t.matches || {}).filter(m => m.stage === 'group' && m.status === 'verified').forEach(m => [[m.a, m.ga, m.gb], [m.b, m.gb, m.ga]].forEach(([u, f, a]) => { const r = rows[u]; if (!r) return; r.p++; r.gf += f; r.ga += a; f > a ? r.w++ : f < a ? r.l++ : r.d++; }));
  const g = {}; Object.values(rows).forEach(r => { r.pts = r.w * 2 + r.d; r.nsp = r.gf - r.ga; (g[r.g] ||= []).push(r); });
  Object.values(g).forEach(a => a.sort((x, y) => y.pts - x.pts || y.nsp - x.nsp || y.gf - x.gf));
  return g;
}
function fixtures(ids, size, legs) {
  ids = shuffle(ids); const g = Math.max(1, Math.floor(ids.length / size)), groups = {}, matches = {};
  ids.forEach((u, i) => (groups[String.fromCharCode(65 + i % g)] ||= []).push(u));
  Object.entries(groups).forEach(([G, a]) => { for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) for (let l = 0; l < legs; l++) matches[`g${G}_${i}${j}_${l}`] = { stage: 'group', group: G, a: l % 2 ? a[j] : a[i], b: l % 2 ? a[i] : a[j], leg: l + 1, status: 'available' }; });
  let B = 2; while (B * 2 <= Math.min(g * 2, 16)) B *= 2;
  for (let n = B; n >= 2; n /= 2) { const st = { 16: 'r16', 8: 'qf', 4: 'semi', 2: 'final' }[n]; for (let i = 0; i < n / 2; i++) matches[`ko_${st}_${i}`] = { stage: st, slot: i, a: null, b: null, status: 'pending' }; }
  return { groups, matches };
}
const KO = ['r16', 'qf', 'semi', 'final'];
function bracket(t) {
  const P = t.players || {}, node = u => { const p = P[u]; return p ? `<div class="node">${avatar(PR[u] || p, 34)}${p.teamLogo ? `<img src="${esc(p.teamLogo)}" alt="" width="22" height="22" style="object-fit:contain" loading="lazy">` : ''}<span>${esc(p.team)}<small class="mut" style="display:block">${esc(p.name)}${p.kicked ? ' · kicked' : ''}</small></span></div>` : '<div class="node mut">TBD</div>'; };
  const ms = Object.entries(t.matches || {}).map(([id, m]) => ({ id, ...m })), col = s => `<div class="col"><h4>${STAGE[s]}</h4>${ms.filter(m => m.stage === s).sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0)).map(m => `<div class="match">${node(m.a)}<span class="vs">${m.status === 'verified' ? m.ga + ' - ' + m.gb : 'VS'}</span>${node(m.b)}</div>`).join('')}</div>`;
  const cols = ['group', ...KO].filter(s => ms.some(m => m.stage === s));
  return cols.length ? `<div class="card tbl"><div class="bracket">${cols.map(col).join('')}</div></div>` : '<p class="mut">No fixtures yet.</p>';
}

/* ---------- manage one tournament ---------- */
async function adminJoin(t, uid, charge) {
  const base = `${TB}/${t.id}`, teams = shuffle((t.teams ? (Array.isArray(t.teams) ? t.teams : Object.values(t.teams)) : []).map(x => typeof x === 'string' ? { name: x } : x));
  const cnt = await runTransaction(ref(dbB, base + '/playerCount'), c => { c = c || 0; return c < t.capacity ? c + 1 : undefined; }); if (!cnt.committed) throw new Error('Tournament is full');
  let pick = null; for (const tm of teams) { const r = await runTransaction(ref(dbB, `${base}/teamClaims/${slug(tm.name)}`), c => c === null ? uid : undefined); if (r.committed) { pick = tm; break; } }
  const undo = async () => { if (pick) await set(ref(dbB, `${base}/teamClaims/${slug(pick.name)}`), null); await runTransaction(ref(dbB, base + '/playerCount'), c => Math.max(0, (c || 1) - 1)); };
  if (!pick) { await undo(); throw new Error('No free team left'); }
  if (charge) { const r = await runTransaction(ref(dbA, `wallets/${uid}/balance`), c => c === null ? 0 : c >= t.entryFee ? c - t.entryFee : undefined); if (!r.committed) { await undo(); throw new Error('Insufficient wallet balance'); } await addTx(uid, { type: 'entry', amount: t.entryFee, status: 'Completed', note: t.name }); }
  await set(ref(dbB, `${base}/players/${uid}`), { name: nameOf(uid), team: pick.name, teamLogo: pick.logo || '', joinedAt: Date.now(), by: 'admin' });
  await set(ref(dbB, `${UIDX}/${uid}/${t.id}`), true); await runTransaction(ref(dbC, `ranking/${uid}/tournaments`), c => (c || 0) + 1);
  await runTransaction(ref(dbB, 'Site_information/totalPlayers'), c => (c || 0) + 1); await syncCard(t.id);
}
async function removePlayer(t, uid, refund) {
  const p = t.players[uid], base = `${TB}/${t.id}`;
  await set(ref(dbB, `${base}/players/${uid}`), null); await set(ref(dbB, `${base}/teamClaims/${slug(p.team)}`), null); await set(ref(dbB, `${UIDX}/${uid}/${t.id}`), null);
  await runTransaction(ref(dbB, base + '/playerCount'), c => Math.max(0, (c || 1) - 1)); await runTransaction(ref(dbC, `ranking/${uid}/tournaments`), c => Math.max(0, (c || 1) - 1));
  if (refund && t.entryFee && !p.by) { await bal(uid, t.entryFee); await addTx(uid, { type: 'refund', amount: t.entryFee, status: 'Completed', note: t.name }); }
  await syncCard(t.id);
}
async function kickPlayer(t, uid) {
  const base = `${TB}/${t.id}`, up = { [`players/${uid}/kicked`]: true };
  Object.entries(t.matches || {}).forEach(([id, m]) => { if ((m.a === uid || m.b === uid) && m.status !== 'verified' && m.a && m.b) { const aKick = m.a === uid; Object.assign(up, { [`matches/${id}/status`]: 'verified', [`matches/${id}/forfeit`]: true, [`matches/${id}/ga`]: aKick ? 0 : 3, [`matches/${id}/gb`]: aKick ? 3 : 0, [`matches/${id}/sub`]: null }); } });
  await update(ref(dbB, base), up);
}
async function fillKnockout(t, advance) {
  const ms = t.matches || {}, up = {}, base = `${TB}/${t.id}/matches/`;
  if (!advance) {
    const tb = groupTables(t), win = [], run = []; Object.values(tb).forEach(a => { a[0] && win.push(a[0]); a[1] && run.push(a[1]); });
    const cmp = (x, y) => y.pts - x.pts || y.nsp - x.nsp || y.gf - x.gf, q = [...win.sort(cmp), ...run.sort(cmp)], first = KO.find(s => Object.values(ms).some(m => m.stage === s)), slots = Object.entries(ms).filter(([, m]) => m.stage === first).sort((a, b) => a[1].slot - b[1].slot), B = slots.length * 2, top = q.slice(0, B).map(r => r.u);
    if (top.length < B) throw new Error('Not enough qualified players yet');
    slots.forEach(([id], i) => { up[id + '/a'] = top[i]; up[id + '/b'] = top[B - 1 - i]; up[id + '/status'] = 'available'; });
  } else {
    for (let k = 0; k < KO.length - 1; k++) { const cur = Object.entries(ms).filter(([, m]) => m.stage === KO[k]), nxt = KO[k + 1]; for (const [id, m] of cur) { if (m.status !== 'verified') continue; if (m.ga === m.gb) throw new Error(`${STAGE[m.stage]} match ${m.slot + 1} is a draw — edit the result first`); const w = m.ga > m.gb ? m.a : m.b, nid = `ko_${nxt}_${Math.floor(m.slot / 2)}`; if (ms[nid]) { up[`${nid}/${m.slot % 2 ? 'b' : 'a'}`] = w; const o = { ...ms[nid], ...Object.fromEntries(Object.entries(up).filter(([k2]) => k2.startsWith(nid + '/')).map(([k2, v]) => [k2.split('/')[1], v])) }; if (o.a && o.b) up[`${nid}/status`] = 'available'; } } }
  }
  if (!Object.keys(up).length) throw new Error('Nothing to update yet');
  await update(ref(dbB, base), up);
}
async function managePage(id) {
  pg().innerHTML = `<div class="row sp"><h2 id="th"></h2><a class="btn sm ghost" href="#/tournaments">← All tournaments</a></div><div id="mp"></div>`;
  const users = Object.entries(PR);
  listen(dbB, `${TB}/${id}`, t0 => { if (!t0) { $('#mp').innerHTML = '<p class="mut">Not found.</p>'; return; }
    const t = { id, ...t0 }, P = Object.entries(t.players || {}), starting = t.status === 'Starting', hasM = Object.keys(t.matches || {}).length > 0, anySub = Object.values(t.matches || {}).some(m => m.sub || m.status === 'verified');
    $('#th').textContent = t.name;
    $('#mp').innerHTML = `${t.banner ? `<div class="tournament-banner admin-banner"><img src="${esc(t.banner)}" alt="${esc(t.name)} tournament banner" loading="lazy" decoding="async"></div>` : ''}<div class="card row sp"><div><span class="pill ${t.status}">${t.status}</span> <span class="mut">ID ${id} · ${t.playerCount || 0}/${t.capacity} players · entry ${BDT(t.entryFee)} · pool ${BDT(t.totalPrize)}</span></div><div class="row"><button class="btn sm ghost" id="ed">Edit</button>${starting ? '<button class="btn sm" id="go">Start tournament</button>' : t.status === 'Ongoing' ? '<button class="btn sm" id="fin">Mark completed</button>' : ''}</div></div>
    <div class="two" style="margin-top:16px"><div class="card"><h3>Players</h3><div class="tbl" style="margin-top:8px"><table><tr><th>Player</th><th>Team</th><th></th></tr>${P.map(([u, p]) => `<tr><td>${esc(p.name)}</td><td>${p.teamLogo ? `<img src="${esc(p.teamLogo)}" alt="" width="18" height="18" style="object-fit:contain;vertical-align:middle"> ` : ''}${esc(p.team)}</td><td>${p.kicked ? '<span class="pill bad">kicked</span>' : starting ? `<button class="btn sm ghost" data-rm="${u}">Remove</button>` : t.status === 'Ongoing' ? `<button class="btn sm ghost" data-kick="${u}">Kick out</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="3" class="mut">No players yet.</td></tr>'}</table></div></div>
    <div class="card"><h3>Add player manually</h3>${starting ? `<label>Search signed-up users</label><input id="us" placeholder="Name or mobile"><div class="clist" id="ul" style="max-height:200px"></div><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="chg" style="width:auto"> Charge entry fee from wallet</label>` : '<p class="mut">Players can only be added before the tournament starts.</p>'}</div></div>
    <div class="card" style="margin-top:16px"><h3>Matchmaking &amp; schedule</h3>${t.status === 'Completed' ? '' : anySub ? '<p class="mut">Fixtures already have results, so they are locked.</p>' : `<div class="f2"><div><label>Players per group</label><select id="gs"><option>2</option><option selected>3</option><option>4</option></select></div><div><label>Matches per pairing</label><select id="lg"><option value="1">1</option><option value="2">2 (home &amp; away)</option></select></div></div><button class="btn sm" id="mk" style="margin-top:12px">${hasM ? 'Regenerate groups &amp; fixtures' : 'Distribute groups &amp; generate fixtures'}</button>`}${hasM ? `<div class="row" style="margin-top:12px"><button class="btn sm ghost" id="fk">Fill knockout from standings</button><button class="btn sm ghost" id="ad">Advance winners</button></div>` : ''}<div style="margin-top:16px">${bracket(t)}</div></div>`;
    $('#ed').onclick = () => editTournament(id, t);
    if ($('#go')) $('#go').onclick = async () => { if (!confirm('Start the tournament? New joins will close.')) return; await update(ref(dbB, `${TB}/${id}`), { status: 'Ongoing', startedAt: Date.now() }); await syncCard(id); };
    if ($('#fin')) $('#fin').onclick = async () => { if (!confirm('Mark as completed?')) return; await update(ref(dbB, `${TB}/${id}`), { status: 'Completed' }); await syncCard(id); };
    if ($('#mk')) $('#mk').onclick = async () => { if (P.length < 2) return toast('Need at least 2 players', 'er'); const f = fixtures(P.filter(([, p]) => !p.kicked).map(([u]) => u), +$('#gs').value, +$('#lg').value); await update(ref(dbB, `${TB}/${id}`), { groups: f.groups, matches: f.matches }); toast('Fixtures generated', 'ok'); };
    if ($('#fk')) $('#fk').onclick = () => fillKnockout(t, false).then(() => toast('Knockout filled', 'ok')).catch(e => toast(e.message, 'er'));
    if ($('#ad')) $('#ad').onclick = () => fillKnockout(t, true).then(() => toast('Winners advanced', 'ok')).catch(e => toast(e.message, 'er'));
    $('#mp').onclick = async e => { const b = e.target.closest('button'); if (!b) return;
      try { if (b.dataset.rm) { if (confirm('Remove this player? The entry fee will be refunded to their wallet.')) { await removePlayer(t, b.dataset.rm, true); toast('Player removed', 'ok'); } }
      if (b.dataset.kick) { if (confirm('Kick out this player? Opponents with unplayed matches get the win (3-0).')) { await kickPlayer(t, b.dataset.kick); toast('Player kicked', 'ok'); } }
      if (b.dataset.add) { await adminJoin(t, b.dataset.add, $('#chg').checked); toast('Player added', 'ok'); } } catch (er) { toast(er.message, 'er'); } };
    if ($('#us')) { const draw = () => { const q = $('#us').value.toLowerCase(); $('#ul').innerHTML = users.filter(([u, p]) => !t.players?.[u] && (!q || (p.name + ' ' + (MOB[u] || '')).toLowerCase().includes(q))).slice(0, 30).map(([u, p]) => `<div class="row sp">${esc(p.name)} <small class="mut">${esc(MOB[u] || '')}</small><button class="btn sm" data-add="${u}">Add</button></div>`).join('') || '<p class="mut">No users.</p>'; }; $('#us').oninput = draw; draw(); }
  });
}

/* ---------- matches ---------- */
const statTable = (rec, name) => `<h4>${esc(name)}</h4><table class="st"><tr><th>Stat</th><th>Own</th><th>Opponent</th></tr>${KEYS.map(k => `<tr><td>${SL[k]}</td><td><input type="number" min="0" data-s="mine.${k}" value="${rec?.mine?.[k] ?? 0}"></td><td><input type="number" min="0" data-s="theirs.${k}" value="${rec?.theirs?.[k] ?? 0}"></td></tr>`).join('')}</table>`;
const readRec = r => { const o = { mine: {}, theirs: {} }; $$('[data-s]', r).forEach(i => { const [s, k] = i.dataset.s.split('.'); o[s][k] = Math.max(0, +i.value || 0); }); return o; };
async function writeSubs(tid, mid, subs) {
  await revertMatch(tid, mid);
  const up = {}; Object.entries(subs).forEach(([u, v]) => up[`sub/${u}`] = { ...v, at: Date.now(), by: 'admin' });
  await update(ref(dbB, `${TB}/${tid}/matches/${mid}`), { ...up, mismatch: null }); await settle(tid, mid);
}
function snippet(u) { const p = PR[u] || {}; return `<div class="pop">${avatar(p, 50)}<div><b>${esc(p.name || u)}</b><br><small class="mut">${esc(MOB[u] || '')}</small></div><a class="btn sm" href="#/users/${u}">View full profile</a></div>`; }
async function matchesPage(tid) {
  const cards = tList(await val(dbB, CARDS)).filter(t => t.status !== 'Starting' || true);
  pg().innerHTML = `<div class="row sp"><h2>Matches</h2><select id="ts" style="width:auto;max-width:100%">${cards.map(t => `<option value="${t.id}">${esc(t.name)} (${t.status})</option>`).join('') || '<option value="">No tournaments</option>'}</select></div><div class="chips" id="tb"><button class="on" data-v="m">Matches</button><button data-v="p">Point tables</button><button data-v="s">Submissions</button><button data-v="x">Manual submissions</button></div><div id="mv"></div>`;
  if (tid) $('#ts').value = tid; let view = 'm', T = null;
  const paint = () => {
    if (!T) return $('#mv').innerHTML = '<p class="mut">Select a tournament.</p>';
    const ms = Object.entries(T.matches || {}).map(([id, m]) => ({ id, ...m })), P = T.players || {}, tn = u => P[u] ? `${P[u].teamLogo ? `<img src="${esc(P[u].teamLogo)}" alt="" width="18" height="18" style="object-fit:contain;vertical-align:middle"> ` : ''}${esc(P[u].team)} <small class="mut">(${esc(P[u].name)})</small>` : 'TBD';
    const row = (m, act) => `<tr><td>${STAGE[m.stage]}${m.group ? ' ' + m.group : ''}</td><td>${tn(m.a)}</td><td>${m.status === 'verified' ? `<b>${m.ga} - ${m.gb}</b>${m.forfeit ? ' (forfeit)' : ''}` : 'vs'}</td><td>${tn(m.b)}</td><td><span class="pill ${m.status}">${m.status}</span></td><td>${act(m)}</td></tr>`;
    if (view === 'm') $('#mv').innerHTML = `<h3>Hierarchy</h3>${bracket(T)}<h3 style="margin-top:24px">Group stage matches</h3><div class="card tbl" style="margin-top:8px"><table><tr><th>Stage</th><th>Home</th><th>Score</th><th>Away</th><th>Status</th><th></th></tr>${ms.filter(m => m.stage === 'group').map(m => row(m, () => '')).join('') || '<tr><td colspan="6" class="mut">No group matches.</td></tr>'}</table></div>`;
    if (view === 'p') { const tb = groupTables(T); $('#mv').innerHTML = `<div class="grid">${Object.entries(tb).map(([g, a]) => `<div class="card tbl"><h3>Group ${g}</h3><table><tr><th>Team</th><th>P</th><th>W</th><th>D</th><th>L</th><th>NSP</th><th>Pts</th></tr>${a.map(r => `<tr><td>${esc(P[r.u]?.team)}</td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.nsp}</td><td><b>${r.pts}</b></td></tr>`).join('')}</table></div>`).join('') || '<p class="mut">No groups.</p>'}</div><h3 style="margin:24px 0 8px">Global table</h3><div class="card tbl" id="gt"><p class="mut">Loading…</p></div>`; val(dbC, 'ranking').then(o => { const l = Object.entries(o || {}).map(([u, r]) => ({ u, ...r, nsp: (r.goals || 0) - (r.conceded || 0) })).sort((a, b) => b.nsp - a.nsp).slice(0, 100); $('#gt') && ($('#gt').innerHTML = `<table><tr><th>#</th><th>Player</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>NSP</th></tr>${l.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td>${r.played || 0}</td><td>${r.won || 0}</td><td>${r.draw || 0}</td><td>${r.lost || 0}</td><td>${r.goals || 0}</td><td>${r.conceded || 0}</td><td><b>${r.nsp}</b></td></tr>`).join('')}</table>`); }); }
    if (view === 's') $('#mv').innerHTML = `<div class="card tbl"><table><tr><th>Stage</th><th>Home</th><th>Score</th><th>Away</th><th>Status</th><th></th></tr>${ms.filter(m => m.sub || m.status === 'verified' || m.mismatchLog).map(m => row(m, x => `<button class="btn sm ghost" data-e="${x.id}">View / edit</button>`)).join('') || '<tr><td colspan="6" class="mut">No submissions yet.</td></tr>'}</table></div>`;
    if (view === 'x') $('#mv').innerHTML = `<div class="card tbl"><table><tr><th>Stage</th><th>Home</th><th>Score</th><th>Away</th><th>Status</th><th></th></tr>${ms.filter(m => m.a && m.b && !(m.sub?.[m.a] && m.sub?.[m.b])).map(m => row(m, x => `<button class="btn sm" data-x="${x.id}">Enter result</button>`)).join('') || '<tr><td colspan="6" class="mut">Every match has records from both sides.</td></tr>'}</table></div>`;
  };
  const load = id => { cleanups.forEach(f => f()); cleanups = []; if (!id) return paint(); listen(dbB, `${TB}/${id}`, t => { T = t ? { id, ...t } : null; paint(); }); };
  $('#ts').onchange = e => load(e.target.value); $('#tb').onclick = e => { if (!e.target.dataset.v) return; view = e.target.dataset.v; $$('#tb button').forEach(b => b.classList.toggle('on', b === e.target)); paint(); };
  $('#mv').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.e) viewSub(T, b.dataset.e); if (b.dataset.x) manual(T, b.dataset.x); };
  load($('#ts').value);
}
function viewSub(T, mid) {
  const m = T.matches[mid], P = T.players, sides = [m.a, m.b];
  const md = modal(`<h3>Submissions — ${esc(P[m.a]?.team)} vs ${esc(P[m.b]?.team)}</h3><p><span class="pill ${m.status}">${m.status}</span> ${m.mismatch ? `<span class="er">Last attempt mismatched: ${m.mismatch.map(k => SL[k]).join(', ')}</span>` : ''}</p><div class="two" id="sb">${sides.map(u => { const s = m.sub?.[u]; return `<div data-u="${u}"><div class="row">${avatar(PR[u] || P[u], 40)}<b>${esc(P[u]?.name)}</b> <span class="pill ${s ? 'submitted' : 'unpublished'}">${s ? 'submitted' : 'unpublished'}</span></div>${s ? `${statTable(s, P[u]?.team)}${s.shot ? `<div class="thumbs" style="margin-top:8px"><figure><img src="${esc(s.shot)}" data-shot alt="screenshot" loading="lazy"><figcaption>${s.by === 'admin' ? 'added by admin' : 'player upload'}</figcaption></figure></div>` : ''}` : '<p class="mut">Nothing submitted.</p>'}</div>`; }).join('')}</div><button class="btn" id="sv" style="margin-top:14px">Save edits &amp; re-verify</button>`, true);
  md.onclick = e => { if (e.target.dataset.shot !== undefined) modal(`<img src="${e.target.src}" style="width:100%" alt="">`); else if (e.target === md) md.remove(); };
  $('#sv', md).onclick = async ev => { ev.target.disabled = true; try { const subs = {}; $$('[data-u]', md).forEach(d => { if ($('[data-s]', d)) subs[d.dataset.u] = { ...readRec(d), shot: m.sub[d.dataset.u].shot || null }; }); await writeSubs(T.id, mid, subs); toast('Saved', 'ok'); md.close(); } catch (er) { toast(er.message, 'er'); ev.target.disabled = false; } };
}
function manual(T, mid) {
  const m = T.matches[mid], P = T.players, sides = [m.a, m.b], shots = {}, old = u => m.sub?.[u];
  const md = modal(`<h3>Manual result — ${esc(P[m.a]?.team)} vs ${esc(P[m.b]?.team)}</h3><p class="mut">Upload a screenshot for either side, or type the numbers. Each side's record is its own team (Own) and the opponent (Opponent).</p><div class="two">${sides.map(u => `<div data-u="${u}" class="card"><div class="row ucard">${avatar(PR[u] || P[u], 44)}<span>${P[u]?.teamLogo ? `<img src="${esc(P[u].teamLogo)}" alt="" width="20" height="20" style="object-fit:contain;vertical-align:middle"> ` : ''}<b>${esc(P[u]?.team)}</b><small class="mut" style="display:block">${esc(P[u]?.name)}</small></span>${snippet(u)}</div><label>Screenshot</label><input type="file" accept="image/*" data-up><div class="bar" hidden style="margin:6px 0"><i></i></div>${statTable(old(u), P[u]?.team)}</div>`).join('')}</div><div class="row" style="margin-top:14px"><button class="btn" id="sv">Save both sides &amp; verify</button></div>`, true);
  $$('[data-up]', md).forEach(inp => inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return; const d = inp.closest('[data-u]'), u = d.dataset.u, bar = $('.bar', d); bar.hidden = false;
    try { const opponent = P[sides.find(id => id !== u)]; const rec = await extract(f, P[u].team, opponent?.team, p => $('i', bar).style.width = p * 60 + '%');
      if (rec.error) { toast(OCR_ERRORS[rec.error], 'er'); return; }
      const url = await upload(f, p => $('i', bar).style.width = 60 + p * .4 + '%', { uid: u, kind: 'match', tid: T.id, mid, by: 'admin' }); shots[u] = url;
      $$('[data-s]', d).forEach(i => { const [s, k] = i.dataset.s.split('.'); i.value = rec[s][k]; }); toast('Stats extracted — check and save', 'ok'); } catch (er) { toast(er.message, 'er'); } finally { bar.hidden = true; inp.value = ''; } });
  $('#sv', md).onclick = async ev => { ev.target.disabled = true; try { const subs = {}; $$('[data-u]', md).forEach(d => { const u = d.dataset.u; subs[u] = { ...readRec(d), shot: shots[u] || old(u)?.shot || null }; }); await writeSubs(T.id, mid, subs); toast('Result saved', 'ok'); md.close(); } catch (er) { toast(er.message, 'er'); ev.target.disabled = false; } };
}

/* ---------- payments ---------- */
async function paymentsPage(tab = 'funds') {
  const tabs = [['funds', 'Add funds'], ['deposits', 'Deposit requests'], ['deposit-records', 'Deposit records'], ['withdrawals', 'Withdrawal requests'], ['withdrawal-records', 'Withdrawal records'], ['manage', 'Management']];
  pg().innerHTML = `<h2>Payments &amp; Funding</h2><div class="chips" style="margin-top:12px">${tabs.map(([k, l]) => `<a class="btn sm ${k === tab ? '' : 'ghost'}" href="#/payments/${k}">${l}</a>`).join('')}</div><div id="pv"></div>`;
  const V = $('#pv');
  if (tab === 'funds') {
    V.innerHTML = `<form class="card" id="af" style="max-width:520px"><label>Search user</label><input id="q" placeholder="Name or mobile"><div class="clist" id="ul" style="max-height:200px"></div><label>Selected user</label><input id="sel" readonly placeholder="—"><label>Amount (BDT)</label><input name="amt" type="number" min="1" required><button class="btn" style="margin-top:14px">Add funds</button></form>`;
    let uid = ''; const draw = () => { const q = $('#q').value.toLowerCase(); $('#ul').innerHTML = Object.entries(PR).filter(([u, p]) => !q || (p.name + ' ' + (MOB[u] || '')).toLowerCase().includes(q)).slice(0, 30).map(([u, p]) => `<div data-u="${u}">${esc(p.name)} <small class="mut">${esc(MOB[u] || '')}</small></div>`).join(''); };
    $('#q').oninput = draw; draw(); $('#ul').onclick = e => { const d = e.target.closest('[data-u]'); if (d) { uid = d.dataset.u; $('#sel').value = nameOf(uid) + ' · ' + (MOB[uid] || ''); } };
    $('#af').onsubmit = async e => { e.preventDefault(); if (!uid) return toast('Select a user', 'er'); const a = +e.target.amt.value; await bal(uid, a); await addTx(uid, { type: 'admin credit', amount: a, status: 'Completed', note: 'Added by admin' }); toast(`${BDT(a)} added to ${nameOf(uid)}`, 'ok'); e.target.reset(); };
  }
  if (/^(deposit|withdrawal)/.test(tab)) {
    const type = tab.startsWith('deposit') ? 'deposit' : 'withdraw', rec = tab.endsWith('records');
    listen(dbA, 'payments', o => {
      const l = Object.entries(o || {}).map(([id, p]) => ({ id, ...p })).filter(p => p.type === type && (rec ? p.status !== 'Pending' : p.status === 'Pending')).sort((a, b) => b.at - a.at);
      V.innerHTML = `<div class="card tbl" style="margin-top:12px"><table><tr><th>Date</th><th>User</th><th>Mobile</th><th>Channel</th><th>Amount</th><th>Account</th>${type === 'deposit' ? '<th>Trx ID</th>' : ''}<th>Status</th>${rec ? '' : '<th></th>'}</tr>${l.map(p => `<tr><td>${fmtT(p.at)}</td><td><a href="#/users/${p.uid}">${esc(p.name || nameOf(p.uid))}</a></td><td>${esc(MOB[p.uid] || '')}</td><td>${esc(p.channel)}</td><td>${BDT(p.amount)}</td><td>${esc(p.account)}</td>${type === 'deposit' ? `<td>${esc(p.trxId)}</td>` : ''}<td><span class="pill ${p.status === 'Completed' ? 'verified' : p.status === 'Rejected' ? 'bad' : 'Pending'}">${p.status}</span></td>${rec ? '' : `<td><button class="btn sm" data-ok="${p.id}">Complete</button> <button class="btn sm ghost" data-no="${p.id}">Reject</button></td>`}</tr>`).join('') || '<tr><td colspan="9" class="mut">Nothing here.</td></tr>'}</table></div>`;
      V.onclick = async e => { const b = e.target.closest('button'); if (!b) return; const id = b.dataset.ok || b.dataset.no, p = l.find(x => x.id === id), ok = !!b.dataset.ok; if (!p) return; b.disabled = true;
        const r = await runTransaction(ref(dbA, `payments/${id}/status`), c => c === null ? 'Pending' : c === 'Pending' ? (ok ? 'Completed' : 'Rejected') : undefined); if (!r.committed) return toast('Already processed', 'er');
        if (type === 'deposit' && ok) await bal(p.uid, p.amount); if (type === 'withdraw' && !ok) await bal(p.uid, p.amount);
        await update(ref(dbA, `userPayments/${p.uid}/${id}`), { status: ok ? 'Completed' : 'Rejected' }); toast(ok ? 'Completed' : 'Rejected' + (type === 'withdraw' ? ' and refunded' : ''), 'ok'); };
    });
  }
  if (tab === 'manage') {
    const S = (await val(dbA, 'settings/payment')) || {}, on = (v) => v !== false;
    V.innerHTML = `<form class="card" id="mf" style="max-width:560px"><label style="display:flex;gap:10px;align-items:center"><input type="checkbox" name="depositOpen" style="width:auto" ${on(S.depositOpen) ? 'checked' : ''}> Deposits open</label><label style="display:flex;gap:10px;align-items:center"><input type="checkbox" name="withdrawOpen" style="width:auto" ${on(S.withdrawOpen) ? 'checked' : ''}> Withdrawals open</label>${['bkash', 'nagad'].map(c => `<h3 style="margin-top:20px">${c[0].toUpperCase() + c.slice(1)}</h3><label style="display:flex;gap:10px;align-items:center"><input type="checkbox" name="${c}_open" style="width:auto" ${on(S[c]?.open) ? 'checked' : ''}> Channel open</label><label>Merchant number</label><input name="${c}_num" value="${esc(S[c]?.number || '')}">`).join('')}<button class="btn" style="margin-top:18px">Save settings</button></form>`;
    $('#mf').onsubmit = async e => { e.preventDefault(); const f = e.target; await set(ref(dbA, 'settings/payment'), { depositOpen: f.depositOpen.checked, withdrawOpen: f.withdrawOpen.checked, bkash: { open: f.bkash_open.checked, number: f.bkash_num.value.trim() }, nagad: { open: f.nagad_open.checked, number: f.nagad_num.value.trim() } }); toast('Saved', 'ok'); };
  }
}

/* ---------- users + upload trace ---------- */
const kindLabel = { avatar: 'Profile image', match: 'Match screenshot', other: 'Other' };
async function usersPage(a) {
  if (a === 'uploads') return uploadsPage();
  if (a) return userDetail(a);
  const [wl, rk] = await Promise.all([val(dbA, 'wallets'), val(dbC, 'ranking')]);
  pg().innerHTML = `<div class="row sp"><h2>Users <small class="mut">(${Object.keys(PR).length})</small></h2><a class="btn sm ghost" href="#/users/uploads">All uploads</a></div><input id="q" placeholder="Search anything — name, mobile, country, gender, bio, ID…" style="margin:14px 0"><div class="grid" id="ul"></div>`;
  const draw = () => { const q = $('#q').value.toLowerCase(); $('#ul').innerHTML = Object.entries(PR).filter(([u, p]) => !q || [u, p.name, p.country, p.gender, p.bio, MOB[u]].join(' ').toLowerCase().includes(q)).slice(0, 120).map(([u, p]) => `<div class="card ucard" data-u="${u}">${avatar(p, 56)}<div><b>${flag(p.country)}${esc(p.name)}</b><br><small class="mut">${esc(MOB[u] || '')} · ${BDT(wl?.[u]?.balance)}</small></div>${snippet(u)}</div>`).join('') || '<p class="mut">No users match.</p>'; };
  $('#q').oninput = draw; draw(); $('#ul').onclick = e => { if (e.target.closest('a')) return; const c = e.target.closest('[data-u]'); if (c) location.hash = '#/users/' + c.dataset.u; };
}
const upCard = (u, id, x, who) => `<figure><img src="${esc(x.url)}" data-shot alt="" loading="lazy"><figcaption>${who ? `<a href="#/users/${u}">${esc(nameOf(u))}</a><br>` : ''}${kindLabel[x.kind] || x.kind}${x.tid ? ` · T${esc(x.tid)}` : ''}${x.by === 'admin' ? ' · admin' : ''}<br>${fmtT(x.at)}</figcaption></figure>`;
async function uploadsPage() {
  const all = await val(dbA, 'uploads') || {}, l = Object.entries(all).flatMap(([u, o]) => Object.entries(o).map(([id, x]) => ({ u, id, ...x }))).sort((a, b) => b.at - a.at);
  pg().innerHTML = `<div class="row sp"><h2>All uploads <small class="mut">(${l.length})</small></h2><a class="btn sm ghost" href="#/users">← Users</a></div><div class="thumbs" style="margin-top:16px">${l.map(x => upCard(x.u, x.id, x, true)).join('') || '<p class="mut">No uploads logged yet.</p>'}</div>`;
  pg().onclick = e => { if (e.target.dataset.shot !== undefined) modal(`<img src="${e.target.src}" style="width:100%" alt="">`); };
}
async function userDetail(u) {
  const p = PR[u]; if (!p) { pg().innerHTML = '<h2>User not found</h2>'; return; }
  const [rk, wl, tx, up, idx, all] = await Promise.all([val(dbC, 'ranking/' + u), val(dbA, 'wallets/' + u), val(dbA, 'userPayments/' + u), val(dbA, 'uploads/' + u), val(dbB, `${UIDX}/${u}`), val(dbC, 'ranking')]);
  const pos = Object.entries(all || {}).map(([k, r]) => ({ k, n: (r.goals || 0) - (r.conceded || 0) })).sort((a, b) => b.n - a.n).findIndex(x => x.k === u) + 1;
  const ups = Object.entries(up || {}).map(([id, x]) => ({ id, ...x })).sort((a, b) => b.at - a.at), txs = Object.values(tx || {}).sort((a, b) => b.at - a.at).slice(0, 15), tids = Object.keys(idx || {});
  const tn = await Promise.all(tids.map(async id => ({ id, ...(await val(dbB, `${CARDS}/${id}`)) })));
  const stats = ['played', 'won', 'draw', 'lost', 'goals', 'conceded', 'shots', 'shotsOn', 'fouls', 'offsides', 'corners', 'passes', 'passesOk', 'crosses', 'interceptions', 'tackles', 'saves', 'tournaments'];
  pg().innerHTML = `<div class="row sp"><a class="btn sm ghost" href="#/users">← Users</a><button class="btn sm" id="pdf">Save as PDF</button></div><div id="pf"><div class="card row" style="margin-top:14px">${avatar(p, 110)}<div><h2>${esc(p.name)}</h2><p class="mut">${flag(p.country)}${esc(p.country || '')} · ${esc(p.gender || '—')} · ${esc(MOB[u] || '')}<br>${esc(p.bio || '')}</p><span class="pill">Global rank #${pos || '—'}</span> <span class="pill">Wallet ${BDT(wl?.balance)}</span> <small class="mut">Joined ${fmtD(p.createdAt)} · ID ${u}</small></div></div>
  <h3 style="margin:22px 0 10px">Statistics</h3><div class="tiles">${stats.map(k => `<div class="card"><b>${rk?.[k] || 0}</b><span class="mut">${k}</span></div>`).join('')}</div>
  <div class="two"><div class="card tbl"><h3>Tournaments</h3><table>${tn.map(t => `<tr><td>${esc(t.name)}</td><td><span class="pill ${t.status}">${t.status}</span></td><td><a href="#/tournaments/${t.id}">open</a></td></tr>`).join('') || '<tr><td class="mut">None</td></tr>'}</table></div><div class="card tbl"><h3>Recent payments</h3><table>${txs.map(x => `<tr><td>${fmtD(x.at)}</td><td>${esc(x.type)}</td><td>${BDT(x.amount)}</td><td>${x.status}</td></tr>`).join('') || '<tr><td class="mut">None</td></tr>'}</table></div></div>
  <h3 style="margin:22px 0 10px">Upload trace <small class="mut">(${ups.length})</small></h3><div class="thumbs">${ups.map(x => upCard(u, x.id, x, false)).join('') || '<p class="mut">No uploads logged for this user.</p>'}</div></div>`;
  pg().onclick = e => { if (e.target.dataset.shot !== undefined) modal(`<img src="${e.target.src}" style="width:100%" alt="">`); };
  $('#pdf').onclick = () => { const w = open('', '_blank'); if (!w) return toast('Allow pop-ups to save the PDF', 'er'); w.document.write(`<title>${esc(p.name)} — Cross Ball</title><style>body{font:14px sans-serif;margin:30px;color:#111}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px 10px;text-align:left}img{max-width:120px}</style><h1>${esc(p.name)}</h1><p>${esc(MOB[u] || '')} · ${esc(p.country || '')} · ${esc(p.gender || '')} · Rank #${pos || '—'} · Wallet ${BDT(wl?.balance)}<br>${esc(p.bio || '')}</p><h2>Statistics</h2><table>${stats.map(k => `<tr><th>${k}</th><td>${rk?.[k] || 0}</td></tr>`).join('')}</table><h2>Tournaments</h2><ul>${tn.map(t => `<li>${esc(t.name)} — ${t.status}</li>`).join('')}</ul><h2>Uploads (${ups.length})</h2><ul>${ups.map(x => `<li>${kindLabel[x.kind] || x.kind} — ${fmtT(x.at)} — ${esc(x.url)}</li>`).join('')}</ul>`); w.document.close(); w.focus(); setTimeout(() => w.print(), 300); };
}

/* ---------- analytics ---------- */
async function analytics() {
  const [cards, pay, site, rk, up] = await Promise.all([val(dbB, CARDS), val(dbA, 'payments'), val(dbB, 'Site_information'), val(dbC, 'ranking'), val(dbA, 'uploads')]);
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 13 + i); return d; }), cnt = days.map(d => Object.values(PR).filter(p => p.createdAt >= d.getTime() && p.createdAt < d.getTime() + 864e5).length), mx = Math.max(1, ...cnt);
  const P = Object.values(pay || {}), sum = (t, s) => P.filter(p => p.type === t && p.status === s).reduce((a, p) => a + (+p.amount || 0), 0), T = tList(cards), fees = T.reduce((a, t) => a + (t.playerCount || 0) * (t.entryFee || 0), 0), prizes = T.reduce((a, t) => a + (t.totalPrize || 0), 0);
  const kinds = {}; Object.values(up || {}).forEach(o => Object.values(o).forEach(x => kinds[x.kind] = (kinds[x.kind] || 0) + 1));
  const top = Object.entries(rk || {}).map(([u, r]) => ({ u, ...r, n: (r.goals || 0) - (r.conceded || 0) })).sort((a, b) => b.n - a.n).slice(0, 5);
  const t = (l, v) => `<div class="card"><b>${v}</b><span class="mut">${l}</span></div>`;
  pg().innerHTML = `<h2>Analytics</h2><div class="tiles">${t('Users', Object.keys(PR).length)}${t('Entry fees collected', BDT(fees))}${t('Prize pools', BDT(prizes))}${t('Deposits confirmed', BDT(sum('deposit', 'Completed')))}${t('Withdrawals paid', BDT(sum('withdraw', 'Completed')))}${t('Matches verified', site?.totalMatches || 0)}${t('Goals scored', site?.totalGoals || 0)}${t('Tournaments', T.length)}</div>
  <div class="two"><div class="card"><h3>New signups — last 14 days</h3><div class="bars" style="margin:18px 0 30px">${cnt.map((c, i) => `<div style="height:${c / mx * 100}%" title="${c}"><span>${days[i].getDate()}</span></div>`).join('')}</div></div><div class="card"><h3>Tournaments by status</h3>${['Starting', 'Ongoing', 'Completed'].map(s => `<p><span class="pill ${s}">${s}</span> ${T.filter(x => x.status === s).length}</p>`).join('')}<h3 style="margin-top:16px">Uploads</h3>${Object.entries(kinds).map(([k, v]) => `<p>${kindLabel[k] || k}: <b>${v}</b></p>`).join('') || '<p class="mut">None yet</p>'}</div></div>
  <div class="card tbl" style="margin-top:16px"><h3>Top players</h3><table>${top.map((r, i) => `<tr><td>${i + 1}. ${esc(r.name)}</td><td>${r.played || 0} played</td><td>NSP ${r.n}</td></tr>`).join('') || '<tr><td class="mut">No ranked players yet.</td></tr>'}</table></div>`;
}

stylesReady.then(() => sessionStorage[KEY] === HASH ? shell() : gate()).catch(error => {
  console.error('Could not load admin styles.', error);
  sessionStorage[KEY] === HASH ? shell() : gate();
});
