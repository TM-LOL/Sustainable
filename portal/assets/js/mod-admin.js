/* Administration module (Phase 2): user accounts and roles, audit log. Visible to system administrators.
   New accounts are created in the Supabase dashboard (the browser can never hold the admin key); here an
   administrator activates the account and assigns a role. The database refuses any change a non-administrator tries. */
(function (SP) {
  const { esc } = SP;
  SP.mods = SP.mods || {};
  const ROLES = { system_admin: "System Administrator", director: "Center Director", research_coordinator: "Research Coordinator", finance_officer: "Finance Officer", principal_investigator: "Principal Investigator", staff: "General Staff" };
  const TABLES = ["profiles", "projects", "project_members", "project_updates", "budget_versions", "budget_lines", "financial_requests", "disbursements", "expenditures", "liquidations", "equipment", "activities", "publications", "tasks", "documents"];
  const dt = d => { const x = new Date(d); return isNaN(x) ? "" : x.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }); };
  const short = v => { const s = typeof v === "object" ? JSON.stringify(v) : String(v == null ? "—" : v); return s.length > 40 ? s.slice(0, 40) + "…" : s; };
  const changes = a => {
    if (a.action === "INSERT") return "Record created";
    if (a.action === "DELETE") return "Record deleted";
    const o = a.old_row || {}, n = a.new_row || {}, k = Object.keys(n).filter(x => JSON.stringify(o[x]) !== JSON.stringify(n[x]) && x !== "updated_at");
    return k.length ? k.slice(0, 4).map(x => `${x}: ${short(o[x])} → ${short(n[x])}`).join("; ") + (k.length > 4 ? ` (+${k.length - 4} more)` : "") : "No visible change";
  };

  async function users(el, cx) {
    let rows; try { rows = await SP.api.admin.users(); } catch (e) { el.innerHTML = `<p class="empty">${esc(e.message)}</p>`; return; }
    const pend = rows.filter(r => !r.active).length;
    el.innerHTML = `<div class="card"><h2>User accounts</h2>${pend ? `<p class="finnote">${pend} account${pend > 1 ? "s are" : " is"} waiting to be activated.</p>` : ""}<div class="tw"><table class="ft"><thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Role</th><th scope="col">Active</th><th scope="col"><span class="sr">Save</span></th></tr></thead><tbody>${rows.map(r => `<tr data-id="${esc(r.id)}"><th scope="row">${esc(r.full_name || "—")}</th><td>${esc(r.email || "")}</td><td><select aria-label="Role for ${esc(r.email || r.full_name)}" data-f="role" ${r.id === cx.userId ? "disabled" : ""}>${Object.entries(ROLES).map(([k, v]) => `<option value="${k}" ${r.role === k ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></td><td><label class="chk"><input type="checkbox" data-f="active" ${r.active ? "checked" : ""} ${r.id === cx.userId ? "disabled" : ""}> ${r.active ? "Active" : "Inactive"}</label></td><td><button type="button" class="btn navy sm" data-save disabled>Save</button></td></tr>`).join("")}</tbody></table></div><p class="note">You cannot change your own role or deactivate yourself. The system always keeps at least one active administrator.</p></div>
<div class="card"><h2>Adding a person</h2><ol class="steps"><li>In the Supabase dashboard open <b>Authentication &gt; Users &gt; Add user</b> and create the account with their institutional email and a temporary password.</li><li>Return here. The new account appears above as <b>Inactive</b>.</li><li>Choose their role, tick <b>Active</b> and save. Ask them to change the temporary password from the profile menu.</li></ol></div>`;
    el.querySelectorAll("tr[data-id]").forEach(tr => {
      const row = rows.find(r => r.id === tr.dataset.id), btn = tr.querySelector("[data-save]"), role = tr.querySelector('[data-f="role"]'), act = tr.querySelector('[data-f="active"]');
      const dirty = () => { btn.disabled = role.value === row.role && act.checked === row.active; };
      role.onchange = act.onchange = dirty;
      btn.onclick = async () => { btn.disabled = true; try { await SP.api.admin.saveUser(row.id, { role: role.value, active: act.checked }); SP.toast("User updated", "ok"); users(el, cx); } catch (e) { SP.toast(e.message, "err"); btn.disabled = false; } };
    });
  }

  async function audit(el) {
    const S = { table: "", action: "" };
    el.innerHTML = `<div class="card"><h2>Audit log</h2><p class="note">The 100 most recent changes to the main records. Entries cannot be edited or deleted.</p><div class="filters"><label><span class="sr">Table</span><select id="at"><option value="">All records</option>${TABLES.map(t => `<option value="${t}">${esc(t.replace(/_/g, " "))}</option>`).join("")}</select></label><label><span class="sr">Action</span><select id="aa"><option value="">All actions</option><option value="INSERT">Created</option><option value="UPDATE">Changed</option><option value="DELETE">Deleted</option></select></label></div><div id="al"><p class="loading">Loading…</p></div></div>`;
    const load = async () => {
      const box = el.querySelector("#al");
      try {
        const [rows, ppl] = await Promise.all([SP.api.admin.audit(S), SP.api.admin.users().catch(() => [])]), who = id => { const p = ppl.find(x => x.id === id); return p ? (p.full_name || p.email) : (id ? String(id).slice(0, 8) : "System"); };
        box.innerHTML = rows.length ? `<div class="tw"><table class="ft"><thead><tr><th scope="col">When</th><th scope="col">Who</th><th scope="col">Record</th><th scope="col">Action</th><th scope="col">What changed</th></tr></thead><tbody>${rows.map(a => `<tr><td>${esc(dt(a.at))}</td><td>${esc(who(a.actor))}</td><td>${esc(String(a.table_name).replace(/_/g, " "))}</td><td>${esc({ INSERT: "Created", UPDATE: "Changed", DELETE: "Deleted" }[a.action] || a.action)}</td><td>${esc(changes(a))}</td></tr>`).join("")}</tbody></table></div>` : '<p class="empty">No entries match.</p>';
      } catch (e) { box.innerHTML = `<p class="empty">${esc(e.message)}</p>`; }
    };
    el.querySelector("#at").onchange = e => { S.table = e.target.value; load(); }; el.querySelector("#aa").onchange = e => { S.action = e.target.value; load(); }; load();
  }

  SP.mods.admin = { render(el, args) {
    const cx = SP.ctx();
    if (cx.mode !== "live") { el.innerHTML = '<div class="page-head"><h1>Administration</h1></div><section class="card"><p class="empty">User management and the audit log need the live backend. Complete the setup in <code>docs/ARCHITECTURE.md</code>, then switch the portal to live mode.</p></section>'; return; }
    const adm = cx.role === "system_admin", tab = args[0] === "audit" || !adm ? "audit" : "users";
    el.innerHTML = `<div class="page-head"><h1>${adm ? "Administration" : "Audit log"}</h1></div>${adm ? `<div class="tabs" role="tablist"><a role="tab" href="#/admin" aria-selected="${tab === "users"}">Users and roles</a><a role="tab" href="#/admin/audit" aria-selected="${tab === "audit"}">Audit log</a></div>` : ""}<div id="tabbody"></div>`;
    const body = el.querySelector("#tabbody");
    if (tab === "audit") audit(body); else users(body, cx);
  } };
})(window.SP);
