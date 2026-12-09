/* Dataset explorer: search, filter, sort, paginate the free sample rows. */
(function () {
  var C = window.CI, cfg = C.config || {};
  var PAGE = 5;
  document.getElementById("yr").textContent = new Date().getFullYear();

  var state = {
    tab: "leads",
    q: "",
    band: "",
    sortKey: "subs",
    sortDir: "desc",
    page: 1,
    leads: [],
    signals: [],
    totalLeads: 0,
    totalSignals: 0,
    leadsHaveTags: false,
    loaded: false
  };

  var host = document.getElementById("tableHost");
  var pager = document.getElementById("pager");
  var pageInfo = document.getElementById("pageInfo");
  var prev = document.getElementById("prev");
  var next = document.getElementById("next");
  var countMeta = document.getElementById("countMeta");
  var lockHost = document.getElementById("lockHost");
  var bandSel = document.getElementById("band");

  function lockPanel(remaining, label) {
    if (!remaining) return "";
    return '<div class="locked">' +
      '<span class="locked-ic" aria-hidden="true">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" stroke="currentColor" stroke-width="1.6"/><path d="M8 10.5V8a4 4 0 1 1 8 0v2.5" stroke="currentColor" stroke-width="1.6"/></svg></span>' +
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
        var hay = ((r.channel || "") + " " + (r.handle || "") + " " + (r.video || "") + " " + (r.niche || "")).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      if (state.band && state.tab === "leads") {
        if (C.band(r.subs) !== state.band) return false;
      }
      return true;
    });

    var k = state.sortKey, dir = state.sortDir === "asc" ? 1 : -1;
    rows.sort(function (a, b) {
      var x = a[k], y = b[k];
      if (k === "subs") return (Number(x) - Number(y)) * dir;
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
        state.q = ""; state.band = ""; state.page = 1;
        document.getElementById("q").value = ""; bandSel.value = "";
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
        th("Topic", "video", false, state.sortKey, state.sortDir) +
        th("Signal", "views", false, state.sortKey, state.sortDir) +
        "<th scope=\"col\">Status</th></tr>";

      body = slice.map(function (v) {
        var s = C.signal(v.views);
        var chip = s.flagged
          ? '<span class="chip chip-warn" title="' + C.esc(s.note || "Needs review") + '">Needs review</span>'
          : '<span class="chip chip-good">Labelled</span>';
        return "<tr>" +
          '<td><span class="cell-strong">' + C.esc(v.channel || "—") + "</span></td>" +
          '<td class="mono tiny">' + C.esc(v.video || "—") + "</td>" +
          "<td>" + C.esc(s.label) + (s.note ? '<span class="cell-sub">' + C.esc(s.note) + "</span>" : "") + "</td>" +
          "<td>" + chip + "</td></tr>";
      }).join("");
    }

    host.innerHTML = '<table class="tbl-compact' + (state.tab === "leads" ? " tbl-leads" : "") + '"><caption>' +
      (state.tab === "leads" ? "Channel rows from the current batch" : "Signal rows from the current batch") +
      '</caption><thead>' + head + "</thead><tbody>" + body + "</tbody></table>";

    host.querySelectorAll("[data-sort]").forEach(function (b) {
      b.addEventListener("click", function () {
        var key = b.getAttribute("data-sort");
        if (state.sortKey === key) state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
        else { state.sortKey = key; state.sortDir = key === "subs" ? "desc" : "asc"; }
        state.page = 1;
        render();
      });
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
      parts.push("Topic is the query that matched the row, not the video title. A row marked “Needs review” has an unclear or unattributed sponsor label.");
    }
    document.getElementById("dataNote").textContent = parts.join(" ");
  }

  function switchTab(tab) {
    state.tab = tab;
    state.page = 1;
    state.sortKey = tab === "leads" ? "subs" : "channel";
    state.sortDir = tab === "leads" ? "desc" : "asc";
    document.querySelectorAll(".tabs [role=tab]").forEach(function (b) {
      b.setAttribute("aria-selected", String(b.getAttribute("data-tab") === tab));
    });
    document.getElementById("panel").setAttribute("aria-labelledby", "tab-" + tab);
    bandSel.disabled = tab !== "leads";
    bandSel.style.opacity = tab === "leads" ? "1" : ".45";
    document.getElementById("q").placeholder = tab === "leads" ? "Search channel or handle" : "Search channel or topic";
    note();
    render();
  }

  document.querySelectorAll(".tabs [role=tab]").forEach(function (b) {
    b.addEventListener("click", function () { switchTab(b.getAttribute("data-tab")); });
  });

  var qEl = document.getElementById("q");
  var qTimer;
  qEl.addEventListener("input", function () {
    clearTimeout(qTimer);
    qTimer = setTimeout(function () {
      state.q = qEl.value; state.page = 1; render();
    }, 130);
  });
  bandSel.addEventListener("change", function () {
    state.band = bandSel.value; state.page = 1; render();
  });
  prev.addEventListener("click", function () { if (state.page > 1) { state.page--; render(); } });
  next.addEventListener("click", function () { state.page++; render(); });

  /* load */
  var n = Math.max(cfg.previewRows || 10, 10);
  Promise.all([C.sampleLeads(n), C.sampleSignals(n), C.storefront().catch(function () { return {}; })])
    .then(function (out) {
      var leads = Array.isArray(out[0] && out[0].rows) ? out[0].rows : [];
      var signals = Array.isArray(out[1] && out[1].rows) ? out[1].rows : [];
      state.leads = leads;
      state.signals = signals;
      state.totalLeads = Number(out[0] && out[0].total) || leads.length;
      state.totalSignals = Number(out[1] && out[1].total) || signals.length;
      state.leadsHaveTags = leads.some(function (l) { return (l.niche || "").trim(); });

      var store = out[2] || {};
      var dateEl = document.getElementById("batchDate");
      if (store.batch_date) dateEl.textContent = "Batch " + store.batch_date;
      else if (store.batch_id) dateEl.textContent = "Batch " + store.batch_id;
      else if (store.tagline) dateEl.textContent = "Live batch";
      else dateEl.textContent = "Current batch";

      if (!leads.length && !signals.length) {
        host.innerHTML = '<div class="locked" style="margin:0;border-style:solid">' +
          '<span class="locked-ic" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 7v6m0 4h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.4"/></svg></span>' +
          '<div class="locked-tx"><b>The next batch is being prepared</b>' +
          '<span>No rows are published for this batch yet. The tables fill as soon as a batch is released.</span></div>' +
          '<a class="btn btn-ghost btn-sm" href="method.html">How batches work</a></div>';
        pager.hidden = true;
        lockHost.innerHTML = "";
        countMeta.textContent = "0 rows";
        var chip = document.getElementById("batchState");
        chip.textContent = "Batch in rebuild";
        chip.parentElement.className = "chip chip-warn";
        document.getElementById("dataNote").textContent = "The batch is empty. Nothing is charged until a file exists.";
        return;
      }
      switchTab(leads.length ? "leads" : "signals");
      C.log("explorer_view", state.tab);
    })
    .catch(function () {
      host.innerHTML = '<p class="small muted" style="padding:22px">The sample could not load. Check the connection and reload the page.</p>';
      document.getElementById("dataNote").textContent = "Sample unavailable.";
    });
})();
