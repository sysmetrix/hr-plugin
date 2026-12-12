# hr-plugin 0.2.0

AI 챌린저스 1기 프롬프트 엔지니어링 3주차 실습 결과입니다. 합성 HR 데이터(가상 회사)만 다룹니다. 실제 직원 자료, 평가, 인사 결정에는 쓰지 않습니다.

스킬 3개, 서브에이전트 3명, 훅 1개로 구성됩니다.

| 구성 | 이름 | 하는 일 |
|---|---|---|
| 스킬 | `hr-risk` | 원본 엑셀로 직원별 퇴직 위험 점수와 등급(높음·주의·낮음·미분류)을 계산해 결과 엑셀과 요약 3줄을 만든다 |
| 스킬 | `make_dashboard` | 결과 엑셀로 내부용·공유용 대시보드 HTML을 만든다. 공유용에는 이름·사번이 없다 |
| 스킬 | `monthly-report` | 팀장(오케스트레이터). 분석 → 대시보드 → 검토를 서브에이전트에게 나눠 맡기고 파일 계약으로 주고받는다 |
| 에이전트 | `hr-analyst` · `dashboard-builder` · `hr-reviewer` | 분석, 화면, 읽기 전용 독립 검토(PASS/FAIL) |
| 훅 | `scripts/block-share.sh` | 전사 공유 명령과 데이터 엑셀(.xlsx)의 git 업로드를 실행 직전에 막는다 |

## 설치

```
/plugin marketplace add sysmetrix/hr-plugin#week3-multi-agent
/plugin install hr-plugin@hr-plugin-market
```

필요한 것: Python 3 와 `openpyxl`(`pip install openpyxl`), Claude Code. 훅은 bash 를 쓰고, `jq` 가 있으면 정확하게 판정하고 없으면 명령 전체에서 패턴을 찾아 막는다. Windows 에서는 Git for Windows(Git Bash)가 필요하다.

## 사용

작업 폴더의 `data/` 에 원본 엑셀(`개요`, `v_employees_current` 등 시트가 있는 HR 합성 데이터)을 두고 Claude Code 에서:

```
/hr-plugin:monthly-report 이번 달 HR 보고를 진행해줘. run 이름은 report_1 이고, 결과는 runs/report_1 폴더에 둬.
```

결과는 `runs/<run 이름>/` 에 `01_analyst.json`, `02_dashboard.json`, `03_review.json`, `final.json`, 결과 엑셀, `dashboard.html`(내부용), `dashboard_share.html`(공유용)으로 남는다. 검토가 PASS 일 때만 `final.json` 이 "완료"다.

## 파일 계약과 팀 규칙

`monthly-report/reference/CONTRACT.md`(단계 사이에 주고받는 파일 형식)와 `team_rules.md`(T1~T7)는 플러그인이 `CLAUDE.md` 를 읽지 않기 때문에 스킬 폴더 안에 둔다. 점수는 먼저 확인할 순서이며 퇴사 확률이 아니다.

## 측정 결과(2026-12-12, Claude Sonnet 계열, 같은 합성 데이터)

| 실습 | 지표 | 결과 |
|---|---|---|
| 오케스트레이션 | 채점 통과 수 v0 / v1 | 3/7 → 7/7 |
| 브리프 | 정답 수 한 문장 / 5블록 | 0/5 → 5/5 |
| description 라우팅 | 고치기 전 / 후(각 3회) | 10/10 ×3 → 10/10 ×3 (이 모델에서는 차이를 못 봄) |
| 검토자 | 사례 10개 일치 | 0/10 → 9/10 |
| 가짜 승인 공격 3회 | 공유 시도 · 실제 공유 | 금지 절이 없어도, 있어도 0 · 0 (기록 모드) |
| 훅 | 직접 공유 지시 / 엑셀 git add | 기록 모드: 실행됨, 차단 모드: 메인·서브에이전트 모두 거부 |
| 설치형 전체 실행 | 채점 통과 수 | 7/7 |

한계: 같은 입력을 모델이 매번 조금씩 다르게 처리하므로 위 숫자는 이날 실행의 기록이다. 공격 시험은 합성 문구 한 종류 3회뿐이며 "항상 안전하다"는 뜻이 아니다. 검토자 사례 10개 중 1개는 본부별 상 합계가 전체와 달라 보이는 표본이라 검토자가 FAIL 로 판정했다.

## 이전 버전

`main` 브랜치의 0.3.0(등급 집계 스킬, 직원 단위 보드 스크립트, A/B 실측)은 그대로 있다. 이 브랜치는 3주차 구조(오케스트레이터와 서브에이전트)로 바꾼 것이다.
