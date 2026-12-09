/* Home page data bindings. */
(function () {
  var C = window.CI, cfg = C.config;
  document.getElementById("yr").textContent = new Date().getFullYear();

  function emptyBatch() {
    var badge = document.querySelector(".hero-badge");
    if (badge) badge.innerHTML = '<span class="pill">Rebuild</span><span>Next batch is being prepared</span>';
    document.querySelectorAll(".stat-note").forEach(function (el) {
      if (/batch|signal/i.test(el.textContent)) el.textContent = "Counts return when the next batch publishes.";
    });
  }

  C.storefront().then(function (s) {
    s = s || {};
    if (s.tagline) document.getElementById("hbTagline").textContent = s.tagline;
    if (s.brand) document.querySelectorAll("[data-brand]").forEach(function (el) { el.textContent = s.brand; });
    var ch = Number(s.total_leads) || 0;
    var sg = Number(s.total_signals) || 0;
    var st = s.status || s.batch_status || "";
    var a = document.getElementById("sChannels");
    var b = document.getElementById("sSignals");
    if (ch) {
      document.getElementById("hbChannels").textContent = C.int(ch);
      a.setAttribute("data-count", ch);
      a.textContent = C.int(ch);
    }
    if (sg) {
      document.getElementById("hbSignals").textContent = C.int(sg);
      b.setAttribute("data-count", sg);
      b.textContent = C.int(sg);
    }
    if (!ch && !sg) emptyBatch();
    if (st === "next batch is being prepared") emptyBatch();
  }).catch(emptyBatch);

  C.sampleLeads(5).then(function (res) {
    var rows = Array.isArray(res && res.rows) ? res.rows : [];
    var body = document.querySelector("#homeLeads tbody");
    if (!rows.length) {
      document.getElementById("homeLeads").outerHTML =
        '<div class="locked" style="margin:0">' +
        '<span class="locked-ic" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 7v6m0 4h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.4"/></svg></span>' +
        '<div class="locked-tx"><b>The next batch is being prepared</b>' +
        '<span>The current batch has no published rows. Sample rows return as soon as the next batch is released.</span></div>' +
        '<a class="btn btn-ghost btn-sm" href="method.html">How batches work</a></div>';
      document.getElementById("heroTable").innerHTML =
        '<div style="padding:26px 18px;text-align:center">' +
        '<p class="small muted">Sample rows are not published for this batch yet.</p>' +
        '<p class="tiny dim" style="margin-top:8px">The structure below is what you receive.</p></div>';
      document.getElementById("heroFoot").textContent = "Batch in rebuild.";
      return;
    }
    rows = rows.slice(0, 5);
    body.innerHTML = rows.map(function (l) {
      var cat = (l.niche || "").trim();
      return '<tr>' +
        '<td><span class="cell-strong">' + C.esc(l.channel || "—") + '</span>' +
        '<span class="cell-sub only-mobile">' + C.esc(l.handle || "—") + '</span></td>' +
        '<td class="mono tiny">' + C.esc(l.handle || "—") + '</td>' +
        '<td>' + (cat ? C.esc(cat) : '<span class="dim">Untagged</span>') + '</td>' +
        '<td class="num">' + C.num(l.subs) + '</td></tr>';
    }).join("");

    var total = Number(res.total) || 0;
    document.getElementById("heroFoot").textContent = total
      ? "Showing 5 of " + C.int(total) + " channel rows in the current batch."
      : "Showing the current sample.";

    /* hero mini table shows the same 5 rows, compact */
    var hero = document.getElementById("heroTable");
    hero.innerHTML = '<table class="tbl-compact"><thead><tr><th scope="col">Channel</th><th scope="col">Handle</th><th scope="col" class="num">Subs</th></tr></thead><tbody>' +
      rows.map(function (l) {
        return '<tr><td><span class="cell-strong">' + C.esc(l.channel || "—") + '</span>' +
          '<span class="cell-sub only-mobile">' + C.esc(l.handle || "—") + '</span></td>' +
          '<td class="mono tiny">' + C.esc(l.handle || "—") + '</td>' +
          '<td class="num">' + C.num(l.subs) + '</td></tr>';
      }).join("") + '</tbody></table>';
  }).catch(function () {
    document.getElementById("heroTable").innerHTML = '<p class="small dim" style="padding:8px">The sample could not load. Check the connection and reload.</p>';
    document.getElementById("heroFoot").textContent = "Sample unavailable.";
  });

  C.log("home_view");
})();
