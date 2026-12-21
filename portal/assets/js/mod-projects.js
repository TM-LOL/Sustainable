/* Projects module (Phase 3): list, search and filters, project record, team, public release workflow, milestones and progress. */
(function (SP) {
  const { esc, icon } = SP;
  SP.mods = SP.mods || {};
  const CAT = { internal: "Internal research grant", external: "External project", consultancy: "Consultancy project", transfer: "University–industry linkage", community: "Community engagement project" };
  const STAT = { draft: "Draft", ongoing: "Ongoing", completed: "Completed", inactive: "Inactive – deadline passed", tbc: "Status to be confirmed", unspecified: "Not recorded" };
  const REL = { internal_only: ["Internal only", ""], pending_review: ["Awaiting review", "warn"], approved: ["Public", "ok"], withdrawn: ["Withdrawn", "muted"] };
  const TROLE = { pi: "Principal Investigator", co_pi: "Co-Principal Investigator", co_investigator: "Co-Investigator", member: "Research team member" };
  const chip = (t, c) => `<span class="chip ${c || ""}">${esc(t)}</span>`;
  const st = s => chip(STAT[s] || s, "s-" + s);
  const dfmt = d => { const x = new Date(d); return isNaN(x) ? "" : x.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };
  const isAdmin = r => r === "system_admin", isCoord = r => r === "system_admin" || r === "research_coordinator", isReviewer = r => ["system_admin", "director", "research_coordinator"].includes(r);
  const PAGE = 20;

  /* ---------- list ---------- */
  async function list(el) {
    const cx = SP.ctx(), prev = cx.mode !== "live";
    el.innerHTML = '<p class="loading">Loading projects…</p>';
    let rows;
    try { rows = prev ? cx.snap.projects.map(p => ({ id: p.id, category: p.category, ref: p.ref, title: p.title, pi_name: p.pi, status: p.status, publish_status: null, updated_at: null })) : await SP.api.projects.list(); }
    catch (e) { el.innerHTML = `<p class="empty">${esc(e.message)}</p>`; return; }
    const S = { q: "", cat: "", st: "", rel: "", sort: "title", page: 1 }, canNew = !prev && ["system_admin", "research_coordinator", "principal_investigator"].includes(cx.role);
    el.innerHTML = `<div class="page-head row"><div><h1>Projects</h1><p>${prev ? "Read-only preview of the projects published on the website." : "All projects you are allowed to see."}</p></div>${canNew ? '<a class="btn gold" href="#/projects/new">New project</a>' : ""}</div>
<div class="card"><div class="filters"><label class="grow"><span class="sr">Search</span><input id="pq" type="search" placeholder="Search title, reference or investigator"></label>
<label><span class="sr">Category</span><select id="pc"><option value="">All categories</option>${Object.entries(CAT).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("")}</select></label>
<label><span class="sr">Status</span><select id="ps"><option value="">All statuses</option>${Object.entries(STAT).filter(([k]) => k !== "unspecified" || prev).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("")}</select></label>
${prev ? "" : `<label><span class="sr">Public release</span><select id="pr"><option value="">All release states</option>${Object.entries(REL).map(([k, v]) => `<option value="${k}">${esc(v[0])}</option>`).join("")}</select></label>`}
<label><span class="sr">Sort by</span><select id="po"><option value="title">Sort: title</option><option value="ref">Sort: reference</option><option value="status">Sort: status</option>${prev ? "" : '<option value="updated">Sort: recently updated</option>'}</select></label></div>
<p class="gcount" id="pn" role="status" aria-live="polite"></p><div class="tw"><table class="ft ptable"><thead><tr><th scope="col">Project</th><th scope="col">Category</th><th scope="col">Principal investigator</th><th scope="col">Status</th>${prev ? "" : '<th scope="col">Public release</th><th scope="col">Updated</th>'}</tr></thead><tbody id="pb"></tbody></table></div><div class="pager" id="pg"></div></div>`;
    const draw = () => {
      const q = S.q.toLowerCase();
      let r = rows.filter(p => (!S.cat || p.category === S.cat) && (!S.st || p.status === S.st) && (!S.rel || p.publish_status === S.rel) && (!q || [p.title, p.ref, p.pi_name].join(" ").toLowerCase().includes(q)));
      const key = { title: p => p.title || "", ref: p => p.ref == null ? "" : String(p.ref), status: p => p.status || "" };
      r = r.slice().sort(S.sort === "updated" ? (a, b) => String(b.updated_at).localeCompare(String(a.updated_at)) : (a, b) => key[S.sort](a).localeCompare(key[S.sort](b)));
      const pages = Math.max(1, Math.ceil(r.length / PAGE)); S.page = Math.min(S.page, pages); const s0 = (S.page - 1) * PAGE, cur = r.slice(s0, s0 + PAGE);
      document.getElementById("pb").innerHTML = cur.length ? cur.map(p => `<tr><th scope="row"><a href="#/projects/${esc(p.id)}">${esc(p.title)}</a>${p.ref ? `<small>${esc(p.ref)}</small>` : ""}</th><td>${esc(CAT[p.category] || p.category)}</td><td>${p.pi_name ? esc(p.pi_name) : '<span class="muted">—</span>'}</td><td>${st(p.status)}</td>${prev ? "" : `<td>${p.publish_status ? chip(REL[p.publish_status][0], REL[p.publish_status][1]) : ""}</td><td>${esc(dfmt(p.updated_at))}</td>`}</tr>`).join("") : `<tr><td colspan="${prev ? 4 : 6}" class="empty">No projects match your search.</td></tr>`;
      document.getElementById("pn").textContent = `Showing ${r.length ? s0 + 1 : 0}–${s0 + cur.length} of ${r.length} project${r.length === 1 ? "" : "s"}`;
      document.getElementById("pg").innerHTML = pages > 1 ? `<button type="button" class="btn ghost" id="pp" ${S.page === 1 ? "disabled" : ""}>Previous</button><span>Page ${S.page} of ${pages}</span><button type="button" class="btn ghost" id="pnx" ${S.page === pages ? "disabled" : ""}>Next</button>` : "";
      if (pages > 1) { document.getElementById("pp").onclick = () => { S.page--; draw(); }; document.getElementById("pnx").onclick = () => { S.page++; draw(); }; }
    };
    const bind = (id, k) => { const e = document.getElementById(id); if (e) e[k === "q" ? "oninput" : "onchange"] = x => { S[k] = x.target.value; S.page = 1; draw(); }; };
    bind("pq", "q"); bind("pc", "cat"); bind("ps", "st"); bind("pr", "rel"); bind("po", "sort"); draw();
  }

  /* ---------- project record ---------- */
  async function detail(el, id) {
    const cx = SP.ctx(), prev = cx.mode !== "live";
    el.innerHTML = '<p class="loading">Loading…</p>';
    let d, themes = [], staff = [];
    if (prev) {
      const p = cx.snap.projects.find(x => x.id === id);
      if (!p) { el.innerHTML = '<p class="empty">This project was not found.</p>'; return; }
      d = { project: { id: p.id, category: p.category, ref: p.ref, title: p.title, pi_name: p.pi, status: p.status, funding_source: p.funding, publish_status: null, start_date: null, end_date: null, objectives: null, public_summary: null },
        members: (p.team || []).map(m => ({ person_name: m.name, role: m.role })), themeIds: [], updates: [] };
    } else {
      try { [d, themes, staff] = await Promise.all([SP.api.projects.get(id), SP.api.lookups.themes(), SP.api.lookups.staff()]); } catch (e) { el.innerHTML = `<p class="empty">${esc(e.message)}</p>`; return; }
      if (!d) { el.innerHTML = '<p class="empty">This project was not found, or you do not have access to it.</p>'; return; }
    }
    const p = d.project, mine = p.pi_id && p.pi_id === cx.userId, lead = !prev && (isCoord(cx.role) || mine), canEdit = !prev && (isCoord(cx.role) || (mine && p.status === "draft"));
    const nm = m => m.person_name || ((staff.find(s => s.id === m.profile_id) || {}).full_name) || "Portal user";
    const rel = p.publish_status;
    const relActions = () => {
      if (prev || !rel) return "";
      let h = "";
      if ((rel === "internal_only" || rel === "withdrawn") && (isCoord(cx.role) || mine)) h += '<button type="button" class="btn navy" id="a-req">Submit for public release</button>';
      if (rel === "pending_review") { if (isReviewer(cx.role) && !mine) h += '<button type="button" class="btn navy" id="a-ok">Approve for public release</button><button type="button" class="btn ghost" id="a-no">Return with a reason</button>'; else h += '<p class="muted">Waiting for another reviewer.</p>'; }
      if (rel === "approved" && isReviewer(cx.role)) h += '<button type="button" class="btn ghost" id="a-wd">Withdraw from the public site</button>';
      return h;
    };
    const teamRows = d.members.slice().sort((a, b) => Object.keys(TROLE).indexOf(a.role) - Object.keys(TROLE).indexOf(b.role));
    const tn = d.themeIds.map(i => (themes.find(t => t.id === i) || {}).name).filter(Boolean);
    el.innerHTML = `<p class="crumbs"><a href="#/projects">← All projects</a></p>
<div class="page-head row"><div><h1>${esc(p.title)}</h1><p>${chip(CAT[p.category] || p.category)} ${st(p.status)} ${rel ? chip(REL[rel][0], REL[rel][1]) : ""}</p></div>${canEdit ? `<a class="btn gold" href="#/projects/${esc(p.id)}/edit">Edit</a>` : ""}</div>
${prev ? '<div class="pvbar inl" role="note"><b>Read-only preview.</b> Team and dates are shown where the website data provides them. Editing needs the live backend.</div>' : ""}
<div class="grid2"><section class="card" aria-labelledby="d-ov"><h2 id="d-ov">Overview</h2><dl class="dl"><dt>Reference</dt><dd>${p.ref ? esc(p.ref) : "—"}</dd><dt>Funding source</dt><dd>${p.funding_source ? esc(p.funding_source) : "—"}</dd><dt>Principal investigator</dt><dd>${p.pi_name ? esc(p.pi_name) : "—"}</dd><dt>Start</dt><dd>${p.start_date ? esc(dfmt(p.start_date)) : "—"}</dd><dt>End</dt><dd>${p.end_date ? esc(dfmt(p.end_date)) : "—"}</dd><dt>Research themes</dt><dd>${tn.length ? tn.map(n => chip(n)).join(" ") : "—"}</dd></dl>${p.objectives ? `<h3>Objectives</h3><p class="prose">${esc(p.objectives)}</p>` : ""}</section>
<section class="card" aria-labelledby="d-tm"><h2 id="d-tm">Team</h2>${teamRows.length ? `<ul class="list">${teamRows.map(m => `<li><span class="chip">${esc(TROLE[m.role] || m.role)}</span><div><b>${esc(nm(m))}</b></div></li>`).join("")}</ul>` : '<p class="empty">No team members are recorded.</p>'}</section>
${prev ? "" : `<section class="card" aria-labelledby="d-rl"><h2 id="d-rl">Public release</h2><p>Only records approved here appear on the public website. Budgets, financial records and internal documents are never released.</p><dl class="dl"><dt>Status</dt><dd>${chip(REL[rel][0], REL[rel][1])}</dd></dl>${p.public_summary ? `<h3>Public summary</h3><p class="prose">${esc(p.public_summary)}</p>` : '<p class="muted">No public summary has been written yet.</p>'}${p.release_note ? `<p class="finnote"><b>Returned by the reviewer:</b> ${esc(p.release_note)}</p>` : ""}<div class="actions" id="relact">${relActions()}</div></section>
<section class="card span2" aria-labelledby="d-up"><h2 id="d-up">Milestones and progress</h2>${d.updates.length ? `<ul class="timeline">${d.updates.map(u => `<li class="${u.done ? "done" : ""}"><span class="chip ${u.kind === "milestone" ? "info" : ""}">${u.kind === "milestone" ? "Milestone" : "Progress"}</span><div><b>${esc(u.title)}</b>${u.body ? `<p>${esc(u.body)}</p>` : ""}<small>${u.due_date ? "Due " + esc(dfmt(u.due_date)) + " · " : ""}Added ${esc(dfmt(u.created_at))}</small></div>${u.kind === "milestone" && lead ? `<label class="chk"><input type="checkbox" data-u="${esc(u.id)}" ${u.done ? "checked" : ""}> Done</label>` : u.done ? '<span class="chip ok">Done</span>' : ""}</li>`).join("")}</ul>` : '<p class="empty">No milestones or progress notes have been added yet.</p>'}
${lead ? `<form id="uf" class="form inl" novalidate><h3>Add an entry</h3><div class="fgrid"><label>Type<select name="kind"><option value="progress">Progress note</option><option value="milestone">Milestone</option></select></label><label>Title<input name="title" required></label><label>Due date (milestones)<input type="date" name="due_date"></label></div><label>Details<textarea name="body" rows="3"></textarea></label><p class="ferr" id="ue" role="alert"></p><button class="btn navy" type="submit">Add entry</button></form>` : ""}</section>`}</div>`;
    if (prev) return;
    const refresh = () => detail(el, id), run = async (fn, okMsg) => { try { await fn(); SP.toast(okMsg, "ok"); await SP.refresh(); refresh(); } catch (e) { SP.toast(e.message, "err"); } };
    const $ = s => el.querySelector(s);
    if ($("#a-req")) $("#a-req").onclick = () => run(() => SP.api.projects.requestRelease(id), "Submitted for review");
    if ($("#a-ok")) $("#a-ok").onclick = async () => { const r = await SP.dialog({ title: "Approve for public release?", body: "<p>The title, reference, investigator, status and public summary will become visible to everyone on the public website.</p>", confirm: "Approve" }); if (r.ok) run(() => SP.api.projects.review(id, true), "Approved for public release"); };
    if ($("#a-no")) $("#a-no").onclick = async () => { const r = await SP.dialog({ title: "Return this request", body: "<p>The author will see your reason.</p>", confirm: "Return", field: { label: "Reason", multiline: true, required: true } }); if (r.ok) run(() => SP.api.projects.review(id, false, r.value), "Returned to the author"); };
    if ($("#a-wd")) $("#a-wd").onclick = async () => { const r = await SP.dialog({ title: "Withdraw from the public site?", body: "<p>The record stops being public. It stays in the portal.</p>", confirm: "Withdraw" }); if (r.ok) run(() => SP.api.projects.withdraw(id), "Withdrawn"); };
    el.querySelectorAll("input[data-u]").forEach(c => c.onchange = () => run(() => SP.api.updates.toggle(c.dataset.u, c.checked), "Updated"));
    if ($("#uf")) $("#uf").onsubmit = async e => { e.preventDefault(); const f = e.target, E = f.elements, t = E.title.value.trim(); if (!t) { $("#ue").textContent = "Please enter a title."; return; } $("#ue").textContent = ""; run(() => SP.api.updates.add({ project_id: id, kind: E.kind.value, title: t, body: E.body.value.trim() || null, due_date: E.due_date.value || null }), "Entry added"); };
  }

  /* ---------- create and edit ---------- */
  async function form(el, id) {
    const cx = SP.ctx();
    if (cx.mode !== "live") { el.innerHTML = '<p class="empty">Creating and editing projects needs the live backend.</p>'; return; }
    el.innerHTML = '<p class="loading">Loading…</p>';
    let d = null, themes, staff;
    try { [themes, staff] = await Promise.all([SP.api.lookups.themes(), SP.api.lookups.staff()]); if (id) d = await SP.api.projects.get(id); } catch (e) { el.innerHTML = `<p class="empty">${esc(e.message)}</p>`; return; }
    if (id && !d) { el.innerHTML = '<p class="empty">This project was not found, or you do not have access to it.</p>'; return; }
    const p = d ? d.project : { category: "internal", status: "draft" }, full = isCoord(cx.role), mine = p.pi_id && p.pi_id === cx.userId;
    if (id && !(full || (mine && p.status === "draft"))) { el.innerHTML = '<p class="empty">You cannot edit this project. A principal investigator can edit their own project only while it is a draft.</p>'; return; }
    const v = k => esc(p[k] == null ? "" : p[k]), dv = k => esc(p[k] ? String(p[k]).slice(0, 10) : "");
    const team = d ? d.members : [];
    el.innerHTML = `<p class="crumbs"><a href="#/projects${id ? "/" + esc(id) : ""}">← Back</a></p><div class="page-head"><h1>${id ? "Edit project" : "New project"}</h1></div>
<form id="pf" class="form card" novalidate><label>Title <span class="req">*</span><input name="title" required value="${v("title")}"></label>
<div class="fgrid"><label>Category <span class="req">*</span><select name="category">${Object.entries(CAT).map(([k, t]) => `<option value="${k}" ${p.category === k ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
<label>Reference<input name="ref" value="${v("ref")}"></label><label>Funding source<input name="funding_source" value="${v("funding_source")}"></label>
<label>Status<select name="status" ${full ? "" : "disabled"}>${Object.entries(STAT).filter(([k]) => k !== "unspecified").map(([k, t]) => `<option value="${k}" ${p.status === k ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
<label>Principal investigator (portal user)<select name="pi_id" ${full ? "" : "disabled"}><option value="">Not a portal user</option>${staff.map(s => `<option value="${esc(s.id)}" ${(p.pi_id || (!id && !full ? cx.userId : "")) === s.id ? "selected" : ""}>${esc(s.full_name || s.id)}</option>`).join("")}</select></label>
<label>Principal investigator name<input name="pi_name" value="${v("pi_name")}"></label><label>Start date<input type="date" name="start_date" value="${dv("start_date")}"></label><label>End date<input type="date" name="end_date" value="${dv("end_date")}"></label></div>
<label>Objectives<textarea name="objectives" rows="4">${v("objectives")}</textarea></label>
<label>Public summary <small>(shown on the public website only after a reviewer approves it)</small><textarea name="public_summary" rows="3" maxlength="600">${v("public_summary")}</textarea></label>
${full ? `<fieldset><legend>Research themes</legend><div class="checks">${themes.map(t => `<label class="chk"><input type="checkbox" name="theme" value="${t.id}" ${d && d.themeIds.includes(t.id) ? "checked" : ""}> ${esc(t.name)}</label>`).join("")}</div></fieldset>
<fieldset><legend>Project team</legend><div id="team"></div><button type="button" class="btn ghost" id="addm">Add a team member</button></fieldset>` : '<p class="muted">The team and research themes are set by the research coordinator.</p>'}
<p class="ferr" id="fe" role="alert"></p><div class="actions"><button class="btn navy" type="submit" id="fs">Save</button><a class="btn ghost" href="#/projects${id ? "/" + esc(id) : ""}">Cancel</a></div></form>`;
    const $ = s => el.querySelector(s), addRow = (m) => { const r = document.createElement("div"); r.className = "trow"; r.innerHTML = `<input aria-label="Name" placeholder="Name" value="${esc(m ? m.person_name || "" : "")}"><select aria-label="Role">${Object.entries(TROLE).map(([k, t]) => `<option value="${k}" ${m && m.role === k ? "selected" : ""}>${esc(t)}</option>`).join("")}</select><button type="button" class="btn ghost" aria-label="Remove">×</button>`; r.querySelector("button").onclick = () => r.remove(); $("#team").appendChild(r); };
    if (full) { team.filter(m => m.person_name).forEach(addRow); $("#addm").onclick = () => addRow(); }
    $("#pf").onsubmit = async e => {
      e.preventDefault(); const f = e.target, E = f.elements, err = m => { $("#fe").textContent = m; }, nn = x => (x == null || String(x).trim() === "" ? null : String(x).trim());
      if (!E.title.value.trim()) return err("Please enter the project title.");
      if (E.start_date.value && E.end_date.value && E.end_date.value < E.start_date.value) return err("The end date cannot be before the start date.");
      const sel = staff.find(s => s.id === (full ? E.pi_id.value : (id ? p.pi_id : cx.userId)));
      const payload = { category: E.category.value, ref: nn(E.ref.value), title: E.title.value.trim(), funding_source: nn(E.funding_source.value), pi_name: nn(E.pi_name.value) || (sel ? sel.full_name : null), start_date: nn(E.start_date.value), end_date: nn(E.end_date.value), objectives: nn(E.objectives.value), public_summary: nn(E.public_summary.value) };
      if (full) { payload.status = E.status.value; payload.pi_id = E.pi_id.value || null; } else if (!id) { payload.status = "draft"; payload.pi_id = cx.userId; }
      const members = full ? [...el.querySelectorAll(".trow")].map(r => ({ person_name: nn(r.querySelector("input").value), role: r.querySelector("select").value })).filter(m => m.person_name) : [], themeIds = full ? [...el.querySelectorAll("input[name=theme]:checked")].map(c => +c.value) : [];
      err(""); $("#fs").disabled = true;
      try { const pid = await SP.api.projects.save(payload, id, members, themeIds, full); SP.toast("Project saved", "ok"); await SP.refresh(); location.hash = "#/projects/" + pid; }
      catch (x) { err(x.message); $("#fs").disabled = false; }
    };
  }

  SP.mods.projects = { render(el, args) { if (args[0] === "new") return form(el, null); if (args[0] && args[1] === "edit") return form(el, args[0]); if (args[0]) return detail(el, args[0]); return list(el); } };
})(window.SP);
