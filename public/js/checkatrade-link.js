// "Or try Checkatrade" link under thin search results.
// When our own search finds few results, ai-search.js fires "sb:thin-results" with what the visitor
// typed and the trade names the AI read from it. This file matches those words against the trade list
// in site.config.json checkatradeSearch.trades (served as /checkatrade-trades.json) and adds one plain
// search link, e.g. checkatrade.com/Search/plumber/in/PR8. Nothing is copied from Checkatrade.
(function () {
  var html = document.documentElement;
  var LOC = html.dataset.ctLoc;
  if (!LOC) return;
  var TOWN = html.dataset.town || LOC;
  var trades = null;

  function words(s) { return String(s).toLowerCase().split(/[^a-z]+/).filter(Boolean); }

  function load() {
    if (!trades) trades = fetch('/checkatrade-trades.json').then(function (r) { return r.ok ? r.json() : []; })
      .then(function (list) { return list.map(function (t) { return { w: words(t[0]), slug: t[1], label: t[2] }; }); })
      .catch(function () { return []; });
    return trades;
  }

  // The trade sharing the most words with the earliest phrase that matches anything.
  function best(list, phrases) {
    for (var i = 0; i < phrases.length; i++) {
      var pw = words(phrases[i]), top = null, topHits = 0;
      list.forEach(function (t) {
        var hits = t.w.filter(function (w) { return pw.indexOf(w) >= 0; }).length;
        if (hits > topHits) { top = t; topHits = hits; }
      });
      if (top) return top;
    }
    return null;
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  document.addEventListener('sb:thin-results', function (e) {
    var d = e.detail || {}, root = e.target, q = d.q, box = d.box;
    // What the visitor typed first, then the AI's trade names (they turn "sparky" into "electrician").
    var phrases = [q].concat(d.trades || []);
    // Wait for ai-search.js to finish drawing its box, then add the link to it.
    load().then(function (list) {
      var input = root.querySelector && root.querySelector('input');
      if (input && input.value.trim() !== q) return; // the visitor has typed something else since
      var t = best(list, phrases);
      if (!t || !box || box.querySelector('.ct-link')) return;
      var p = document.createElement('p');
      p.className = 'ct-link';
      p.innerHTML = 'Or try Checkatrade: <a href="https://www.checkatrade.com/Search/' + encodeURIComponent(t.slug) + '/in/' + encodeURIComponent(LOC) +
        '" rel="nofollow noopener" target="_blank">' + esc(t.label) + ' near ' + esc(TOWN) + '</a>';
      box.appendChild(p);
    });
  });
})();
