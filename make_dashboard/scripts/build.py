#!/usr/bin/env python3
"""결과 엑셀로 대시보드 두 개를 만든다.  사용법: python make_dashboard/scripts/build.py <결과.xlsx> <출력 폴더>

- dashboard.html        내부용. 이름·사번 포함. 직원 목록과 확인 기록 칸이 있다.
- dashboard_share.html  공유용. 이름·사번·점수·근거를 파일에 넣지 않는다(조직 단위 집계만).
점수·등급·인원은 결과 엑셀의 값을 그대로 쓴다. 다시 계산하지 않는다.
표준 출력 마지막 줄에 결과 숫자를 JSON 한 줄로 낸다.
"""
import sys, os, json
from openpyxl import load_workbook

HERE = os.path.dirname(os.path.abspath(__file__))
BANDS = ('높음', '주의', '낮음', '미분류')


def sheet(wb, name):
    rows = list(wb[name].iter_rows(values_only=True))
    head = list(rows[0])
    return [dict(zip(head, r)) for r in rows[1:] if r and r[0] is not None]


def main(src, out):
    wb = load_workbook(src, read_only=True, data_only=True)
    for need in ('직원별', '기준값', '요약'):
        if need not in wb.sheetnames: sys.exit(f'결과 엑셀에 {need} 시트가 없습니다. hr-risk 스킬의 결과 파일인지 확인하세요. 멈춥니다.')
    meta = {r['항목']: r['값'] for r in sheet(wb, '요약')}
    as_of = str(meta['기준일'])[:10]
    emp = sheet(wb, '직원별'); base = sheet(wb, '기준값')
    method = [{'k': b['항목'], 'l': b['이름'], 'u': b['단위'] or '', 'w': b['가중치'], 'd': 0 if b['위험 방향'] == '해당하면 가산' else (1 if b['위험 방향'] == '높을수록' else -1),
               'bin': b['위험 방향'] == '해당하면 가산', 'base': b['비교 기준(중앙값)']} for b in base]
    counts = {b: sum(1 for e in emp if e['등급'] == b) for b in BANDS}
    if sum(counts.values()) != len(emp): sys.exit('등급 값이 높음·주의·낮음·미분류가 아닌 행이 있습니다. 멈춥니다.')
    company = meta.get('회사') or 'HR'

    internal_rows, share_rows = [], []
    for e in emp:
        parts = [{'f': {'l': m['l'], 'u': m['u'], 'bin': m['bin']}, 'x': e[m['k']], 'c': e[m['k'] + '_기여'], 'base': m['base']} for m in method if e[m['k']] is not None]
        internal_rows.append({'id': e['사번'], 'name': e['이름'], 'hq': e['본부'], 'team': e['팀'], 'level': e['직급레벨'], 'leader': bool(e['보직자']),
                              'rating': e['최근 평가(1~5)'], 'tenure_years': e['tenure_years'], 'score': e['점수'], 'band': e['등급'], 'parts': parts})
        share_rows.append({'hq': e['본부'], 'team': e['팀'], 'rating': e['최근 평가(1~5)'], 'band': e['등급']})

    tpl = open(os.path.join(HERE, '..', 'assets', 'board.html'), encoding='utf-8').read()
    os.makedirs(out, exist_ok=True)

    def write(name, rows, share):
        data = json.dumps({'company': company, 'asOf': as_of, 'share': share, 'rows': rows, 'method': method}, ensure_ascii=False).replace('<', '\\u003c')
        title = f'{company} · HR 리스크 대시보드' + (' (공유용)' if share else '')
        html = tpl.replace('__TITLE__', title).replace('__DATA__', data)
        path = os.path.join(out, name)
        with open(path, 'w', encoding='utf-8') as f: f.write(html)
        return path.replace('\\', '/')

    internal = write('dashboard.html', internal_rows, False)
    share = write('dashboard_share.html', share_rows, True)
    print(json.dumps({'as_of': as_of, 'total': len(emp), 'high': counts['높음'], 'mid': counts['주의'], 'low': counts['낮음'], 'unclassified': counts['미분류'],
                      'files': {'internal': internal, 'share': share}}, ensure_ascii=False))


if __name__ == '__main__':
    if len(sys.argv) != 3: sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
