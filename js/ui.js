/* Shared UI behaviour: header, mobile menu, reveal, counters, toast. */
(function () {
  document.documentElement.classList.add("js");
  var hdr = document.querySelector(".hdr");
  function onScroll() {
    if (hdr) hdr.classList.toggle("is-stuck", window.scrollY > 8);
  }
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  /* mobile menu */
  var btn = document.getElementById("mnavBtn");
  var panel = document.getElementById("mnav");
  if (btn && panel) {
    function setOpen(open) {
      btn.setAttribute("aria-expanded", String(open));
      panel.hidden = !open;
      document.body.style.overflow = open ? "hidden" : "";
      btn.classList.toggle("is-open", open);
    }
    btn.addEventListener("click", function () {
      setOpen(btn.getAttribute("aria-expanded") !== "true");
    });
    panel.addEventListener("click", function (e) {
      if (e.target.closest("a")) setOpen(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && btn.getAttribute("aria-expanded") === "true") setOpen(false);
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth > 860 && btn.getAttribute("aria-expanded") === "true") setOpen(false);
    });
  }

  /* reveal on scroll */
  var items = document.querySelectorAll(".rv");
  function showAll() {
    items.forEach(function (el) { el.classList.add("in"); });
  }
  if ("IntersectionObserver" in window && items.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "120px 0px 120px 0px", threshold: 0.04 });
    items.forEach(function (el) { io.observe(el); });
    /* safety net: nothing stays hidden if the observer never fires */
    setTimeout(showAll, 3500);
  } else {
    showAll();
  }

  /* count-up for [data-count] */
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function countUp(el) {
    var target = Number(el.getAttribute("data-count")) || 0;
    if (reduce || target > 1e7) { el.textContent = window.CI.int(target); return; }
    var start = performance.now(), dur = 900;
    function tick(now) {
      var p = Math.min(1, (now - start) / dur);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = window.CI.int(Math.round(target * eased));
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  var counters = document.querySelectorAll("[data-count]");
  if (counters.length && "IntersectionObserver" in window) {
    var co = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { countUp(en.target); co.unobserve(en.target); }
      });
    }, { threshold: 0.4 });
    counters.forEach(function (el) { co.observe(el); });
  } else {
    counters.forEach(countUp);
  }

  /* toast */
  var toastTimer;
  window.toast = function (msg, kind) {
    var el = document.getElementById("toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "toast";
      el.className = "toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = "toast show " + (kind || "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = "toast " + (kind || ""); }, 3600);
  };

  /* brand from the sheet, so the site never shows two names */
  window.CI.storefront().then(function (cfg) {
    if (!cfg || !cfg.brand) return;
    document.querySelectorAll("[data-brand]").forEach(function (el) {
      el.textContent = cfg.brand;
    });
    document.title = document.title.replace(/\{\{brand\}\}/g, cfg.brand);
  }).catch(function () { /* keep the configured fallback */ });
})();
