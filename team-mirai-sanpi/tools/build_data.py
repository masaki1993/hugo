#!/usr/bin/env python3
"""raw.json（fetch_bills.py の出力）から、条文の特徴を数えた bills.json を作り、index.html に埋め込む。
使い方: python3 build_data.py <raw.json> <bills.json> <index.html> <作成日> [sangi.json] [speeches.json] [speeches_san.json] [reasons.json] [notes.json]
参院の本会議投票（fetch_sangiin.py）を件名で議案に結び付け、衆院の会派記録がない議案は参院での党首の投票を賛否として使う。
特徴は正規表現で数えるだけ。意味の解釈はしていない。規則は FEATURES を見れば分かる。
"""
import sys, re, json
raw, out, page = sys.argv[1:4]
opt = sys.argv[5:] + [None] * 5
loadj = lambda p: json.load(open(p, encoding='utf-8')) if p else []
sangi, speeches, reasons = loadj(opt[0]), loadj(opt[1]) + loadj(opt[2]), (loadj(opt[3]) or {})
KGR = 'https://www.shugiin.go.jp/internet/itdb_kaigiroku.nsf/html/kaigiroku/'
MIN_SES = 219  # これより前に提出され、賛否の記録もない継続議案は載せない
LEADER = '安野貴博'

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
CANON = [('自由民主党', '自民'), ('日本維新の会', '維新'), ('中道', '中道'), ('立憲民主', '立憲'), ('国民民主党', '国民民主'), ('参政党', '参政'), ('日本共産党', '共産'),
         ('公明党', '公明'), ('れいわ新選組', 'れいわ'), ('日本保守党', '保守'), ('社会民主党', '社民'), ('チームみらい', 'チームみらい')]
def party(p):
    """会派名を、衆参で共通の短い名前にそろえる（例:「自由民主党・無所属の会」→「自民」）。"""
    p = p.strip()
    for k, v in CANON:
        if p.startswith(k): return v
    return p
def parties(s):
    return sorted({party(p) for p in (s or '').split(';') if p.strip()})

def norm(t):
    t = re.sub(r'^日程第[０-９0-9]+[　 ]*', '', t)
    t = re.sub(r'（[^（）]*(提出|送付|発議|回付)[^（）]*）$', '', t)
    return re.sub(r'[ 　]', '', t)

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
        'hpro': pro, 'hcon': con, 'sangi': (f.get('参議院審議終了年月日／参議院審議結果') or '／').split('／')[-1].strip(),
        'law': wareki(f.get('公布年月日／法律番号')), 'keika': b['keika'], 'honbun': b['honbun'], 'len': len(body),
        'isNew': '改正する' not in title and '廃止する' not in title, 'f': cnt, 'ev': ev,
        'miraiH': 'yes' if 'チームみらい' in pro else 'no' if 'チームみらい' in con else None, 'sv': [],
    })

# ---- 参院の本会議投票を議案に結び付ける ----
byTitle = {}
for b in bills: byTitle.setdefault(norm(b['title']), []).append(b)
unmatched = 0
for n, v in enumerate(sangi):
    key = norm(v['title'])
    c = byTitle.get(key) or [b for t, l in byTitle.items() if len(t) > 12 and (key.startswith(t) or t.startswith(key)) for b in l]
    want = '閣法' if '内閣提出' in v['title'] else '衆法' if '衆議院提出' in v['title'] else '参法' if '発議' in v['title'] else None
    c = [b for b in c if not want or b['kind'] == want] or c
    c.sort(key=lambda b: (abs(int(b['ses']) - v['ses']), b['kind'] != want))
    pv = [[party(p), y, no] for p, y, no, _ in v['parties'] if '属しない' not in p]
    me = [m for m in v['mirai'] if m[0] == LEADER]
    rec = {'date': v['date'], 'page': v['page'], 'yes': v['yes'], 'no': v['no'], 'title': v['title'],
           'leader': me[0][1] if me else None, 'mates': [[m[0], m[1]] for m in v['mirai'] if m[0] != LEADER],
           'pro': sorted(p for p, y, no in pv if y > no), 'con': sorted(p for p, y, no in pv if no > y)}
    if c: c[0]['sv'].append(rec)
    else:
        unmatched += 1
        bills.append({'id': f"{v['ses']}-参院採決-{n}", 'ses': str(v['ses']), 'kind': '参院採決', 'no': n, 'title': re.sub(r'^日程第[０-９0-9]+[　 ]*', '', v['title']),
                      'by': '', 'byParty': [], 'recv': v['date'], 'com': '', 'res': '', 'resAt': '', 'att': '', 'hpro': [], 'hcon': [], 'sangi': '可決' if v['yes'] > v['no'] else '否決',
                      'law': '', 'keika': None, 'honbun': None, 'len': 0, 'isNew': False, 'f': {}, 'ev': {}, 'miraiH': None, 'sv': [rec]})

# ---- 賛否のラベル。衆院の会派記録を優先し、なければ参院での党首の投票 ----
for b in bills:
    s = [x for x in b['sv'] if x['leader']]
    b['miraiS'] = s[0]['leader'] if s else None  # 同じ議案に採決が複数あるときは最初のもの（本体の採決）
    if b['miraiH']: b['mirai'], b['ch'], b['pro'], b['con'] = b['miraiH'], '衆', b['hpro'], b['hcon']
    elif b['miraiS']:
        b['mirai'], b['ch'] = b['miraiS'], '参'
        b['pro'] = sorted((set(s[0]['pro']) - {'チームみらい'}) | ({'チームみらい'} if b['mirai'] == 'yes' else set()))
        b['con'] = sorted((set(s[0]['con']) - {'チームみらい'}) | ({'チームみらい'} if b['mirai'] == 'no' else set()))
    else: b['mirai'], b['ch'], b['pro'], b['con'] = None, None, b['hpro'], b['hcon']
    b['sp'] = []; b['why'] = reasons.get(b['id'])
    rs = {}
    # 基準ごとに、いちばん強い賛成側の理由といちばん強い反対側の理由を足す（同じ基準の懸念を重ねても「反対の主な理由」と同じ重さにはしない）
    for c in {r['crit'] for r in (b['why'] or {}).get('items', [])}:
        v = [r['val'] for r in b['why']['items'] if r['crit'] == c]
        rs[c] = max([x for x in v if x > 0] or [0]) + min([x for x in v if x < 0] or [0])
    b['rs'] = rs
bills = [b for b in bills if b['mirai'] or int(b['ses']) >= MIN_SES]

# ---- 会議録の発言を議案に結び付ける（発言の中に件名、または件名の主要部分が出てくるもの） ----
# 件名が発言にそのまま出てこない議案の呼び名
ALIAS = {'221-予算-1': ['令和八年度一般会計予算', '令和八年度総予算'], '221-予算-7': ['令和八年度補正予算'], '222-閣法-1': ['飲食料品消費税減税法案', '消費税減税法案'],
         '222-衆法-3': ['比例代表の定数を三十一削減'], '221-閣法-61': ['内閣提出の刑事訴訟法改正案'], '221-衆法-27': ['副首都法案']}
def short(t):
    t = re.sub(r'の一部を改正する(等の)?法律案$|に関する法律案$|法律案$|法案$', '', t)
    return t
idx = [(short(b['title']), b) for b in bills if b['kind'] in ('衆法', '参法', '閣法') and len(short(b['title'])) >= 6]
idx += [(k, b) for b in bills for k in ALIAS.get(b['id'], [])]
for s in speeches:
    t = s['text']
    deb = bool(re.search(r'立場(から|で)[^。]{0,20}討論|討論(を)?(いた|行|し)', t[:400]))
    st = 'no' if re.search(r'反対の立場', t[:400]) else 'yes' if re.search(r'賛成の立場', t[:400]) else None
    for key, b in idx:
        if key in t and abs(int(b['ses']) - s['ses']) <= 1:
            b['sp'].append({'url': s.get('url') or KGR + s['file'], 'com': ('参院' if s.get('house') == '参' else '衆院') + s['com'], 'date': s['date'], 'who': s['who'], 'deb': deb, 'st': st if deb else None,
                            'len': len(t), 'ex': t[:900] + ('…' if len(t) > 900 else '') if deb else t[:160] + '…'})
for b in bills:
    b['sp'].sort(key=lambda x: (not x['deb'], x['date']))
    b['nsp'] = len(b['sp']); b['sp'] = b['sp'][:6]

# ---- 発言の中で、各判断基準に関わる語がどれだけ出てくるか（配点の参考。語句の一致で数えるだけ） ----
VALUE_WORDS = {
    'r1': r'検証|エビデンス|ＥＢＰＭ|データに基づ|定量的|効果測定|ＫＰＩ|政策効果',
    'r2': r'所得制限|逆進|働き控え|低所得|中低所得|必要な人|年収の壁|対象から外|届かない',
    'r3': r'財源|将来世代|制度設計|恒久的|持続可能',
    'r4': r'立法事実|合理的な根拠|根拠が示|必要性|喫緊|国際基準',
    'r5': r'表現の自由|萎縮|人権|権利の|救済|プライバシー|個人情報|歯止め',
    'r6': r'議事録|透明性|情報公開|合意形成|熟議|説明責任|プロセス',
    'r7': r'民意|新陳代謝|多様性|選挙制度|新規参入',
    'r8': r'デジタル|ＡＩ|システム|オンライン|ＤＸ|事務負担|自動化|データ連携|ワンスオンリー',
    'r9': r'人事院勧告|定例|期限の延長',
    'r10': r'マニフェスト|公約|一貫して',
}
vstat = {'n': len(speeches), 'hits': {k: sum(1 for s in speeches if re.search(rx, s['text'])) for k, rx in VALUE_WORDS.items()}, 'words': VALUE_WORDS}
bills.sort(key=lambda x: (x['ses'], x['kind'], x['no']))
# ---- 党公式 note の記事（国会発言の書き起こしは会議録と重なるので除く）で、同じ語を数える ----
import unicodedata
nfk = lambda s: unicodedata.normalize('NFKC', s)
notes = [n for n in loadj(opt[4]) if not re.search(r'(委員会|本会議|審査会|調査会|協議会).{0,12}(質疑|討論|発言)|質疑答弁', n['title'])]
nstat = {'n': len(notes), 'all': len(loadj(opt[4])), 'hits': {k: sum(1 for n in notes if re.search(nfk(rx), nfk(n['text']))) for k, rx in VALUE_WORDS.items()}}
data = {'speech': vstat, 'note': nstat, 'built': sys.argv[4] if len(sys.argv) > 4 else '', 'features': [[a, b_] for a, b_, _ in FEATURES], 'rules': {a: c for a, _, c in FEATURES}, 'bills': bills}
js = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
open(out, 'w', encoding='utf-8').write(js)
h = open(page, encoding='utf-8').read()
a, z = '<script id="corpus" type="application/json">', '</script><!--/corpus-->'
i, j = h.index(a), h.index(z)
open(page, 'w', encoding='utf-8').write(h[:i + len(a)] + js + h[j:])
lab = [b for b in bills if b['mirai']]
print('items', len(bills), 'labelled', len(lab), 'yes', sum(b['mirai'] == 'yes' for b in lab), 'no', sum(b['mirai'] == 'no' for b in lab),
      'sangiin unmatched', unmatched, 'chamber differs', sum(1 for b in bills if b['miraiH'] and b['miraiS'] and b['miraiH'] != b['miraiS']), 'json bytes', len(js.encode()))
