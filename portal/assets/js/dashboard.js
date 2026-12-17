/* Dashboard view. Every number below is calculated from the snapshot; nothing is typed in by hand. */
(function (SP) {
  const { esc, n, money, icon, donut } = SP;
  const ST = [["completed", "Completed", "#2e7d4f"], ["ongoing", "Ongoing", "#2c5aa0"], ["inactive", "Inactive – deadline passed", "#8a919e"], ["tbc", "Status to be confirmed", "#B8923A"], ["unspecified", "Not recorded", "#c9cdd8"]];
  const CATS = [["internal", "Internal research grants"], ["external", "External projects"], ["consultancy", "Consultancy projects"], ["transfer", "University–industry linkage"]];
  const sum = (a, k) => a.reduce((t, x) => t + (+x[k] || 0), 0);
  const dt = d => { const x = new Date(d); return isNaN(x) ? "" : x.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };
  const card = (id, title, body, cls) => `<section class="card ${cls || ""}" aria-labelledby="${id}"><h2 id="${id}">${title}</h2>${body}</section>`;
  const empty = t => `<p class="empty">${esc(t)}</p>`;

  SP.kpis = snap => {
    const P = snap.projects, st = s => P.filter(p => p.status === s).length, c = k => P.filter(p => p.category === k).length, F = snap.finance,
      wS = F.filter(f => f.spent != null), aS = sum(wS, "allocated"), sp = sum(wS, "spent");
    return [
      { i: "folder", l: "Total research projects", v: n(P.length), s: "Internal, external, consultancy and linkage" },
      { i: "tasks", l: "Ongoing projects", v: n(st("ongoing")), s: "Status recorded as ongoing" },
      { i: "shield", l: "Completed projects", v: n(st("completed")), s: "Status recorded as completed" },
      { i: "flask", l: "Internal research grants", v: n(c("internal")), s: "" },
      { i: "globe", l: "External research projects", v: n(c("external")), s: "" },
      { i: "chart", l: "Consultancy projects", v: n(c("consultancy")), s: "" },
      { i: "building", l: "University–industry linkage", v: n(c("transfer")), s: "" },
      { i: "wallet", l: "Approved budgets recorded", v: F.length ? money(sum(F, "allocated"), (F[0] || {}).currency) : "–", s: `${n(F.length)} project${F.length === 1 ? "" : "s"} with an approved budget` },
      { i: "wallet", l: "Expenditure recorded", v: wS.length ? money(sp, (wS[0] || {}).currency) : "–", s: wS.length ? `${(aS ? sp / aS * 100 : 0).toFixed(1)}% of the approved budget of the ${n(wS.length)} project${wS.length === 1 ? "" : "s"} with records` : "No expenditure records yet" },
      { i: "building", l: "Available facilities and equipment", v: n(snap.infra.available), s: snap.infra.inProgress ? `${n(snap.infra.inProgress)} delivered, installed or commissioned` : "In use today" },
      { i: "tasks", l: "Equipment under procurement", v: n(snap.infra.procurement), s: `${n(snap.infra.planned)} further item${snap.infra.planned === 1 ? "" : "s"} planned` },
      { i: "users", l: "Community engagement activities", v: n(snap.activities.length), s: "Trainings, seminars and workshops" },
      { i: "file", l: "Research publications recorded", v: n(snap.publications), s: "" }
    ];
  };

  SP.views = SP.views || {};
  SP.views.dashboard = snap => {
    const P = snap.projects, F = snap.finance, alerts = SP.alerts(snap);
    const kp = SP.kpis(snap).map(k => `<article class="kpi"><span class="ki">${icon(k.i, 22)}</span><div><div class="kv">${esc(k.v)}</div><div class="kl">${esc(k.l)}</div>${k.s ? `<div class="ks">${esc(k.s)}</div>` : ""}</div></article>`).join("");
    const segs = ST.map(([k, l, c]) => ({ label: l, value: P.filter(p => p.status === k).length, color: c }));
    const legend = segs.map(s => `<li><i style="background:${s.color}"></i><span>${esc(s.label)}</span><b>${n(s.value)}</b></li>`).join("");
    const bars = CATS.map(([k, l]) => { const rows = P.filter(p => p.category === k), t = rows.length;
      return `<div class="sbar"><div class="sl"><span>${esc(l)}</span><b>${n(t)}</b></div><div class="stack" role="img" aria-label="${esc(l)}: ${ST.map(([s, ln]) => rows.filter(p => p.status === s).length + " " + ln).join(", ")}">${t ? ST.map(([s, ln, c]) => { const x = rows.filter(p => p.status === s).length; return x ? `<span style="width:${(x / t * 100).toFixed(2)}%;background:${c}" title="${esc(ln)}: ${x}"></span>` : ""; }).join("") : ""}</div></div>`; }).join("");
    const status = card("h-status", "Project status overview", P.length ? `<div class="statrow">${donut(segs, n(P.length), "projects")}<ul class="legend">${legend}</ul></div><div class="sbars">${bars}</div>` : empty("No projects are recorded yet."), "span2");
    const FS = F.slice().sort((a, b) => b.allocated - a.allocated), tA = sum(F, "allocated"), wS = F.filter(f => f.spent != null), tS = sum(wS, "spent");
    const fin = card("h-fin", "Financial utilization summary", F.length ? `<div class="tw"><table class="ft"><thead><tr><th scope="col">Project</th><th scope="col" class="r">Approved</th><th scope="col">Expenditure to date</th></tr></thead><tbody>${FS.map(f => { const pc = f.spent != null && f.allocated ? f.spent / f.allocated * 100 : null;
        return `<tr><th scope="row"><span class="clamp" title="${esc(f.title)}">${esc(f.title)}</span></th><td class="r">${n(f.allocated)}</td><td>${pc == null ? '<span class="muted">No expenditure records</span>' : `<div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pc.toFixed(1)}" aria-label="Utilization"><span style="width:${Math.min(100, pc).toFixed(1)}%"></span></div><small>${n(f.spent)} (${pc.toFixed(1)}%)</small>`}</td></tr>`; }).join("")}</tbody><tfoot><tr><th scope="row">Total (${esc((F[0] || {}).currency || "ETB")})</th><td class="r">${n(tA)}</td><td>${wS.length ? `${n(tS)} recorded across ${n(wS.length)} project${wS.length === 1 ? "" : "s"}` : "No expenditure recorded"}</td></tr></tfoot></table></div><p class="note">Utilization is shown only where expenditure records exist. A project without records is not treated as having spent nothing.</p>` : empty("No project budgets are recorded yet."), "span2");
    const acts = snap.activities.filter(a => a.date).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 6);
    const recent = card("h-act", "Recent activities", acts.length ? `<ul class="list">${acts.map(a => `<li><span class="chip t-${esc(String(a.type).toLowerCase())}">${esc(String(a.type).replace(/^./, c => c.toUpperCase()))}</span><div><b>${esc(a.title)}</b><small>${esc(a.org || "")} · ${esc(dt(a.date))}</small></div></li>`).join("")}</ul>` : empty("No dated activities are recorded yet."));
    const appr = card("h-appr", "Pending approvals", snap.approvals.length ? `<ul class="list">${snap.approvals.slice(0, 6).map(a => `<li><span class="chip">${esc(a.kind)}</span><div><b>${esc(a.title)}</b></div></li>`).join("")}</ul>` : empty(snap.mode === "preview" ? "Approval workflows start with project management (Phase 3) and finance (Phase 4)." : "Nothing is waiting for approval."));
    const dl = card("h-dl", "Upcoming deadlines", snap.deadlines.length ? `<ul class="list">${snap.deadlines.slice(0, 5).map(d => `<li><span class="chip date">${esc(dt(d.date))}</span><div><b>${esc(d.title)}</b><small>${esc(d.kind)}</small></div></li>`).join("")}</ul>` : empty("No upcoming deadlines are recorded."));
    const docs = card("h-doc", "Recent document submissions", snap.documents.length ? `<ul class="list">${snap.documents.map(d => `<li><span class="chip">${esc(d.category)}</span><div><b>${esc(d.title)}</b><small>${esc(dt(d.date))}</small></div></li>`).join("")}</ul>` : empty("No documents have been submitted yet. Document management is planned for Phase 3."));
    const al = card("h-al", "Notifications and alerts", alerts.length ? `<ul class="list">${alerts.map(a => `<li><span class="chip ${a.level}">${a.level === "warn" ? "Review" : "Info"}</span><div><b>${esc(a.text)}</b></div></li>`).join("")}</ul>` : empty("No alerts."));
    return `<div class="page-head"><h1>Dashboard</h1><p>Overview of the Center’s activities. All figures are calculated from the records in the system.</p></div>
<section class="kpis" aria-label="Institutional performance summary">${kp}</section>
<div class="grid2">${status}${fin}${recent}${dl}${appr}${docs}${al}</div>`;
  };
})(window.SP);
