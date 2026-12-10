/**
 * YouTube Intelligence Studio — Sheet Bridge (code.gs)
 * Paste this whole file into the Apps Script editor for the sheet, then
 * Deploy > New deployment (Web app, Execute as: Me, Access: Anyone),
 * then copy the new /exec URL into the packager and into js/config.js.
 * Public brand: YouTube Intelligence Studio.
 * Config keys in storefront_config: brand, preview_rows, t1_price, t1_link,
 * t2_price, t2_link, t3_price, t3_link, sub_price, sub_link,
 * public_site_url, tagline.
 * SECRET stays in Script properties. Buyer emails are stored as SHA-256 hash only.
 */
var PUBLIC_BRAND = 'YouTube Intelligence Studio';
var TABS = { t1: 'T1_signals', t2: 'T2_leads', t3: 'T3_full' };

function scriptSecret_(e) {
  var s = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!s && e && e.parameter && e.parameter.secret) s = e.parameter.secret;
  if (!s && e && e.postData && e.postData.contents) {
    try { var b = JSON.parse(e.postData.contents); if (b && b.secret) s = b.secret; } catch (err) {}
  }
  return String(s || '');
}
function sha256Hex_(text) {
  var raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text || ''), Utilities.Charset.UTF_8);
  return raw.map(function (b) { return (b + 256).toString(16).slice(-2); }).join('').toLowerCase();
}
function nInt_(v) { var n = parseInt(String(v == null ? '' : v).replace(/[^0-9.-]/g, ''), 10); return isNaN(n) ? 0 : n; }
function nNum_(v) { if (v instanceof Date) return v.getTime(); var n = Number(String(v == null ? '' : v).replace(/,/g, '')); return isNaN(n) ? 0 : n; }
function s_(v) { return v == null ? '' : String(v).trim(); }
function iso_(v) { if (v instanceof Date) return v.toISOString(); var t = s_(v); return t ? String(t) : ''; }

function config_() {
  var out = {}, sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('storefront_config');
  if (!sh) return out;
  var vals = sh.getDataRange().getValues();
  for (var i = 0; i < vals.length; i++) { var k = s_(vals[i][0]); if (k) out[k] = vals[i][1]; }
  return out;
}
function previewN_(cfg, req) {
  var n = nInt_(req) || nInt_(cfg.preview_rows) || 10;
  if (n < 1) n = 1; if (n > 100) n = 100; return n;
}
function rowsOf_(tab) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(tab);
  if (!sheet || sheet.getLastRow() < 2) return { headers: [], rows: [] };
  var vals = sheet.getDataRange().getValues();
  var headers = vals[0].map(function (h) { return s_(h); });
  return { headers: headers, rows: vals.slice(1) };
}
function idx_(headers, name) { var i = headers.indexOf(name); return i < 0 ? -1 : i; }
function pick_(r, headers, name) { var i = idx_(headers, name); return i < 0 ? '' : r[i]; }

function cleanLead_(r, h) {
  var o = { channel: s_(pick_(r, h, 'Channel Name')) || 'Needs review',
            subs: nNum_(pick_(r, h, 'Subscribers')) };
  var handle = s_(pick_(r, h, 'Handle')); if (handle) o.handle = handle;
  var niche = s_(pick_(r, h, 'Category')) || s_(pick_(r, h, 'Niche'));
  if (niche) o.niche = niche;
  return o;
}
function cleanSignal_(r, h) {
  return { channel: s_(pick_(r, h, 'Channel Name')) || 'Needs review',
    category: s_(pick_(r, h, 'Category')),
    signal: s_(pick_(r, h, 'Brand Signal')) || 'Needs review',
    type: s_(pick_(r, h, 'Primary Signal Type')),
    views: nNum_(pick_(r, h, 'Snapshot Views')),
    avgDaily: nNum_(pick_(r, h, 'Avg Daily Views (Lifetime)')),
    published: iso_(pick_(r, h, 'Published Date')),
    title: s_(pick_(r, h, 'Video Title')),
    url: s_(pick_(r, h, 'Video URL')) };
}
function cleanFull_(r, h) {
  var o = cleanSignal_(r, h);
  o.promo = s_(pick_(r, h, 'Promo Code'));
  o.outreach = s_(pick_(r, h, 'Comment Outreach Draft'));
  return o;
}
function sample_(tab, mapper, cfg, reqN) {
  var d = rowsOf_(tab), n = previewN_(cfg, reqN);
  var rows = [];
  for (var i = 0; i < d.rows.length && rows.length < n; i++) {
    var m = mapper(d.rows[i], d.headers);
    if (m && s_(m.channel) && s_(m.channel) !== 'Needs review') rows.push(m);
  }
  return { ok: true, brand: PUBLIC_BRAND, rows: rows, count: rows.length, total: d.rows.length, cap: n, status: 'available' };
}
function storefront_(cfg) {
  var plans = [
    { key: 't1', label: 'T1 · Brand Signals', price: s_(cfg.t1_price), link: s_(cfg.t1_link) },
    { key: 't2', label: 'T2 · Leads', price: s_(cfg.t2_price), link: s_(cfg.t2_link) },
    { key: 't3', label: 'T3 · Full', price: s_(cfg.t3_price), link: s_(cfg.t3_link) },
    { key: 'sub', label: 'Subscription', price: s_(cfg.sub_price), link: s_(cfg.sub_link) }
  ];
  var counts = 0, d2 = rowsOf_(TABS.t2).rows.length, d1 = rowsOf_(TABS.t1).rows.length;
  return { ok: true, brand: PUBLIC_BRAND,
    tagline: s_(cfg.tagline) || 'YouTube lead intelligence for brands and creators',
    preview_rows: nInt_(cfg.preview_rows) || 10, public_site_url: s_(cfg.public_site_url),
    batch_id: s_(cfg.batch_id), batch_date: s_(cfg.batch_date),
    total_leads: d2, total_signals: d1,
    plans: plans, caps: { t1: nInt_(cfg.preview_rows) || 10, t2: nInt_(cfg.preview_rows) || 10, t3: nInt_(cfg.preview_rows) || 10 } };
}
function buyerTier_(hash) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('buyers');
  if (!sh || !hash || sh.getLastRow() < 2) return '';
  var vals = sh.getDataRange().getValues();
  for (var i = 1; i < vals.length; i++) { if (s_(vals[i][0]).toLowerCase() === String(hash).toLowerCase()) return s_(vals[i][1]); }
  return '';
}
function reply_(e, obj) {
  var cb = e && e.parameter && e.parameter.cb;
  if (cb) return ContentService.createTextOutput(String(cb) + '(' + JSON.stringify(obj) + ')').setMimeType(ContentService.MimeType.JAVASCRIPT);
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.PLAIN_TEXT);
}

function doGet(e) {
  var a = s_((e && e.parameter && e.parameter.action) || '');
  var cfg = config_();
  if (a === 'health') return reply_(e, { ok: true, brand: PUBLIC_BRAND, tagline: s_(cfg.tagline), public_site_url: s_(cfg.public_site_url), ready: true });
  if (a === 'get_storefront') return reply_(e, storefront_(cfg));
  if (a === 'get_sample_leads') return reply_(e, sample_(TABS.t2, cleanLead_, cfg, e.parameter.n));
  if (a === 'get_sample_signals') return reply_(e, sample_(TABS.t1, cleanSignal_, cfg, e.parameter.n));
  if (a === 'get_sample_full') return reply_(e, sample_(TABS.t3, cleanFull_, cfg, e.parameter.n));
  if (a === 'tier') { var t = buyerTier_(e.parameter.h); return reply_(e, { ok: true, tier: t || null }); }
  if (a === 'get_tier_data') {
    var hash = s_(e.parameter.h), tier = buyerTier_(hash);
    if (!tier) return reply_(e, { ok: false, error: 'access denied' });
    var tab = TABS[tier]; if (!tab) return reply_(e, { ok: false, error: 'access denied' });
    var d = rowsOf_(tab), mapper = tier === 't2' ? cleanLead_ : (tier === 't3' ? cleanFull_ : cleanSignal_);
    return reply_(e, { ok: true, brand: PUBLIC_BRAND, rows: d.rows.map(function (r) { return mapper(r, d.headers); }), total: d.rows.length });
  }
  return reply_(e, { ok: false, error: 'unknown action' });
}

function doPost(e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { body = {}; }
  var secret = scriptSecret_(e);
  if (!secret || String(body.secret || '') !== secret) return reply_(e, { ok: false, error: 'unauthorized' });
  var action = s_(body.action || (e.parameter && e.parameter.action) || '');
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (action === 'addbuyer') {
    var hash = s_(body.hash) || (body.email ? sha256Hex_(String(body.email).toLowerCase().trim()) : '');
    if (!hash) return reply_(e, { ok: false, error: 'email or hash required' });
    var sh = ss.getSheetByName('buyers');
    if (!sh) { sh = ss.insertSheet('buyers'); sh.appendRow(['email_hash', 'tier']); }
    if (buyerTier_(hash)) return reply_(e, { ok: true, existed: true });
    sh.appendRow([hash, s_(body.tier) || 't1']);
    return reply_(e, { ok: true });
  }
  var tabName = TABS[s_(body.tier)] || s_(body.tab);
  if (['append', 'replace'].indexOf(action) < 0 || !tabName) return reply_(e, { ok: false, error: 'bad write request' });
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) sheet = ss.insertSheet(tabName);
  var headers = body.headers || [];
  if (action === 'replace') { sheet.clear(); if (headers.length) sheet.appendRow(headers); }
  var rows = body.rows || [];
  rows.forEach(function (r) { sheet.appendRow(r); });
  return reply_(e, { ok: true, tab: tabName, written: rows.length });
}
