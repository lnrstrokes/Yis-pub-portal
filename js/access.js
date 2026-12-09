/* License lookup: sends a SHA-256 hash of the email, never the email itself. */
(function () {
  var C = window.CI, cfg = C.config || {};
  document.getElementById("yr").textContent = new Date().getFullYear();

  var form = document.getElementById("accessForm");
  var input = document.getElementById("email");
  var btn = document.getElementById("checkBtn");
  var out = document.getElementById("result");

  var TIERS = {
    1: { name: "T1 · Signals", note: "Channel rows with topic and sponsor signals." },
    2: { name: "T2 · Leads", note: "Channel rows with a contact email where one is published." },
    3: { name: "T3 · Full", note: "The full bundle, with the change note and commercial license." },
    4: { name: "Monthly", note: "Every new batch, with the change note." }
  };

  function panel(kind, title, body, link) {
    var tone = kind === "ok" ? "chip-good" : kind === "err" ? "chip-warn" : "";
    return '<div class="card card-pad" style="border-color:' +
      (kind === "ok" ? "rgba(63,219,160,.35)" : "var(--line-2)") + '">' +
      '<span class="chip ' + tone + '">' + (kind === "ok" ? "License found" : "No license found") + "</span>" +
      '<h3 style="margin-top:14px;font-size:19px">' + title + "</h3>" +
      '<p class="small muted" style="margin-top:8px">' + body + "</p>" +
      (link ? '<a class="btn btn-ghost btn-sm" style="margin-top:16px" href="' + link + '">Open the explorer</a>' : "") +
      "</div>";
  }

  function sha256(text) {
    if (!window.crypto || !window.crypto.subtle) return Promise.reject(new Error("insecure context"));
    return window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
      .then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (x) {
          return x.toString(16).padStart(2, "0");
        }).join("");
      });
  }

  function supportLink(store) {
    var to = (store && store.support_email) || cfg.supportEmail || "";
    return "mailto:" + to + "?subject=" + encodeURIComponent("License lookup help");
  }

  var store = {};
  C.storefront().then(function (s) { store = s || {}; }).catch(function () {});

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var email = (input.value || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      out.innerHTML = panel("err", "That address looks incomplete", "Check the spelling and try again.");
      input.focus();
      return;
    }

    btn.disabled = true;
    btn.textContent = "Checking…";
    out.innerHTML = "";

    sha256(email).then(function (hash) {
      return C.tierForHash(hash);
    }).then(function (r) {
      var tier = r && Number(r.tier);
      var t = TIERS[tier];
      if (t) {
        out.innerHTML = panel("ok", "You hold " + t.name, t.note + " Reply to your receipt if the download link has expired and we will resend the file.", "data.html");
        C.log("access_ok", "tier_" + tier);
      } else {
        out.innerHTML = panel("err", "No license for that address",
          'Nothing is held against this email. Use the address on your receipt, or <a href="' + C.esc(supportLink(store)) + '" style="color:var(--accent-2)">write to us</a> and we will look it up by hand.');
        C.log("access_miss");
      }
    }).catch(function (err) {
      var msg = err && err.message === "insecure context"
        ? "This lookup needs a secure (https) connection. Open the site over https and try again."
        : "The lookup did not answer. Check your connection and try again.";
      out.innerHTML = panel("err", "Could not check right now", msg);
    }).then(function () {
      btn.disabled = false;
      btn.textContent = "Check license";
    });
  });
})();
