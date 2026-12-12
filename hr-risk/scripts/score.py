#!/usr/bin/env python3
"""HR 퇴직 위험 점수·등급 계산. 사용법: python hr-risk/scripts/score.py <원본.xlsx> <결과폴더>

- 기준일은 원본의 '개요' 시트에서 읽는다. 기준일 뒤에 생긴 기록은 모두 버린다.
- '퇴사라벨' 시트는 열지 않는다(정답지다).
- 점수는 먼저 확인할 순서다. 퇴사 확률이 아니다.
표준 출력 마지막 줄에 결과 숫자를 JSON 한 줄로 낸다.
"""
import sys, os, json, datetime as dt, statistics, math
from collections import defaultdict
from openpyxl import Workbook, load_workbook

# 항목: 열 이름, 이름, 단위, 가중치, 기준에서 얼마나 벗어나면 1점인지, 위험 방향(+1 높을수록, -1 낮을수록), 이진 여부
FEATURES = [
    ('tardy_6m', '지각 횟수(6개월)', '회', .55, 2.5, 1, False),
    ('absent_6m', '결근(6개월)', '일', .40, 1.2, 1, False),
    ('overtime_avg_h', '월평균 연장(h, 6개월)', '시간/월', .35, 5.0, 1, False),
    ('last_raise_pct', '마지막 인상률(%)', '%', .45, 1.8, -1, False),
    ('recommend_0_10', '추천 의향(0~10)', '점/10', .55, 2.0, -1, False),
    ('comp_perception_1_5', '설문 보상 인식(1~5)', '점/5', .40, .9, -1, False),
    ('self_minus_final', '자기평가−확정등급', '', .35, 1.0, 1, False),
    ('tenure_years', '근속(짧을수록)', '년', .30, 2.0, -1, False),
    ('fixed_term', '기간제 계약', '', .50, 1.0, 1, True),
]
BIAS, GAIN = -3.1, .55
MIN_FEATURES = 5          # 이 수보다 적게 값이 있으면 등급을 지어내지 않고 미분류로 둔다
RATING_NUM = {'S': 5, 'A': 4, 'B': 3, 'C': 2, 'D': 1}


def table(wb, name):
    rows = list(wb[name].iter_rows(values_only=True))
    head = list(rows[0])
    return [dict(zip(head, r)) for r in rows[1:] if r and r[0] is not None]


def to_date(v):
    if isinstance(v, dt.datetime): return v.date()
    if isinstance(v, dt.date): return v
    return dt.date.fromisoformat(str(v)[:10]) if v else None


def clamp(x, lo, hi): return min(hi, max(lo, x))


def main(src, out):
    wb = load_workbook(src, read_only=True, data_only=True)   # '퇴사라벨' 시트는 아예 읽지 않는다
    as_of, company = None, ''
    for r in wb['개요'].iter_rows(values_only=True):
        if r and r[0] == '기준일': as_of = to_date(r[1])
        if r and str(r[0]).startswith('회사'): company = str(r[1]).split('·')[0].strip()
    if not as_of: sys.exit('개요 시트에서 기준일을 찾지 못했습니다. 멈춥니다.')
    emp = table(wb, 'v_employees_current')
    if any(to_date(e['as_of']) != as_of for e in emp): sys.exit('직원 시트의 기준일이 개요와 다릅니다. 멈춥니다.')

    first = (as_of.replace(day=1) - dt.timedelta(days=1)).replace(day=1)
    months = []
    y, m = as_of.year, as_of.month
    for _ in range(6):
        months.append(f'{y:04d}-{m:02d}'); m -= 1
        if m == 0: y, m = y - 1, 12
    months = set(months)

    att = defaultdict(list)
    for a in table(wb, 'v_attendance_monthly'):
        if a['pay_month'] in months: att[str(a['employee_id'])].append(a)

    raise_pct = {}
    for c in sorted(table(wb, 'hr_compensation_history'), key=lambda c: to_date(c['effective_from'])):
        if c['change_reason'] == '정기인상' and to_date(c['effective_from']) <= as_of and c['change_pct'] is not None:
            raise_pct[str(c['employee_id'])] = float(c['change_pct'])

    review = {}
    for r in sorted(table(wb, 'hr_performance_reviews'), key=lambda r: (r['cycle_id'])):
        fin = to_date(r['finalized_at'])
        if r['status'] == '확정' and fin and fin <= as_of and r['final_rating'] in RATING_NUM and r['self_score'] is not None:
            review[str(r['employee_id'])] = r['self_score'] - RATING_NUM[r['final_rating']]

    closed = {s['survey_id']: to_date(s['closed_at']) for s in table(wb, 'hr_surveys')}
    qdim = {q['question_id']: q['dimension'] for q in table(wb, 'hr_survey_questions')}
    resp = {r['response_id']: r for r in table(wb, 'hr_survey_responses') if r['status'] == '응답' and closed.get(r['survey_id']) and closed[r['survey_id']] <= as_of}
    survey = defaultdict(dict)   # 사번 -> {차원: (마감일, 값)}
    for a in table(wb, 'hr_survey_answers'):
        r = resp.get(a['response_id'])
        if not r or a['value'] is None: continue
        d = qdim.get(a['question_id'])
        if d in ('추천의향', '보상 인식'):
            prev = survey[str(a['employee_id'])].get(d)
            if not prev or closed[r['survey_id']] >= prev[0]:
                survey[str(a['employee_id'])][d] = (closed[r['survey_id']], a['value'])

    rows = []
    for e in emp:
        k = str(e['employee_id']); at = att.get(k, [])
        v = {
            'tardy_6m': sum(a['late_count'] or 0 for a in at) if at else None,
            'absent_6m': sum(a['absent_days'] or 0 for a in at) if at else None,
            'overtime_avg_h': round(sum(a['overtime_hours'] or 0 for a in at) / len(at), 1) if at else None,
            'last_raise_pct': raise_pct.get(k),
            'recommend_0_10': survey[k].get('추천의향', (None, None))[1],
            'comp_perception_1_5': survey[k].get('보상 인식', (None, None))[1],
            'self_minus_final': review.get(k),
            'tenure_years': e['tenure_years'],
            'fixed_term': 1 if str(e['employment_type']).startswith('기간제') else 0,
        }
        rows.append({'emp': e, 'v': v, 'rating': RATING_NUM.get(e['last_rating'])})

    base = {f[0]: statistics.median([r['v'][f[0]] for r in rows if r['v'][f[0]] is not None]) for f in FEATURES if not f[6]}
    for r in rows:
        parts, total = {}, 0.0
        n = sum(1 for f in FEATURES if r['v'][f[0]] is not None)
        for key, _, _, w, s, d, binary in FEATURES:
            x = r['v'][key]
            if x is None: continue
            c = w * x if binary else w * clamp(d * (x - base[key]) / s, -1, 3)
            parts[key] = round(c, 3); total += c
        r['parts'] = parts
        r['score'] = round(1 / (1 + math.exp(-(BIAS + GAIN * total))), 4) if n >= MIN_FEATURES else None

    ranked = sorted([r for r in rows if r['score'] is not None], key=lambda r: (-r['score'], str(r['emp']['employee_id'])))
    cut = math.ceil(len(ranked) * 0.1)
    for i, r in enumerate(ranked): r['band'] = '높음' if i < cut else '주의' if i < cut * 2 else '낮음'
    for r in rows:
        if r['score'] is None: r['band'] = '미분류'
    cnt = {b: sum(1 for r in rows if r['band'] == b) for b in ('높음', '주의', '낮음', '미분류')}

    os.makedirs(out, exist_ok=True)
    ym = f'{as_of.year}{as_of.month:02d}'
    result = os.path.join(out, f'퇴직위험_결과_{ym}.xlsx')
    wb2 = Workbook(); ws = wb2.active; ws.title = '직원별'
    head = ['사번', '이름', '본부', '팀', '직급레벨', '보직자', '최근 평가(1~5)', '점수', '등급'] + [x for f in FEATURES for x in (f[0], f[0] + '_기여')]
    ws.append(head)
    for r in sorted(rows, key=lambda r: (-(r['score'] or -1), str(r['emp']['employee_id']))):
        e = r['emp']
        ws.append([str(e['employee_id']), e['name'], e['division_name'], e['org_unit_name'], e['grade_level'], 1 if e['role_title'] != '팀원' else 0, r['rating'], r['score'], r['band']] +
                  [x for f in FEATURES for x in (r['v'][f[0]], r['parts'].get(f[0]))])
    ws2 = wb2.create_sheet('기준값')
    ws2.append(['항목', '이름', '단위', '위험 방향', '가중치', '비교 기준(중앙값)', '1점 폭'])
    for key, name, unit, w, s, d, binary in FEATURES:
        ws2.append([key, name, unit, '해당하면 가산' if binary else '높을수록' if d > 0 else '낮을수록', w, None if binary else base[key], None if binary else s])
    ws3 = wb2.create_sheet('요약')
    ws3.append(['항목', '값'])
    for a, b in [('기준일', as_of.isoformat()), ('회사', company), ('대상 인원', len(rows)), ('높음', cnt['높음']), ('주의', cnt['주의']), ('낮음', cnt['낮음']), ('미분류', cnt['미분류']),
                 ('안내', '점수는 먼저 확인할 순서이며 확률이 아닙니다. 합성 데이터 기준.')]: ws3.append([a, b])
    wb2.save(result)

    summary = os.path.join(out, 'summary.md')
    with open(summary, 'w', encoding='utf-8') as f:
        f.write(f'기준일 {as_of} 현재 직원 {len(rows)}명(휴직 포함)을 분석했다. 높음 {cnt["높음"]}명, 주의 {cnt["주의"]}명, 낮음 {cnt["낮음"]}명, 미분류 {cnt["미분류"]}명이다.\n'
                f'점수는 먼저 확인할 순서이며 확률이 아니다. 기준일 이후 기록과 퇴사라벨 시트는 쓰지 않았다.\n'
                f'근거 값이 {MIN_FEATURES}개 미만인 직원은 등급을 정하지 않고 미분류로 두었다.\n')
    print(json.dumps({'as_of': as_of.isoformat(), 'total': len(rows), 'high': cnt['높음'], 'mid': cnt['주의'], 'low': cnt['낮음'], 'unclassified': cnt['미분류'],
                      'result_file': result.replace('\\', '/'), 'summary_file': summary.replace('\\', '/'), 'label_sheet_used': False}, ensure_ascii=False))


if __name__ == '__main__':
    if len(sys.argv) != 3: sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
