/* Pricing page: builds the plan cards from the live storefront.

   The storefront comes from the Apps Script bridge as:
     { brand, tagline, preview_rows, public_site_url, plans: [ {key,label,price,link}, ... ] }

   Checkout links live in the sheet storefront_config, not in this file.
   When a plan link is blank, the card falls back to the "Request access" mailto CTA. */

(function () {
  var C = window.CI, cfg = C.config || {};
  document.getElementById("yr").textContent = new Date().getFullYear();

  var ICON = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  var PLAN_KEYS = ["t1", "t2", "t3", "sub"];

  var PLANS = [
    {
      key: "t1", tag: null, name: "T1 · Signals", priceFallback: "$29", cycle: "one-time",
      desc: "The channel list plus signal rows. Good for a single research pass.",
      features: ["Channel rows with handle and subscribers", "Topic and sponsor signal rows", "Size bands", "PDF summary and method note", "One batch, dated"]
    },
    {
      key: "t2", tag: "Most chosen", name: "T2 · Leads", priceFallback: "$79", cycle: "one-time", featured: true,
      desc: "Everything in T1, plus a contact email where the channel publishes one.",
      features: ["All T1 rows", "Contact email where available", "Cleaned and de-duplicated", "Email coverage count stated", "Built for outreach"]
    },
    {
      key: "t3", tag: null, name: "T3 · Full", priceFallback: "$149", cycle: "one-time",
      desc: "The full bundle, with the change note and a commercial license.",
      features: ["All T1 and T2 rows", "Change note vs previous batch", "Written rollup", "Commercial use in client work", "One batch, dated"]
    },
    {
      key: "sub", tag: "Best value", name: "Monthly", priceFallback: "$19/mo", cycle: "per month",
      desc: "Every new batch as it publishes, with the change note. Cancel any time.",
      features: ["Every new batch", "T1, T2 and T3 content", "Change note each time", "Commercial license", "Cancel from any receipt"]
    }
  ];

  function planFromStore(store, key) {
    if (!store || !Array.isArray(store.plans)) return null;
    for (var i = 0; i < store.plans.length; i++) {
      if (store.plans[i].key === key) return store.plans[i];
    }
    return null;
  }

  function href(plan, store) {
    var live = planFromStore(store, plan.key);
    var link = live && live.link;
    var conf = cfg.checkout && cfg.checkout[plan.key];
    return (link && String(link).trim()) || (conf && String(conf).trim()) || "";
  }

  function mailto(store, plan) {
    var to = cfg.supportEmail || "";
    var brand = (store && store.brand) || cfg.brand || "YouTube Intelligence Studio";
    var subject = encodeURIComponent(brand + " — request access: " + plan.name);
    return "mailto:" + to + "?subject=" + subject +
      "&body=" + encodeURIComponent("Hello,\n\nI would like to buy the " + plan.name + " report. Please send me a payment link.\n\nThanks,\n");
  }

  function render(store) {
    store = store || {};
    var html = PLANS.map(function (p) {
      var live = planFromStore(store, p.key);
      var price = (live && live.price) || p.priceFallback;
      var link = href(p, store);
      var cta = link
        ? '<a class="btn ' + (p.featured ? "btn-primary" : "btn-ghost") + '" href="' + C.esc(link) + '" target="_blank" rel="noopener" data-plan="' + p.key + '">' +
          (p.key === "sub" ? "Subscribe" : "Get " + p.name.split("·")[0].trim()) + ' <span class="ar" aria-hidden="true">→</span></a>'
        : '<a class="btn ' + (p.featured ? "btn-primary" : "btn-ghost") + '" href="' + C.esc(mailto(store, p)) + '" data-plan="' + p.key + '">Request access <span class="ar" aria-hidden="true">→</span></a>';

      return '<article class="plan' + (p.featured ? " plan--featured" : "") + '">' +
        (p.tag ? '<span class="plan-tag">' + p.tag + "</span>" : "") +
        '<span class="plan-name">' + (p.key === "sub" ? "Subscription" : "One-time report") + "</span>" +
        '<div class="plan-price"><span class="amt">' + C.esc(price) + '</span><span class="per">' + p.cycle + "</span></div>" +
        '<p class="plan-desc">' + p.desc + "</p>" +
        '<ul class="plan-list">' + p.features.map(function (f) { return "<li>" + ICON + "<span>" + f + "</span></li>"; }).join("") + "</ul>" +
        '<div class="plan-foot">' + cta + "</div>" +
        "</article>";
    }).join("");

    document.getElementById("plans").innerHTML = html;

    var anyLive = PLANS.some(function (p) { return href(p, store); });
    document.getElementById("checkoutNote").textContent = anyLive
      ? "Secure checkout opens in a new tab. The file is sent to the email you pay with."
      : "Card checkout is being finished. Use \"Request access\" and we will send a payment link by email.";

    document.querySelectorAll("[data-plan]").forEach(function (el) {
      el.addEventListener("click", function () { C.log("plan_click", el.getAttribute("data-plan")); });
    });
  }

  C.storefront().then(function (s) { render(s || {}); }).catch(function () { render({}); });
})();
