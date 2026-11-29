'use client';

import { useRef } from 'react';

/** 並び替え・在庫は選んだらすぐ反映。価格は入力して「適用」。JS が無くても「適用」で動く（GET フォーム） */
export function CollectionFilters({ sorts, sort, stock, min, max }: { sorts: [string, string][]; sort: string; stock: boolean; min?: number; max?: number }) {
  const form = useRef<HTMLFormElement>(null);
  const submit = () => form.current?.requestSubmit();
  return (
    <form ref={form} method="get" className="mt-8 grid gap-4 border-y border-line py-4 text-sm md:grid-cols-[auto_1fr_auto] md:items-end">
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" name="stock" value="in" defaultChecked={stock} onChange={submit} className="h-5 w-5 accent-rose" />
        在庫ありのみ
      </label>
      <fieldset className="flex flex-wrap items-end gap-2">
        <legend className="sr-only">価格で絞り込む</legend>
        <label className="grid gap-1"><span className="note">価格（下限）</span><input type="number" name="min" min={0} step={100} inputMode="numeric" defaultValue={min ?? ''} placeholder="¥" className="input !min-h-10 !w-28 !py-1" /></label>
        <span aria-hidden="true" className="pb-2">〜</span>
        <label className="grid gap-1"><span className="note">価格（上限）</span><input type="number" name="max" min={0} step={100} inputMode="numeric" defaultValue={max ?? ''} placeholder="¥" className="input !min-h-10 !w-28 !py-1" /></label>
        <button className="btn btn-ghost btn-sm">適用</button>
      </fieldset>
      <div className="flex items-center gap-2">
        <label htmlFor="sort">並び替え</label>
        <select id="sort" name="sort" defaultValue={sort} onChange={submit} className="input !min-h-10 !w-auto !py-1">
          {sorts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
    </form>
  );
}
