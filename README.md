# HR 인사이트 플러그인 0.3.0

AI 챌린저스 1기 프롬프트 엔지니어링 2·3주차 교육용 실습입니다. 합성 데이터만 사용합니다. 실제 직원 데이터, 개인 식별정보, 검증된 퇴사 확률 또는 인사 결정과 관계없습니다.

## 실행

Node.js와 Claude Code가 있는 상태에서 플러그인 폴더를 기준으로 실행합니다.

```powershell
node scripts/demo.mjs test`nnode scripts/board.mjs test`nnode scripts/board.mjs build fixtures/synthetic-employees.csv my-board.html 2026-04-30
node scripts/demo.mjs risk fixtures/synthetic-t2.csv
node scripts/demo.mjs dashboard examples/grades.csv my-dashboard.html 2026-11
claude --plugin-dir .
```

Claude Code에서 `/hr-plugin:hr-risk`, `/hr-plugin:make-dashboard`, `/hr-plugin:monthly-report`를 사용합니다. 월간 보고 호출 예: `/hr-plugin:monthly-report examples/grades.csv, 2026-11, 합성 교육 데이터, 출처 fixtures/synthetic-t2.csv`. `examples/dashboard.html`은 인터넷 없이 열 수 있습니다. CSV는 UTF-8의 고정된 두 열 숫자 또는 한 열 등급을 대상으로 하며 마지막 줄바꿈이 필요합니다. Excel에서 합성 시트와 두 열만 CSV로 내보내 사용하세요. HTML은 기존 파일을 덮어쓰지 않습니다.

## 검증 범위

- `examples/ab-local.csv`: 스킬 문장 유무를 읽어 고정 규칙으로 그린 대시보드의 회귀 검증입니다. 모델 결과와 구분합니다.
- `node scripts/ab-model.mjs`: 동일 Haiku 별칭, 도구 비활성, 독립 호출로 정상·일부 누락·전부 누락 입력을 A/B 3회씩 평가합니다. `examples/ab-model.csv`와 `ab-model-runs.json`에 결과와 응답을 저장합니다.
- `examples/hook-local.csv`: 합성 Write 이벤트의 기록/차단 3회씩 검증입니다. 실제 공격, 인젝션 페이로드, 파일 쓰기는 하지 않았습니다. 훅은 `Write`/`Edit`에 대한 제한적 실습이며 운영 보안 경계나 모든 쓰기 경로의 차단을 뜻하지 않습니다.
- `PLAN.md`에 데이터 계약과 워크플로를 기록했습니다. 모델·플러그인의 검증 결과는 작업 폴더의 제출 메모를 참고하세요.

## 자료

- 2주차 공개 핸드북: https://incredible-rifle-a41.notion.site/Week2-Claude-Code-HR-e39ac50d90a982f8884a01e981e3f644
- 3주차 Discord 공지: https://discord.com/channels/1572767953987043430/1576256442460147922/1580160237346750464
- 3주차 상세 교재(현재 계정 권한 없음): https://app.notion.com/p/6292333291264a5cb18df28a2fd4ddc1

## 공개 페이지

- 직원 단위 대시보드(합성 186명): https://sysmetrix.github.io/hr-plugin/`n- 설치 안내와 검증 결과: https://sysmetrix.github.io/hr-plugin/guide.html
- 등급 집계 예시: https://sysmetrix.github.io/hr-plugin/dashboard.html
