/* Site configuration. The bridge is the source of truth for public content.
   This file only holds the bridge URL, the support address, and fallback values
   used when the bridge is unreachable. */
window.CI_CONFIG = {
  /* Google Apps Script web app (Google Sheet bridge). */
  bridge: "https://script.google.com/macros/s/AKfycbxOAPVZSCkFDYxDBacQ8iAXrwEhGilVh3JnYcDm6IfB1zsI9CN0IMN94FVBbhNpqJBPKQ/exec",

  /* Public-facing default brand. The sheet value wins when it is present. */
  brand: "YouTube Intelligence Studio",
  tagline: "Public YouTube channel data, packaged for outreach teams.",

  /* Support address shown in the footer and on the legal pages. */
  supportEmail: "lnrstrokes@gmail.com",

  /* Checkout links are not stored here. They come from the sheet storefront_config.
     Leave this empty. The site falls back to "Request access" when a plan link is blank. */
  checkout: { t1: "", t2: "", t3: "", sub: "" },

  /* Free sample size asked from the bridge. The sheet value preview_rows
     is the cap that wins today, so the sheet must say 20 as well. */
  previewRows: 20,

  /* Locked teaser rows shown after the free rows. They are fake bars only.
     No real locked value is ever sent to this page, so there is nothing to uncover. */
  teaserLeads: 4,
  teaserSignals: 4,
  requestTimeoutMs: 12000,

  /* How often the open page checks the sheet for a new batch, in ms (3 min). */
  batchCheckMs: 180000
};
