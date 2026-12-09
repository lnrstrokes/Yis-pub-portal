/* Small shared bindings for the prose pages. */
(function () {
  var C = window.CI, cfg = C.config || {};
  var yr = document.getElementById("yr");
  if (yr) yr.textContent = new Date().getFullYear();

  document.querySelectorAll("[data-mail]").forEach(function (el) {
    var addr = cfg.supportEmail || "";
    el.setAttribute("href", "mailto:" + addr);
    el.textContent = addr;
  });
  document.querySelectorAll("[data-support]").forEach(function (el) {
    el.textContent = cfg.supportEmail || "";
  });

  C.storefront().then(function (s) {
    var date = s && (s.batch_date || s.batch_id);
    document.querySelectorAll("[data-batch]").forEach(function (el) {
      el.textContent = date ? String(date) : "the batch date on the file";
    });
  }).catch(function () {});
})();
