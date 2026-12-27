const stylesReady = import('./style.css');
import { dbA, dbB, dbC, ref, get, set, update, push, onValue, runTransaction, signup, login, upload, KEYS, blankRank } from './firebase.js';
import { TB, extract, settle, OCR_ERRORS } from './match.js';
import { IMG, IMG_BIG, COV, siteFind, LOGO, DECO, strip, picUrl, bigUrl, covUrl, flag, avatar } from './assets.js';

/* ---------- assets (auto-discovered from the three folders) ---------- */
/* ---------- assets live in assets.js ---------- */
/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BDT = n => '৳' + Number(n || 0).toLocaleString();
const val = async (db, p) => (await get(ref(db, p))).val();
const ini = n => (n || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const fmtD = d => d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
const nav = p => { location.hash = '#/' + p; };
const toast = (m, k = '') => { const t = Object.assign(document.createElement('div'), { className: 'toast ' + k, textContent: m }); $('#toasts').append(t); setTimeout(() => t.remove(), 4200); };
const modal = html => { const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="card">${html}</div>`; m.onclick = e => { if (e.target === m) m.remove(); }; document.body.append(m); m.close = () => m.remove(); return m; };
const SL = { played: 'Matches Played', won: 'Won', lost: 'Lost', draw: 'Drawn', goals: 'Goals Scored', conceded: 'Goals Conceded', shots: 'Shots Taken', shotsOn: 'Shots on Target', fouls: 'Fouls', offsides: 'Offsides', corners: 'Corner Kicks', passes: 'Passes', passesOk: 'Successful Passes', crosses: 'Crosses', interceptions: 'Interceptions', tackles: 'Tackles', saves: 'Saves', tournaments: 'Tournaments Joined' };
const COUNTRIES = (() => { const dn = new Intl.DisplayNames(['en'], { type: 'region' }), out = [], A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'; for (const a of A) for (const b of A) { const c = a + b; let n; try { n = dn.of(c); } catch { continue; } if (n && n !== c && !/Unknown|Region/.test(n) && !['EU', 'UN', 'EZ', 'QO'].includes(c)) out.push([c, n]); } return out.sort((x, y) => x[1].localeCompare(y[1])); })();

/* ---------- session ---------- */
let me = null, cleanups = [], tok = 0, myT = new Set(), authReady = false;
const sess = { get: () => localStorage.getItem('cb_uid'), set: u => u ? localStorage.setItem('cb_uid', u) : localStorage.removeItem('cb_uid') };
async function loadMe() { const u = sess.get(); me = null; myT = new Set(); if (u) { const [p, ix] = await Promise.all([val(dbA, 'profiles/' + u), val(dbB, 'Tournament_Information/userIndex/' + u)]); if (p) { me = { uid: u, ...p }; myT = new Set(Object.keys(ix || {})); } else sess.set(null); } }
const syncRank = () => update(ref(dbC, 'ranking/' + me.uid), { name: me.name, avatar: me.avatar || '', cover: me.cover || '', country: me.country || '' });
const saveProfile = async patch => { Object.assign(me, patch); await update(ref(dbA, 'profiles/' + me.uid), patch); await syncRank(); };
const listen = (db, path, cb) => { const u = onValue(ref(db, path), s => cb(s.val())); cleanups.push(u); };

/* ---------- tournaments ---------- */
const CARDS = 'Tournament_Information/cards';
const tList = o => Object.entries(o || {}).map(([id, t]) => ({ id, ...t })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
const prizeList = t => Object.entries(t.prizes || {}).sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}${['st', 'nd', 'rd'][k - 1] || 'th'} ${BDT(v)}`);
const joined = t => myT.has(t.id);
const joinBtn = t => t.status === 'Starting' ? (joined(t) ? `<a class="btn" href="#/ticket/${t.id}">View Ticket</a>` : (t.playerCount || 0) >= (t.capacity || 0) ? '<button class="btn off" disabled>Full</button>' : `<button class="btn" data-join="${t.id}">Join</button>`) : `<button class="btn off" disabled>${t.status === 'Ongoing' ? 'Ongoing' : 'Completed'}</button>`;
const DEF_RULES = ['১. প্রতিটি ম্যাচ নির্ধারিত সময়ের মধ্যে খেলতে হবে।', '২. ম্যাচ শেষে স্কোর ও স্ট্যাটাসের স্ক্রিনশট জমা দিতে হবে।', '৩. দুই পক্ষের তথ্য না মিললে উভয়কে আবার জমা দিতে হবে।', '৪. ভুল বা ভুয়া তথ্য দিলে অ্যাকাউন্ট বাতিল হতে পারে।', '৫. এন্ট্রি ফি ফেরতযোগ্য নয়।'];
function tCard(t) {
  const n = t.playerCount || 0, r = t.result || {}, pub = r.status === 'Published', L = t.league || {};
  const res = [['Winner', 'winner'], ['Runners Up', 'runnersUp'], ['Third Place', 'third'], ['Fourth Place', 'fourth']].map(([l, k]) => `<span>${l}</span><b>${pub ? esc(r[k] || '—') : ''}</b>`).join('');
  const rules = Array.isArray(t.rules) ? t.rules : t.rules ? String(t.rules).split('\n') : DEF_RULES;
  return `<article class="card tilt rv">${t.banner ? `<div class="tournament-banner"><img src="${esc(t.banner)}" alt="${esc(t.name)} tournament banner" loading="lazy" decoding="async"></div>` : ''}<div class="row sp"><h3>${esc(t.name)}</h3><span class="pill ${t.status}">${t.status}</span></div>
  <div class="row" style="margin-top:6px">${L.logo ? `<img src="${esc(L.logo)}" alt="" height="30">` : ''}<span class="mut">${esc(L.name || 'League TBA')}</span></div>
  <div class="kv"><span>Tournament ID</span><b>${esc(t.id)}</b><span>Entry Fee</span><b>${BDT(t.entryFee)}</b><span>Capacity</span><b>${t.capacity || 0}</b><span>Slots</span><b>${n} / ${t.capacity || 0}</b><span>Starts</span><b>${fmtD(t.startDate)}</b><span>Ends</span><b>${fmtD(t.endDate)}</b></div>
  <div class="bar"><i style="width:${Math.min(100, n / (t.capacity || 1) * 100)}%"></i></div>
  <p style="margin:12px 0" class="mut">Prizes: ${prizeList(t).map(esc).join(' · ') || '—'}</p>
  <div class="row">${joinBtn(t)}<a class="btn ghost" href="#/ongoing/${t.id}">Fixtures &amp; Standings</a></div>
  <details style="margin-top:14px"><summary>Result <span class="pill ${pub ? 'Starting' : 'bad'}">${pub ? 'Published' : 'Missing'}</span></summary><div class="kv">${res}</div></details>
  <details style="margin-top:10px"><summary>Tournament Rules</summary><div class="bn mut">${rules.map(esc).join('<br>')}</div></details></article>`;
}
const getTeams = async t => { let l = t.teams; if (t.league?.teamsUrl) { try { l = await (await fetch(t.league.teamsUrl)).json(); } catch { } } l = Array.isArray(l) ? l : Object.values(l || {}); return l.map(x => typeof x === 'string' ? { name: x } : x).filter(x => x?.name); };
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '_');
async function addTx(uid, o) { const id = push(ref(dbA, 'userPayments/' + uid)).key; await set(ref(dbA, `userPayments/${uid}/${id}`), { ...o, at: Date.now() }); return id; }

async function joinFlow(tid) {
  if (!me) { sessionStorage.cb_next = location.hash; return nav('login'); }
  const t = { id: tid, ...await val(dbB, `${TB}/${tid}`) };
  if (t.status !== 'Starting') return toast('Registration is closed.', 'er');
  if ((t.playerCount || 0) >= t.capacity) return toast('This tournament is full.', 'er');
  if (t.players?.[me.uid]) return nav('ticket/' + tid);
  const bal = (await val(dbA, `wallets/${me.uid}/balance`)) || 0;
  if (bal < t.entryFee) { toast('Balance too low. Add ' + BDT(t.entryFee - bal) + ' or more.', 'er'); return nav(`deposit?amount=${t.entryFee}&tid=${tid}`); }
  const m = modal(`<h3>Confirm entry</h3><div class="kv"><span>Tournament</span><b>${esc(t.name)}</b><span>Entry fee</span><b>${BDT(t.entryFee)}</b><span>Balance after</span><b>${BDT(bal - t.entryFee)}</b></div><p class="mut">A random unique team from ${esc(t.league?.name || 'the league')} will be assigned to you.</p><div class="row" style="margin-top:16px"><button class="btn" id="go">Pay &amp; Enter</button><button class="btn ghost" id="no">Cancel</button></div>`);
  $('#no', m).onclick = m.close;
  $('#go', m).onclick = async e => { e.target.disabled = true; try { await doJoin(t); m.close(); toast('You are in!', 'ok'); nav('ticket/' + tid); } catch (er) { toast(er.message, 'er'); e.target.disabled = false; } };
}
async function doJoin(t) {
  const base = `${TB}/${t.id}`, shuffle = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  const cnt = await runTransaction(ref(dbB, base + '/playerCount'), c => { c = c || 0; return c < t.capacity ? c + 1 : undefined; });
  if (!cnt.committed) throw new Error('Tournament is full.');
  const undo = async team => { if (team) await set(ref(dbB, `${base}/teamClaims/${slug(team)}`), null); await runTransaction(ref(dbB, base + '/playerCount'), c => Math.max(0, (c || 1) - 1)); };
  let team = null, teamLogo = '';
  for (const tm of shuffle(await getTeams(t))) { const r = await runTransaction(ref(dbB, `${base}/teamClaims/${slug(tm.name)}`), c => c === null ? me.uid : undefined); if (r.committed) { team = tm.name; teamLogo = tm.logo || ''; break; } }
  if (!team) { await undo(); throw new Error('No free team left in this league.'); }
  const pay = await runTransaction(ref(dbA, `wallets/${me.uid}/balance`), c => c === null ? 0 : c >= t.entryFee ? c - t.entryFee : undefined);
  if (!pay.committed) { await undo(team); throw new Error('Insufficient balance.'); }
  await set(ref(dbB, `${base}/players/${me.uid}`), { name: me.name, team, teamLogo, joinedAt: Date.now() });
  await addTx(me.uid, { type: 'entry', amount: t.entryFee, status: 'Completed', note: t.name });
  await runTransaction(ref(dbC, `ranking/${me.uid}/tournaments`), c => (c || 0) + 1);
  await runTransaction(ref(dbB, 'Site_information/totalPlayers'), c => (c || 0) + 1);
  await set(ref(dbB, `Tournament_Information/userIndex/${me.uid}/${t.id}`), true);
  await runTransaction(ref(dbB, `${CARDS}/${t.id}/playerCount`), c => (c || 0) + 1); myT.add(t.id);
}

/* ---------- pages ---------- */
const view = $('#view');
const reveal = () => { const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && (e.target.classList.add('in'), io.unobserve(e.target))), { threshold: .12 }); $$('.rv').forEach(n => io.observe(n)); cleanups.push(() => io.disconnect()); };

const HOW = [['Join', 'Pay the entry fee from your wallet and receive a unique club from the tournament league.'], ['Play', 'Play your fixtures on your console: group stage first, then the knockout rounds.'], ['Submit', 'Upload your result screenshot. When both players match, the result is verified.'], ['Rank', 'Goal difference decides your place on the global ranking.']];
async function home() {
  const D = DECO.slice(0, 4), pos = ['left:4%;top:10%', 'right:4%;top:18%', 'left:12%;bottom:8%', 'right:10%;bottom:10%'];
  view.innerHTML = `<section class="hero"><canvas></canvas><div class="ov"><h1>Cross<span>Ball</span><br>Night Cup</h1><p class="mut lead">Join football tournaments, get a random club, play your match, and climb the global ranking.</p><div class="live" id="lt"><div class="t mut">Loading latest tournament…</div></div></div></section>
  <div class="strip" aria-hidden="true"><div>${Array(6).fill('<span>Join</span><span>Play</span><span>Submit</span><span>Rank</span>').join('')}</div></div>
  <section class="scene bg-pitch" id="scene"><div class="stick"><div class="scene-art" aria-hidden="true"><div class="scene-orbit"></div><div class="scene-ball"></div><div class="scene-spark"></div><div class="scene-field"></div></div><div class="layers">${D.map((s, i) => `<img class="layer" style="--dx:${[-90, 110, -50, 70][i]}px;--dy:${[-150, -110, -190, -90][i]}px;--sc:${[.25, .4, .15, .3][i]};--d:${[26, -34, 18, -22][i]};${pos[i]}" src="${s}" alt="" decoding="async">`).join('')}</div><div class="steps">${HOW.map(([a, b], i) => `<div class="step"><span class="n">${i + 1}</span><h2>${a}</h2><p class="mut">${b}</p></div>`).join('')}</div><div class="prog"><i></i></div></div></section>
  <div class="wrap"><div class="grid" id="stats"></div><h2 style="margin:40px 0 16px">Top players</h2><div id="top3"></div></div>`;
  const tk = tok, startHero = () => { if (tk === tok && $('canvas')?.isConnected) import('./hero3d.js').then(m => { if (tk === tok && $('canvas')?.isConnected) cleanups.push(m.mountHero($('canvas'))); }).catch(er => console.error('Could not load the 3D hero.', er)); };
  if ('requestIdleCallback' in window) requestIdleCallback(startHero, { timeout: 1400 }); else setTimeout(startHero, 350);
  listen(dbB, CARDS, o => { const t = tList(o)[0]; $('#lt').innerHTML = t ? `${t.banner ? `<div class="tournament-banner live-banner"><img src="${esc(t.banner)}" alt="${esc(t.name)} tournament banner" loading="lazy" decoding="async"></div>` : ''}<div class="t"><h3>${esc(t.name)}</h3><small>${esc(t.league?.name || '')} · Entry ${BDT(t.entryFee)} · ${t.playerCount || 0}/${t.capacity} players</small></div><span class="pill ${t.status}">${t.status}</span>${t.status === 'Starting' ? joinBtn(t) : `<a class="btn ghost" href="#/ongoing/${t.id}">Follow live</a>`}` : '<div class="t mut">No tournament yet — check back soon.</div>'; });
  listen(dbB, 'Site_information', s => { s = s || {}; $('#stats').innerHTML = [['Tournaments Played', s.totalTournaments], ['Matches Played', s.totalMatches], ['Goals Scored', s.totalGoals], ['Players', s.totalPlayers]].map(([l, v]) => `<div class="card rv"><div class="stat">${(v || 0).toLocaleString()}</div><span class="mut">${l}</span></div>`).join(''); reveal(); });
  listen(dbC, 'ranking', o => { const l = rankSort(o).slice(0, 3); $('#top3').innerHTML = l.length ? l.map((u, i) => rankRow(u, i + 1)).join('') : '<p class="mut">The ranking fills up after the first verified match.</p>'; });
  reveal(); scrollFx();
}
async function tournaments() {
  view.innerHTML = `<div class="wrap"><h2>Tournaments</h2><div class="grid" id="tl" style="margin-top:24px"><p class="mut">Loading…</p></div></div>`;
  listen(dbB, CARDS, o => { const l = tList(o); $('#tl').innerHTML = l.length ? l.map(tCard).join('') : '<p class="mut">No tournaments yet.</p>'; reveal(); });
}

const stage = { group: 'Group Stage', r16: 'Round of 16', qf: 'Quarter Final', semi: 'Semi Final', final: 'Final' };
function table(t) {
  const rows = {};
  Object.entries(t.groups || {}).forEach(([g, ids]) => (Array.isArray(ids) ? ids : Object.values(ids)).forEach(u => rows[u] = { u, g, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }));
  Object.values(t.matches || {}).filter(m => m.stage === 'group' && m.status === 'verified').forEach(m => [[m.a, m.ga, m.gb], [m.b, m.gb, m.ga]].forEach(([u, f, a]) => { const r = rows[u]; if (!r) return; r.p++; r.gf += f; r.ga += a; f > a ? r.w++ : f < a ? r.l++ : r.d++; }));
  const g = {}; Object.values(rows).forEach(r => { r.pts = r.w * 2 + r.d; (g[r.g] ||= []).push(r); });
  Object.values(g).forEach(a => a.sort((x, y) => y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf));
  return g;
}
const teamMark = (player, size = 30) => player?.teamLogo
  ? `<img class="team-mark" src="${esc(player.teamLogo)}" alt="" width="${size}" height="${size}" loading="lazy" decoding="async">`
  : `<span class="team-mark team-mark-empty" aria-hidden="true">${esc((player?.team || '?').slice(0, 1))}</span>`;
function saveCanvasPNG(canvas, filename) {
  canvas.toBlob(blob => {
    if (!blob) return toast('Could not create the PNG export.', 'er');
    const url = URL.createObjectURL(blob), link = Object.assign(document.createElement('a'), { href: url, download: filename });
    link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}
function exportStandingsPNG(title, rows, players, filename, includeGroup = false) {
  const columns = includeGroup ? ['#', 'Team', 'Group', 'P', 'W', 'D', 'L', 'GF', 'GA', 'GD', 'Pts'] : ['#', 'Team', 'P', 'W', 'D', 'L', 'GF', 'GA', 'GD', 'Pts'];
  const widths = includeGroup ? [64, 420, 110, 76, 76, 76, 76, 82, 82, 82, 92] : [64, 500, 86, 86, 86, 86, 90, 90, 90, 100], rowH = 56, width = widths.reduce((sum, x) => sum + x, 0), height = 170 + rowH * (rows.length + 1), scale = 2;
  const canvas = document.createElement('canvas'); canvas.width = width * scale; canvas.height = height * scale;
  const ctx = canvas.getContext('2d'); ctx.scale(scale, scale);
  ctx.fillStyle = '#050608'; ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#f4f6fb'; ctx.font = '700 34px system-ui'; ctx.fillText(title, 36, 52);
  ctx.fillStyle = '#a2a9b7'; ctx.font = '16px system-ui'; ctx.fillText('Cross Ball · Tournament standings', 36, 82);
  let x = 24, y = 112;
  columns.forEach((label, i) => { ctx.fillStyle = '#171a20'; ctx.fillRect(x, y, widths[i], rowH); ctx.fillStyle = '#f6b63f'; ctx.font = '600 16px system-ui'; ctx.fillText(label, x + 12, y + 34); x += widths[i]; });
  rows.forEach((r, index) => {
    x = 24; y += rowH;
    const vals = includeGroup
      ? [String(index + 1), players[r.u]?.team || '—', r.g, r.p, r.w, r.d, r.l, r.gf, r.ga, r.gf - r.ga, r.pts]
      : [String(index + 1), players[r.u]?.team || '—', r.p, r.w, r.d, r.l, r.gf, r.ga, r.gf - r.ga, r.pts];
    vals.forEach((value, i) => {
      ctx.fillStyle = index % 2 ? '#0d0f13' : '#11141a'; ctx.fillRect(x, y, widths[i], rowH);
      ctx.fillStyle = i === 9 ? '#f6b63f' : '#edf0f6'; ctx.font = `${i === 9 ? '700' : '400'} 16px system-ui`;
      const text = String(value), max = widths[i] - 24;
      ctx.fillText(text.length > 42 ? text.slice(0, 39) + '…' : text, x + 12, y + 34, max);
      x += widths[i];
    });
  });
  saveCanvasPNG(canvas, filename);
}
function exportFixturesPNG(t, matches) {
  const order = ['group', 'r16', 'qf', 'semi', 'final'], stages = order.filter(s => matches.some(m => m.stage === s));
  const players = t.players || {}, filtered = stages.length ? stages : ['final'], colW = 360, rowH = 88;
  const height = Math.max(300, 116 + Math.max(...filtered.map(s => Math.max(1, matches.filter(m => m.stage === s).length))) * rowH);
  const width = 56 + filtered.length * colW, scale = 2, canvas = document.createElement('canvas');
  canvas.width = width * scale; canvas.height = height * scale;
  const ctx = canvas.getContext('2d'); ctx.scale(scale, scale);
  ctx.fillStyle = '#050608'; ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#f4f6fb'; ctx.font = '700 32px system-ui'; ctx.fillText(`${t.name} — Fixtures`, 32, 46);
  ctx.fillStyle = '#a2a9b7'; ctx.font = '15px system-ui'; ctx.fillText('Cross Ball · Match fixtures and standings', 32, 72);
  filtered.forEach((stageName, index) => {
    const x = 28 + index * colW, stageMatches = matches.filter(m => m.stage === stageName);
    ctx.fillStyle = '#f6b63f'; ctx.font = '700 19px system-ui'; ctx.fillText(stage[stageName] || stageName, x, 108);
    stageMatches.forEach((m, i) => {
      const y = 126 + i * rowH;
      ctx.fillStyle = '#11151c'; ctx.strokeStyle = '#303642'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(x, y, colW - 16, rowH - 10, 12); ctx.fill(); ctx.stroke();
      const a = players[m.a]?.team || 'TBD', b = players[m.b]?.team || 'TBD';
      ctx.font = '500 14px system-ui'; ctx.fillStyle = '#eef1f7';
      ctx.fillText(a.length > 28 ? a.slice(0, 25) + '…' : a, x + 14, y + 27, colW - 84);
      ctx.fillText(b.length > 28 ? b.slice(0, 25) + '…' : b, x + 14, y + 53, colW - 84);
      ctx.fillStyle = '#f6b63f'; ctx.font = '700 15px system-ui';
      ctx.fillText(m.status === 'verified' ? `${m.ga} – ${m.gb}` : 'VS', x + colW - 76, y + 43, 64);
    });
  });
  saveCanvasPNG(canvas, `${String(t.name).replace(/[^\w-]+/g, '-').toLowerCase()}-fixtures.png`);
}
async function ongoing(tid) {
  view.innerHTML = `<div class="wrap"><div class="row sp"><h2>Fixtures &amp; Standings</h2><select id="sel" style="width:auto"></select></div><div id="ob" style="margin-top:20px"></div></div>`;
  let all = tList(await val(dbB, CARDS)).filter(t => t.status !== 'Starting' || t.id === tid);
  $('#sel').innerHTML = all.map(t => `<option value="${t.id}">${esc(t.name)} (${t.status})</option>`).join('') || '<option>No tournaments</option>';
  if (tid) $('#sel').value = tid;
  $('#sel').onchange = e => draw(e.target.value);
  const draw = id => { cleanups.forEach(f => f()); cleanups = []; listen(dbB, `${TB}/${id}`, t => paint({ id, ...t })); };
  const paint = t => {
    const P = t.players || {}, u = id => P[id] ? { ...P[id], uid: id } : null, nd = id => { const p = u(id); return p ? `<div class="node" data-user="${id}">${avatar(p, 34)}${teamMark(p, 24)}<span>${esc(p.team)}<small class="mut" style="display:block">${esc(p.name)}</small></span></div>` : '<div class="node mut">TBD</div>'; };
    const ms = Object.entries(t.matches || {}).map(([id, m]) => ({ id, ...m }));
    const col = s => `<div class="col"><h4>${stage[s]}</h4>${ms.filter(m => m.stage === s).map(m => `<div class="match" data-match="${esc(m.id)}">${nd(m.a)}<span class="vs">${m.status === 'verified' ? m.ga + ' - ' + m.gb : 'VS'}</span>${nd(m.b)}</div>`).join('') || '<div class="node mut">TBD</div>'}</div>`;
    const tb = table(t);
    const standingsRows = (rows, showGroup = false) => rows.map(r => `<tr><td>${esc(P[r.u]?.team || '—')}</td>${showGroup ? `<td>${esc(r.g)}</td>` : ''}<td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf}</td><td>${r.ga}</td><td>${r.gf - r.ga}</td><td><b>${r.pts}</b></td></tr>`).join('');
    const tableHeader = '<tr><th>Team</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>Pts</th></tr>';
    const overallHeader = '<tr><th>Team</th><th>Group</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>Pts</th></tr>';
    const flatRows = Object.values(tb).flat(), overall = [...flatRows].sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf);
    $('#ob').innerHTML = (Object.keys(tb).length ? `<section class="standings-section"><div class="row sp section-heading"><h3>Group Stage Points Tables</h3><button class="btn sm ghost" id="dl-overall">Download overall PNG</button></div><div class="grid standings-grid" style="margin:12px 0 30px">${Object.entries(tb).map(([g, a]) => `<div class="card scroll standing-card"><div class="row sp"><h3>Group ${esc(g)}</h3><button class="btn sm ghost" data-dl-group="${esc(g)}">PNG</button></div><table>${tableHeader}${standingsRows(a)}</table></div>`).join('')}</div><div class="card scroll overall-standing"><h3>Overall Tournament Table</h3><table>${overallHeader}${standingsRows(overall, true)}</table></div></section>` : '<p class="mut">Groups have not been drawn yet.</p>') + `<div class="row sp section-heading fixtures-heading"><h3>Match Fixtures &amp; Standings</h3><button class="btn sm ghost" id="dl-fixtures">Download fixtures PNG</button></div><div class="card bracket-shell"><div class="bracket">${['group', 'r16', 'qf', 'semi', 'final'].filter(x => ms.some(m => m.stage === x)).map(col).join('') || col('final')}</div></div>`;
    $('#dl-overall')?.addEventListener('click', () => exportStandingsPNG(`${t.name} — Overall Tournament Table`, overall, P, `${String(t.name).replace(/[^\w-]+/g, '-').toLowerCase()}-overall-standings.png`, true));
    $$('[data-dl-group]', $('#ob')).forEach(button => button.addEventListener('click', () => {
      const group = button.dataset.dlGroup, rows = tb[group] || [];
      exportStandingsPNG(`${t.name} — Group ${group}`, rows, P, `${String(t.name).replace(/[^\w-]+/g, '-').toLowerCase()}-group-${String(group).replace(/[^\w-]+/g, '-').toLowerCase()}.png`);
    }));
    $('#dl-fixtures')?.addEventListener('click', () => exportFixturesPNG(t, ms));
    $$('[data-user]', $('#ob')).forEach(n => n.onclick = ev => { ev.stopPropagation(); userCard(n.dataset.user); });
    $$('[data-match]', $('#ob')).forEach(n => n.onclick = () => { const m = ms.find(x => x.id === n.dataset.match); modal(`<h3>${stage[m.stage]}${m.group ? ' · Group ' + esc(m.group) : ''}</h3><div class="row sp" style="margin-top:12px">${nd(m.a)}<b class="stat">${m.status === 'verified' ? m.ga + ' : ' + m.gb : 'VS'}</b>${nd(m.b)}</div><span class="pill ${m.status}">${m.status || 'available'}</span>${siteFind(/^match$/i) ? `<img class="gif" src="${siteFind(/^match$/i)}" alt="">` : '<div class="gif"></div>'}`); });
    reveal();
  };
  if (all[0]) draw($('#sel').value);
}
async function userCard(uid) {
  const [p, r] = await Promise.all([val(dbA, 'profiles/' + uid), val(dbC, 'ranking/' + uid)]); if (!p) return;
  const m = modal(`<div class="row">${avatar(p, 90)}<div><h3>${esc(p.name)}</h3><span class="mut">${flag(p.country)}${esc(p.bio || '')}</span></div></div><div class="kv"><span>Matches</span><b>${r?.played || 0}</b><span>Won</span><b>${r?.won || 0}</b><span>Goals</span><b>${r?.goals || 0}</b></div><a class="btn sm" href="#/u/${uid}">View Profile</a>`);
  $('a', m).onclick = m.close;
}

const rankSort = o => Object.entries(o || {}).map(([uid, r]) => ({ uid, ...r, points: (r.goals || 0) - (r.conceded || 0) })).sort((a, b) => b.points - a.points || b.goals - a.goals);
const rankRow = (u, i) => `<div class="rank"><span class="n">${i}</span>${avatar(u, 60, { sq: true, rank: [1, 2, 3, 7, 8, 9, 10].includes(i) ? i : 0 })}<div><b>${flag(u.country)}${esc(u.name)}</b><small>${u.tournaments || 0} tournaments</small></div><div class="c hm"><b>${u.played || 0}-${u.won || 0}-${u.lost || 0}</b><small>P-W-L</small></div><div class="c hm"><b>${u.goals || 0}-${u.conceded || 0}</b><small>GF-GA</small></div><div class="c hm"><b>${u.tournaments || 0}</b><small>Tourn.</small></div><div class="c"><b class="stat" style="font-size:1.5rem">${u.points}</b></div>
<div class="pop">${avatar(u, 56)}<div><b>${esc(u.name)}</b><br><small class="mut">Rank #${i}</small></div><a class="btn sm" href="#/u/${u.uid}">View Profile</a></div></div>`;
async function ranking() {
  view.innerHTML = `<div class="wrap"><h2>Global Ranking</h2><p class="mut" style="margin-bottom:18px">Points = goals scored − goals conceded. Updates live.</p><div id="rl"></div><div class="pager" id="pg"></div></div>`;
  let page = 0, data = [];
  const paint = () => { $('#rl').innerHTML = data.slice(page * 50, page * 50 + 50).map((u, i) => rankRow(u, page * 50 + i + 1)).join('') || '<p class="mut">No ranked players yet.</p>'; const n = Math.ceil(data.length / 50); $('#pg').innerHTML = n > 1 ? Array.from({ length: n }, (_, i) => `<button class="btn sm ${i === page ? '' : 'ghost'}" data-p="${i}">${i + 1}</button>`).join('') : ''; };
  $('#pg').onclick = e => { if (e.target.dataset.p) { page = +e.target.dataset.p; paint(); scrollTo(0, 0); } };
  listen(dbC, 'ranking', o => { data = rankSort(o); paint(); });
}
const about = () => { view.innerHTML = `<div class="wrap" style="max-width:760px"><h2>About Cross Ball</h2><p class="mut" style="margin-top:14px">Cross Ball is a competitive football tournament platform. Join a tournament, receive a random club, play your matches and submit the result screenshot. Results are verified by comparing both players' submissions, and your goal difference drives the global ranking.</p><h3 style="margin-top:30px">Payments</h3><p class="mut">Deposits and withdrawals run through Bkash and Nagad. Requests are reviewed by an admin and shown in your wallet history.</p></div>`; };

/* ---------- auth ---------- */
function loginPage() {
  view.innerHTML = `<div class="wrap" style="max-width:460px"><div class="card"><div class="tabs"><a class="on" data-t="in">Login</a><a data-t="up">Sign up</a></div><form id="f"></form></div></div>`;
  let mode = 'in';
  const draw = () => { $('#f').innerHTML = `${mode === 'up' ? '<label>Full name</label><input name="name" required minlength="2" autocomplete="name">' : ''}<label>Mobile number</label><input name="mobile" required inputmode="numeric" pattern="[0-9]{10,15}" autocomplete="tel"><label>Password</label><input name="password" type="password" required minlength="6" autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}">${mode === 'up' ? '<label>Confirm password</label><input name="confirm" type="password" required>' : ''}<button class="btn" style="width:100%;margin-top:20px">${mode === 'in' ? 'Login' : 'Create account'}</button>`; $$('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.t === mode)); };
  $('.tabs').onclick = e => { if (e.target.dataset.t) { mode = e.target.dataset.t; draw(); } };
  $('#f').onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)); const b = $('button', e.target); b.disabled = true;
    try { if (mode === 'up' && d.password !== d.confirm) throw new Error('Passwords do not match.'); sess.set(mode === 'up' ? await signup(d) : await login(d)); await loadMe(); renderChrome(); const nx = sessionStorage.cb_next; sessionStorage.removeItem('cb_next'); location.hash = nx || '#/profile'; } catch (er) { toast(er.message, 'er'); b.disabled = false; } };
  draw();
}

/* ---------- profile ---------- */
async function shareQR(uid) {
  const QRCode = (await import('qrcode')).default;
  const link = location.origin + location.pathname + '#/u/' + uid, m = modal(`<h3>Share profile</h3><div style="text-align:center;margin:14px 0"><canvas id="qr" width="360" height="360" style="max-width:100%"></canvas></div><input readonly value="${esc(link)}"><div class="row" style="margin-top:12px"><button class="btn sm" id="cp">Copy link</button><button class="btn sm ghost" id="dl">Save QR</button><button class="btn sm ghost" id="sh">Share</button></div>`);
  const c = $('#qr', m), x = c.getContext('2d'), q = document.createElement('canvas');
  QRCode.toCanvas(q, link, { width: 300, margin: 1, errorCorrectionLevel: 'H', color: { dark: '#07101f', light: '#ffffff' } }).then(() => {
    x.clearRect(0, 0, 360, 360); x.save(); x.beginPath(); x.roundRect(0, 0, 360, 360, 36); x.clip(); x.fillStyle = '#fff'; x.fillRect(0, 0, 360, 360); x.drawImage(q, 30, 30, 300, 300); x.restore();
    const mid = () => { x.fillStyle = '#fff'; x.beginPath(); x.roundRect(144, 144, 72, 72, 16); x.fill(); };
    if (LOGO) { const i = new Image(); i.onload = () => { mid(); x.drawImage(i, 150, 150, 60, 60); }; i.src = LOGO; } else { mid(); x.fillStyle = '#07101f'; x.font = '800 30px sans-serif'; x.textAlign = 'center'; x.fillText('CB', 180, 190); }
  });
  $('#cp', m).onclick = () => navigator.clipboard.writeText(link).then(() => toast('Link copied', 'ok'));
  $('#dl', m).onclick = () => Object.assign(document.createElement('a'), { href: c.toDataURL('image/png'), download: 'crossball-profile-qr.png' }).click();
  $('#sh', m).onclick = () => navigator.share ? navigator.share({ title: 'Cross Ball profile', url: link }).catch(() => { }) : navigator.clipboard.writeText(link).then(() => toast('Link copied', 'ok'));
}
const statGrid = r => `<div class="grid">${Object.keys(SL).map(k => `<div class="card"><div class="stat" style="font-size:2.2rem">${(r?.[k] || 0).toLocaleString()}</div><span class="mut">${SL[k]}</span></div>`).join('')}</div>`;
async function pubProfile(uid) {
  const [p, r, all] = await Promise.all([val(dbA, 'profiles/' + uid), val(dbC, 'ranking/' + uid), val(dbC, 'ranking')]);
  if (!p) { view.innerHTML = '<div class="wrap"><h2>Profile not found</h2></div>'; return; }
  const pos = rankSort(all).findIndex(x => x.uid === uid) + 1;
  view.innerHTML = `<div class="wrap"><div class="card row">${avatar(p, 130)}<div><h2>${esc(p.name)}</h2><p class="mut">${flag(p.country)}${esc(p.bio || '')}</p><span class="pill">Global rank #${pos || '—'}</span></div></div><div style="margin-top:24px">${statGrid(r)}</div></div>`;
}
const picker = (m, map, key) => { $('.pick', m).innerHTML = Object.keys(map).map(k => `<img data-k="${esc(k)}" src="${map[k]}" alt="" class="${me[key] === k ? 'sel' : ''}">`).join('') || '<p class="mut">Add files to the matching asset folder.</p>'; };
async function profile(tab = 'general') {
  const tabs = ['general', 'tournaments', 'matches', 'stats', 'wallet', 'settings'];
  view.innerHTML = `<div class="wrap"><div class="tabs">${tabs.map(t => `<a href="#/profile/${t}" class="${t === tab ? 'on' : ''}">${t[0].toUpperCase() + t.slice(1)}</a>`).join('')}</div><div id="pb"></div></div>`;
  const B = $('#pb');
  if (tab === 'general') {
    B.innerHTML = `<div class="card row">${`<button id="avb" style="background:none;border:0;cursor:pointer" aria-label="Profile image options">${avatar(me, 130)}</button>`}<div style="flex:1;min-width:220px"><h2>${esc(me.name)}</h2><p class="mut" id="bio">${esc(me.bio || 'No bio yet.')} <a href="#/profile/settings" style="color:var(--amber)">Edit</a></p>
    <div class="row" style="margin-top:12px"><select id="gn" style="width:auto"><option value="">Gender</option><option>Male</option><option>Female</option></select><button class="btn sm ghost" id="ct">${me.country ? flag(me.country) + esc(COUNTRIES.find(c => c[0] === me.country)?.[1] || me.country) : 'Select country'}</button><button class="btn sm" id="sh">Share Profile</button></div></div></div>`;
    $('#gn').value = me.gender || ''; $('#gn').onchange = e => saveProfile({ gender: e.target.value }).then(() => toast('Saved', 'ok'));
    $('#sh').onclick = () => shareQR(me.uid);
    $('#ct').onclick = () => { const m = modal(`<h3>Country</h3><input id="cq" placeholder="Search…" autofocus><div class="clist"></div>`), L = $('.clist', m), fill = q => { L.innerHTML = COUNTRIES.filter(c => c[1].toLowerCase().includes(q.toLowerCase())).map(c => `<div data-c="${c[0]}">${flag(c[0])}${esc(c[1])}</div>`).join(''); }; fill(''); $('#cq', m).oninput = e => fill(e.target.value); L.onclick = async e => { const c = e.target.closest('[data-c]')?.dataset.c; if (c) { await saveProfile({ country: c }); m.close(); profile('general'); } }; };
    $('#avb').onclick = () => { const m = modal(`<h3>Profile image</h3><div class="row"><button class="btn sm" id="v">View</button><a class="btn sm ghost" href="#/profile/settings">Change image</a><a class="btn sm ghost" href="#/profile/settings">Choose cover</a></div>`); $('#v', m).onclick = () => { m.close(); modal(`<img src="${esc(bigUrl(me.avatar, me.name))}" style="width:100%;border-radius:14px" alt="">`); }; $$('a', m).forEach(a => a.onclick = m.close); };
  }
  if (tab === 'tournaments' || tab === 'matches') {
    const ts = (await Promise.all(Object.keys(await val(dbB, 'Tournament_Information/userIndex/' + me.uid) || {}).map(async id => ({ id, ...await val(dbB, `${TB}/${id}`) })))).filter(t => t.players?.[me.uid]);
    if (tab === 'tournaments') B.innerHTML = ts.length ? `<div class="grid">${ts.map(t => `<div class="card"><div class="row sp"><h3>${esc(t.name)}</h3><span class="pill ${t.status}">${t.status}</span></div><div class="kv"><span>Your team</span><b>${esc(t.players[me.uid].team)}</b><span>Entry fee</span><b>${BDT(t.entryFee)}</b><span>Starts</span><b>${fmtD(t.startDate)}</b></div><div class="row"><a class="btn sm" href="#/ticket/${t.id}">Ticket</a><a class="btn sm ghost" href="#/ongoing/${t.id}">Fixtures</a></div></div>`).join('')}</div>` : '<p class="mut">You have not joined any tournament yet. <a href="#/tournaments" style="color:var(--amber)">Browse tournaments</a></p>';
    else {
      const ms = ts.flatMap(t => Object.entries(t.matches || {}).map(([id, m]) => ({ id, t, ...m }))).filter(m => m.a === me.uid || m.b === me.uid);
      const card = m => { const opp = m.a === me.uid ? m.b : m.a, mine = m.sub?.[me.uid], P = m.t.players, self = P[me.uid], other = P[opp]; return `<div class="card profile-match" data-m="${esc(m.t.id)}/${esc(m.id)}"><div class="row sp"><b>${stage[m.stage]}</b><span class="pill ${m.status}">${m.status || 'available'}</span></div><div class="match-pair"><div class="match-team">${teamMark(self, 34)}<b>${esc(self.team)}</b></div><span class="match-vs">VS</span><div class="match-team">${teamMark(other, 34)}<b>${esc(other?.team || 'TBD')}</b></div></div><p class="mut match-tournament">${esc(m.t.name)}</p>${m.mismatch ? '<p class="er">Records did not match. Submit again.</p>' : ''}${mine ? '<button class="btn sm off" disabled>Submitted</button>' : `<a class="btn sm" href="#/submit/${encodeURIComponent(m.t.id)}/${encodeURIComponent(m.id)}">Submit Result</a>`}</div>`; };
      const av = ms.filter(m => !m.sub?.[me.uid]), dn = ms.filter(m => m.sub?.[me.uid]);
      B.innerHTML = `<h3>Available Matches</h3><div class="grid" style="margin:12px 0 28px">${av.map(card).join('') || '<p class="mut">No matches waiting for you.</p>'}</div><h3>Completed Matches</h3><div class="grid" style="margin-top:12px">${dn.map(card).join('') || '<p class="mut">Nothing completed yet.</p>'}</div>`;
      $$('[data-m]', B).forEach(c => c.onclick = e => { if (e.target.closest('a,button')) return; const [tid, mid] = c.dataset.m.split('/'), m = ms.find(x => x.id === mid && x.t.id === tid); if (m.sub) records(m); });
    }
  }
  if (tab === 'stats') { const [r, all] = await Promise.all([val(dbC, 'ranking/' + me.uid), val(dbC, 'ranking')]); B.innerHTML = `<div class="card" style="margin-bottom:18px"><div class="stat">#${rankSort(all).findIndex(x => x.uid === me.uid) + 1 || '—'}</div><span class="mut">Current global ranking</span></div>${statGrid(r)}`; }
  if (tab === 'wallet') {
    B.innerHTML = `<div class="card row sp"><div><span class="mut">Main wallet</span><div class="stat" id="bal">…</div></div><div class="row"><a class="btn" href="#/deposit">Deposit</a><a class="btn ghost" href="#/withdraw">Withdraw</a></div></div><h3 style="margin:26px 0 10px">Transaction history</h3><div class="card scroll"><table id="tx"></table></div>`;
    listen(dbA, `wallets/${me.uid}/balance`, v => $('#bal') && ($('#bal').textContent = BDT(v)));
    listen(dbA, 'userPayments/' + me.uid, o => { const l = Object.values(o || {}).sort((a, b) => b.at - a.at); $('#tx') && ($('#tx').innerHTML = `<tr><th>Date</th><th>Type</th><th>Amount</th><th>Status</th></tr>` + (l.map(x => `<tr><td>${fmtD(x.at)}</td><td>${esc(x.type)}${x.channel ? ' · ' + esc(x.channel) : ''}${x.note ? ' · ' + esc(x.note) : ''}</td><td>${BDT(x.amount)}</td><td><span class="pill ${x.status}">${x.status}</span></td></tr>`).join('') || '<tr><td colspan="4" class="mut">No transactions yet.</td></tr>')); });
  }
  if (tab === 'settings') {
    B.innerHTML = `<div class="grid"><div class="card"><h3>Choose profile image</h3><div class="pick" id="p1" style="margin-top:12px"></div><label>Or upload from your device</label><input type="file" id="up" accept="image/*"><div class="bar" style="margin-top:10px;display:none" id="ub"><i></i></div></div><div class="card"><h3>Choose cover frame</h3><div class="pick" id="p2" style="margin-top:12px"></div><button class="btn sm ghost" id="nc" style="margin-top:12px">No frame</button></div><div class="card"><h3>Bio</h3><textarea id="bi" rows="4" maxlength="160">${esc(me.bio || '')}</textarea><button class="btn sm" id="sb" style="margin-top:12px">Save bio</button></div></div>`;
    const p1 = $('#p1'), p2 = $('#p2'); p1.innerHTML = Object.entries(IMG).map(([k, v]) => `<img data-k="${esc(k)}" src="${v}" alt="" loading="eager" decoding="async" class="${me.avatar === k ? 'sel' : ''}">`).join('') || '<p class="mut">Put images in src/assets/profile_image</p>'; p2.innerHTML = Object.entries(COV).map(([k, v]) => `<img data-k="${esc(k)}" src="${v}" alt="" loading="eager" decoding="async" class="${me.cover === k ? 'sel' : ''}">`).join('') || '<p class="mut">Put GIFs in src/assets/profile_cover</p>';
    p1.onclick = async e => { if (e.target.dataset.k) { await saveProfile({ avatar: e.target.dataset.k }); toast('Profile image updated', 'ok'); profile('settings'); } };
    p2.onclick = async e => { if (e.target.dataset.k) { await saveProfile({ cover: e.target.dataset.k }); toast('Cover updated', 'ok'); profile('settings'); } };
    $('#nc').onclick = async () => { await saveProfile({ cover: '' }); profile('settings'); };
    $('#sb').onclick = () => saveProfile({ bio: $('#bi').value.trim() }).then(() => toast('Bio saved', 'ok'));
    $('#up').onchange = async e => { const f = e.target.files[0]; if (!f) return; const b = $('#ub'); b.style.display = 'block'; try { const url = await upload(f, p => $('i', b).style.width = p + '%', { uid: me.uid, kind: 'avatar' }); await saveProfile({ avatar: url }); toast('Profile image updated', 'ok'); profile('settings'); } catch (er) { toast(er.message, 'er'); } };
  }
}
function records(m) {
  const P = m.t.players, [a, b] = [m.a, m.b], g = u => { const s = m.sub?.[u]; return `<div><h4>${esc(P[u]?.name)} <span class="pill ${s ? (m.status === 'verified' ? 'verified' : 'submitted') : 'unpublished'}">${s ? (m.status === 'verified' ? 'verified' : 'submitted') : 'unpublished'}</span></h4>${s ? `<table>${KEYS.map(k => `<tr><td>${SL[k] || k}</td><td>${s.mine[k]}</td></tr>`).join('')}</table>${s.shot ? `<div class="shots"><img src="${esc(s.shot)}" data-shot alt="screenshot"></div>` : ''}` : '<p class="mut">Not submitted yet.</p>'}</div>`; };
  const md = modal(`<h3>Match records</h3><div class="grid" style="grid-template-columns:1fr 1fr;margin-top:12px">${g(me.uid)}${g(a === me.uid ? b : a)}</div>`);
  md.onclick = e => { if (e.target.dataset.shot !== undefined) modal(`<img src="${e.target.src}" style="width:100%" alt="">`); else if (e.target === md) md.remove(); };
}

/* ---------- wallet pages ---------- */
const closed = (t, d = 'Please try again later.') => { view.innerHTML = `<div class="wrap"><h2>${t}</h2><p class="mut">${d}</p></div>`; };
async function deposit(q) {
  const S = (await val(dbA, 'settings/payment')) || {}, chs = ['bkash', 'nagad'].filter(c => S[c]?.open !== false), L = c => c[0].toUpperCase() + c.slice(1);
  if (S.depositOpen === false || !chs.length) return closed('Deposits are closed');
  view.innerHTML = `<div class="wrap narrow"><h2>Deposit</h2><form class="card" id="f" style="margin-top:16px"><label>Channel</label><select name="channel">${chs.map(c => `<option value="${c}">${L(c)}</option>`).join('')}</select><label>Amount to deposit (BDT)</label><div class="row nw"><input name="amount" type="number" min="10" required value="${esc(q.get('amount') || '')}"><button type="button" class="btn sm ghost" data-copy="amt">Copy</button></div><label>Merchant account number</label><div class="row nw"><input id="mn" readonly><button type="button" class="btn sm ghost" data-copy="mn">Copy</button></div><p class="mut" style="margin-top:12px">Use <b>Send Money</b> only. Cash-out, payment and other types are not accepted. Send exactly the amount above, then fill in the details below.</p><label>Your account number</label><input name="account" required pattern="[0-9]{10,15}" inputmode="numeric"><label>Transaction ID</label><input name="trx" required minlength="6"><button class="btn" style="width:100%;margin-top:18px">Place deposit request</button></form></div>`;
  const f = $('#f'), mn = () => $('#mn').value = S[f.channel.value]?.number || 'Not set yet'; mn(); f.channel.onchange = mn;
  $('[data-copy=amt]').onclick = () => navigator.clipboard.writeText(f.amount.value);
  f.onsubmit = async e => { e.preventDefault(); const b = $('.btn:last-child', f); b.disabled = true; try { const d = { channel: L(f.channel.value), amount: +f.amount.value, account: f.account.value, trxId: f.trx.value.trim(), status: 'Pending' }; const id = await addTx(me.uid, { type: 'deposit', ...d }); await set(ref(dbA, 'payments/' + id), { uid: me.uid, name: me.name, type: 'deposit', ...d, at: Date.now() }); toast('Request sent. Your balance updates once it is approved.', 'ok'); nav('profile/wallet'); } catch (er) { toast(er.message, 'er'); b.disabled = false; } };
}
async function withdraw() {
  const S = (await val(dbA, 'settings/payment')) || {}, chs = ['bkash', 'nagad'].filter(c => S[c]?.open !== false), L = c => c[0].toUpperCase() + c.slice(1);
  if (S.withdrawOpen === false || !chs.length) return closed('Withdrawals are closed');
  view.innerHTML = `<div class="wrap narrow"><h2>Withdraw</h2><form class="card" id="f" style="margin-top:16px"><label>Amount (BDT)</label><input name="amount" type="number" min="50" required><label>Channel</label><select name="channel">${chs.map(c => `<option>${L(c)}</option>`).join('')}</select><label>Your account number</label><input name="account" required pattern="[0-9]{10,15}" inputmode="numeric"><button class="btn" style="width:100%;margin-top:18px">Request withdrawal</button></form></div>`;
  $('#f').onsubmit = async e => { e.preventDefault(); const f = e.target, amount = +f.amount.value, b = $('.btn', f); b.disabled = true; try { const r = await runTransaction(ref(dbA, `wallets/${me.uid}/balance`), c => c === null ? 0 : c >= amount ? c - amount : undefined); if (!r.committed) throw new Error('Not enough balance.'); const d = { channel: f.channel.value, amount, account: f.account.value, status: 'Pending' }; const id = await addTx(me.uid, { type: 'withdraw', ...d }); await set(ref(dbA, 'payments/' + id), { uid: me.uid, name: me.name, type: 'withdraw', ...d, at: Date.now() }); toast('Withdrawal requested.', 'ok'); nav('profile/wallet'); } catch (er) { toast(er.message, 'er'); b.disabled = false; } };
}

/* ---------- ticket ---------- */
async function ticket(tid) {
  const t = { id: tid, ...await val(dbB, `${TB}/${tid}`) }, pl = t.players?.[me.uid];
  if (!pl) { view.innerHTML = '<div class="wrap"><h2>No ticket</h2><p class="mut">You have not joined this tournament.</p></div>'; return; }
  view.innerHTML = `<div class="wrap" style="text-align:center"><h2>Your Ticket</h2><canvas id="tk" width="1000" height="440" style="max-width:100%;border-radius:20px;margin:20px 0"></canvas><br><button class="btn" id="dl">Download PNG</button></div>`;
  const c = $('#tk'), x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 1000, 440); gr.addColorStop(0, '#0a1a38'); gr.addColorStop(1, '#0f4a2c');
  x.fillStyle = gr; x.beginPath(); x.roundRect(0, 0, 1000, 440, 28); x.fill();
  x.strokeStyle = '#ffffff22'; x.lineWidth = 3; x.setLineDash([10, 10]); x.beginPath(); x.moveTo(700, 24); x.lineTo(700, 416); x.stroke(); x.setLineDash([]);
  x.fillStyle = '#ffb020'; x.font = '800 40px "Barlow Condensed",sans-serif'; x.fillText('CROSS BALL', 40, 70);
  x.fillStyle = '#eaf0ff'; x.font = '800 54px "Barlow Condensed",sans-serif'; x.fillText(t.name.slice(0, 26), 40, 150);
  x.font = '500 24px Barlow,sans-serif'; x.fillStyle = '#9fb2d8';
  [['League', t.league?.name || '—'], ['Tournament ID', t.id], ['Starts', fmtD(t.startDate)], ['Entry fee', BDT(t.entryFee).replace('৳', 'BDT ')]].forEach(([k, v], i) => { x.fillText(k, 40, 215 + i * 50); x.fillStyle = '#fff'; x.fillText(String(v), 240, 215 + i * 50); x.fillStyle = '#9fb2d8'; });
  x.textAlign = 'center'; x.fillStyle = '#ffb020'; x.beginPath(); x.arc(850, 120, 56, 0, 7); x.fill(); x.fillStyle = '#1a1200'; x.font = '800 48px "Barlow Condensed"'; x.fillText(ini(me.name), 850, 138);
  x.fillStyle = '#fff'; x.font = '700 26px Barlow'; x.fillText(me.name.slice(0, 18), 850, 215); x.fillStyle = '#9fb2d8'; x.font = '500 20px Barlow'; x.fillText('YOUR TEAM', 850, 280); x.fillStyle = '#4ee08a'; x.font = '800 40px "Barlow Condensed"'; x.fillText(pl.team.slice(0, 16), 850, 330);
  $('#dl').onclick = () => Object.assign(document.createElement('a'), { href: c.toDataURL('image/png'), download: `crossball-ticket-${t.id}.png` }).click();
}

/* ---------- result submission ---------- */
async function submitPage(tid, mid) {
  const t = { id: tid, ...await val(dbB, `${TB}/${tid}`) }, m = t.matches?.[mid], pl = t.players?.[me.uid];
  if (!m || !pl || ![m.a, m.b].includes(me.uid)) { view.innerHTML = '<div class="wrap"><h2>Match not found</h2></div>'; return; }
  if (m.sub?.[me.uid]) { view.innerHTML = '<div class="wrap"><h2>Already submitted</h2><a class="btn" href="#/profile/matches">Back to matches</a></div>'; return; }
  const opponent = t.players[m.a === me.uid ? m.b : m.a];
  if (!opponent) { view.innerHTML = '<div class="wrap"><h2>Match opponent unavailable</h2><p class="mut">Ask an admin to check this fixture before submitting.</p></div>'; return; }
  view.innerHTML = `<div class="wrap narrow"><h2>Submit Result</h2><p class="mut">Your screenshot must show both teams in this fixture:</p><div class="match-pair submit-pair"><div class="match-team">${teamMark(pl, 38)}<b>${esc(pl.team)}</b></div><span class="match-vs">VS</span><div class="match-team">${teamMark(opponent, 38)}<b>${esc(opponent.team)}</b></div></div><label class="drop card" id="dz" style="margin-top:18px;display:block">Tap to choose a screenshot<input type="file" id="f" accept="image/*" hidden></label><div id="st" style="margin-top:18px"></div></div>`;
  const st = $('#st'), prog = (txt, p) => st.innerHTML = `<p>${txt} ${Math.round(p)}%</p><div class="bar"><i style="width:${p}%"></i></div>`;
  $('#f').onchange = async e => {
    const f = e.target.files[0]; if (!f) return; $('#dz').classList.add('lock');
    try {
      st.innerHTML = '<p>Checking both fixture team names and reading match stats…</p><div class="bar"><i style="width:0%"></i></div>';
      const rec = await extract(f, pl.team, opponent.team, p => prog('Checking screenshot', p * 100));
      if (rec.error) { $('#dz').classList.remove('lock'); st.innerHTML = `<p class="er"><b>Screenshot not accepted.</b> ${esc(OCR_ERRORS[rec.error])}</p>`; e.target.value = ''; return; }
      const url = await upload(f, p => prog('Uploading verified screenshot', p), { uid: me.uid, kind: 'match', tid, mid });
      st.innerHTML = `<div class="card"><h3>Extracted result <span class="pill verified">locked</span></h3><p class="mut">Fix any misread number before confirming.</p><div class="scroll"><table><tr><th>Stat</th><th>You</th><th>Opponent</th></tr>${KEYS.map(k => `<tr><td>${SL[k] || k}</td><td><input data-s="mine.${k}" type="number" min="0" value="${rec.mine[k]}" style="width:90px"></td><td><input data-s="theirs.${k}" type="number" min="0" value="${rec.theirs[k]}" style="width:90px"></td></tr>`).join('')}</table></div><button class="btn" id="ok" style="margin-top:16px">Confirm &amp; submit</button></div>`;
      $('#ok').onclick = async ev => { ev.target.disabled = true; $$('[data-s]', st).forEach(i => { const [s, k] = i.dataset.s.split('.'); rec[s][k] = Math.max(0, +i.value || 0); }); await set(ref(dbB, `${TB}/${tid}/matches/${mid}/sub/${me.uid}`), { ...rec, shot: url, at: Date.now() }); await settle(tid, mid); toast('Result submitted', 'ok'); nav('profile/matches'); };
    } catch (er) { toast(er.message, 'er'); $('#dz').classList.remove('lock'); st.innerHTML = ''; }
  };
}
/* ---------- chrome + router ---------- */
const LINKS = [['', 'Home'], ['tournaments', 'Tournaments'], ['ongoing', 'Ongoing'], ['ranking', 'Ranking'], ['about', 'About']];
function renderChrome() {
  const cur = location.hash.slice(2).split(/[/?]/)[0];
  $('#top').innerHTML = `<a href="#/" class="logo">${LOGO ? `<img src="${LOGO}" alt="">` : ''}Cross<b>Ball</b></a><button id="burger" aria-label="Menu" aria-expanded="false">☰</button><nav id="nv">${LINKS.map(([h, l]) => `<a href="#/${h}" class="${cur === h ? 'on' : ''}">${l}</a>`).join('')}${me ? `<a href="#/profile" class="${cur === 'profile' ? 'on' : ''}">${esc(me.name.split(' ')[0])}</a><a href="#" id="lo">Logout</a>` : '<a class="cta" href="#/login">Login / Sign up</a>'}</nav>`;
  $('#burger').onclick = () => { const o = $('#nv').classList.toggle('open'); $('#burger').setAttribute('aria-expanded', o); };
  $('#nv').onclick = e => { if (e.target.id === 'lo') { e.preventDefault(); sess.set(null); me = null; renderChrome(); nav(''); } $('#nv').classList.remove('open'); };
  $('#foot').textContent = '© ' + new Date().getFullYear() + ' Cross Ball';
}
const needLogin = new Set(['profile', 'deposit', 'withdraw', 'submit', 'ticket']);
async function route() {
  cleanups.forEach(f => f()); cleanups = []; scrollTo(0, 0); tok++;
  const [path, qs] = location.hash.slice(2).split('?'), [seg, a, b] = path.split('/'), q = new URLSearchParams(qs || '');
  renderChrome();
  if (needLogin.has(seg) && !authReady) { view.innerHTML = '<div class="wrap"><p class="mut">Loading account…</p></div>'; return; }
  if (needLogin.has(seg) && !me) { sessionStorage.cb_next = location.hash; return nav('login'); }
  try {
    ({ '': home, tournaments, ongoing: () => ongoing(a), ranking, about, login: loginPage, u: () => pubProfile(a), profile: () => profile(a || 'general'), deposit: () => deposit(q), withdraw, ticket: () => ticket(a), submit: () => submitPage(a, b) }[seg] || home)();
  } catch (er) { console.error(er); view.innerHTML = `<div class="wrap"><h2>Something went wrong</h2><p class="mut">${esc(er.message)}</p></div>`; }
}
/* parallax, pinned scene, tilt */
function scrollFx() {
  const y = scrollY, h = innerHeight, ov = $('.hero .ov');
  if (ov) { const k = Math.min(1, y / h); ov.style.transform = `translate3d(0,${y * .28}px,0)`; ov.style.opacity = Math.max(0, 1 - k * 1.25); }
  const sc = $('#scene'); if (sc) {
    const r = sc.getBoundingClientRect(), p = Math.min(1, Math.max(0, -r.top / (r.height - h))); sc.style.setProperty('--p', p.toFixed(4));
    const st = $$('.step', sc); st.forEach((n, i) => { const o = Math.max(0, 1 - Math.abs(p * st.length - (i + .5)) * 1.5); n.style.opacity = o; n.style.transform = `translate3d(0,${(1 - o) * 40 * (p * st.length > i + .5 ? -1 : 1)}px,0) scale(${.94 + o * .06})`; });
    const b = $('.prog i', sc); if (b) b.style.width = p * 100 + '%';
  }
}
let ticking = false;
addEventListener('scroll', () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { scrollFx(); ticking = false; }); }, { passive: true });
addEventListener('pointermove', e => { const d = document.documentElement.style; d.setProperty('--mx', (e.clientX / innerWidth - .5).toFixed(3)); d.setProperty('--my', (e.clientY / innerHeight - .5).toFixed(3)); }, { passive: true });
document.addEventListener('pointermove', e => { const c = e.target.closest?.('.tilt'); if (!c || matchMedia('(pointer:coarse)').matches) return; const r = c.getBoundingClientRect(); c.style.transform = `perspective(800px) rotateY(${((e.clientX - r.left) / r.width - .5) * 8}deg) rotateX(${(.5 - (e.clientY - r.top) / r.height) * 8}deg)`; c.onpointerleave = () => c.style.transform = ''; });
document.addEventListener('click', e => {
  const j = e.target.closest('[data-join]'); if (j) joinFlow(j.dataset.join);
  const r = e.target.closest('.rank'); if (r && !e.target.closest('a')) { const was = r.classList.contains('show'); $$('.rank.show').forEach(x => x.classList.remove('show')); if (!was) r.classList.add('show'); }
  const c = e.target.closest('[data-copy]'); if (c && c.dataset.copy !== 'amt') navigator.clipboard.writeText($('#' + c.dataset.copy).value).then(() => toast('Copied', 'ok'));
});
addEventListener('hashchange', route);
stylesReady.then(() => {
  route();
  loadMe().then(() => {
    authReady = true; renderChrome();
    if (needLogin.has(location.hash.slice(2).split(/[/?]/)[0])) route();
  }).catch(er => {
    authReady = true; renderChrome();
    if (needLogin.has(location.hash.slice(2).split(/[/?]/)[0])) route();
    console.error('Could not load the signed-in profile.', er);
  });
}).catch(er => { console.error('Could not load the app styles.', er); route(); });
