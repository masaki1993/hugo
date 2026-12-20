#!/usr/bin/env python3
"""国会会議録検索システム（国立国会図書館）の API から、参議院でのチームみらい会派の議員の発言を取得する。
使い方: python3 fetch_ndl.py <キャッシュ用ディレクトリ> <出力 speeches_san.json> [開始日 YYYY-MM-DD]
衆議院の発言は fetch_minutes.py（衆議院サイト）で取る。会議録の公開には時間差があるので、直近の会議は入らないことがある。
"""
import sys, os, json, time, subprocess
cache, out = sys.argv[1], sys.argv[2]
since = sys.argv[3] if len(sys.argv) > 3 else '2025-07-01'
NAMES = ['安野貴博', '尾辻朋実']
speeches = []
for name in NAMES:
    pos = 1
    while pos:
        fn = os.path.join(cache, f'{name}_{pos}.json')
        if not os.path.exists(fn):
            subprocess.run(['curl', '-sS', '-m', '60', '-G', 'https://kokkai.ndl.go.jp/api/speech', '--data-urlencode', f'speaker={name}', '--data-urlencode', f'from={since}',
                            '--data-urlencode', 'nameOfHouse=参議院', '--data-urlencode', 'maximumRecords=100', '--data-urlencode', f'startRecord={pos}', '--data-urlencode', 'recordPacking=json', '-o', fn], check=True)
            time.sleep(1)
        d = json.load(open(fn, encoding='utf-8'))
        for r in d.get('speechRecord', []):
            if r['speaker'].replace(' ', '').replace('　', '') != name: continue
            text = r['speech']; i = text.find('　')
            speeches.append({'url': r['speechURL'], 'ses': int(r['session']), 'house': '参', 'com': r['nameOfMeeting'], 'date': r['date'], 'no': r['issue'], 'seq': int(r['speechOrder']),
                             'who': name, 'group': r.get('speakerGroup') or '', 'text': text[i + 1:].strip() if 0 < i < 30 else text})
        pos = d.get('nextRecordPosition')
    print(name, len(speeches), flush=True)
json.dump(speeches, open(out, 'w', encoding='utf-8'), ensure_ascii=False)
