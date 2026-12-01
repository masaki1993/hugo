import { storefrontConfig } from '../shopify/storefront';
import { demoAdapter } from './demo';
import { shopifyAdapter } from './shopify';
import type { CommerceAdapter } from './types';

/** Shopify の接続設定があれば Shopify、なければデモモード */
export function commerce(): CommerceAdapter {
  return storefrontConfig() ? shopifyAdapter : demoAdapter;
}

export const isDemo = () => !storefrontConfig();

export type { CommerceAdapter, LineInput } from './types';
