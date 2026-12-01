'use client';

// レイアウトごと表示できなかったときの最後の画面（スタイルシートに頼らない）
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="ja">
      <body style={{ fontFamily: 'sans-serif', textAlign: 'center', padding: '4rem 1rem', color: '#2b2422', background: '#faf6f0' }}>
        <h1 style={{ fontSize: '1.5rem' }}>ただいまページを表示できません</h1>
        <p>時間をおいて、もう一度お試しください。</p>
        <p><button type="button" onClick={reset} style={{ padding: '0.75rem 1.5rem', fontSize: '1rem' }}>もう一度読み込む</button></p>
      </body>
    </html>
  );
}
