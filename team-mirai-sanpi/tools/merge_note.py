#!/usr/bin/env python3
"""note の記事から拾った賛否の理由（note_reasons.json）を reasons.json に足す。
使い方: python3 merge_note.py <notes.json> <note_reasons.json> <reasons.json>
引用が記事本文の一部であることを機械的に確かめ、合わないものは入れない。何度回しても重複しない。
"""
import sys, json
notes, nr, rs = sys.argv[1:4]
arts = {x['key']: x for x in json.load(open(notes, encoding='utf-8'))}
res = json.load(open(rs, encoding='utf-8')); add = bad = 0
for v in res.values(): v['items'] = [i for i in v['items'] if i.get('src') != 'note']
for r in json.load(open(nr, encoding='utf-8')):
    a = arts.get(r['key'])
    if not a or r['quote'] not in a['text'] or r['val'] not in (-2, -1, 1, 2): bad += 1; print('NG', r['key'], r['quote'][:30]); continue
    for bid in r['bills']:
        res.setdefault(bid, {'g': None, 'items': []})['items'].append({'crit': r['crit'], 'val': r['val'], 'text': r['text'], 'quote': r['quote'], 'src': 'note', 'url': a['url'], 'by': f"{r['by']}　党公式note {a['date']}"})
        add += 1
json.dump(res, open(rs, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('added', add, 'dropped', bad, 'total', sum(len(v['items']) for v in res.values()))
