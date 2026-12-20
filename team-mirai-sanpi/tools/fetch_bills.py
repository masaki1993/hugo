#!/usr/bin/env python3
"""衆議院サイトの議案一覧から、議案（法律案・予算・条約・承認・決議など）の審議経過と、法律案の提出時本文を取得して JSON にする。
使い方: python3 fetch_bills.py <キャッシュ用ディレクトリ> <出力 raw.json> [回次 ...]
"""
import sys, re, os, json, time, html, subprocess
BASE = 'https://www.shugiin.go.jp/internet/itdb_gian.nsf/html/gian/'
cache, out = sys.argv[1], sys.argv[2]
sessions = sys.argv[3:] or ['222', '221', '220', '219']

def get(path):
    fn = os.path.join(cache, path.replace('/', '_'))
    if not os.path.exists(fn):
        r = subprocess.run(['curl', '-sS', '-m', '40', '-o', fn, '-w', '%{http_code}', BASE + path], capture_output=True, text=True)
        time.sleep(0.25)
        if r.stdout.strip() != '200':
            if os.path.exists(fn): os.remove(fn)
            return None
    return open(fn, 'rb').read().decode('cp932', 'replace')

def text(h):
    h = re.sub(r'(?is)<(script|style).*?</\1>', '', h)
    h = re.sub(r'(?i)<br\s*/?>|</p>|</div>|</tr>', '\n', h)
    return html.unescape(re.sub(r'<[^>]+>', '', h))

def cell(s): return re.sub(r'\s+', ' ', text(s)).strip()

bills = {}
for ses in sessions:
    idx = get(f'kaiji{ses}.htm')
    if not idx: print('no index', ses); continue
    for row in re.findall(r'(?is)<tr.*?</tr>', idx):
        k = re.search(r'href="\./(keika/[0-9A-Z]+\.htm)"', row)
        hb = re.search(r'href="\./honbun/(g\d{3}(05|06|09)\d{3})\.htm"', row)
        if not k: continue
        kh = get(k.group(1))
        if not kh: continue
        f = {}
        for tr in re.findall(r'(?is)<tr.*?</tr>', kh):
            tds = re.findall(r'(?is)<t[dh][^>]*>(.*?)</t[dh]>', tr)
            if len(tds) >= 2: f[cell(tds[0])] = cell(tds[1])
        kind = f.get('議案種類', '')
        if not kind: continue
        key = f"{f.get('議案提出回次')}-{kind}-{f.get('議案番号')}"
        if key in bills: continue
        body = None
        if hb:
            t = get(f'honbun/houan/{hb.group(1)}.htm')
            if t:
                t = text(t); i = t.find('第' ); m = re.search(r'第[一二三四五六七八九〇]+回\s*\n', t)
                t = t[m.start():] if m else t
                e = t.find('ホームページについて'); t = t[:e] if e > 0 else t
                body = '\n'.join(l.strip('　 \t\r') for l in t.split('\n') if l.strip('　 \t\r'))
        bills[key] = {'key': key, 'keika': k.group(1), 'honbun': hb.group(1) if hb else None, 'f': f, 'body': body}
    print(ses, len(bills), flush=True)
json.dump(list(bills.values()), open(out, 'w', encoding='utf-8'), ensure_ascii=False)
print('bills', len(bills), 'with text', sum(1 for b in bills.values() if b['body']))
