/* 지각비 정산 PWA 서비스 워커 v4 (v2.2.0) — network-first · 구버전 자동 갱신 · OneSignal 경로 보호 */
var CACHE_NAME = 'latefee-settlement-v4';
var CACHE_PREFIX = 'latefee-settlement-';
var PRECACHE = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon-96.png'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(PRECACHE.map(function (u) {
        return fetch(new Request(u, { cache: 'no-store' })).then(function (res) {
          if (res && res.ok) return cache.put(u, res);
        }).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      var olds = keys.filter(function (k) { return k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE_NAME; });
      return Promise.all(olds.map(function (k) { return caches.delete(k); })).then(function () { return olds.length > 0; });
    }).then(function (hadOld) {
      return self.clients.claim().then(function () { return hadOld; });
    }).then(function (hadOld) {
      if (!hadOld) return;
      return fetch('./version.json', { cache: 'no-store' }).then(function (r) {
        if (!r || !r.ok) return;
        return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
          list.forEach(function (c) {
            try { c.postMessage({ type: 'LF_SW_ACTIVATED', cache: CACHE_NAME }); } catch (e) {}
          });
        });
      }).catch(function () {});
    })
  );
});

self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  // Apps Script API, OneSignal CDN 등 외부 요청은 서비스 워커를 거치지 않는다
  if (url.origin !== self.location.origin) return;

  // v2.1.0: OneSignal 관련 경로는 절대 가로채지 않는다 (푸시 전용 워커 경로 보호)
  if (url.pathname.toLowerCase().indexOf('onesignal') >= 0) return;

  // version.json 은 절대 캐시하지 않고 항상 네트워크에서 새로 받는다
  if (/\/version\.json$/.test(url.pathname)) {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).catch(function () {
        return new Response('{"cache":""}', { status: 503, headers: { 'Content-Type': 'application/json' } });
      })
    );
    return;
  }

  if (req.mode === 'navigate' || url.pathname === '/latefee-settlement/' || /\/index\.html$/.test(url.pathname)) {
    event.respondWith(
      fetch(req, { cache: 'no-store' }).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match('./index.html').then(function (hit) { return hit || Response.error(); });
      })
    );
    return;
  }

  event.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE_NAME).then(function (cache) { cache.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || Response.error(); });
    })
  );
});
