/* Live batch watcher.
   On load it records what the sheet holds now (counts + first sample rows).
   Then it checks again every few minutes, and also when this tab becomes
   visible again. If the sheet changed (new push from the packager), it
   shows a clear notice and reloads the page so all tables show new data.
   The check is read-only. It writes nothing to the sheet, and it never
   runs on the access page. */
(function () {
  var C = window.CI, cfg = C.config || {};
  if (!C || !C.freshCounts) return;
  if (/access\.html$/.test(location.pathname)) return;

  var KEY = "yis_batch_seen";
  var KEY_DATE = "yis_batch_seen_at";
  var CHECK_MS = cfg.batchCheckMs || 180000;
  var busy = false, baseline = null, timer = null, reloaded = false;

  function store(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function read(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  function probe() {
    return Promise.all([
      C.freshCounts().catch(function () { return null; }),
      C.freshLeads(1).catch(function () { return null; }),
      C.freshSignals(1).catch(function () { return null; })
    ]).then(function (out) {
      if (!out[0] && !out[1] && !out[2]) return null;
      return C.fingerprint(out[0], out[1], out[2]);
    });
  }

  function whenText() {
    var d = read(KEY_DATE);
    if (!d) return "a new batch just arrived";
    var dt = new Date(Number(d));
    if (isNaN(dt.getTime())) return "a new batch just arrived";
    var today = new Date().toDateString();
    if (dt.toDateString() === today) {
      return "New batch arrived today at " + dt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    }
    return "New batch arrived " + dt.toLocaleDateString([], { month: "short", day: "numeric" });
  }

  function showNotice(isFresh) {
    if (document.getElementById("batchNotice")) return;
    var bar = document.createElement("div");
    bar.id = "batchNotice";
    bar.className = "batch-notice";
    bar.setAttribute("role", "status");
    bar.innerHTML =
      '<span class="batch-notice-dot" aria-hidden="true"></span>' +
      '<span><b>' + (isFresh ? "New batch is live." : "Batch updated.") + '</b> ' +
      '<span id="batchNoticeText">' + C.esc(whenText()) + '. Tables below show the latest data from the sheet.</span></span>' +
      '<button type="button" class="batch-notice-x" aria-label="Close notice">&times;</button>';
    bar.querySelector(".batch-notice-x").addEventListener("click", function () { bar.remove(); });
    document.body.insertBefore(bar, document.body.firstChild);
    setTimeout(function () { if (bar.parentNode) bar.remove(); }, 30000);
  }

  function reloadNow() {
    if (reloaded) return;
    reloaded = true;
    var u = new URL(location.href);
    u.searchParams.set("_batch", String(Date.now()));
    location.replace(u.toString());
  }

  function check(isFirst) {
    if (busy) return Promise.resolve();
    busy = true;
    return probe().then(function (fp) {
      busy = false;
      if (!fp) return;
      if (isFirst) {
        baseline = fp;
        var had = read(KEY);
        if (!had) { store(KEY, fp); store(KEY_DATE, String(Date.now())); return; }
        if (had !== fp) {
          store(KEY, fp); store(KEY_DATE, String(Date.now()));
          showNotice(true);
          setTimeout(reloadNow, 1200);
        } else {
          /* same batch as last visit — no noise */
        }
        return;
      }
      if (baseline === null) { baseline = fp; return; }
      if (fp !== baseline) {
        baseline = fp;
        store(KEY, fp); store(KEY_DATE, String(Date.now()));
        showNotice(true);
        setTimeout(reloadNow, 1200);
      }
    }).catch(function () { busy = false; });
  }

  /* first check uses the normal (cached) page load data as baseline quickly via fresh probe */
  check(true);
  timer = setInterval(function () { check(false); }, CHECK_MS);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) check(false);
  });
  window.addEventListener("pageshow", function (e) { if (e.persisted) check(false); });
})();
