// 都道府県コード（JIS X 0401）。Shopify の住所は province_code が "JP-13" の形で届く。
// province（名前）は言語設定によって "Tōkyō" などになるため、判定には使わない。
const JIS = [
  '北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県', '茨城県', '栃木県', '群馬県', '埼玉県', '千葉県', '東京都', '神奈川県',
  '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県', '岐阜県', '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県',
  '奈良県', '和歌山県', '鳥取県', '島根県', '岡山県', '広島県', '山口県', '徳島県', '香川県', '愛媛県', '高知県', '福岡県', '佐賀県', '長崎県',
  '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県',
];

/** "JP-13" や "13" → "東京都"。わからなければ null */
export function prefectureFromCode(code: string | null | undefined): string | null {
  if (!code) return null;
  const n = Number(String(code).replace(/^JP-/i, ''));
  return Number.isInteger(n) && n >= 1 && n <= 47 ? JIS[n - 1] : null;
}

export function codeFromPrefecture(name: string): string | null {
  const i = JIS.indexOf(name);
  return i < 0 ? null : `JP-${String(i + 1).padStart(2, '0')}`;
}

export const JIS_PREFECTURES = JIS;
