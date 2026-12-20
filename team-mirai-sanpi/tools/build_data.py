#!/usr/bin/env python3
"""raw.json（fetch_bills.py の出力）から、条文の特徴を数えた bills.json を作り、index.html に埋め込む。
使い方: python3 build_data.py <raw.json> <bills.json> <index.html>
特徴は正規表現で数えるだけ。意味の解釈はしていない。規則は FEATURES を見れば分かる。
"""
import sys, re, json
raw, out, page = sys.argv[1:4]

# [id, 表示名, 正規表現]
FEATURES = [
    ['oblig', '届出・提出などの義務', r'(届け出|提出し|報告し|申請し|作成し|保存し|納付し)なければならない'],
    ['omit', '手続の軽減', r'(添付|提出|書類|書面)[^。]{0,30}(省略|要しない)|入手することができるときは、この限りでない|手続の簡素化|負担の軽減を図る'],
    ['digital', 'デジタルでの処理', r'電子情報処理組織|情報通信技術|電磁的記録|電磁的方法|情報システム'],
    ['share', '機関どうしの情報提供', r'(資料|情報)(又は情報)?の提供(その他|を求め)|情報を提供することができる|情報の提供を行う'],
    ['review', '施行後の検討条項', r'(施行後|経過した場合|を目途として)[^。]{0,60}(検討を加え|検討が加えられ|見直し)'],
    ['verify', '検証・評価', r'検証し|検証を行|評価を行|効果を把握'],
    ['diet', '国会への報告', r'国会に(報告|提出)'],
    ['publish', '公表', r'公表(する|しなければ|するものと)'],
    ['notify', '本人・関係者への通知', r'通知(する|しなければ|するものと)'],
    ['reason', '理由の提示', r'理由を(示|付|提示|明らか)'],
    ['deleg', '政省令への委任', r'(政令|省令|規則)で定め'],
    ['penal', '罰則', r'拘禁刑|罰金に処|過料に処'],
    ['inspect', '立入検査・報告徴収', r'立入検査|立ち入り|報告を求め|報告若しくは資料の提出を求め'],
    ['order', '命令・勧告', r'命ずることができる|勧告することができる|勧告をすることができる'],
    ['exapa', '行政手続法の適用除外', r'行政手続法[^。]{0,40}適用しない'],
    ['sunset', '時限・失効', r'効力を失う|臨時的|年間に限り|までの間に限り'],
    ['council', '審議会の意見聴取', r'(審議会|調査会)[^。]{0,30}意見を聴'],
    ['muni', '自治体の義務', r'(市町村|都道府県|地方公共団体)(長)?は、[^。]{0,90}(なければならない|ものとする)'],
    ['spend', '給付・補助・基金', r'交付金|補助金|助成金|給付金|支援金|基金'],
    ['fund', '財源・負担の定め', r'財源|納付金|負担金|国庫'],
    ['remedy', '不服申立て・救済', r'審査請求|不服申立|苦情'],
    ['privacy', '情報の保護', r'個人情報|秘密を漏ら|目的以外の目的'],
]
KAN = '〇一二三四五六七八九'
def wareki(s):
    m = re.search(r'令和\s*(\d+)年\s*(\d+)月\s*(\d+)日', s or '')
    return f'{2018 + int(m.group(1))}-{int(m.group(2)):02d}-{int(m.group(3)):02d}' if m else ''
def parties(s):
    return sorted({'中道' if p.strip().startswith('中道') else p.strip() for p in (s or '').split(';') if p.strip()})

bills = []
for b in json.load(open(raw, encoding='utf-8')):
    f = b['f']; body = b['body'] or ''
    pro, con = parties(f.get('衆議院審議時賛成会派')), parties(f.get('衆議院審議時反対会派'))
    # 行ごとに、直前の条番号を覚えておく（根拠として表示するため）
    lines, art, fu = [], '前文', False
    for l in body.split('\n'):
        if re.match(r'^附[　 ]*則$', l): fu = True; art = '附則'
        elif re.match(r'^理[　 ]*由$', l): art = '提出理由'
        else:
            m = re.match(r'^(第[一二三四五六七八九十百]+条(?:の[一二三四五六七八九十]+)?)[　 ]', l)
            if m and art != '提出理由': art = ('附則' if fu else '') + m.group(1)
        lines.append((art, l))
    cnt, ev = {}, {}
    for fid, _, rx in FEATURES:
        r = re.compile(rx); n = 0; e = []
        for a, l in lines:
            if a == '提出理由': continue
            for m in r.finditer(l):
                n += 1
                if len(e) < 3 and (not e or e[-1][0] != a):
                    s = max(0, m.start() - 28); e.append([a, ('…' if s else '') + l[s:m.end() + 36] + '…'])
        if n: cnt[fid] = n; ev[fid] = e
    title = f.get('議案件名', '')
    res = (f.get('衆議院審議終了年月日／衆議院審議結果') or '').split('／')
    com = (f.get('衆議院付託年月日／衆議院付託委員会') or '／').split('／')[-1].strip()
    bills.append({
        'id': b['key'], 'ses': f.get('議案提出回次'), 'kind': f.get('議案種類'), 'no': int(f.get('議案番号') or 0), 'title': title,
        'by': f.get('議案提出者', ''), 'byParty': parties(f.get('議案提出会派')), 'recv': wareki(f.get('衆議院議案受理年月日')),
        'com': com, 'res': res[-1].strip() if len(res) > 1 else '', 'resAt': wareki(res[0]), 'att': f.get('衆議院審議時会派態度', ''),
        'pro': pro, 'con': con, 'sangi': (f.get('参議院審議終了年月日／参議院審議結果') or '／').split('／')[-1].strip(),
        'law': wareki(f.get('公布年月日／法律番号')), 'keika': b['keika'], 'honbun': b['honbun'], 'len': len(body),
        'isNew': '改正する' not in title and '廃止する' not in title, 'f': cnt, 'ev': ev,
        'mirai': 'yes' if 'チームみらい' in pro else 'no' if 'チームみらい' in con else None,
    })
bills.sort(key=lambda x: (x['ses'], x['kind'], x['no']))
data = {'built': sys.argv[4] if len(sys.argv) > 4 else '', 'features': [[a, b_] for a, b_, _ in FEATURES], 'rules': {a: c for a, _, c in FEATURES}, 'bills': bills}
js = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
open(out, 'w', encoding='utf-8').write(js)
h = open(page, encoding='utf-8').read()
a, z = '<script id="corpus" type="application/json">', '</script><!--/corpus-->'
i, j = h.index(a), h.index(z)
open(page, 'w', encoding='utf-8').write(h[:i + len(a)] + js + h[j:])
print('bills', len(bills), 'json bytes', len(js.encode()))
