// 정기 모임 시간 변경(wkRetimeDoc) 검증: app.js 에서 /*RETIME-BEGIN*/ … /*RETIME-END*/ 구간과 그 함수가 쓰는 한 줄짜리 도우미(toMin·maxSlots·wkHours·wkCleanCourtNames)를 그대로 꺼내 실행한다
// 사용: node tools/test_retime.js
const fs = require('fs'); const vm = require('vm'); const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8'); const lines = src.split('\n');
const lineOf = (prefix) => { const hit = lines.filter((l) => l.startsWith(prefix)); if (hit.length !== 1) throw new Error(`도우미를 찾지 못함: ${prefix} (${hit.length})`); return hit[0]; };
const a = src.indexOf('/*RETIME-BEGIN*/'), b = src.indexOf('/*RETIME-END*/'); if (a < 0 || b < a) throw new Error('RETIME 표식이 없습니다');
const code = [lineOf('  const toMinCache = new Map(); const toMin ='), lineOf('  function maxSlots(s) {'), lineOf('  function wkHours(s) {'), lineOf('  const wkCleanCourtNames ='), src.slice(a, b), 'globalThis.__R = wkRetimeDoc;'].join('\n');
const ctx = vm.createContext({}); vm.runInContext(code, ctx, { filename: 'retime-extract.js' }); const R = ctx.__R;

const results = []; const t = (name, ok) => results.push([name, !!ok]); const J = (x) => JSON.stringify(x);
const M = (slot, court, n = 0) => ({ id: `s${slot}c${court}`, slot, court, aIds: [`p:a${slot}${court}${n}`, `p:b${slot}${court}`], bIds: [`p:c${slot}${court}`, `p:d${slot}${court}`] });
const mk = (over = {}) => ({ v: 1, id: '2099-01-03', date: '2099-01-03', status: 'open', rev: 7, memo: { keep: ['me', 1] },
  settings: { startTime: '18:00', endTime: '20:00', matchMinutes: 30, breakMinutes: 0, courts: 2, minWomenDoubles: 1, extra: 'x', ...(over.settings || {}) },
  attendance: { p000001: { n: '홍길동', g: 'M', from: '18:00', until: '20:00' }, p000002: { n: '김철수', g: 'M', from: '17:00', until: '23:30', y: true }, 'g:abc': { n: '이영희', g: 'F', from: '18:30', until: '19:30', guest: true, lv: 3 } },
  schedule: over.schedule === undefined ? { seed: 5, gen: 2, fromSlot: 1, inputHash: 'abc~fm', at: '2099-01-01T00:00:00.000Z', by: 'p000001', note: 'n', matches: [M(0, 1), M(0, 2), M(1, 1), M(1, 2), M(2, 1), M(2, 2), M(3, 1), M(3, 2)] } : over.schedule,
  done: over.done || { s0c1: true, s1c1: true, s3c2: true }, results: over.results || { s0c1: { a: 6, b: 3 }, s1c1: { a: 4, b: 6 }, s3c1: { a: 1, b: 6 } }, createdAt: '2099-01-01T00:00:00.000Z' });
const ids = (r) => r.doc.schedule.matches.map((m) => m.id).join(',');

{ // 종료만 늦춤
  const d = mk(), before = J(d); const r = R(d, '18:00', '22:00');
  t('extend end: ok, nothing dropped', r.doc && r.dropped.length === 0 && r.droppedPlayed === 0 && r.shift === 0);
  t('extend end: settings', r.doc.settings.startTime === '18:00' && r.doc.settings.endTime === '22:00' && r.doc.settings.extra === 'x' && r.doc.settings.courts === 2);
  t('extend end: schedule/done/results verbatim', J(r.doc.schedule) === J(d.schedule) && J(r.doc.done) === J(d.done) && J(r.doc.results) === J(d.results));
  t('extend end: rev+1, updatedAt', r.doc.rev === 8 && typeof r.doc.updatedAt === 'string' && !isNaN(Date.parse(r.doc.updatedAt)));
  t('attendance untouched', J(r.doc.attendance) === J(d.attendance));
  t('unknown fields untouched', J(r.doc.memo) === J(d.memo) && r.doc.createdAt === d.createdAt && r.doc.schedule.note === 'n' && r.doc.schedule.inputHash === 'abc~fm' && r.doc.schedule.seed === 5 && r.doc.schedule.gen === 2 && r.doc.status === 'open' && r.doc.id === d.id);
  t('input doc not mutated', J(d) === before && r.doc !== d && r.doc.schedule !== d.schedule);
}
{ // 종료를 당김 → 뒤 시간대 탈락
  const d = mk(), before = J(d); const r = R(d, '18:00', '19:00');
  t('shorten end: drops slots 2,3', r.doc && ids(r) === 's0c1,s0c2,s1c1,s1c2' && r.dropped.map((m) => m.id).join(',') === 's2c1,s2c2,s3c1,s3c2');
  t('shorten end: droppedPlayed counts done or score', r.droppedPlayed === 2); // s3c2(완료) · s3c1(점수)
  t('shorten end: done/results cleaned', J(r.doc.done) === J({ s0c1: true, s1c1: true }) && J(r.doc.results) === J({ s0c1: { a: 6, b: 3 }, s1c1: { a: 4, b: 6 } }));
  t('shorten end: fromSlot kept', r.doc.schedule.fromSlot === 1);
  t('shorten end: input not mutated', J(d) === before);
  const all = R(mk({ schedule: { seed: 1, gen: 1, fromSlot: 0, inputHash: 'h', matches: [M(3, 1)] }, done: { s3c1: true }, results: {} }), '18:00', '19:00');
  t('all matches dropped → schedule null, done empty', all.doc && all.doc.schedule === null && J(all.doc.done) === '{}' && all.dropped.length === 1 && all.droppedPlayed === 1);
}
{ // 시작을 당김 (1시간 = 2칸): id·완료·점수가 함께 이동, 서로 덮어쓰지 않는다
  const d = mk(), before = J(d); const r = R(d, '17:00', '20:00');
  t('earlier start: shift 2, ids remapped', r.doc && r.shift === 2 && r.dropped.length === 0 && ids(r) === 's2c1,s2c2,s3c1,s3c2,s4c1,s4c2,s5c1,s5c2');
  t('earlier start: players follow their match', r.doc.schedule.matches.every((m, i) => J(m.aIds) === J(d.schedule.matches[i].aIds) && J(m.bIds) === J(d.schedule.matches[i].bIds) && m.court === d.schedule.matches[i].court && m.slot === d.schedule.matches[i].slot + 2));
  t('earlier start: done remapped without collision', J(Object.keys(r.doc.done).sort()) === J(['s2c1', 's3c1', 's5c2']));
  t('earlier start: results remapped without collision', J(r.doc.results.s2c1) === J({ a: 6, b: 3 }) && J(r.doc.results.s3c1) === J({ a: 4, b: 6 }) && J(r.doc.results.s5c1) === J({ a: 1, b: 6 }) && Object.keys(r.doc.results).length === 3);
  t('earlier start: fromSlot shifted', r.doc.schedule.fromSlot === 3);
  t('earlier start: input not mutated', J(d) === before);
  // 옮긴 id 가 다른 경기의 옛 id 와 겹치는 경우 (s0→s1, s1→s2 …): 값이 섞이지 않아야 한다
  const c = R(mk({ done: { s0c1: true }, results: { s0c1: { a: 6, b: 0 }, s1c1: { a: 0, b: 6 }, s2c1: { a: 5, b: 5 } } }), '17:30', '20:00');
  t('overlapping remap is collision-safe', c.doc && c.shift === 1 && J(c.doc.done) === J({ s1c1: true }) && J(c.doc.results) === J({ s1c1: { a: 6, b: 0 }, s2c1: { a: 0, b: 6 }, s3c1: { a: 5, b: 5 } }));
  t('ids unique after remap', new Set(c.doc.schedule.matches.map((m) => m.id)).size === 8 && c.doc.schedule.matches.every((m) => m.id === `s${m.slot}c${m.court}`));
}
{ // 시작을 늦춤 → 앞 시간대 탈락
  const d = mk(); const r = R(d, '19:00', '20:00');
  t('later start: first two slots dropped, rest renumbered', r.doc && r.shift === -2 && ids(r) === 's0c1,s0c2,s1c1,s1c2' && r.dropped.map((m) => m.id).join(',') === 's0c1,s0c2,s1c1,s1c2');
  t('later start: kept matches are the old slots 2,3', J(r.doc.schedule.matches[0].aIds) === J(d.schedule.matches[4].aIds) && J(r.doc.schedule.matches[3].aIds) === J(d.schedule.matches[7].aIds));
  t('later start: done/results of dropped removed, kept remapped', J(r.doc.done) === J({ s1c2: true }) && J(r.doc.results) === J({ s1c1: { a: 1, b: 6 } }) && r.droppedPlayed === 2);
  t('later start: fromSlot clamped at 0', r.doc.schedule.fromSlot === 0);
  const both = R(d, '18:30', '21:00'); // 시작·종료를 따로 함께
  t('start later + end later together', both.doc && both.shift === -1 && both.dropped.length === 2 && ids(both) === 's0c1,s0c2,s1c1,s1c2,s2c1,s2c2' && both.doc.settings.startTime === '18:30' && both.doc.settings.endTime === '21:00');
}
{ // 단위가 안 맞는 시작
  const r = R(mk(), '18:10', '20:00'); t('non-multiple start with schedule → error', !r.doc && /30분 단위/.test(r.error || ''));
  const br = R(mk({ settings: { breakMinutes: 10 } }), '17:30', '20:00'); t('step = match + break (40분)', !br.doc && /40분 단위/.test(br.error || ''));
  const ok = R(mk({ settings: { breakMinutes: 10 } }), '17:20', '20:00'); t('step 40 multiple ok', ok.doc && ok.shift === 1);
}
{ // 대진이 없으면 시작 자유
  const d = mk({ schedule: null, done: {}, results: {} }); const r = R(d, '18:10', '20:05');
  t('no schedule: free start', r.doc && r.doc.settings.startTime === '18:10' && r.doc.settings.endTime === '20:05' && r.doc.schedule === null && r.dropped.length === 0 && J(r.doc.attendance) === J(d.attendance));
  const e = R(mk({ schedule: { seed: 1, gen: 1, fromSlot: 0, inputHash: 'h', matches: [] } }), '18:10', '20:00'); t('empty schedule: free start, schedule kept', e.doc && J(e.doc.schedule.matches) === '[]');
}
{ // 검증
  t('bad HH:MM', !!R(mk(), '1800', '20:00').error && !!R(mk(), '18:00', '25:00').error && !!R(mk(), '', '').error);
  t('start >= end', !!R(mk(), '20:00', '20:00').error && !!R(mk(), '21:00', '20:00').error);
  t('no slot fits', !!R(mk({ schedule: null }), '18:00', '18:20').error);
  const u = R(mk(), '18:00', '20:00'); t('unchanged → no doc', u.unchanged === true && !u.doc && !u.error);
  t('tour doc refused', !!R({ ...mk(), tour: { name: '대회' } }, '18:00', '21:00').error);
  t('null doc', !!R(null, '18:00', '21:00').error);
}
{ // 시간대별 코트 수·번호
  const st = { startTime: '18:00', endTime: '22:00', courts: 3, courtsByHour: { 18: 2, 19: 2, 20: 3, 21: 3 }, courtNamesByHour: { 18: ['5', '7'], 19: ['5', '7'], 20: ['5', '7', '9'], 21: ['5', '7', '9'] } };
  const d = mk({ settings: st, schedule: null, done: {}, results: {} });
  const snap = J(d);
  let r = R(d, '17:00', '23:00');
  t('courtsByHour: new hours copy nearest', J(r.doc.settings.courtsByHour) === J({ 17: 2, 18: 2, 19: 2, 20: 3, 21: 3, 22: 3 }) && r.doc.settings.courts === 3);
  t('courtNamesByHour: new hours copy nearest', J(r.doc.settings.courtNamesByHour) === J({ 17: ['5', '7'], 18: ['5', '7'], 19: ['5', '7'], 20: ['5', '7', '9'], 21: ['5', '7', '9'], 22: ['5', '7', '9'] }) && !('courtNames' in r.doc.settings));
  r = R(d, '19:00', '21:00');
  t('courtsByHour: hours outside dropped', J(r.doc.settings.courtsByHour) === J({ 19: 2, 20: 3 }) && r.doc.settings.courts === 3 && J(r.doc.settings.courtNamesByHour) === J({ 19: ['5', '7'], 20: ['5', '7', '9'] }));
  r = R(d, '18:00', '20:00');
  t('all hours equal → courtsByHour omitted, courts = that value', !('courtsByHour' in r.doc.settings) && r.doc.settings.courts === 2);
  t('all hours equal → common courtNames', !('courtNamesByHour' in r.doc.settings) && J(r.doc.settings.courtNames) === J(['5', '7']));
  r = R(d, '20:00', '22:00');
  t('later half only → 3 courts, common names', !('courtsByHour' in r.doc.settings) && r.doc.settings.courts === 3 && J(r.doc.settings.courtNames) === J(['5', '7', '9']));
  t('by-hour: input not mutated', J(d) === snap);
  const plain = R(mk({ settings: { courtNames: ['3', '4'] }, schedule: null }), '17:00', '21:00');
  t('plain courts/courtNames untouched', plain.doc.settings.courts === 2 && J(plain.doc.settings.courtNames) === J(['3', '4']) && !('courtsByHour' in plain.doc.settings) && !('courtNamesByHour' in plain.doc.settings));
  const z = R(mk({ settings: { startTime: '18:00', endTime: '22:00', courts: 2, courtsByHour: { 18: 2, 19: 2, 20: 0, 21: 0 } }, schedule: null }), '20:00', '22:00');
  t('only zero-court hours left → error', !!z.error);
}
{ // 정시가 아닌 시각(30분): slot 이 실제로 찾는 시(時) = floor(slot 시작 / 60) 의 값이 바뀌지 않아야 한다
  const cnt = (st, i) => { const h = String(Math.floor((+st.startTime.slice(0, 2) * 60 + +st.startTime.slice(3) + i * 30) / 60)); const v = st.courtsByHour && st.courtsByHour[h]; return Number.isInteger(v) ? v : st.courts; }; // courtsAtSlot 과 같은 조회
  const nm = (st, i) => { const h = String(Math.floor((+st.startTime.slice(0, 2) * 60 + +st.startTime.slice(3) + i * 30) / 60)); return (st.courtNamesByHour && st.courtNamesByHour[h]) || st.courtNames || null; };
  const A = { startTime: '18:00', endTime: '21:00', courts: 3, courtsByHour: { 18: 2, 19: 3, 20: 3 }, courtNamesByHour: { 18: ['5', '7'], 19: ['5', '7', '9'], 20: ['5', '7', '9'] } };
  let r = R(mk({ settings: A, schedule: null }), '18:00', '19:30');
  t('half-hour end: partial hour keeps its count', r.doc && [0, 1, 2].map((i) => cnt(r.doc.settings, i)).join() === '2,2,3' && r.doc.settings.courts === 3);
  t('half-hour end: partial hour keeps its court names', J(nm(r.doc.settings, 0)) === J(['5', '7']) && J(nm(r.doc.settings, 2)) === J(['5', '7', '9']));
  const B = { startTime: '18:00', endTime: '21:00', courts: 3, courtsByHour: { 18: 1, 19: 3, 20: 3 }, courtNamesByHour: { 18: ['5'], 19: ['5', '7', '9'], 20: ['5', '7', '9'] } };
  r = R(mk({ settings: B, schedule: null }), '18:30', '21:00');
  t('half-hour start: 18:30 slot stays 1 court / name 5', r.doc && cnt(r.doc.settings, 0) === 1 && cnt(r.doc.settings, 1) === 3 && J(nm(r.doc.settings, 0)) === J(['5']));
  r = R(mk({ settings: B, schedule: null }), '18:00', '18:30');
  t('end 18:30: single slot keeps 1 court', r.doc && cnt(r.doc.settings, 0) === 1 && r.doc.settings.courts === 1 && J(nm(r.doc.settings, 0)) === J(['5']));
  r = R(mk({ settings: B, schedule: null }), '17:30', '21:00');
  t('start 17:30: new half hour copies nearest (18시)', r.doc && cnt(r.doc.settings, 0) === 1 && cnt(r.doc.settings, 1) === 1 && cnt(r.doc.settings, 3) === 3 && J(nm(r.doc.settings, 0)) === J(['5']));
  const C = { startTime: '18:00', endTime: '22:00', courts: 3, courtsByHour: { 18: 3, 19: 3, 20: 1, 21: 1 } };
  r = R(mk({ settings: C, schedule: null }), '18:00', '22:30');
  t('end 22:30: new 22:00 slot copies previous hour (1)', r.doc && cnt(r.doc.settings, 8) === 1 && cnt(r.doc.settings, 0) === 3);
  const D = { startTime: '18:00', endTime: '22:00', courts: 2, courtsByHour: { 18: 1, 19: 2, 20: 2, 21: 1 } };
  r = R(mk({ settings: D, schedule: null }), '18:30', '21:30');
  t('18:30~21:30: both partial ends keep 1 court', r.doc && [0, 1, 4, 5].map((i) => cnt(r.doc.settings, i)).join() === '1,2,2,1');
  const Z = { startTime: '18:00', endTime: '22:00', courts: 3, courtsByHour: { 18: 0, 19: 0, 20: 3, 21: 3 } };
  r = R(mk({ settings: Z, schedule: null }), '18:30', '22:00');
  t('zero-court hour stays zero after 18:30 start', r.doc && cnt(r.doc.settings, 0) === 0 && cnt(r.doc.settings, 3) === 3);
  // 대진이 있을 때: 남은 경기의 코트 번호가 설정 범위 안에 있고 라벨이 그대로
  r = R(mk({ settings: A, schedule: { seed: 1, gen: 1, fromSlot: 0, inputHash: 'h', matches: [M(0, 1), M(2, 3), M(4, 1)] }, done: {}, results: {} }), '18:00', '19:30');
  t('with schedule: s2c3 kept and its court still exists/labelled 9', r.doc && ids(r) === 's0c1,s2c3' && cnt(r.doc.settings, 2) === 3 && nm(r.doc.settings, 2)[2] === '9');
  // 공통 번호(courtNames)와 시간대별 번호가 함께 있으면 접지 않는다 (공통 번호를 덮어쓰지 않게)
  r = R(mk({ settings: { courtNames: ['1', '2'], courtNamesByHour: { 18: ['5', '7'], 19: ['5', '7'] } }, schedule: null }), '18:00', '21:00');
  t('both name kinds present → courtNames not overwritten', r.doc && J(r.doc.settings.courtNames) === J(['1', '2']) && J(r.doc.settings.courtNamesByHour) === J({ 18: ['5', '7'], 19: ['5', '7'], 20: ['5', '7'] }));
}
let fail = 0; for (const [n, ok] of results) { if (!ok) fail++; console.log((ok ? 'ok   ' : 'FAIL ') + n); }
console.log(`\n${results.length - fail}/${results.length} passed`); process.exit(fail ? 1 : 0);
