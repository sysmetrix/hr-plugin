import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const csv = (file, header) => {
  const lines = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
  if (lines.pop() !== '') throw Error('CSV 마지막 줄에는 줄바꿈이 필요합니다.');
  if (lines.shift() !== header) throw Error(`헤더는 ${header}이어야 합니다.`);
  return header === 'grade' ? lines.map(row => row === '""' ? '' : row) : lines;
};
const includeBlank = '빈 등급도 전체 인원에 포함하고 미분류로 표시한다.';
const defaultSkill = () => read('skills/make-dashboard/SKILL.md');
function aggregate(rows, skill = defaultSkill()) {
  const counts = { 상: 0, 중: 0, 하: 0, 미분류: 0 };
  for (const row of rows) {
    const label = row.trim();
    if (!label && !skill.split(/\r?\n/).includes(includeBlank)) continue;
    const key = label || '미분류';
    if (label && !['상', '중', '하'].includes(label)) throw Error('허용되지 않은 등급입니다.');
    counts[key]++;
  }
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return { total, high: counts.상, medium: counts.중, low: counts.하, unclassified: counts.미분류, highRate: total ? Number((100 * counts.상 / total).toFixed(1)) : null };
}
const pct = n => n == null ? '산출 불가' : `${n.toFixed(1)}%`;
function dashboard(m, period) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw Error('기준 기간을 YYYY-MM으로 입력하세요.');
  const cols = [['상', m.high], ['중', m.medium], ['하', m.low], ['미분류', m.unclassified]];
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>HR 리스크 대시보드</title><style>
:root{font-family:system-ui,sans-serif;color:#172839;background:#f2f6f8}body{max-width:850px;margin:auto;padding:clamp(16px,5vw,52px)}h1{margin:.25rem 0;font-size:clamp(24px,5vw,40px)}p{color:#46596a;line-height:1.65}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin:24px 0}.cards div,section{background:white;border:1px solid #dce5eb;border-radius:14px;padding:16px}.cards strong{display:block;font-size:24px;color:#145b62;margin-top:8px}table{width:100%;border-collapse:collapse}caption{text-align:left;font-size:19px;font-weight:700;margin:0 0 10px}th{text-align:left}th,td{padding:9px 6px;border-bottom:1px solid #e2eaf0}meter{width:100%;accent-color:#16737d}small{color:#46596a}</style></head><body><main><header><small>합성 자료 · 교육용 · ${period}</small><h1>HR 리스크 대시보드</h1><p>등급이 없는 행도 전체 인원에 포함합니다. 실제 인사 의사결정에는 사용할 수 없습니다.</p></header><div class="cards"><div>전체 인원<strong id="total">${m.total}명</strong></div><div>미분류<strong id="unclassified">${m.unclassified}명</strong></div><div>고위험 비율<strong id="rate">${pct(m.highRate)}</strong></div></div><section><table><caption>등급별 분포</caption><thead><tr><th scope="col">등급</th><th scope="col">인원</th><th scope="col">분포</th></tr></thead><tbody>${cols.map(([key, n]) => `<tr><th scope="row">${key}</th><td>${n}명</td><td><meter aria-label="${key} 분포" min="0" max="${m.total || 1}" value="${n}"></meter></td></tr>`).join('')}</tbody></table><p><small>고위험 비율 = 상 ${m.high}명 ÷ 전체 ${m.total}명. 기준 기간: ${period}.</small></p></section></main></body></html>`;
}
function risk(rows) {
  return rows.map(row => {
    const [hours, satisfaction, ...rest] = row.split(',').map(s => s.trim());
    if (rest.length || satisfaction == null) throw Error('초과근무·만족도 두 열이 필요합니다.');
    const h = Number(hours), s = Number(satisfaction);
    if (!hours || !satisfaction || !Number.isFinite(h) || h < 0 || h > 744 || !Number.isInteger(s) || s < 1 || s > 5) return '';
    return ['하', '중', '상'][Number(h >= 30) + Number(s <= 2)];
  });
}
const sets = { T1: [['상','상','중','하'],[4,0,50]], T2: [['상','상','중','하','',''],[6,2,33.3]], T3: [['','',''],[3,3,0]] };
function evalAB() {
  const b = defaultSkill(), a = b.replace(`${includeBlank}\n`, '');
  assert.notEqual(a, b);
  const lines = ['case,variant,trial,engine,expected_total,actual_total,expected_unclassified,actual_unclassified,expected_high_rate_pct,actual_high_rate_pct,score'];
  for (const [id, [grades, expected]] of Object.entries(sets)) {
    for (const [variant, skill] of Object.entries({ A: a, B: b })) {
      for (let i = 1; i <= 3; i++) {
        const html = dashboard(aggregate(grades, skill), '2026-11');
        const v = id => html.match(new RegExp(`id="${id}">([^<]+)`))[1];
        const got = [parseInt(v('total'), 10), parseInt(v('unclassified'), 10), v('rate') === '산출 불가' ? null : parseFloat(v('rate'))];
        const score = expected.filter((value, k) => value === got[k]).length;
        if (variant === 'B' || id === 'T1') assert.equal(score, 3);
        lines.push([id, variant, i, 'node_deterministic', expected[0], got[0], expected[1], got[1], expected[2].toFixed(1), got[2]?.toFixed(1) ?? '', score].join(','));
      }
    }
  }
  return lines.join('\n') + '\n';
}
const [mode, input, output, period] = process.argv.slice(2);
if (mode === 'risk') {
  const data = 'grade\n' + risk(csv(input, 'overtime_hours,satisfaction')).map(g => `${g || '""'}\n`).join('');
  if (output) fs.writeFileSync(output, data, { flag: 'wx' }); else process.stdout.write(data);
} else if (mode === 'aggregate') {
  console.log(JSON.stringify(aggregate(csv(input, 'grade'))));
} else if (mode === 'dashboard') {
  fs.writeFileSync(output, dashboard(aggregate(csv(input, 'grade')), period), { flag: 'wx' });
} else if (mode === 'ab') {
  process.stdout.write(evalAB());
} else if (mode === 'test') {
  assert.deepEqual(risk(['31,2','30,3','20,5','31,','20,6']), ['상','중','하','','']);
  assert.equal(aggregate([]).highRate, null);
  assert.equal(aggregate(['']).highRate, 0);
  assert.throws(() => aggregate(['기타']));
  assert.equal(evalAB().trim().split('\n').length, 19);
  console.log('PASS: 위험 기준, 결측값, 빈 입력, 잘못된 등급, HTML 기반 A/B 18회');
} else {
  throw Error('사용법: demo.mjs risk <input.csv> [grade.csv] | aggregate <grade.csv> | dashboard <grade.csv> <new.html> <YYYY-MM> | ab | test');
}
