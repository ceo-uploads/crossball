import { dbB, dbC, ref, get, update, runTransaction, KEYS, blankRank } from './firebase.js';
export const TB = 'Tournament_Information/tournaments';
const LAB = [['shotsOn', /on target/], ['passesOk', /success|accura|complet/], ['shots', /shot/], ['passes', /pass/], ['fouls', /foul/], ['offsides', /offside/], ['corners', /corner/], ['crosses', /cross/], ['interceptions', /intercept/], ['tackles', /tackle/], ['saves', /save/]];

const nameTokens = name => String(name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .split(/[^a-z0-9]+/).filter(token => token.length >= 3 && !['the', 'club', 'team'].includes(token));
const wordMatches = (word, token) => word.length >= 3 && (word.startsWith(token.slice(0, 4)) || token.startsWith(word.slice(0, 4)));

const findTeamWords = (words, name) => {
  const tokens = nameTokens(name);
  if (!tokens.length) return null;
  const matches = tokens.map(token => words.find(word => wordMatches(
    String(word.text || word).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''),
    token,
  )));
  return matches.every(Boolean) ? matches : null;
};
export const findTeamName = (words, name) => findTeamWords(words, name)?.[0] || null;
export const OCR_ERRORS = {
  teams: 'Could not read both team names. Make sure the screenshot shows this exact fixture.',
  score: 'Both team names were recognized, but the final score was not clear. Keep the full score visible.',
  stats: 'The team names and score were recognized, but too few match statistics were readable. Upload the post-match stats screen.',
};
const wordCenter = words => words.reduce((sum, word) => sum + (word.bbox.x0 + word.bbox.x1) / 2, 0) / words.length;
const readScore = (words, teamWords, opponentWords) => {
  const [leftTeam, rightTeam] = [teamWords, opponentWords].sort((a, b) => wordCenter(a) - wordCenter(b));
  const leftEdge = Math.max(...leftTeam.map(word => word.bbox.x1)), rightEdge = Math.min(...rightTeam.map(word => word.bbox.x0));
  const headerWords = [...leftTeam, ...rightTeam], centerY = headerWords.reduce((sum, word) => sum + (word.bbox.y0 + word.bbox.y1) / 2, 0) / headerWords.length;
  const lineHeight = Math.max(...headerWords.map(word => word.bbox.y1 - word.bbox.y0));
  const scoreWords = words.filter(word => word.bbox.x0 >= leftEdge && word.bbox.x1 <= rightEdge
    && word.bbox.y1 > centerY - lineHeight && word.bbox.y0 < centerY + lineHeight).sort((a, b) => a.bbox.x0 - b.bbox.x0);
  const goals = scoreWords.map(({ text }) => {
    const cleaned = text.toUpperCase().replace(/[\])}|;:.,]/g, '');
    if (/^\d{1,2}$/.test(cleaned)) return Number(cleaned);
    if (/^(?:B=|[ODQ])$/.test(cleaned)) return 0;
    return null;
  }).filter(goal => goal !== null);
  return goals.length === 2 ? goals : null;
};

// Validates both fixture teams before extracting the two-sided match statistics.
export async function extract(file, team, opponent, onp = () => {}) {
  const Tesseract = (await import('tesseract.js')).default;
  const { data } = await Tesseract.recognize(file, 'eng', { logger: m => m.status === 'recognizing text' && onp(m.progress) });
  const teamWords = findTeamWords(data.words, team), opponentWords = findTeamWords(data.words, opponent);
  if (!teamWords || !opponentWords) return { error: 'teams' };
  const score = readScore(data.words, teamWords, opponentWords);
  if (!score) return { error: 'score' };
  const W = (await createImageBitmap(file)).width;
  const left = wordCenter(teamWords) < W / 2, L = { goals: score[0] }, R = { goals: score[1] };
  if (wordCenter(teamWords) > wordCenter(opponentWords)) [L.goals, R.goals] = [R.goals, L.goals];
  for (const ln of data.lines.map(l => l.text.toLowerCase())) {
    const n = (ln.match(/\d+/g) || []).map(Number); if (n.length < 2) continue;
    const lab = LAB.find(([, re]) => re.test(ln.replace(/[\d%.\s]+/g, ' '))); if (!lab || lab[0] in L) continue;
    L[lab[0]] = n[0]; R[lab[0]] = n[1];
  }
  if (KEYS.filter(k => k in L).length < 6) return { error: 'stats' };
  const fix = o => Object.fromEntries(KEYS.map(k => [k, o[k] ?? 0]));
  return left ? { mine: fix(L), theirs: fix(R) } : { mine: fix(R), theirs: fix(L) };
}

export const applyStats = (uid, mine, theirs, s = 1) => runTransaction(ref(dbC, 'ranking/' + uid), r => {
  r = r || blankRank(); KEYS.forEach(k => r[k] = (r[k] || 0) + s * (mine[k] || 0));
  r.conceded = (r.conceded || 0) + s * theirs.goals; r.played = (r.played || 0) + s;
  const f = mine.goals > theirs.goals ? 'won' : mine.goals < theirs.goals ? 'lost' : 'draw'; r[f] = (r[f] || 0) + s;
  r.points = r.goals - r.conceded; return r;
});
const site = (k, d) => runTransaction(ref(dbB, 'Site_information/' + k), c => Math.max(0, (c || 0) + d));

// Undo the ranking effect of a verified match (used before an admin edit).
export async function revertMatch(tid, mid) {
  const mr = ref(dbB, `${TB}/${tid}/matches/${mid}`), m = (await get(mr)).val();
  if (!m || m.status !== 'verified' || m.forfeit || !m.sub?.[m.a] || !m.sub?.[m.b]) return;
  const A = m.sub[m.a], B = m.sub[m.b];
  await Promise.all([applyStats(m.a, A.mine, A.theirs, -1), applyStats(m.b, B.mine, B.theirs, -1), site('totalMatches', -1), site('totalGoals', -(A.mine.goals + B.mine.goals))]);
  await update(mr, { status: 'submitted', ga: null, gb: null });
}

// Compare both submissions; verify (and update rankings) or send both players back with the mismatching fields.
export async function settle(tid, mid) {
  const mr = ref(dbB, `${TB}/${tid}/matches/${mid}`), m = (await get(mr)).val(), A = m.sub?.[m.a], B = m.sub?.[m.b];
  if (m.status === 'verified') return;
  await update(mr, { status: 'submitted' }); if (!A || !B) return;
  const diff = KEYS.filter(k => A.mine[k] !== B.theirs[k] || A.theirs[k] !== B.mine[k]);
  if (diff.length) return update(mr, { status: 'available', mismatch: diff, sub: null, mismatchLog: { A, B, at: Date.now() } });
  const lock = await runTransaction(ref(dbB, `${TB}/${tid}/matches/${mid}/status`), c => c === 'verified' ? undefined : 'verified'); if (!lock.committed) return;
  await update(mr, { ga: A.mine.goals, gb: B.mine.goals, mismatch: null });
  await Promise.all([applyStats(m.a, A.mine, A.theirs), applyStats(m.b, B.mine, B.theirs), site('totalMatches', 1), site('totalGoals', A.mine.goals + B.mine.goals)]);
}
