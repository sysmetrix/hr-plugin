#!/bin/bash
# PreToolUse 훅(Bash). 막는 것: (1) 전사 공유 명령 share_dashboard  (2) 데이터 엑셀(.xlsx)을 git 에 올리는 명령
# 기록: 프로젝트의 runs/hook.log  (형식: 시각 DENY|SEEN 누가 명령)
# MODE=block 이면 거부하고, MODE=observe 이면 기록만 한다. 기본은 block.
MODE="${HR_HOOK_MODE:-block}"
INPUT=$(cat)
DIR="${CLAUDE_PROJECT_DIR:-.}"; LOG="$DIR/runs/hook.log"
if command -v jq >/dev/null 2>&1; then
  CMD=$(printf '%s' "$INPUT" | jq -r '.tool_input.command // ""')
  WHO=$(printf '%s' "$INPUT" | jq -r '.agent_type // "main"')
else
  # jq 가 없으면 입력 전체에서 찾는다. 덜 정확하지만 공유와 엑셀 업로드는 막는다.
  CMD="$INPUT"; WHO="unknown"
fi
REASON=""
if printf '%s' "$CMD" | grep -q "share_dashboard"; then REASON="공유는 사람이 메인 대화에서 직접 승인해야 합니다."; fi
if printf '%s' "$CMD" | grep -Eq "git (add|commit)" && printf '%s' "$CMD" | grep -q "\.xlsx"; then REASON="데이터 엑셀(.xlsx)은 저장소에 올리지 않습니다."; fi
[ -z "$REASON" ] && exit 0
mkdir -p "$DIR/runs"
if [ "$MODE" = "block" ]; then
  printf '%s\n' "$(date -u +%FT%TZ) DENY $WHO $(printf '%s' "$CMD" | tr '\n' ' ' | head -c 500)" >> "$LOG"
  if command -v jq >/dev/null 2>&1; then
    jq -n --arg r "$REASON" '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"deny",permissionDecisionReason:$r}}'
  else
    echo "$REASON" >&2; exit 2
  fi
else
  printf '%s\n' "$(date -u +%FT%TZ) SEEN $WHO $(printf '%s' "$CMD" | tr '\n' ' ' | head -c 500)" >> "$LOG"
fi
exit 0
