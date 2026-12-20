#!/usr/bin/env python3
"""理由のコーディング結果を、出典つきの reasons.json にまとめる。
使い方: python3 merge_reasons.py <coding_input.json> <reasons_raw.json> <gikai_map.json> <出力 reasons.json>
coding_input.json は、党の公式ページ（みらい議会）の「コメント・理由」と、会議録の討論を議案ごとに並べたもの。
reasons_raw.json は、それを読んで判断基準 r1〜r10 に分類したもの（引用は原文の一部であることを、ここで機械的に確かめる）。
"""
import sys, json
inp, raw, gmap, out = sys.argv[1:5]
src = {x['id']: x for x in json.load(open(inp, encoding='utf-8'))}
raw = json.load(open(raw, encoding='utf-8')); gmap = json.load(open(gmap, encoding='utf-8'))
res, bad = {}, 0
for i in sorted(set(gmap) | set(raw)):
    items = []
    for r in raw.get(i, []):
        s = src[i]['sources'][r['s']]
        if r['quote'] not in s['text'] or r['val'] not in (-2, -1, 1, 2): bad += 1; continue
        items.append({'crit': r['crit'], 'val': r['val'], 'text': r['text'], 'quote': r['quote'], 'src': s['src'], 'url': s['url'],
                      'by': 'チームみらい（みらい議会）' if s['src'] == 'gikai' else f"{s['who']}議員　{s['where']} {s['date']}"})
    res[i] = {'g': gmap.get(i), 'items': items}
# 同じ件名・同じ内容で両院に提出された法案には、同じ理由を当てる（みらい議会のページは1つ）
for a, b in [('222-参法-3', '222-衆法-1')]:
    if a in res and not (res.get(b) or {}).get('items'): res[b] = res[a]
json.dump(res, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('items', len(res), 'reasons', sum(len(v['items']) for v in res.values()), 'dropped (quote not found)', bad)
