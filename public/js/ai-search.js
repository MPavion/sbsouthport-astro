// AI help under the search box. When the normal search finds fewer than a few results
// (e.g. "aerial fitter"), ask /api/suggest which categories could help and show them as links.
// If the AI is switched off or not set up, the endpoint returns nothing and the search is unchanged.
(function () {
  var MIN = Number(document.documentElement.dataset.aiMin || 0);
  if (!MIN) return; // aiSearch disabled in site.config.json
  var pf = null, timers = new WeakMap(), seen = new WeakMap();

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function box(root) {
    var b = root.querySelector('.ai-suggest');
    if (!b) {
      b = document.createElement('div');
      b.className = 'ai-suggest';
      b.setAttribute('aria-live', 'polite');
      root.appendChild(b); // below Pagefind's own results or its "No results" line
    }
    return b;
  }

  async function check(root, q) {
    q = (q || '').trim();
    var b = box(root);
    if (q.length < 3) { b.innerHTML = ''; return; }
    seen.set(root, q);
    try {
      if (!pf) { pf = await import('/pagefind-strict/pagefind.js'); await pf.init(); }
      var found = (await pf.search(q)).results.length;
      if (seen.get(root) !== q) return;
      if (found >= MIN) { b.innerHTML = ''; return; }
      b.innerHTML = '<p class="ai-suggest-note">Looking for other kinds of business that could help…</p>';
      var r = await fetch('/api/suggest?v=' + (document.documentElement.dataset.aiV || 1) + '&q=' + encodeURIComponent(q));
      var data = r.ok ? await r.json() : { suggestions: [] };
      if (seen.get(root) !== q) return;
      var s = data.suggestions || [];
      root.dispatchEvent(new CustomEvent('sb:thin-results', { bubbles: true, detail: { q: q, found: found, trades: data.trades || [], categories: s, box: b } }));
      if (!s.length) { b.innerHTML = ''; return; }
      b.innerHTML = '<p><strong>' + (found ? 'You could also try' : 'No exact match, but these could help') + '</strong></p>' +
        '<div class="chips">' + s.map(function (c) {
          return '<a class="chip" href="/listing-category/' + encodeURIComponent(c.id) + '/">' + esc(c.name) + ' <b>' + c.count + '</b></a>';
        }).join('') + '</div>' +
        '<p class="ai-suggest-note">Suggested by AI from what you typed, so check the business does the job.</p>';
    } catch (e) {
      b.innerHTML = '';
    }
  }

  function later(root, q) {
    clearTimeout(timers.get(root));
    timers.set(root, setTimeout(function () { check(root, q); }, 700));
  }

  // Typing in any Pagefind search box.
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t.classList || !t.classList.contains('pagefind-ui__search-input')) return;
    later(t.closest('.pagefind-ui'), t.value);
  });
  // Searches started from code (the home page box, /search/?q=).
  window.sbAiSearch = function (el, q) {
    var root = el && (el.closest('.pagefind-ui') || el.querySelector('.pagefind-ui') || el);
    if (root) later(root, q);
  };
})();
