#!/usr/bin/env python3
"""衆議院サイトの会議録（本会議・各委員会）から、チームみらい所属議員の発言を取り出して JSON にする。
使い方: python3 fetch_minutes.py <キャッシュ用ディレクトリ> <出力 speeches.json> [回次 ...]
発言者の判定: 会議録の中に議員の氏名があり、発言者の表示が「姓＋委員」「姓（名の1字）＋委員」「氏名＋君」のいずれかであるもの。
"""
import sys, re, os, json, time, html, subprocess
BASE = 'https://www.shugiin.go.jp/internet/itdb_kaigiroku.nsf/html/kaigiroku/'
cache, out = sys.argv[1], sys.argv[2]
sessions = sys.argv[3:] or ['222', '221']
MEMBERS = ['高山 聡史', '土橋 章宏', '林 拓海', '古川 あおい', '山田 瑛理', '宇佐美 登', '河合 道雄', '小林 修平', '峰島 侑也', '武藤 かず子', '須田 英太郎']

def get(path, keep=True):
    fn = os.path.join(cache, path)
    if not os.path.exists(fn) or not keep:
        r = subprocess.run(['curl', '-sS', '-m', '90', '-o', fn, '-w', '%{http_code}', BASE + path], capture_output=True, text=True)
        time.sleep(0.2)
        if r.stdout.strip() != '200':
            if os.path.exists(fn): os.remove(fn)
            return None
    return open(fn, 'rb').read().decode('cp932', 'replace')

def clean(s): return html.unescape(re.sub(r'<[^>]+>', '', re.sub(r'(?i)<br\s*/?>', '\n', s)))

top = get('kaigi_l.htm', keep=False)
speeches, nfiles = [], 0
for lst, cname in re.findall(r'(?is)<a[^>]+href="(\d{4}_l\.htm)"[^>]*>(.*?)</a>', top):
    cname = re.sub(r'\s+', '', clean(cname))
    page = get(lst, keep=False)
    if not page: continue
    files = sorted(set(f for f in re.findall(r'(?i)href="(\d{4}(\d{3})\d{8}\d{3}\.htm)"', page) if f[1] in sessions))
    for fn, ses in files:
        h = get(fn)
        if not h: continue
        nfiles += 1
        body = clean(h); flat = re.sub(r'[ 　]', '', body)
        present = [m for m in MEMBERS if m.replace(' ', '') in flat]
        if not present: continue
        labels = {}
        for m in present:
            sei, mei = m.split(' ')
            for lab in (sei + '委員', f'{sei}（{mei[0]}）委員', sei + mei + '君'): labels[lab] = m
        date = '%s-%s-%s' % (fn[7:11], fn[11:13], fn[13:15])
        parts = re.split(r'\n○', body)
        for i, p in enumerate(parts[1:], 1):
            m = re.match(r'([^　\n]{1,30})　', p)
            if not m: continue
            lab = re.sub(r'[ 　]', '', m.group(1))
            if lab not in labels: continue
            text = re.sub(r'\n\s*\n+', '\n', p[m.end():]).strip()
            speeches.append({'file': fn, 'ses': int(ses), 'com': cname, 'date': date, 'no': int(fn[15:18]), 'seq': i, 'who': labels[lab], 'text': text})
    print(cname, nfiles, len(speeches), flush=True)
json.dump(speeches, open(out, 'w', encoding='utf-8'), ensure_ascii=False)
print('files', nfiles, 'speeches', len(speeches))
