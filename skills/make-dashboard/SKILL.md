---
name: make-dashboard
description: 합성 HR 등급 집계를 공유용 오프라인 HTML 대시보드로 만든다.
disable-model-invocation: true
---
# 대시보드 제작

등급 CSV의 `grade` 열을 읽고 상·중·하만 인정한다. 알 수 없는 값은 데이터 오류로 중단하고 사용자에게 알린다.
빈 등급도 전체 인원에 포함하고 미분류로 표시한다.
고위험 비율은 상 인원 ÷ 전체 인원 × 100으로 구하고 소수점 한 자리로 표시한다. 전체 0명은 산출 불가로 표시한다. 등급별 합계와 전체가 일치하는지 확인한다.
`node "${CLAUDE_PLUGIN_ROOT}/scripts/demo.mjs" dashboard <등급.csv> <결과.html> <YYYY-MM>`로 HTML을 만든다. 입력을 수정하지 않고, 외부 스크립트·개인정보 없이 집계와 기간·합성 자료 여부를 표시한다.
