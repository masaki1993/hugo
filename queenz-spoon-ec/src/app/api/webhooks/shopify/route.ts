// Shopify Webhook の受け口（カスタムアプリ）。Shopify 側で orders/create を登録する。
import { NextResponse } from 'next/server';
import { MemoryEventStore, SupabaseEventStore, applyPlan, planOrderCreated, verifyShopifyHmac, type EventStore, type WebhookOrder } from '@/lib/webhook';
import { adminActions } from '@/lib/shopify/admin';
import { commerce } from '@/lib/commerce';

export const runtime = 'nodejs';

const memory = new MemoryEventStore();
function eventStore(): EventStore {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? new SupabaseEventStore(url, key) : memory;
}

export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyShopifyHmac(raw, req.headers.get('x-shopify-hmac-sha256'), process.env.SHOPIFY_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: 'invalid signature' }, { status: 401 });
  }
  const eventId = req.headers.get('x-shopify-event-id') || req.headers.get('x-shopify-webhook-id');
  if (!eventId) return NextResponse.json({ error: 'missing event id' }, { status: 400 });
  const store = eventStore();
  if (!(await store.claim(eventId))) {
    // 重複して届いたイベントは、何もせず 200 を返す（Shopify の再送を止める）
    return NextResponse.json({ ok: true, duplicate: true });
  }
  const topic = req.headers.get('x-shopify-topic');
  if (topic === 'orders/create') {
    try {
      const order = JSON.parse(raw) as WebhookOrder;
      const sets = await commerce().getSets();
      const fixed = Object.fromEntries(sets.filter((s) => s.type === 'omakase' && s.fixedFlavors).map((s) => [s.title, s.fixedFlavors!]));
      const plan = planOrderCreated(order, fixed);
      await applyPlan(order.admin_graphql_api_id, plan, adminActions);
      return NextResponse.json({ ok: true, tags: plan.tags });
    } catch (e) {
      // 失敗したら記録を消して 500 を返す（Shopify が再送したときに、もう一度処理できる）
      await store.release(eventId);
      console.error('webhook orders/create failed', e);
      return NextResponse.json({ error: 'processing failed' }, { status: 500 });
    }
  }
  return NextResponse.json({ ok: true, ignored: topic });
}
