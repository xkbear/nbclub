// Keep a shared passage when switching editions. The original links also work without JS.
(() => {
  const edition = document.querySelector('header .language-link');
  if (!edition) return;
  const other = edition.getAttribute('href');
  const switches = [...document.querySelectorAll('header a, footer a')]
    .filter(link => link.getAttribute('href') === other);

  // Guides only share a subset of their headings. Recaps share all passages.
  const shared = document.currentScript?.dataset.sharedSections?.split(/\s+/);
  function matchPassage() {
    const id = location.hash.slice(1);
    const target = document.getElementById(id);
    const paired = !shared || shared.includes(id);
    const fragment = paired && target?.closest('main') && /^[a-z][a-z0-9-]*$/.test(id) ? '#' + id : '';
    for (const link of switches) link.setAttribute('href', other + fragment);
  }
  matchPassage();
  addEventListener('hashchange', matchPassage);
  addEventListener('pageshow', matchPassage);
})();
