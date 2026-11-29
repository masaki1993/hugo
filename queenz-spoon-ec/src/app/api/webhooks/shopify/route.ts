// Shopify Webhook の受け口（カスタムアプリ）。
// 処理は 200 を返す前に終える（先に返してあとで処理すると、失敗しても Shopify が再送してくれない）。
// Shopify が待つのは5秒。読み込みは同時に行い、在庫の商品 ID は覚えておく。超えるようなら、キュー（Vercel Queues など）に積んで受け取りだけ返す形に変える。
// 登録するトピック（extensions/shopify.app.toml.example と同じ）：orders/create、orders/cancelled、products/create・update・delete、inventory_levels/update、metaobjects/create・update・delete
import { NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { MemoryEventStore, SupabaseEventStore, applyCancel, applyPlan, inventoryMode, planOrderCreatedSafe, variantGid, verifyShopifyHmac, type Catalog, type EventStore, type WebhookOrder } from '@/lib/webhook';
import { adminActions } from '@/lib/shopify/admin';
import { commerce } from '@/lib/commerce';
import { CATALOG_TAG } from '@/lib/commerce/shopify';
import { bookedShipmentsExcluding, recordShipment, removeShipment } from '@/lib/booked';

export const runtime = 'nodejs';

const memory = new MemoryEventStore();
function eventStore(): EventStore {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? new SupabaseEventStore(url, key) : memory;
}

export async function POST(req: Request) {
  // 署名は、届いたバイト列そのもので確かめる（文字列に直してからだと、不正なバイトが置き換わって別物になる）
  const bytes = new Uint8Array(await req.arrayBuffer());
  const raw = new TextDecoder().decode(bytes);
  if (!verifyShopifyHmac(bytes, req.headers.get('x-shopify-hmac-sha256'), process.env.SHOPIFY_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: 'invalid signature' }, { status: 401 });
  }
  const eventId = req.headers.get('x-shopify-event-id') || req.headers.get('x-shopify-webhook-id');
  if (!eventId) return NextResponse.json({ error: 'missing event id' }, { status: 400 });
  const topic = req.headers.get('x-shopify-topic');

  // 商品・在庫が変わったら、商品一覧のキャッシュを捨てる（何度届いても同じ結果なので、重複判定は不要）
  if (topic === 'products/update' || topic === 'products/create' || topic === 'products/delete' || topic === 'inventory_levels/update') {
    revalidateTag(CATALOG_TAG);
    return NextResponse.json({ ok: true, revalidated: CATALOG_TAG });
  }

  if (topic?.startsWith('metaobjects/')) {
    revalidateTag('content');
    return NextResponse.json({ ok: true, revalidated: 'content' });
  }

  // 扱うのは注文の作成とキャンセルだけ。ほかのトピックは記録せずに返す
  if (topic !== 'orders/create' && topic !== 'orders/cancelled') return NextResponse.json({ ok: true, ignored: topic });
  // 同じ出来事から複数のトピックが届くと、イベント ID が同じになる。トピックと組にして見分ける
  const eventKey = `${topic}:${eventId}`;
  const store = eventStore();
  // 在庫を Webhook で減らすモードでは、重複判定を必ず共有の保存先（Supabase）で行う。
  // メモリ上の記録は台ごとに別なので、同じ注文が別の台に届くと在庫を二重に減らしてしまう。設定がなければ処理しない
  if (store === memory && inventoryMode() === 'webhook' && process.env.NODE_ENV === 'production') {
    console.error('INVENTORY_MODE=webhook には SUPABASE_URL と SUPABASE_SERVICE_ROLE_KEY が必要です（Webhook を処理していません）');
    return NextResponse.json({ error: 'durable event store required' }, { status: 500 });
  }
  const claim = await store.claim(eventKey);
  // 処理済みのイベントは、何もせず 200 を返す（Shopify の再送を止める）
  if (claim === 'done') return NextResponse.json({ ok: true, duplicate: true });
  // ほかがまだ処理中（最初の処理が5秒を超えて、再送が届いた）。200 を返すと再送が止まり、最初の処理が失敗したときに取りこぼすので、
  // 503 を返してあとでもう一度送ってもらう（そのときには完了しているか、止まっていれば引き取る）
  if (claim === 'processing') return NextResponse.json({ error: 'still processing' }, { status: 503, headers: { 'Retry-After': '120' } });
  if (topic === 'orders/cancelled') {
    try {
      const order = JSON.parse(raw) as WebhookOrder;
      // 注文時点の記録（発送フレーバーと出荷予定日）を読んで、その数だけ戻す
      const record = await adminActions.getOrderRecord(order.admin_graphql_api_id);
      if (record) {
        await applyCancel(order.admin_graphql_api_id, record.shipped, adminActions, inventoryMode(), record.inventoryAdjusted === true);
        await removeShipment(order.admin_graphql_api_id).catch((e) => console.error('removeShipment failed', e));
      }
      await store.done(eventKey);
      return NextResponse.json({ ok: true, cancelled: true, restocked: record ? record.shipped.length : 0 });
    } catch (e) {
      await store.release(eventKey);
      console.error('webhook orders/cancelled failed', e);
      return NextResponse.json({ error: 'processing failed' }, { status: 500 });
    }
  }
  if (topic === 'orders/create') {
    try {
      const order = JSON.parse(raw) as WebhookOrder;
      const c = commerce();
      // Shopify は Webhook の応答を5秒待つ。商品一覧は60秒キャッシュ、明細の読み直しと出荷件数は同時に取りにいく。
      // バンドルを展開するモードでは、注文の明細がフレーバーになっているので、親のセットつきで読み直す。
      // 読み直しに失敗したら、そのまま失敗にして Shopify に再送してもらう（Webhook の明細だけで進めると、発送フレーバーが空のまま確定してしまう）
      const [sets, flavors, booked, lines, cancelledNow] = await Promise.all([
        c.getSets(),
        c.getFlavors(),
        bookedShipmentsExcluding(order.admin_graphql_api_id),
        inventoryMode() === 'bundle' ? adminActions.getOrderLines(order.admin_graphql_api_id) : Promise.resolve(undefined),
        // 在庫を Webhook で減らすモードでは、いまの注文の状態も読む。通知の中身は作成時点のものなので、
        // キャンセルのあとに届いた（再送された）作成の通知で在庫を減らさないよう、いまキャンセル済みかを確かめる
        inventoryMode() === 'webhook' && adminActions.isCancelled ? adminActions.isCancelled(order.admin_graphql_api_id) : Promise.resolve(false),
      ]);
      if (cancelledNow && !order.cancelled_at) order.cancelled_at = new Date().toISOString();
      const catalog: Catalog = {
        // セットはバリアント ID で引く（商品名では突き合わせない）
        sets: Object.fromEntries(sets.map((s) => [variantGid(s.variantId), { size: s.size, fixedFlavors: s.type === 'omakase' ? s.fixedFlavors : undefined }])),
        flavorTitles: Object.fromEntries(flavors.map((f) => [f.handle, f.title])),
      };
      const plan = planOrderCreatedSafe(order, catalog, lines?.length ? lines : undefined, booked);
      await applyPlan(order.admin_graphql_api_id, plan, adminActions);
      // 繁忙期の出荷上限のために、出荷日ごとの件数を数える（Supabase があるときだけ）
      if (!order.cancelled_at) await recordShipment(order.admin_graphql_api_id, plan.shipDate).catch((e) => console.error('recordShipment failed', e));
      await store.done(eventKey);
      return NextResponse.json({ ok: true, tags: plan.tags, shipDate: plan.shipDate });
    } catch (e) {
      // 失敗したら記録を消して 500 を返す（Shopify が再送したときに、もう一度処理できる）
      await store.release(eventKey);
      console.error('webhook orders/create failed', e);
      return NextResponse.json({ error: 'processing failed' }, { status: 500 });
    }
  }
  return NextResponse.json({ ok: true, ignored: topic });
}
