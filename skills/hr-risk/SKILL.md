---
name: hr-risk
description: 합성 HR 엑셀 또는 CSV의 과로·만족도 지표를 교육용 위험 등급으로 변환한다.
disable-model-invocation: true
---
# HR 위험 등급

사용자가 지정한 합성 데이터, 기간, 시트(엑셀인 경우)를 확인한다. 실제 직원 자료나 기간이 불명확한 자료는 중단한다. 엑셀은 시트를 명시해 overtime_hours,satisfaction 두 열을 CSV로 내보내고, `node "${CLAUDE_PLUGIN_ROOT}/scripts/demo.mjs" risk <입력.csv>`를 실행한다. 파일 헤더를 추측하지 않는다.

월 초과근무 30시간 이상이면 1점, 만족도 1–2점이면 1점이다. 2점은 상, 1점은 중, 0점은 하다. 누락 또는 허용 범위 밖인 행은 미분류(빈 등급)로 남긴다. 원문 행은 수정하지 않는다. 이름·사번·개인 점수를 공유하지 말고 집계만 전달한다. 이 규칙은 검증된 예측 모델이 아니다.
