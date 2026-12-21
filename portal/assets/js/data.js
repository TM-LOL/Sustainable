/* Data access layer. Both adapters return the same "snapshot" so the interface does not care where it came from.
   preview: reads the website's public JSON files.  live: reads the Supabase database (row level security applies). */
(function (SP) {
  const C = window.PORTAL_CONFIG;
  const sumAmt = (a, k) => (a || []).reduce((t, r) => t + (+r[k] || 0), 0);
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };

  async function preview() {
    const get = async f => { try { const r = await fetch(C.dataBase + f, { cache: "no-cache" }); return r.ok ? await r.json() : null; } catch (e) { return null; } };
    const [ig, ex, co, tt, ce, inf, fin, pubs] = await Promise.all(["internal-grants.json", "external-projects.json", "consultancy-projects.json", "technology-transfer.json", "community-engagement.json", "infrastructure.json", "grant-finances.json", "publications.json"].map(get));
    const projects = [];
    const ROLE = { "Co-Principal Investigators": "co_pi", "Co-Investigators": "co_investigator", "Co-Investigators and Members": "co_investigator" };
    ((ig && ig.years) || []).forEach(y => (y.projects || []).forEach(p => projects.push({ id: p.id, category: "internal", title: p.title, ref: p.ref, pi: p.pi, status: p.status || "unspecified", year: y.year,
      team: (p.team || []).flatMap(g => g.names.map(n => ({ name: n, role: ROLE[g.role] || "member" }))) })));
    ((ex && ex.projects) || []).forEach(p => projects.push({ id: p.id, category: "external", title: p.title, ref: p.code, pi: p.pi, status: p.status || "unspecified", deadline: p.deadline, start: p.grant_date, topic: p.topic,
      team: (p.coinv || []).map(n => ({ name: n, role: "co_investigator" })), partners: p.institutions }));
    ((co && co.projects) || []).forEach(p => projects.push({ id: p.id, category: "consultancy", title: p.title, ref: null, pi: p.pi, status: p.status || "unspecified", start: p.grant_date, funding: "Client: " + p.client,
      team: (p.experts || []).map(n => ({ name: n, role: "member" })) }));
    ((tt && tt.projects) || []).forEach(p => projects.push({ id: p.id, category: "transfer", title: p.title, ref: null, pi: p.pi, status: p.status || "tbc", year: p.year,
      team: (p.copi || []).map(x => ({ name: x.name + (x.affiliation ? " (" + x.affiliation + ")" : ""), role: "co_pi" })).concat((p.members || []).map(x => ({ name: x.name + (x.affiliation ? " (" + x.affiliation + ")" : ""), role: "member" }))) }));
    const title = id => (projects.find(p => p.id === id) || {}).title || id;
    const finance = ((fin && fin.finances) || []).map(f => {
      const recs = f.records || [], items = (f.budget || []).filter(g => !g.outside_total).reduce((t, g) => t + sumAmt(g.items, "amount"), 0), rp = f.reported_perdiem,
        fr = f.final_report && f.summary_basis === "final_report" ? f.final_report : null;
      return { id: f.project_id, title: title(f.project_id), currency: f.currency || "ETB", allocated: fr ? +fr.budget_total : +f.allocated || 0,
        spent: fr ? +fr.availed_total : recs.some(r => r.amount != null) ? sumAmt(recs, "amount") : null,
        unplanned: recs.filter(r => r.unplanned).reduce((t, r) => t + (+r.amount || 0), 0),
        itemsTotal: (f.budget || []).length && !f.allocation_note ? items : null,
        perdiemBalance: rp ? (rp.balance != null ? rp.balance : rp.budget - rp.spent) : null,
        pending: sumAmt(recs, "requested_amount") };
    });
    const deadlines = projects.filter(p => p.deadline).map(p => ({ title: p.title, date: new Date(p.deadline), kind: "Project deadline" })).filter(d => !isNaN(d.date) && d.date >= today());
    const pubList = Array.isArray(pubs) ? pubs : (pubs && pubs.publications) || [];
    return { mode: "preview", projects, finance,
      infra: { available: ((inf && inf.available) || []).length, procurement: ((inf && inf.procurement) || []).length, planned: ((inf && inf.planned) || []).length, inProgress: 0 },
      activities: ((ce && ce.activities) || []).map(a => ({ title: a.title, type: a.type, date: a.date || null, org: a.org, internal: !!a.internal })),
      publications: pubList.length, deadlines: deadlines.sort((a, b) => a.date - b.date), approvals: [], documents: [] };
  }

  async function live(sb) {
    const q = async (t, s) => { const r = await sb.from(t).select(s); return r.error ? [] : r.data; };
    const [projects, fin, equipment, acts, pubs, tasks, docs, reqs] = await Promise.all([
      q("projects", "id,category,ref,title,pi_name,status,publish_status,end_date"),
      q("project_financial_summary", "project_id,title,currency,approved_budget,spent,requested"),
      q("equipment", "id,status"), q("activities", "id,title,type,activity_date,organization,internal"),
      q("publications", "id"), q("tasks", "id,title,due_date,status"),
      q("documents", "id,title,category,created_at"), q("financial_requests", "id,status,project_id,description,amount")]);
    const t0 = today(), cnt = s => equipment.filter(e => e.status === s).length;
    const byId = id => (projects.find(p => p.id === id) || {}).title || "Project";
    return { mode: "live",
      projects: projects.map(p => ({ id: p.id, category: p.category, title: p.title, ref: p.ref, pi: p.pi_name, status: p.status })),
      finance: fin.map(f => ({ id: f.project_id, title: f.title, currency: f.currency || "ETB", allocated: +f.approved_budget || 0, spent: +f.spent || 0, itemsTotal: null, perdiemBalance: null, pending: +f.requested || 0 })),
      infra: { available: cnt("operational"), procurement: cnt("under_procurement"), planned: cnt("planned"), inProgress: cnt("delivered") + cnt("installed") + cnt("commissioned") },
      activities: acts.map(a => ({ title: a.title, type: a.type, date: a.activity_date, org: a.organization, internal: a.internal })),
      publications: pubs.length,
      deadlines: tasks.filter(t => t.due_date && t.status !== "done" && new Date(t.due_date) >= t0).map(t => ({ title: t.title, date: new Date(t.due_date), kind: "Task due" }))
        .concat(projects.filter(p => p.end_date && new Date(p.end_date) >= t0).map(p => ({ title: p.title, date: new Date(p.end_date), kind: "Project end" }))).sort((a, b) => a.date - b.date),
      approvals: projects.filter(p => p.publish_status === "pending_review").map(p => ({ kind: "Public release", title: p.title }))
        .concat(reqs.filter(r => r.status === "submitted" || r.status === "under_review").map(r => ({ kind: "Financial request", title: (r.description || "Request") + " (" + byId(r.project_id) + ")" }))),
      documents: docs.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 6).map(d => ({ title: d.title, category: d.category, date: d.created_at })) };
  }

  /* Alerts are computed from the data itself, never typed in by hand. */
  SP.alerts = snap => {
    const a = [], f = snap.finance;
    const mism = f.filter(x => x.itemsTotal != null && Math.abs(x.itemsTotal - x.allocated) >= 0.005).length;
    if (mism) a.push({ level: "warn", text: `${mism} project${mism > 1 ? "s have" : " has"} approved budget lines that do not add up to the allocated budget.` });
    const pd = f.filter(x => x.perdiemBalance != null && x.perdiemBalance < 0).length;
    if (pd) a.push({ level: "warn", text: `${pd} project${pd > 1 ? "s have" : " has"} per diem spending above the per diem budget.` });
    const up = f.filter(x => x.unplanned > 0).length;
    if (up) a.push({ level: "warn", text: `${up} project${up > 1 ? "s have" : " has"} expenditure classified as unplanned (not included in the original approved proposal), identified for financial review.` });
    const pend = f.filter(x => x.pending > 0).length;
    if (pend) a.push({ level: "info", text: `${pend} project${pend > 1 ? "s have" : " has"} pending financial requests not yet counted as expenditure.` });
    const unk = snap.projects.filter(p => p.status === "tbc" || p.status === "unspecified").length;
    if (unk) a.push({ level: "info", text: `${unk} project${unk > 1 ? "s have" : " has"} no confirmed status.` });
    return a;
  };
  SP.data = { snapshot: sb => C.mode === "live" ? live(sb) : preview() };
})(window.SP);
