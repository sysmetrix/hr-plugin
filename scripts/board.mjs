// 직원 단위 HR 리스크 보드: 합성 CSV 생성(sample), HTML 빌드(build), 자체 검증(test).
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const COLS = ['id', 'name', 'hq', 'team', 'level', 'tenure_years', 'rating', 'tardy_6m', 'absent_6m', 'overtime_avg_h', 'last_raise_pct', 'recommend_0_10', 'comp_perception_1_5', 'self_minus_final', 'fixed_term', 'leader'];
// [열, 최소, 최대, 정수 여부]. 빈 값은 결측으로 두고 보드에서 근거 계산에 쓰지 않는다.
const RANGE = { level: [1, 7, true], tenure_years: [0, 45, false], rating: [1, 5, false], tardy_6m: [0, 180, false], absent_6m: [0, 130, false], overtime_avg_h: [0, 120, false], last_raise_pct: [-20, 60, false], recommend_0_10: [0, 10, false], comp_perception_1_5: [1, 5, false], self_minus_final: [-4, 4, false], fixed_term: [0, 1, true], leader: [0, 1, true] };
const TEAMS = [['경영지원본부', '인사팀', 15, 0.45], ['경영지원본부', '재무팀', 11, 0.25], ['비즈니스본부', '고객지원팀', 13, 0.3], ['비즈니스본부', '영업팀', 22, 0.1], ['개발본부', '백엔드팀', 15, 0.05], ['개발본부', '프론트엔드팀', 17, 0], ['경영지원본부', '총무팀', 13, -0.1], ['개발본부', '플랫폼팀', 13, -0.2], ['프로덕트본부', '기획팀', 15, -0.15], ['개발본부', 'QA팀', 17, -0.2], ['비즈니스본부', '마케팅팀', 18, -0.1], ['개발본부', '데이터팀', 11, -0.45], ['프로덕트본부', '디자인팀', 6, -0.4]];
const SUR = '김이박최정강조윤장임한오서신권황안송류전홍고문양손배백허유남심노하곽성차주우구민나진'.split('');
const GIV = '가나도민서아연우윤은이재주지하현준수예원진채시유태서린온빈솔율찬희담결단나루새온별'.split('');

function rng(seed) { // mulberry32: 같은 seed는 항상 같은 표본
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function sample(seed = 20260430) {
  const r = rng(seed), gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x)), one = x => Math.round(x * 10) / 10;
  const used = new Set(), rows = [];
  for (const [hq, team, n, effect] of TEAMS) {
    for (let i = 0; i < n; i++) {
      const z = gauss() + effect;
      const level = clamp(Math.round(2.6 + gauss() * 1.6), 1, 7);
      let name; do { name = SUR[Math.floor(r() * SUR.length)] + GIV[Math.floor(r() * GIV.length)] + GIV[Math.floor(r() * GIV.length)]; } while (used.has(name)); used.add(name);
      rows.push({
        id: 0, name, hq, team, level,
        tenure_years: one(clamp(level * 1.5 + gauss() * 1.6, 0.3, 22)),
        rating: r() < 0.04 ? '' : clamp(Math.round((3.25 + gauss() * 0.85) * 2) / 2, 1, 5),
        tardy_6m: clamp(Math.round(1.5 + 1.5 * z + gauss() * 1.3), 0, 12),
        absent_6m: clamp(Math.round(0.3 + 0.55 * z + gauss() * 0.55), 0, 5),
        overtime_avg_h: one(clamp(8 + 1.6 * z + gauss() * 3, 0, 30)),
        last_raise_pct: one(clamp(3.8 - 1.2 * z + gauss() * 1.3, 0, 8)),
        recommend_0_10: clamp(Math.round(6.2 - 1.2 * z + gauss() * 1.5), 0, 10),
        comp_perception_1_5: clamp(Math.round(3.1 - 0.55 * z + gauss() * 0.8), 1, 5),
        self_minus_final: clamp(Math.round(0.15 + 0.35 * z + gauss() * 0.6), -1, 3),
        fixed_term: r() < 0.07 + 0.06 * Math.max(0, z) ? 1 : 0,
        leader: level >= 4 && r() < 0.45 ? 1 : 0,
      });
    }
  }
  rows.forEach((row, i) => { row.id = 2026001 + i; });
  return rows;
}

const csvText = rows => '\uFEFF' + COLS.join(',') + '\n' + rows.map(row => COLS.map(c => row[c]).join(',')).join('\n') + '\n';

export function parse(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  if (lines.pop() !== '') throw Error('CSV 마지막 줄에는 줄바꿈이 필요합니다.');
  if (lines.shift() !== COLS.join(',')) throw Error('헤더가 올바르지 않습니다: ' + COLS.join(','));
  const ids = new Set();
  return lines.map((line, i) => {
    const cells = line.split(',');
    if (cells.length !== COLS.length) throw Error(`${i + 2}행: 열 개수가 ${COLS.length}개가 아닙니다.`);
    const row = Object.fromEntries(COLS.map((c, k) => [c, cells[k].trim()]));
    for (const c of ['id', 'name', 'hq', 'team']) if (!row[c]) throw Error(`${i + 2}행: ${c} 값이 비었습니다.`);
    if (ids.has(row.id)) throw Error(`${i + 2}행: id가 중복입니다.`);
    ids.add(row.id);
    for (const [c, [lo, hi, int]] of Object.entries(RANGE)) {
      if (row[c] === '') { row[c] = null; continue; }
      const v = Number(row[c]);
      if (!Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) throw Error(`${i + 2}행: ${c} 값 "${row[c]}"이(가) 범위 ${lo}~${hi}를 벗어났습니다.`);
      row[c] = v;
    }
    return row;
  });
}

export function build(rows, { asOf, company = '(주)샘플웍스' }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) throw Error('기준일은 YYYY-MM-DD 형식이어야 합니다.');
  if (rows.length < 10) throw Error('위험 구간을 나누려면 직원 10명 이상이 필요합니다.');
  const template = fs.readFileSync(fileURLToPath(new URL('./board-template.html', import.meta.url)), 'utf8');
  const data = JSON.stringify({ company, asOf, synthetic: true, rows }).replace(/</g, '\\u003c');
  return template.replaceAll('__TITLE__', `${company} · HR 리스크 대시보드`.replace(/[<>&"]/g, '')).replace('__DATA__', () => data);
}

const [mode, a, b, c, d] = process.argv.slice(2);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (mode === 'sample') fs.writeFileSync(a, csvText(sample()), { flag: 'wx' });
  else if (mode === 'build') fs.writeFileSync(b, build(parse(fs.readFileSync(a, 'utf8')), { asOf: c, company: d }), { flag: 'wx' });
  else if (mode === 'test') {
    const s = sample();
    assert.equal(s.length, 186);
    assert.deepEqual(sample().map(x => x.name), s.map(x => x.name)); // 재현 가능
    assert.equal(parse(csvText(s)).length, 186);
    assert.throws(() => parse(csvText(s).replace('2026001,', '2026002,')), /중복/);
    assert.throws(() => parse(csvText(s).replace(/\n$/, '')), /줄바꿈/);
    assert.throws(() => build(parse(csvText(s)), { asOf: '2026-4-30' }), /기준일/);
    console.log('PASS: 표본 재현성, CSV 검증, 중복·범위·형식 오류, 빌드 인자');
  } else throw Error('사용법: board.mjs sample <out.csv> | build <in.csv> <out.html> <YYYY-MM-DD> [회사명] | test');
}
