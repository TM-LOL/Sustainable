/* Portal shell: login view, application layout, navigation, search, notifications, profile menu. */
(function (SP) {
  const C = window.PORTAL_CONFIG, { esc, icon } = SP, root = document.getElementById("root");
  const ALL = ["system_admin", "director", "research_coordinator", "finance_officer", "principal_investigator", "staff"];
  const ROLE = { system_admin: "System Administrator", director: "Center Director", research_coordinator: "Research Coordinator", finance_officer: "Finance Officer", principal_investigator: "Principal Investigator", staff: "General Staff", preview: "Design preview" };
  /* Menu visibility is a convenience only. The database decides what each role can really read or change. */
  const MODS = [
    { id: "dashboard", label: "Dashboard", icon: "grid", phase: 2, roles: ALL, about: [] },
    { id: "research", label: "Research", icon: "flask", phase: 3, roles: ALL, about: ["Manage the eight official research themes and register research activities", "Record publications and research outputs", "Maintain researcher and team information"] },
    { id: "projects", label: "Projects", icon: "folder", phase: 3, roles: ALL, about: ["Internal grants, external projects, consultancy, university–industry linkage and community engagement projects", "Project records with team, milestones, progress reports and documents", "Search, filtering and status tracking"] },
    { id: "finance", label: "Finance", icon: "wallet", phase: 4, roles: ["system_admin", "director", "finance_officer", "principal_investigator"], about: ["Approved budgets kept as a locked baseline, with itemized budget lines", "Financial requests compared with approved lines, then approval, disbursement, expenditure and liquidation", "Remaining balances, utilization and a full audit trail"] },
    { id: "facilities", label: "Facilities & Assets", icon: "building", phase: 5, roles: ["system_admin", "director", "research_coordinator", "staff"], about: ["Equipment inventory with identification, location and status", "Procurement tracking from planned to operational, with each change confirmed", "Maintenance schedules and history"] },
    { id: "community", label: "Community Engagement", icon: "users", phase: 5, roles: ["system_admin", "director", "research_coordinator", "staff"], about: ["Trainings, seminars, workshops and outreach with participants and partners", "Training materials, outcomes and supporting evidence"] },
    { id: "tasks", label: "Tasks", icon: "tasks", phase: 5, roles: ALL, about: ["Create and assign tasks with deadlines", "Progress tracking, reminders and overdue tasks"] },
    { id: "reports", label: "Reports", icon: "chart", phase: 6, roles: ["system_admin", "director", "research_coordinator", "finance_officer"], about: ["Annual, project, financial, research output, consultancy, engagement and facilities reports", "PDF and Excel export"] },
    { id: "documents", label: "Documents", icon: "file", phase: 3, roles: ALL, about: ["Central storage for proposals, approved budgets, agreements, reports and templates", "Search, filtering and access permissions"] },
    { id: "admin", label: "Administration", icon: "shield", phase: 2, roles: ["system_admin", "director"], about: ["User management, role assignment and permissions", "Activity and audit logs, system configuration, backups"] }
  ];
  const S = { who: null, snap: null, mod: "dashboard" };
  const READY = { dashboard: true, projects: true, admin: true };
  SP.ctx = () => ({ mode: C.mode, role: role(), userId: S.who && S.who.user ? S.who.user.id : null, snap: S.snap, profile: S.who && S.who.profile });
  SP.refresh = async () => { try { S.snap = await SP.data.snapshot(SP.auth.client()); fillBell(); } catch (e) {} };
  const initials = s => String(s || "?").replace(/^(Dr|Mr|Mrs|Ms|Prof)\.?\s+/i, "").split(/\s+/).map(x => x[0]).slice(0, 2).join("").toUpperCase();
  const mount = h => { root.innerHTML = h; };

  /* ---------- login ---------- */
  function loginView(msg, kind) {
    const pv = C.mode !== "live";
    mount(`<main class="login"><section class="lbrand" aria-label="About the portal"><div class="lb-in"><a class="lb-back" href="../">← Public website</a><img class="lb-logo" src="../assets/logo.png" alt="Addis Ababa Science and Technology University" width="92" height="98"><h1>SECoE Management Portal</h1><p class="lb-sub">An Integrated Platform for Research, Projects, Finance and Institutional Operations.</p><p class="lb-org">Sustainable Energy Center of Excellence<br>Addis Ababa Science and Technology University</p></div></section>
<section class="lform"><div class="lcard"><span class="lk">${icon("lock", 22)}</span><h2>Sign in</h2><p class="lhint">Authorized SECoE personnel only.</p>
${pv ? `<div class="pv" role="note"><b>Design preview.</b> No sign-in is enforced in this mode and only data that is already public on the website is shown. Connect the secure backend before using the portal for real work.</div><button type="button" class="btn gold block" id="pvgo">Open the design preview</button><div class="or"><span>or</span></div>` : ""}
<form id="lf" novalidate><label for="le">Email</label><input id="le" type="email" autocomplete="username" placeholder="name@aastu.edu.et" required><label for="lp">Password</label><input id="lp" type="password" autocomplete="current-password" placeholder="Enter your password" required><label class="show"><input type="checkbox" id="ls"> Show password</label><button class="btn navy block" type="submit" id="lg">Sign in</button><p id="lm" class="lm ${kind || ""}" role="alert">${esc(msg || "")}</p></form>
<p class="lfoot"><a href="#" id="lfp">Forgot your password?</a></p></div></section></main>`);
    const $ = id => document.getElementById(id), m = (t, k) => { const e = $("lm"); e.textContent = t; e.className = "lm " + (k || ""); };
    $("ls").onchange = e => { $("lp").type = e.target.checked ? "text" : "password"; };
    if ($("pvgo")) $("pvgo").onclick = () => enter({ profile: { full_name: "Design preview", role: "preview" } });
    $("lf").onsubmit = async e => {
      e.preventDefault(); const em = $("le").value.trim(), pw = $("lp").value;
      if (!em) return m("Please enter your email address.", "err");
      if (!pw) return m("Please enter your password.", "err");
      if (C.mode !== "live") return m("Sign-in is switched on in live mode, once the secure backend is connected.", "err");
      $("lg").disabled = true; const r = await SP.auth.signIn(em, pw); $("lg").disabled = false;
      if (r.error) { $("lp").value = ""; return m(r.error, "err"); }
      enter(r);
    };
    $("lfp").onclick = async e => { e.preventDefault(); const em = $("le").value.trim(); if (!em) return m("Enter your email address first, then choose “Forgot your password?”.", "err"); if (C.mode !== "live") return m("Password reset is available in live mode.", "err"); const r = await SP.auth.reset(em); m(r.error || "If this email belongs to an account, a reset link has been sent.", r.error ? "err" : "ok"); };
  }

  /* ---------- application shell ---------- */
  const role = () => (S.who && S.who.profile && S.who.profile.role) || "staff";
  const allowed = md => role() === "preview" || md.roles.includes(role());
  function nav() {
    return MODS.filter(allowed).map(md => `<li><a href="#/${md.id}" class="${S.mod === md.id ? "on" : ""}${READY[md.id] ? "" : " soon"}" ${S.mod === md.id ? 'aria-current="page"' : ""} data-m="${md.id}" title="${esc(md.label)}">${icon(md.icon)}<span class="nl">${esc(md.label)}</span>${READY[md.id] ? "" : `<em class="ph">Phase ${md.phase}</em>`}</a></li>`).join("");
  }
  function showApp() {
    const p = S.who.profile, nm = p.full_name || "User";
    mount(`<div class="app${localStorage.getItem("spCollapsed") === "1" ? " collapsed" : ""}" id="app"><aside class="side" id="side" aria-label="Portal navigation"><div class="sb-brand"><img src="../assets/logo.png" alt="" width="34" height="36"><span class="nl"><b>SECoE</b> Management Portal</span></div><nav aria-label="Modules"><ul id="navl">${nav()}</ul></nav><button type="button" class="sb-toggle" id="coll" aria-label="Collapse or expand the sidebar">${icon("chevron", 18)}</button></aside><div class="scrim" id="scrim"></div>
<div class="main"><header class="top"><button type="button" class="icon-btn burger" id="burger" aria-label="Open the menu">${icon("menu")}</button>
<div class="search" role="search"><label class="sr" for="gs">Search projects</label><span class="si">${icon("search", 18)}</span><input id="gs" type="search" placeholder="Search projects by title, reference or investigator" autocomplete="off"><div id="gsr" class="gsr" hidden></div></div>
<div class="top-r"><div class="wrap"><button type="button" class="icon-btn" id="bell" aria-haspopup="true" aria-expanded="false" aria-label="Notifications">${icon("bell")}<span class="badge" id="bb" hidden></span></button><div class="pop" id="bp" hidden></div></div>
<div class="wrap"><button type="button" class="usr" id="usr" aria-haspopup="true" aria-expanded="false"><span class="av">${esc(initials(nm))}</span><span class="un"><b>${esc(nm)}</b><small>${esc(ROLE[p.role] || p.role)}</small></span></button><div class="pop" id="up" hidden><div class="pi"><b>${esc(nm)}</b><small>${esc(ROLE[p.role] || p.role)}</small></div>${C.mode === "live" ? `<button type="button" class="pbtn" id="pw">${icon("lock", 16)} Change password</button>` : ""}<button type="button" class="pbtn" id="out">${icon("logout", 16)} ${C.mode === "live" ? "Sign out" : "Exit preview"}</button></div></div></div></header>
${C.mode !== "live" ? '<div class="pvbar" role="note"><b>Design preview.</b> Sign-in is not enforced. Figures come from data that is already public on the website. Do not use this mode for real work.</div>' : ""}
<main id="view" tabindex="-1"><p class="loading">Loading…</p></main></div></div>`);
    wire();
  }
  const closeAll = () => { ["bp", "up", "gsr"].forEach(i => { const e = document.getElementById(i); if (e) e.hidden = true; }); ["bell", "usr"].forEach(i => { const e = document.getElementById(i); if (e) e.setAttribute("aria-expanded", "false"); }); };
  function wire() {
    const $ = id => document.getElementById(id), app = $("app");
    $("coll").onclick = () => { app.classList.toggle("collapsed"); try { localStorage.setItem("spCollapsed", app.classList.contains("collapsed") ? "1" : "0"); } catch (e) {} };
    $("burger").onclick = () => app.classList.toggle("open"); $("scrim").onclick = () => app.classList.remove("open");
    $("bell").onclick = e => { e.stopPropagation(); const o = $("bp").hidden; closeAll(); $("bp").hidden = !o; $("bell").setAttribute("aria-expanded", String(o)); };
    $("usr").onclick = e => { e.stopPropagation(); const o = $("up").hidden; closeAll(); $("up").hidden = !o; $("usr").setAttribute("aria-expanded", String(o)); };
    $("out").onclick = async () => { stopIdle(); await SP.auth.signOut(); S.who = null; S.snap = null; loginView(); };
    if ($("pw")) $("pw").onclick = changePassword;
    document.addEventListener("click", e => { if (!e.target.closest(".wrap,.search")) closeAll(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") { closeAll(); app.classList.remove("open"); } });
    $("gs").oninput = e => search(e.target.value);
    $("navl").addEventListener("click", e => { const a = e.target.closest("a"); if (a) { app.classList.remove("open"); } });
  }
  function search(q) {
    const box = document.getElementById("gsr"); q = q.trim().toLowerCase();
    if (q.length < 2 || !S.snap) { box.hidden = true; return; }
    const hits = S.snap.projects.filter(p => [p.title, p.ref, p.pi].join(" ").toLowerCase().includes(q)).slice(0, 8);
    box.innerHTML = hits.length ? `<ul>${hits.map(p => `<li><b>${esc(p.title)}</b><small>${esc(p.category)}${p.ref ? " · " + esc(p.ref) : ""}${p.pi ? " · " + esc(p.pi) : ""}</small></li>`).join("")}</ul><p class="gsn">Project record pages arrive in Phase 3.</p>` : '<p class="gsn">No matching projects.</p>';
    box.hidden = false;
  }
  function fillBell() {
    const al = SP.alerts(S.snap), b = document.getElementById("bb");
    b.hidden = !al.length; b.textContent = al.length;
    document.getElementById("bp").innerHTML = `<div class="pi"><b>Notifications</b></div>${al.length ? `<ul class="pl">${al.map(a => `<li class="${a.level}">${esc(a.text)}</li>`).join("")}</ul>` : '<p class="gsn">No notifications.</p>'}`;
  }
  function route() {
    const parts = location.hash.replace(/^#\//, "").split("/").filter(Boolean), id = parts[0] || "dashboard", md = MODS.find(m => m.id === id && allowed(m)) || MODS[0];
    S.mod = md.id; const v = document.getElementById("view"); if (!v) return;
    document.querySelectorAll("#navl a").forEach(a => { const on = a.dataset.m === md.id; a.classList.toggle("on", on); on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
    document.title = md.label + " | SECoE Management Portal";
    if (md.id === "dashboard") v.innerHTML = S.snap ? SP.views.dashboard(S.snap) : '<p class="loading">Loading…</p>';
    else if (SP.mods && SP.mods[md.id]) { if (!S.snap) { v.innerHTML = '<p class="loading">Loading…</p>'; return; } SP.mods[md.id].render(v, md.id === parts[0] ? parts.slice(1) : []); }
    else v.innerHTML = `<div class="page-head"><h1>${esc(md.label)}</h1></div><section class="card soonc"><span class="chip">Planned for Phase ${md.phase}</span><h2>This module is not built yet</h2><p>The portal is being delivered in stages. This module will provide:</p><ul>${md.about.map(x => `<li>${esc(x)}</li>`).join("")}</ul></section>`;
    v.focus({ preventScroll: true }); window.scrollTo(0, 0);
  }
  const PW = [[/.{10,}/, "at least 10 characters"], [/[A-Z]/, "a capital letter"], [/[a-z]/, "a small letter"], [/\d/, "a number"], [/[^A-Za-z0-9]/, "a special character"]];
  async function changePassword() {
    closeAll();
    const r = await SP.dialog({ title: "Change your password", body: "<p>Use at least 10 characters with a capital letter, a small letter, a number and a special character.</p>", confirm: "Change password", field: { label: "New password", type: "password", required: true },
      validate: v => { const miss = PW.filter(x => !x[0].test(v)).map(x => x[1]); return miss.length ? "The password needs " + miss.join(", ") + "." : ""; } });
    if (!r.ok) return;
    try { await SP.api.account.setPassword(r.value); SP.toast("Your password has been changed", "ok"); } catch (e) { SP.toast(e.message, "err"); }
  }
  let idleT = null, idleOn = false;
  const idleBump = () => { clearTimeout(idleT); idleT = setTimeout(async () => { stopIdle(); await SP.auth.signOut(); S.who = null; S.snap = null; loginView("You were signed out after " + (C.idleMinutes || 30) + " minutes of inactivity.", "ok"); }, (C.idleMinutes || 30) * 60000); };
  function startIdle() { if (C.mode !== "live" || idleOn) return; idleOn = true; ["mousemove", "keydown", "click", "touchstart", "scroll"].forEach(e => document.addEventListener(e, idleBump, { passive: true })); idleBump(); }
  function stopIdle() { idleOn = false; clearTimeout(idleT); ["mousemove", "keydown", "click", "touchstart", "scroll"].forEach(e => document.removeEventListener(e, idleBump)); }
  async function enter(who) {
    S.who = who; showApp(); startIdle(); window.removeEventListener("hashchange", route); window.addEventListener("hashchange", route); route();
    try { S.snap = await SP.data.snapshot(SP.auth.client()); } catch (e) { S.snap = null; }
    if (!S.snap) { document.getElementById("view").innerHTML = '<p class="empty">The data could not be loaded. Please refresh the page or contact the system administrator.</p>'; return; }
    fillBell(); route();
  }
  async function boot() {
    if (C.mode === "live") {
      if (!SP.auth.configured()) return loginView("The secure backend is not configured yet. See docs/ARCHITECTURE.md.", "err");
      const cur = await SP.auth.current(); if (cur) return enter(cur);
    }
    loginView();
  }
  SP.boot = boot; boot();
})(window.SP);
