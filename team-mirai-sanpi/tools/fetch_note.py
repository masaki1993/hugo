#!/usr/bin/env python3
"""チームみらいの公式 note（3アカウント）の記事一覧と本文を取得する。
使い方: python3 fetch_note.py <キャッシュ用ディレクトリ> <出力 notes.json>
"""
import sys, os, json, re, html, subprocess, time
cache, out = sys.argv[1:3]
ACCTS = ['team_mirai_jp', 'team_mirai_log', 'annotakahiro24']
UA = 'Mozilla/5.0'
os.makedirs(os.path.join(cache, 'body'), exist_ok=True)
def get(url, path):
    if not (os.path.exists(path) and os.path.getsize(path) > 200):
        subprocess.run(['curl', '-sS', '-m', '40', '-A', UA, url, '-o', path]); time.sleep(0.3)
    return json.load(open(path, encoding='utf-8'))['data']
arts = []
for a in ACCTS:
    p = 1
    while p <= 80:
        d = get(f'https://note.com/api/v2/creators/{a}/contents?kind=note&page={p}', os.path.join(cache, f'{a}-{p}.json'))
        for c in d['contents']:
            b = get(f"https://note.com/api/v3/notes/{c['key']}", os.path.join(cache, 'body', c['key'] + '.json'))
            txt = html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'</(p|h\d|li)>|<br ?/?>', '\n', b.get('body') or '')))
            arts.append({'key': c['key'], 'acct': a, 'date': c['publishAt'][:10], 'title': c['name'], 'url': f"https://note.com/{a}/n/{c['key']}", 'text': txt})
        if d['isLastPage'] or not d['contents']: break
        p += 1
json.dump(arts, open(out, 'w', encoding='utf-8'), ensure_ascii=False)
print('articles', len(arts))
