/* Live data access for the Administration and Projects modules (Supabase). Every call is checked again by the
   database's row level security, so hiding a button in the interface is never the only protection. */
(function (SP) {
  const sb = () => SP.auth.client();
  const ok = r => { if (r.error) throw new Error(r.error.message || "The request failed"); return r.data; };
  SP.api = {
    projects: {
      list: async () => ok(await sb().from("projects").select("id,category,ref,title,pi_id,pi_name,status,publish_status,updated_at").order("updated_at", { ascending: false })),
      async get(id) {
        const c = sb();
        const [p, m, t, u] = await Promise.all([c.from("projects").select("*").eq("id", id).maybeSingle(), c.from("project_members").select("*").eq("project_id", id),
          c.from("project_themes").select("theme_id").eq("project_id", id), c.from("project_updates").select("*").eq("project_id", id).order("created_at", { ascending: false })]);
        const project = ok(p); if (!project) return null;
        return { project, members: ok(m) || [], themeIds: (ok(t) || []).map(x => x.theme_id), updates: ok(u) || [] };
      },
      async save(p, id, members, themeIds, full) {
        const c = sb(); let pid = id;
        if (id) ok(await c.from("projects").update(p).eq("id", id).select("id"));
        else { const r = ok(await c.from("projects").insert(p).select("id")); pid = r[0].id; }
        if (full) { // team and themes can be changed by coordinators and administrators only
          ok(await c.from("project_members").delete().eq("project_id", pid));
          if (members.length) ok(await c.from("project_members").insert(members.map(m => ({ project_id: pid, person_name: m.person_name, role: m.role }))).select("id"));
          ok(await c.from("project_themes").delete().eq("project_id", pid));
          if (themeIds.length) ok(await c.from("project_themes").insert(themeIds.map(t => ({ project_id: pid, theme_id: t }))).select("project_id"));
        }
        return pid;
      },
      requestRelease: async id => ok(await sb().rpc("request_public_release", { pid: id })),
      review: async (id, approve, note) => ok(await sb().rpc("review_public_release", { pid: id, approve, note: note || null })),
      withdraw: async id => ok(await sb().rpc("withdraw_public_release", { pid: id }))
    },
    updates: {
      add: async u => ok(await sb().from("project_updates").insert(u).select("id")),
      toggle: async (id, done) => ok(await sb().from("project_updates").update({ done }).eq("id", id).select("id"))
    },
    lookups: {
      themes: async () => ok(await sb().from("research_themes").select("id,name,sort").order("sort", { ascending: true })),
      staff: async () => ok(await sb().from("staff_directory").select("id,full_name,role"))
    },
    admin: {
      users: async () => ok(await sb().from("profiles").select("id,email,full_name,role,active,created_at").order("created_at", { ascending: true })),
      saveUser: async (id, patch) => ok(await sb().from("profiles").update(patch).eq("id", id).select("id")),
      audit: async f => { let q = sb().from("audit_log").select("id,at,actor,table_name,row_id,action,old_row,new_row").order("at", { ascending: false }).limit(100); if (f && f.table) q = q.eq("table_name", f.table); if (f && f.action) q = q.eq("action", f.action); return ok(await q); }
    },
    account: { setPassword: async pw => { const r = await sb().auth.updateUser({ password: pw }); if (r.error) throw new Error(r.error.message || "The password could not be changed"); } }
  };
})(window.SP);
