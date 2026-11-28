export default {
  out: '404.html',
  title: 'ページが見つかりません',
  head: '<meta name="robots" content="noindex">',
  render: ({ root }) => `
<section class="section center notfound">
  <div class="wrap wrap--narrow">
    <p class="eyebrow" lang="en">404</p>
    <h1 class="page-title">ページが見つかりません</h1>
    <p>お探しのページは、移動したか、なくなってしまったようです。</p>
    <p><a class="btn" href="${root}index.html">トップページへ</a></p>
  </div>
</section>
`,
};
