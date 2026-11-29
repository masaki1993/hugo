// ギフトの指定（熨斗・包装・メッセージ）を確かめ、カート属性に変換する

import gift from '@content/gift.json';
import { CART_ATTR } from './attributes';

export const giftOptions = gift;

export interface GiftSelection {
  isGift: boolean;
  noshi?: string;
  noshiName?: string;
  wrapping?: string;
  message?: string;
}

export function validateGift(sel: GiftSelection): string | null {
  const optional = (v: unknown) => v === undefined || typeof v === 'string';
  if (!sel || typeof sel.isGift !== 'boolean' || ![sel.noshi, sel.noshiName, sel.wrapping, sel.message].every(optional)) return 'ギフトの指定が正しくありません';
  if (!sel.isGift) return null;
  if (sel.noshi && !gift.noshi.some((n) => n.id === sel.noshi)) return '熨斗の種類が正しくありません';
  if (sel.wrapping && !gift.wrapping.some((w) => w.id === sel.wrapping)) return '包装の指定が正しくありません';
  if ((sel.message ?? '').length > gift.messageMaxLength) return `メッセージは${gift.messageMaxLength}文字までです`;
  if ((sel.noshiName ?? '').length > gift.noshiNameMaxLength) return `名入れは${gift.noshiNameMaxLength}文字までです`;
  return null;
}

/** カート属性に書き込む値。ギフトでなければギフト関連のキーは空にする（前の指定が残らないように） */
export function giftAttributes(sel: GiftSelection): Record<string, string> {
  if (!sel.isGift) {
    return {
      [CART_ATTR.gift]: 'false',
      [CART_ATTR.giftNoshi]: '',
      [CART_ATTR.giftNoshiName]: '',
      [CART_ATTR.giftWrapping]: '',
      [CART_ATTR.giftMessage]: '',
      [CART_ATTR.hidePrices]: 'false',
    };
  }
  return {
    [CART_ATTR.gift]: 'true',
    [CART_ATTR.giftNoshi]: sel.noshi ?? 'none',
    // 熨斗なしのときは、名入れは使わない（熨斗を「なし」に戻したあとに、前に入れた名前が残っていても書き込まない）
    [CART_ATTR.giftNoshiName]: !sel.noshi || sel.noshi === 'none' ? '' : (sel.noshiName ?? '').trim(),
    [CART_ATTR.giftWrapping]: sel.wrapping ?? 'none',
    [CART_ATTR.giftMessage]: (sel.message ?? '').trim(),
    // ギフトには金額がわかる明細を同梱しない
    [CART_ATTR.hidePrices]: 'true',
  };
}

export function readGift(attrs: Record<string, string>): GiftSelection {
  return {
    isGift: attrs[CART_ATTR.gift] === 'true',
    noshi: attrs[CART_ATTR.giftNoshi] || 'none',
    noshiName: attrs[CART_ATTR.giftNoshiName] || '',
    wrapping: attrs[CART_ATTR.giftWrapping] || 'none',
    message: attrs[CART_ATTR.giftMessage] || '',
  };
}
