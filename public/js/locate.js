// Adds a "show my location" button to a Leaflet map. Shared by the listing and category pages.
// The position never leaves the browser: it is drawn on the map and passed to the page as an event.
(function () {
  var ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M12 1.5v3.5M12 19v3.5M1.5 12H5M19 12h3.5"/></svg>';
  window.sbAddLocate = function (L, map) {
    if (!navigator.geolocation || !L || !map) return;
    var here = null, ring = null, btn = null, msg = null;
    var Ctl = L.Control.extend({
      options: { position: 'topleft' },
      onAdd: function () {
        var box = L.DomUtil.create('div', 'leaflet-bar sb-locate');
        btn = L.DomUtil.create('a', '', box);
        btn.href = '#';
        btn.setAttribute('role', 'button');
        btn.title = 'Show my location';
        btn.setAttribute('aria-label', 'Show my location');
        btn.innerHTML = ICON;
        msg = L.DomUtil.create('span', 'sb-locate-msg', box);
        msg.setAttribute('role', 'status');
        L.DomEvent.disableClickPropagation(box);
        L.DomEvent.on(btn, 'click', function (e) {
          L.DomEvent.preventDefault(e);
          msg.textContent = 'Finding you…';
          box.classList.add('busy');
          map.locate({ setView: true, maxZoom: 16, enableHighAccuracy: true, timeout: 15000 });
        });
        return box;
      },
    });
    map.addControl(new Ctl());
    map.on('locationfound', function (e) {
      msg.textContent = '';
      btn.parentNode.classList.remove('busy');
      if (here) { here.setLatLng(e.latlng); ring.setLatLng(e.latlng).setRadius(e.accuracy); }
      else {
        ring = L.circle(e.latlng, { radius: e.accuracy, weight: 1, color: '#c8392b', fillOpacity: 0.08, interactive: false }).addTo(map);
        here = L.circleMarker(e.latlng, { radius: 7, weight: 3, color: '#fff', fillColor: '#c8392b', fillOpacity: 1 }).addTo(map).bindTooltip('You are here');
      }
      window.dispatchEvent(new CustomEvent('sb-location', { detail: { lat: e.latlng.lat, lng: e.latlng.lng, source: 'map' } }));
    });
    map.on('locationerror', function (e) {
      btn.parentNode.classList.remove('busy');
      msg.textContent = e.code === 1 ? 'Location is turned off for this site.' : 'Could not find your location just now.';
      setTimeout(function () { msg.textContent = ''; }, 5000);
    });
  };
})();
