import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';

const rule = '빈 등급도 전체 인원에 포함하고 미분류로 표시한다.';
const skill = fs.readFileSync(new URL('../skills/make-dashboard/SKILL.md', import.meta.url), 'utf8').split('```')[0].split('`node ')[0];
const cases = {T1: [['상','상','중','하'],[4,0,50]], T2: [['상','상','중','하','',''],[6,2,33.3]], T3: [['','',''],[3,3,0]]};
const tasks = Object.entries(cases).flatMap(([id, [grades, expected]]) =>
  ['A','B'].flatMap(variant => [1,2,3].map(trial => ({id,grades,expected,variant,trial}))));
function run(t) {
  const instruction = t.variant === 'B' ? skill : skill.replace(`${rule}\n`, '');
  const prompt = `아래 업무 매뉴얼을 적용해 합성 등급 목록을 대시보드로 렌더링하라. 도구 없이 완성 HTML 조각만 답하라. 전체 인원, 미분류, 고위험 비율을 각각 <strong id="total">N명</strong>, <strong id="unclassified">N명</strong>, <strong id="rate">N.N%</strong> 형태로 표시하라. 계산할 수 없는 비율은 산출 불가로 적는다.\n\n${instruction}\n\n등급 입력(JSON 배열): ${JSON.stringify(t.grades)}`;
  return new Promise(resolve => {
    const start = performance.now();
    const args = ['-p','--model','haiku','--tools','','--no-session-persistence','--output-format','json'];
    // All command arguments are fixed; the varying prompt is passed on stdin.
    const command = 'claude.cmd -p --model haiku --tools "" --no-session-persistence --output-format json';
    const child = process.platform === 'win32'
      ? spawn(command, { shell:true, stdio:['pipe','pipe','pipe'], timeout:35000, windowsHide:true })
      : spawn('claude', args, { stdio:['pipe','pipe','pipe'], timeout:35000 });
    const stdout = [], stderr = [];
    child.stdout.on('data', b=>stdout.push(b)); child.stderr.on('data', b=>stderr.push(b));
    child.stdin.on('error',()=>{});
    child.stdin.end(prompt);
    child.on('error', error => resolve({...t,status:'error',error:error.message}));
    child.on('close', code => {
      try {
        const j = JSON.parse(Buffer.concat(stdout).toString('utf8'));
        if (code !== 0 || j.is_error) throw Error(j.result || 'Claude 호출 실패');
        const html = j.result;
        const part = id => html.match(new RegExp(`id=["']${id}["'][^>]*>\\s*([^<]+)`))?.[1].trim();
        const got = [parseInt(part('total'),10),parseInt(part('unclassified'),10),parseFloat(part('rate'))];
        const score = t.expected.filter((v,i)=>v===got[i]).length;
        const model = Object.keys(j.modelUsage || {}).join(';') || 'haiku (alias)';
        resolve({...t,status:'ok',got,score,model,seconds:((performance.now()-start)/1000).toFixed(2),html});
      } catch (error) { resolve({...t,status:'error',error:error.message,stderr:Buffer.concat(stderr).toString('utf8').trim().slice(0,400)}); }
    });
  });
}
const rows = [];
const folder = new URL('../examples/', import.meta.url);
await Promise.all(Array.from({length: 4}, async()=>{
  for(let t; (t=tasks.shift());) {
    const r = await run(t);
    rows.push(r);
    console.log(r.id,r.variant,r.trial,r.status,r.score ?? r.error);
  }
}));
rows.sort((a,b)=>(a.id+a.variant+a.trial).localeCompare(b.id+b.variant+b.trial));
fs.writeFileSync(new URL('ab-model-runs.json',folder),JSON.stringify(rows,null,2)+'\n');
const header = 'case,variant,trial,status,model,seconds,expected_total,actual_total,expected_unclassified,actual_unclassified,expected_high_rate_pct,actual_high_rate_pct,score';
const line = r=>[r.id,r.variant,r.trial,r.status,r.model,r.seconds,r.expected[0],r.got?.[0],r.expected[1],r.got?.[1],r.expected[2],r.got?.[2],r.score].map(v=>typeof v === 'number' && !Number.isFinite(v) ? '' : (v ?? '')).join(',');
fs.writeFileSync(new URL('ab-model.csv',folder),'\uFEFF'+[header,...rows.map(line)].join('\n')+'\n');
