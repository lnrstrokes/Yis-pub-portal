/* Dataset explorer: search, filter, sort, paginate the free sample rows.
   Signal rows use the live bridge field names:
   channel, category, signal (brand), type, views, avgDaily, published, title, url.
   The older names (video/niche/views-as-label) are still accepted as a fallback. */
(function () {
  var C = window.CI, cfg = C.config || {};
  var PAGE = 5;
  document.getElementById("yr").textContent = new Date().getFullYear();

  var state = {
    tab: "leads",
    q: "",
    band: "",
    type: "",
    sortKey: "subs",
    sortDir: "desc",
    page: 1,
    leads: [],
    signals: [],
    totalLeads: 0,
    totalSignals: 0,
    leadsHaveTags: false,
    openKey: ""
  };

  var host = document.getElementById("tableHost");
  var pager = document.getElementById("pager");
  var pageInfo = document.getElementById("pageInfo");
  var prev = document.getElementById("prev");
  var next = document.getElementById("next");
  var countMeta = document.getElementById("countMeta");
  var lockHost = document.getElementById("lockHost");
  var bandSel = document.getElementById("band");
  var typeSel = document.getElementById("typeSel");
  var insightHost = document.getElementById("insightHost");

  /* live type values -> plain words shown to buyers.
     The engine emits a fixed vocabulary (sponsored_video, ad_read, affiliate,
     donation, unverified_commercial, unsponsored). Match the exact token FIRST.
     A substring test is unsafe here: "unsponsored".indexOf("sponsor") === 2, so
     every clean video was previously labelled "Sponsored" and every clean row
     was counted in the sponsored bucket. */
  var TYPE_MAP = {
    sponsored_video: "sponsored",
    ad_read: "sponsored",
    affiliate: "affiliate",
    unsponsored: "clean",
    donation: "donation",
    unverified_commercial: "unverified"
  };
  function typeKey(t) {
    var v = String(t || "").trim().toLowerCase();
    if (!v) return "other";
    if (TYPE_MAP[v]) return TYPE_MAP[v];
    /* Legacy / free-text values from older batches. Order matters: test the
       negated forms before the positive ones. */
    if (v.indexOf("unsponsor") > -1 || v.indexOf("non-sponsor") > -1 || v.indexOf("non sponsor") > -1) return "clean";
    if (v.indexOf("unverified") > -1) return "unverified";
    if (v.indexOf("sponsor") > -1) return "sponsored";
    if (v.indexOf("affiliate") > -1) return "affiliate";
    if (v.indexOf("donation") > -1) return "donation";
    if (v.indexOf("clean") > -1 || v.indexOf("organic") > -1 || v.indexOf("none") > -1) return "clean";
    return "other";
  }
  function typeLabel(t) {
    var k = typeKey(t);
    if (k === "sponsored") return "Sponsored";
    if (k === "affiliate") return "Affiliate";
    if (k === "clean") return "Clean video";
    if (k === "unverified") return "Unverified commercial";
    if (k === "donation") return "Donation";
    return t ? String(t) : "Not labelled";
  }
  function normSignal(r) {
    r = r || {};
    return {
      channel: r.channel || "",
      category: r.category || r.niche || r.video || "",
      signal: r.signal || "",
      type: r.type || "",
      views: Number(r.views) || 0,
      avgDaily: Number(r.avgDaily) || 0,
      published: r.published || "",
      title: r.title || "",
      url: r.url || "",
      handle: r.handle || ""
    };
  }
  function normLead(r) {
    r = r || {};
    return { channel: r.channel || "", handle: r.handle || "", niche: r.niche || r.category || "", subs: Number(r.subs) || 0 };
  }
  function whenText(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "date not published";
    return d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  }
  function median(xs) {
    if (!xs.length) return 0;
    var s = xs.slice().sort(function (a, b) { return a - b; });
    var m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
  }
  function isFlagged(r) {
    var s = String(r.signal || "");
    return /\[.*\]/.test(s) || /unattributed/i.test(s) || /needs (manual|review)/i.test(s);
  }
  function cleanSignal(r) {
    return String(r.signal || "").replace(/\s*\[.*\]\s*$/, "").trim() || "Not named";
  }
  function isIndicTitle(t) { return /[\u0900-\u097F\u0980-\u09FF\u0B80-\u0BFF]/.test(String(t || "")); }

  /* Locked teaser rows. These hold bars only. No real value from a
     locked row is sent to this page, so no browser trick can uncover one.
     A blur over real text can be lifted. A bar cannot. */
  function bar(w) { return '<span class="bar" style="width:' + w + '%" aria-hidden="true"></span>'; }
  function teaserTr(cols) {
    var cells = "";
    for (var i = 0; i < cols; i++) cells += "<td>" + bar([72, 54, 64, 48, 38][i] || 50) + "</td>";
    return '<tr class="locked-row" aria-label="Locked row. Buy a report to see it.">' + cells + "</tr>";
  }
  function teaserHtml(count, cols) {
    var s = "";
    for (var i = 0; i < count; i++) s += teaserTr(cols);
    return s;
  }

  function lockPanel(remaining, label) {
    if (!remaining) return "";
    return '<div class="locked">' +
      '<span class="locked-ic" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" stroke="currentColor" stroke-width="1.6"/><path d="M8 10.5V8a4 4 0 1 1 8 0v2.5" stroke="currentColor" stroke-width="1.6"/></svg></span>' +
      '<div class="locked-tx"><b>' + C.int(remaining) + ' more ' + label + ' are in this batch</b>' +
      '<span>The full table, the change note and the method page come with a report.</span></div>' +
      '<a class="btn btn-primary btn-sm" href="pricing.html">Unlock the full batch</a>' +
      '</div>';
  }

  function currentRows() {
    var rows = state.tab === "leads" ? state.leads.slice() : state.signals.slice();
    var q = state.q.trim().toLowerCase();
    rows = rows.filter(function (r) {
      if (q) {
        var hay = ((r.channel || "") + " " + (r.handle || "") + " " + (r.category || "") + " " + (r.signal || "") + " " + (r.type || "") + " " + (r.title || "") + " " + (r.niche || "")).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      if (state.band && state.tab === "leads" && C.band(r.subs) !== state.band) return false;
      if (state.type && state.tab === "signals" && typeKey(r.type) !== state.type) return false;
      return true;
    });
    var k = state.sortKey, dir = state.sortDir === "asc" ? 1 : -1;
    rows.sort(function (a, b) {
      var x = a[k], y = b[k];
      if (k === "subs" || k === "avgDaily" || k === "views") return ((Number(x) || 0) - (Number(y) || 0)) * dir;
      return String(x == null ? "" : x).localeCompare(String(y == null ? "" : y)) * dir;
    });
    return rows;
  }

  function th(label, key, numeric, activeKey, dir) {
    var on = activeKey === key;
    var aria = on ? (dir === "asc" ? "ascending" : "descending") : "none";
    return '<th scope="col"' + (numeric ? ' class="num"' : "") + ' aria-sort="' + aria + '">' +
      '<button type="button" data-sort="' + key + '">' + label +
      '<span class="caret" aria-hidden="true">' + (on ? (dir === "asc" ? "▲" : "▼") : "▾") + '</span></button></th>';
  }

  function typeChip(r) {
    var k = typeKey(r.type), label = typeLabel(r.type);
    var cls = k === "sponsored" ? "chip-warn" : k === "affiliate" ? "chip-accent" : k === "clean" ? "chip-good" : "";
    return '<span class="chip ' + cls + '">' + C.esc(label) + '</span>';
  }

  function renderInsights() {
    if (!insightHost) return;
    var rows = state.signals;
    if (!rows.length) { insightHost.innerHTML = ""; return; }
    var cats = {}, types = { sponsored: 0, affiliate: 0, clean: 0, unverified: 0, donation: 0, other: 0 }, flagged = 0, indic = 0;
    var vels = [];
    rows.forEach(function (r) {
      var c = (r.category || "").trim(), key = typeKey(r.type);
      if (c) cats[c] = (cats[c] || 0) + 1;
      types[key] = (types[key] || 0) + 1;
      if (isFlagged(r)) flagged++;
      if (isIndicTitle(r.title)) indic++;
      if (r.avgDaily) vels.push(r.avgDaily);
    });
    var catNames = Object.keys(cats);
    var top = rows.slice().sort(function (a, b) { return b.avgDaily - a.avgDaily; })[0];
    function card(title, line) {
      return '<div class="card card-pad"><h4>' + title + '</h4><p class="small muted" style="margin-top:8px">' + line + '</p></div>';
    }
    var mixMissing = [];
    if (!types.sponsored) mixMissing.push("sponsored");
    if (!types.affiliate) mixMissing.push("affiliate");
    if (!types.clean) mixMissing.push("clean video");
    insightHost.innerHTML =
      '<p class="small muted" style="margin-bottom:14px">These lines use only the <b>' + rows.length + ' free sample rows</b> on this page. They do not describe the full batch, and they do not describe all of YouTube. The full file covers the audited videos and channels in the batch only. The list grows with each batch.</p>' +
      '<div class="grid-3">' +
      card("What is in the free sample", catNames.length
        ? rows.length + " rows, from " + catNames.length + (catNames.length === 1 ? " category" : " categories") + ": " + catNames.map(function (c) { return C.esc(c) + " (" + cats[c] + ")"; }).join(", ") + "."
        : rows.length + " rows. No category is shown in the free sample.") +
      card("Sponsored, affiliate or clean", types.sponsored + " sponsored, " + types.affiliate + " affiliate, " + types.clean + " clean video" +
        (types.unverified ? ", " + types.unverified + " unverified commercial" : "") +
        (types.donation ? ", " + types.donation + " donation" : "") +
        ", " + types.other + " not labelled — in these " + rows.length + " rows." +
        (mixMissing.length ? " No " + mixMissing.join(" or ") + " row is in this free sample yet." : "")) +
      card("Typical views each day", vels.length
        ? "The middle row gets about " + C.int(median(vels)) + " views each day. The fastest row gets " + C.int(Math.max.apply(null, vels)) + " views each day (" + C.esc(top.channel || "—") + ")."
        : "No daily view figure is in the free sample.") +
      card("Language in titles", indic
        ? indic + " of " + rows.length + " sample titles use Hindi, Bengali or Tamil script. The batch is not English only."
        : "No Hindi, Bengali or Tamil script titles are in these " + rows.length + " rows. That does not mean the full batch has none.") +
      card("Rows that need a check", flagged
        ? flagged + " of " + rows.length + " rows carry a review flag. We show the flag. We do not hide it."
        : "No review flag is on these " + rows.length + " rows. Flags can still be on locked rows.") +
      card("What this is not", "This is an audited list, not all of YouTube. Videos and channels outside the audit are not in the file. Each new batch adds to the list, so the list has growing, lasting value.") +
      '</div>';
  }

  function render() {
    var rows = currentRows();
    var pages = Math.max(1, Math.ceil(rows.length / PAGE));
    if (state.page > pages) state.page = pages;
    var start = (state.page - 1) * PAGE;
    var slice = rows.slice(start, start + PAGE);

    if (!rows.length) {
      host.innerHTML = '<p class="small muted" style="padding:22px">No rows match this filter. <button class="btn btn-quiet btn-sm" id="resetBtn" type="button">Reset</button></p>';
      pager.hidden = true;
      var rb = document.getElementById("resetBtn");
      if (rb) rb.addEventListener("click", function () {
        state.q = ""; state.band = ""; state.type = ""; state.page = 1;
        document.getElementById("q").value = ""; bandSel.value = ""; if (typeSel) typeSel.value = "";
        render();
      });
      lockHost.innerHTML = "";
      countMeta.textContent = "0 rows";
      return;
    }

    var head, body = "";
    if (state.tab === "leads") {
      head = "<tr>" + th("Channel", "channel", false, state.sortKey, state.sortDir) +
        th("Handle", "handle", false, state.sortKey, state.sortDir) +
        (state.leadsHaveTags ? th("Category", "niche", false, state.sortKey, state.sortDir) : "") +
        th("Subscribers", "subs", true, state.sortKey, state.sortDir) + "</tr>";
      body = slice.map(function (l) {
        var tag = (l.niche || "").trim();
        return "<tr>" +
          '<td><span class="cell-strong">' + C.esc(l.channel || "—") + "</span>" +
          '<span class="cell-sub only-mobile">' + C.esc(l.handle || "—") + "</span></td>" +
          '<td class="mono tiny">' + C.esc(l.handle || "—") + "</td>" +
          (state.leadsHaveTags ? "<td>" + (tag ? C.esc(tag) : '<span class="dim">Untagged</span>') + "</td>" : "") +
          '<td class="num">' + C.num(l.subs) + "</td></tr>";
      }).join("");
    } else {
      head = "<tr>" + th("Channel", "channel", false, state.sortKey, state.sortDir) +
        th("Category", "category", false, state.sortKey, state.sortDir) +
        th("Brand signal", "signal", false, state.sortKey, state.sortDir) +
        th("Type", "type", false, state.sortKey, state.sortDir) +
        th("Views / day", "avgDaily", true, state.sortKey, state.sortDir) + "</tr>";
      body = slice.map(function (v, i) {
        var key = String(v.channel) + "|" + String(v.avgDaily) + "|" + i;
        var open = state.openKey === key;
        var row = '<tr data-rowkey="' + C.esc(key) + '" tabindex="0" title="Tap for the video title and date">' +
          '<td><span class="cell-strong">' + C.esc(v.channel || "—") + "</span>" +
          (isFlagged(v) ? '<span class="cell-sub">Needs review</span>' : "") + "</td>" +
          "<td>" + (v.category ? C.esc(v.category) : '<span class="dim">Not shown</span>') + "</td>" +
          "<td>" + C.esc(cleanSignal(v)) + "</td>" +
          "<td>" + typeChip(v) + "</td>" +
          '<td class="num">' + C.num(v.avgDaily) + "</td></tr>";
        if (open) {
          row += '<tr><td colspan="5" style="background:var(--panel-3)">' +
            '<p class="small"><b>Video:</b> ' + C.esc(v.title || "Title is not in the free sample") + "</p>" +
            '<p class="tiny dim" style="margin-top:6px">Published ' + C.esc(whenText(v.published)) + " · " + C.int(v.views) + " views in total · tap again to close</p>" +
            (v.url ? '<p style="margin-top:8px"><a class="btn btn-ghost btn-sm" href="' + C.esc(v.url) + '" target="_blank" rel="noopener">Open the video</a></p>' : "") +
            "</td></tr>";
        }
        return row;
      }).join("");
    }

    /* Locked teaser rows on the last page only. Bars only, no real values. */
    var freeN = state.tab === "leads" ? state.leads.length : state.signals.length;
    var batchTotal = state.tab === "leads" ? state.totalLeads : state.totalSignals;
    var teaserN = state.tab === "leads" ? (cfg.teaserLeads || 4) : (cfg.teaserSignals || 4);
    var teaserCols = state.tab === "leads" ? (state.leadsHaveTags ? 4 : 3) : 5;
    if (state.page === pages && freeN < batchTotal) body += teaserHtml(teaserN, teaserCols);

    host.innerHTML = '<table class="tbl-compact' + (state.tab === "leads" ? " tbl-leads" : "") + '"><caption>' +
      (state.tab === "leads" ? "Channel rows from the current batch" : "Signal rows from the current batch. Tap a row for the video title and date.") +
      '</caption><thead>' + head + "</thead><tbody>" + body + "</tbody></table>";

    host.querySelectorAll("[data-sort]").forEach(function (b) {
      b.addEventListener("click", function () {
        var key = b.getAttribute("data-sort");
        if (state.sortKey === key) state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
        else { state.sortKey = key; state.sortDir = (key === "subs" || key === "avgDaily" || key === "views") ? "desc" : "asc"; }
        state.page = 1; render();
      });
    });
    host.querySelectorAll("[data-rowkey]").forEach(function (tr) {
      function toggle() {
        var k = tr.getAttribute("data-rowkey");
        state.openKey = state.openKey === k ? "" : k;
        render();
      }
      tr.addEventListener("click", toggle);
      tr.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } });
    });

    pager.hidden = rows.length <= PAGE;
    pageInfo.textContent = "Showing " + (start + 1) + "–" + Math.min(start + PAGE, rows.length) + " of " + rows.length;
    prev.disabled = state.page <= 1;
    next.disabled = state.page >= pages;

    var total = state.tab === "leads" ? state.totalLeads : state.totalSignals;
    countMeta.textContent = rows.length + " shown · " + C.int(total) + " in batch";
    lockHost.innerHTML = lockPanel(Math.max(0, total - (state.tab === "leads" ? state.leads.length : state.signals.length)),
      state.tab === "leads" ? "channel rows" : "signal rows");
  }

  function note() {
    var parts = [];
    if (state.tab === "leads") {
      if (!state.leadsHaveTags) parts.push("Category tags are still being added to this batch, so the column is hidden rather than shown empty.");
      parts.push("Subscriber counts are a snapshot taken on the batch date.");
    } else {
      parts.push("Brand signal is the brand name found in public text. Type shows sponsored, affiliate or clean video. A row marked Needs review has an unclear brand label. This free sample is not the full batch.");
    }
    document.getElementById("dataNote").textContent = parts.join(" ");
  }

  function switchTab(tab) {
    state.tab = tab; state.page = 1; state.openKey = "";
    state.sortKey = tab === "leads" ? "subs" : "avgDaily";
    state.sortDir = "desc";
    document.querySelectorAll(".tabs [role=tab]").forEach(function (b) {
      b.setAttribute("aria-selected", String(b.getAttribute("data-tab") === tab));
    });
    document.getElementById("panel").setAttribute("aria-labelledby", "tab-" + tab);
    bandSel.disabled = tab !== "leads"; bandSel.style.opacity = tab === "leads" ? "1" : ".45";
    if (typeSel) { typeSel.disabled = tab !== "signals"; typeSel.style.opacity = tab === "signals" ? "1" : ".45"; }
    document.getElementById("q").placeholder = tab === "leads" ? "Search channel or handle" : "Search channel, category or brand";
    note(); render();
  }

  document.querySelectorAll(".tabs [role=tab]").forEach(function (b) {
    b.addEventListener("click", function () { switchTab(b.getAttribute("data-tab")); });
  });

  var qEl = document.getElementById("q");
  var qTimer;
  qEl.addEventListener("input", function () {
    clearTimeout(qTimer);
    qTimer = setTimeout(function () { state.q = qEl.value; state.page = 1; render(); }, 130);
  });
  bandSel.addEventListener("change", function () { state.band = bandSel.value; state.page = 1; render(); });
  if (typeSel) typeSel.addEventListener("change", function () { state.type = typeSel.value; state.page = 1; render(); });
  prev.addEventListener("click", function () { if (state.page > 1) { state.page--; render(); } });
  next.addEventListener("click", function () { state.page++; render(); });

  /* ?k=word and ?type=sponsored pre-fill the free sample. The bridge still
     returns only the free rows, so this filters those rows on this page. */
  var params = new URLSearchParams(location.search);
  var kParam = params.get("k") || params.get("q") || "";
  var startTab = params.get("tab") || params.get("t") || "";
  if (kParam) { qEl.value = kParam; state.q = kParam; }
  var typeParam = (params.get("type") || "").toLowerCase();
  if (typeParam && typeSel && ["sponsored", "affiliate", "clean"].indexOf(typeParam) > -1) {
    typeSel.value = typeParam; state.type = typeParam;
  }

  var n = Math.max(cfg.previewRows || 20, 20);
  Promise.all([C.sampleLeads(n), C.sampleSignals(n), C.storefront().catch(function () { return {}; })])
    .then(function (out) {
      var leads = (Array.isArray(out[0] && out[0].rows) ? out[0].rows : []).map(normLead);
      var signals = (Array.isArray(out[1] && out[1].rows) ? out[1].rows : []).map(normSignal);
      state.leads = leads; state.signals = signals;
      state.totalLeads = Number(out[0] && out[0].total) || leads.length;
      state.totalSignals = Number(out[1] && out[1].total) || signals.length;
      state.leadsHaveTags = leads.some(function (l) { return (l.niche || "").trim(); });

      var store = out[2] || {};
      var dateEl = document.getElementById("batchDate");
      if (store.batch_date) dateEl.textContent = "Batch " + store.batch_date;
      else if (store.batch_id) dateEl.textContent = "Batch " + store.batch_id;
      else dateEl.textContent = "Current batch";

      if (!leads.length && !signals.length) {
        host.innerHTML = '<div class="locked" style="margin:0;border-style:solid">' +
          '<span class="locked-ic" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 7v6m0 4h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.4"/></svg></span>' +
          '<div class="locked-tx"><b>The next batch is being prepared</b>' +
          '<span>No rows are published for this batch yet. The tables fill as soon as a batch is released.</span></div>' +
          '<a class="btn btn-ghost btn-sm" href="method.html">How batches work</a></div>';
        pager.hidden = true; lockHost.innerHTML = ""; countMeta.textContent = "0 rows";
        var chip = document.getElementById("batchState");
        chip.textContent = "Batch in rebuild"; chip.parentElement.className = "chip chip-warn";
        document.getElementById("dataNote").textContent = "The batch is empty. Nothing is charged until a file exists.";
        renderInsights();
        return;
      }
      switchTab(startTab === "signals" || typeParam || (kParam && !leads.length) ? "signals" : (leads.length ? "leads" : "signals"));
      if (state.type) switchTab("signals");
      renderInsights();
      C.log("explorer_view", state.tab);
    })
    .catch(function () {
      host.innerHTML = '<p class="small muted" style="padding:22px">The sample could not load. Check the connection and reload the page.</p>';
      document.getElementById("dataNote").textContent = "Sample unavailable.";
    });
})();
