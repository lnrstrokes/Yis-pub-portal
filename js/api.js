/* Data client: talks to the Apps Script bridge with JSONP. */
(function () {
  var C = window.CI_CONFIG || {};
  var cache = {};
  var cbSeq = 0;

  function jsonp(params) {
    return new Promise(function (resolve, reject) {
      if (!C.bridge) { reject(new Error("bridge is not configured")); return; }
      var name = "__ci_cb" + (++cbSeq) + "_" + Date.now().toString(36);
      var url = C.bridge + (C.bridge.indexOf("?") > -1 ? "&" : "?") + "_ts=" + Date.now() + "&" +
        Object.keys(params).map(function (k) {
          return encodeURIComponent(k) + "=" + encodeURIComponent(params[k]);
        }).join("&") + "&cb=" + name;

      var script = document.createElement("script");
      var done = false;
      var timer = setTimeout(function () { finish(new Error("timeout")); },
        C.requestTimeoutMs || 12000);

      function finish(err, data) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try { delete window[name]; } catch (e) { window[name] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script);
        if (err) reject(err); else resolve(data);
      }

      window[name] = function (data) {
        if (data && data.ok === false) finish(new Error(data.error || "bridge error"));
        else finish(null, data);
      };
      script.onerror = function () { finish(new Error("network")); };
      script.src = url;
      document.head.appendChild(script);
    });
  }

  function once(key, params) {
    if (!cache[key]) cache[key] = jsonp(params);
    return cache[key];
  }

  /* A batch can be empty while it is rebuilt. One quiet retry covers a short gap. */
  function retryIfEmpty(params, has) {
    return jsonp(params).then(function (data) {
      if (has(data)) return data;
      return new Promise(function (r) { setTimeout(r, 900); })
        .then(function () { return jsonp(params); });
    }).catch(function () {
      return new Promise(function (r) { setTimeout(r, 900); })
        .then(function () { return jsonp(params); });
    });
  }

  window.CI = {
    config: C,

    counts: function () { return once("counts", { action: "counts" }); },

    storefront: function () {
      return once("storefront", { action: "get_storefront" }).then(function (s) {
        return window.CI.counts().then(function (c) {
          if (c && !s.plans) {
            s = s || {};
            s.total_leads = Number(c.T2_leads) || 0;
            s.total_signals = Number(c.T1_signals) || 0;
          } else if (c) {
            if (!s.total_leads && c.T2_leads) s.total_leads = Number(c.T2_leads);
            if (!s.total_signals && c.T1_signals) s.total_signals = Number(c.T1_signals);
          }
          return s;
        }).catch(function () { return s; });
      }).catch(function () {
        return jsonp({ action: "health" }).then(function (h) {
          return window.CI.counts().then(function (c) {
            h = h || {};
            h.total_leads = Number(c && c.T2_leads) || 0;
            h.total_signals = Number(c && c.T1_signals) || 0;
            return h;
          }).catch(function () { return h; });
        });
      });
    },

    sampleLeads: function (n) {
      if (!cache.leads) {
        cache.leads = retryIfEmpty({ action: "get_sample_leads", n: n || (C.previewRows || 20) }, function (d) {
          return d && Array.isArray(d.rows);
        });
      }
      return cache.leads;
    },

    sampleSignals: function (n) {
      if (!cache.signals) {
        cache.signals = retryIfEmpty({ action: "get_sample_signals", n: n || (C.previewRows || 20) }, function (d) {
          return d && Array.isArray(d.rows);
        });
      }
      return cache.signals;
    },

    /* Fresh probes for the live-batch watcher. These bypass the cache on purpose. */
    freshCounts: function () { return jsonp({ action: "counts" }); },
    freshLeads: function (n) { return jsonp({ action: "get_sample_leads", n: n || 1 }); },
    freshSignals: function (n) { return jsonp({ action: "get_sample_signals", n: n || 1 }); },
    freshStorefront: function () { return jsonp({ action: "get_storefront" }); },

    /* A short fingerprint of the current batch. Any change means new data. */
    fingerprint: function (counts, leads, signals) {
      function first(rows) {
        var r = (rows && rows[0]) || {};
        return String(r.channel || "") + "|" + String(r.handle || "") + "|" + String(r.subs || r.views || "");
      }
      return (counts ? counts.T2_leads + "/" + counts.T1_signals + "/" + counts.T3_full : "?") +
        "#" + first(leads && leads.rows) + "#" + first(signals && signals.rows);
    },

    tierForHash: function (hash) { return jsonp({ action: "tier", h: hash }); },

    /* No public logging endpoint is exposed any more.
       The public client must not send customer data to the bridge. */
    log: function () { /* no-op */ },

    /* ---- helpers ---- */
    num: function (n) {
      n = Number(n);
      if (!isFinite(n) || n <= 0) return "—";
      if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M";
      if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, "") + "K";
      return String(n);
    },

    int: function (n) {
      n = Number(n);
      if (!isFinite(n)) return "—";
      return n.toLocaleString("en-US");
    },

    esc: function (s) {
      return String(s == null ? "" : s)
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    },

    /* Signal rows carry QA tags in the label column. Split them out honestly. */
    signal: function (raw) {
      var s = String(raw == null ? "" : raw).trim();
      if (!s) return { label: "Unlabelled", flagged: true, note: "No signal label" };
      var qa = s.match(/^(.*?)\s*\[(.*?)\]\s*$/);
      if (qa) return { label: qa[1], flagged: true, note: qa[2] };
      if (/^unattributed/i.test(s)) return { label: s, flagged: true, note: "Needs review" };
      return { label: s, flagged: false, note: "" };
    },

    /* Subscriber size band used by the explorer filter. */
    band: function (subs) {
      var n = Number(subs) || 0;
      if (n >= 1e6) return "1M+";
      if (n >= 100000) return "100K–1M";
      if (n >= 10000) return "10K–100K";
      if (n > 0) return "Under 10K";
      return "Unknown";
    }
  };
})();
