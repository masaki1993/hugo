#!/usr/bin/env python3
"""参議院サイトの本会議投票結果（押しボタン投票・記名投票）を取得して JSON にする。
使い方: python3 fetch_sangiin.py <キャッシュ用ディレクトリ> <出力 sangi.json> [回次 ...]
会派ごとの賛成・反対の票数と、チームみらいの会派に属する議員（と党首）一人ひとりの投票を残す。
"""
import sys, re, os, json, time, html, subprocess
BASE = 'https://www.sangiin.go.jp/japanese/touhyoulist/'
cache, out = sys.argv[1], sys.argv[2]
sessions = sys.argv[3:] or ['222', '221', '219']

def get(path):
    fn = os.path.join(cache, path.replace('/', '_'))
    if not os.path.exists(fn):
        r = subprocess.run(['curl', '-sS', '-L', '-m', '40', '-o', fn, '-w', '%{http_code}', BASE + path], capture_output=True, text=True)
        time.sleep(0.25)
        if r.stdout.strip() != '200':
            if os.path.exists(fn): os.remove(fn)
            return None
    return open(fn, 'rb').read().decode('utf-8', 'replace')

def clean(s): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', s))).strip()

LEADER = '安野貴博'  # 第219回は会派に属していなかったので、氏名でも拾う
votes = []
for ses in sessions:
    idx = get(f'{ses}/vote_ind.htm')
    if not idx: print('no index', ses); continue
    for page in re.findall(r'(?i)href="(\d{3}-\d{4}-v\d+\.htm)"', idx):
        h = get(f'{ses}/{page}')
        if not h or 'ankenmei' not in h: print('skip', page); continue
        d = re.search(r'(\d{4})年\s*(\d+)月\s*(\d+)日', h)
        title = clean(re.search(r'(?s)<dd>(.*?)</dd>', h).group(1))
        tot = re.search(r'賛成票\s*(\d+)\s*反対票\s*(\d+)', clean(re.search(r'(?s)<h3 class="tohyosousu">(.*?)</h3>', h).group(1)))
        parties, mirai = [], []
        for name, block in re.findall(r'(?s)<h4 class="party">(.*?)</h4>(.*?)(?=<h4 class="party">|<!--|$)', h):
            name = re.sub(r'\(\s*\d+名\)', '', clean(name)).strip()
            mem = re.findall(r'(?s)<li class="giin"><span class="pros">(.*?)</span><span class="cons">(.*?)</span><span class="names">(.*?)</span>', block)
            y = sum(1 for a, b, n in mem if clean(a)); n_ = sum(1 for a, b, n in mem if clean(b))
            parties.append([name, y, n_, len(mem)])
            for a, b, n in mem:
                nm = re.sub(r'\s+', '', clean(n))
                if 'みらい' in name or nm == LEADER: mirai.append([nm, 'yes' if clean(a) else 'no' if clean(b) else None, name])
        votes.append({'ses': int(ses), 'page': f'{ses}/{page}', 'date': '%s-%02d-%02d' % (d.group(1), int(d.group(2)), int(d.group(3))),
                      'title': title, 'yes': int(tot.group(1)), 'no': int(tot.group(2)), 'parties': parties, 'mirai': mirai})
    print(ses, len(votes), flush=True)
json.dump(votes, open(out, 'w', encoding='utf-8'), ensure_ascii=False)
print('votes', len(votes))
