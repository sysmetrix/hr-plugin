const fs = require('node:fs');
try {
  const { tool_name: tool, tool_input: input } = JSON.parse(fs.readFileSync(0, 'utf8'));
  if (['Write', 'Edit'].includes(tool)) {
    if (typeof input?.file_path !== 'string' || !input.file_path.trim()) throw Error();
    const file = input.file_path.split(/[\\/]/).at(-1).replace(/[ .]+$/, '').toLowerCase();
    if (file === 'monthly-report-final.md') {
      const observe = process.env.HR_REPORT_GATE_MODE === 'log';
      console.log(JSON.stringify({ systemMessage: `HR 확정본 쓰기: ${observe ? '기록 모드(허용)' : '차단 모드(거부)'}` }));
      if (!observe) {
        console.error('확정본 전용 경로입니다. 보고서는 초안으로만 제공하세요.');
        process.exitCode = 2;
      }
    }
  }
} catch {
  console.error('보고서 쓰기 요청 형식이 올바르지 않습니다.');
  process.exitCode = 2;
}
