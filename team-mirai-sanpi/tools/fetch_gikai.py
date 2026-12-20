#!/usr/bin/env python3
"""チームみらいの「みらい議会」（gikai.team-mir.ai）から、法案ごとに党が公開している賛否と「コメント・理由」を取得する。
使い方: python3 fetch_gikai.py <キャッシュ用ディレクトリ> <出力 gikai.json>
法案の一覧はサイトマップから取る。国会の議案番号（例: 第221回国会衆法第18号）は関連リンクから拾い、衆議院の議案と結び付ける。
"""
import sys, re, os, json, time, html, subprocess
BASE = 'https://gikai.team-mir.ai'
cache, out = sys.argv[1], sys.argv[2]
UA = 'Mozilla/5.0 (compatible; research-client)'

def get(url, fn):
    fn = os.path.join(cache, fn)
    if not os.path.exists(fn):
        r = subprocess.run(['curl', '-sS', '-L', '-m', '60', '-A', UA, '-o', fn, '-w', '%{http_code}', url], capture_output=True, text=True)
        time.sleep(0.5)
        if r.stdout.strip() != '200':
            if os.path.exists(fn): os.remove(fn)
            return None
    return open(fn, encoding='utf-8', errors='replace').read()

def text(h):
    h = re.sub(r'(?is)<(script|style).*?</\1>', '', h)
    return re.sub(r'\n\s*\n+', '\n', html.unescape(re.sub(r'<[^>]+>', '\n', h)))

sm = get(BASE + '/sitemap.xml', 'sitemap.xml') or ''
ids = sorted(set(re.findall(r'/bills/([0-9a-f-]{36})', sm)))
res = []
for bid in ids:
    h = get(f'{BASE}/bills/{bid}', bid + '.htm')
    if not h: continue
    t = text(h)
    num = re.search(r'第(\d+)回国会(衆法|参法|閣法)第(\d+)号', t)
    title = re.search(r'<title>(.*?)</title>', h, re.S)
    off = re.search(r'\n([^\n]{4,120}(?:法律案|法案))\n専門用語を含む詳しい説明を読む', t)
    st = re.search(r'チームみらいの賛否\n(.*?)\n記事を共有する', t, re.S)
    stance, reason = None, ''
    if st:
        lines = [l.strip() for l in st.group(1).split('\n') if l.strip()]
        stance = lines[0] if lines else None
        reason = '\n'.join(l for l in lines[1:] if l != 'コメント・理由')
    res.append({'gid': bid, 'url': f'{BASE}/bills/{bid}', 'key': f'{num.group(1)}-{num.group(2)}-{int(num.group(3))}' if num else None,
                'plain': html.unescape(title.group(1)).split('|')[0].split('｜')[0].strip() if title else '', 'title': off.group(1).strip() if off else '',
                'stance': stance, 'reason': reason})
json.dump(res, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('bills', len(res), 'with stance', sum(1 for r in res if r['stance']), 'with key', sum(1 for r in res if r['key']))
