/* Shared helpers: escaping, number formatting, icons and charts. */
window.SP = window.SP || {};
(function (SP) {
  SP.esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  SP.n = x => Number(x).toLocaleString("en-US");
  SP.money = (x, c) => (c || "ETB") + " " + Number(x).toLocaleString("en-US", { maximumFractionDigits: 0 });
  const I = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    flask: '<path d="M9 3h6M10 3v6L4.5 19a2 2 0 0 0 1.7 3h11.6a2 2 0 0 0 1.7-3L14 9V3"/>',
    folder: '<path d="M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M16 15h2"/>',
    building: '<path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
    tasks: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="m8 12 3 3 5-6"/>',
    chart: '<path d="M4 20V4M4 20h16M8 16v-5M13 16V8M18 16v-9"/>',
    file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    chevron: '<path d="m15 6-6 6 6 6"/>',
    alert: '<path d="M12 3 2 21h20zM12 10v5M12 18h.01"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'
  };
  SP.icon = (n, s) => `<svg viewBox="0 0 24 24" width="${s || 20}" height="${s || 20}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n] || ""}</svg>`;
  /* Donut chart from [{label,value,color}] */
  SP.donut = (segs, centerValue, centerLabel) => {
    const tot = segs.reduce((a, s) => a + s.value, 0), R = 54, C = 2 * Math.PI * R;
    let off = 0, arcs = "";
    if (tot > 0) segs.filter(s => s.value > 0).forEach(s => { const len = s.value / tot * C; arcs += `<circle cx="70" cy="70" r="${R}" fill="none" stroke="${s.color}" stroke-width="18" stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 70 70)"/>`; off += len; });
    const desc = segs.filter(s => s.value > 0).map(s => `${s.label}: ${s.value}`).join(", ");
    return `<svg class="donut" viewBox="0 0 140 140" role="img" aria-label="${SP.esc(desc || "No data")}"><circle cx="70" cy="70" r="${R}" fill="none" stroke="#e6e9f0" stroke-width="18"/>${arcs}<text x="70" y="68" text-anchor="middle" class="dv">${SP.esc(centerValue)}</text><text x="70" y="86" text-anchor="middle" class="dl">${SP.esc(centerLabel)}</text></svg>`;
  };
})(window.SP);
/* ---- toasts and dialogs ---- */
(function (SP) {
  SP.toast = (msg, kind) => {
    let box = document.getElementById("toasts");
    if (!box) { box = document.createElement("div"); box.id = "toasts"; box.setAttribute("aria-live", "polite"); document.body.appendChild(box); }
    const t = document.createElement("div"); t.className = "toast " + (kind || ""); t.textContent = msg; box.appendChild(t);
    setTimeout(() => t.remove(), kind === "err" ? 7000 : 3500);
  };
  /* Accessible dialog. opts: {title, body (html), confirm, cancel, field:{label,multiline,required,type}}  ->  Promise<{ok, value}> */
  SP.dialog = opts => new Promise(res => {
    const prev = document.activeElement, bd = document.createElement("div"); bd.className = "backdrop";
    bd.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="dlg-t"><h2 id="dlg-t">${SP.esc(opts.title)}</h2><div class="dlg-b">${opts.body || ""}${opts.field ? `<label for="dlg-f">${SP.esc(opts.field.label)}</label>${opts.field.multiline ? '<textarea id="dlg-f" rows="4"></textarea>' : `<input id="dlg-f" type="${opts.field.type || "text"}" autocomplete="off">`}` : ""}<p class="dlg-e" role="alert"></p></div><div class="dlg-a"><button type="button" class="btn ghost" id="dlg-c">${SP.esc(opts.cancel || "Cancel")}</button><button type="button" class="btn navy" id="dlg-ok">${SP.esc(opts.confirm || "OK")}</button></div></div>`;
    document.body.appendChild(bd);
    const q = s => bd.querySelector(s), close = v => { bd.remove(); document.removeEventListener("keydown", key); if (prev && prev.focus) prev.focus(); res(v); };
    const ok = () => { const f = q("#dlg-f"), v = f ? f.value.trim() : ""; if (opts.field && opts.field.required && !v) { q(".dlg-e").textContent = "This field is required."; f.focus(); return; } if (opts.validate) { const m = opts.validate(v); if (m) { q(".dlg-e").textContent = m; return; } } close({ ok: true, value: v }); };
    const key = e => { if (e.key === "Escape") close({ ok: false }); };
    document.addEventListener("keydown", key); q("#dlg-ok").onclick = ok; q("#dlg-c").onclick = () => close({ ok: false });
    bd.addEventListener("click", e => { if (e.target === bd) close({ ok: false }); });
    (q("#dlg-f") || q("#dlg-ok")).focus();
  });
})(window.SP);
