/* Authentication. Live mode uses Supabase Auth: the password is checked on the server, never in this file.
   After sign-in the user's profile (role, active flag) is loaded from the database; an inactive account is refused. */
(function (SP) {
  const C = window.PORTAL_CONFIG;
  let sb = null;
  const client = () => {
    if (sb) return sb;
    if (C.mode !== "live" || !C.supabaseUrl || !C.supabaseAnonKey || !window.supabase) return null;
    sb = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    return sb;
  };
  async function profile(user) {
    const r = await client().from("profiles").select("full_name,role,active").eq("id", user.id).maybeSingle();
    return !r.error && r.data && r.data.active ? r.data : null;
  }
  SP.auth = {
    client,
    configured: () => !!client(),
    async current() {
      if (!client()) return null;
      const s = await sb.auth.getSession(); const u = s.data && s.data.session && s.data.session.user;
      if (!u) return null;
      const p = await profile(u);
      if (!p) { await sb.auth.signOut(); return null; }
      return { user: u, profile: p };
    },
    async signIn(email, password) {
      if (!client()) return { error: "The portal backend is not configured yet." };
      const r = await sb.auth.signInWithPassword({ email: email.trim(), password });
      if (r.error || !r.data || !r.data.user) return { error: "Email or password is incorrect." };
      const p = await profile(r.data.user);
      if (!p) { await sb.auth.signOut(); return { error: "This account is not authorized for the portal. Please contact the system administrator." }; }
      return { user: r.data.user, profile: p };
    },
    async reset(email) {
      if (!client()) return { error: "The portal backend is not configured yet." };
      const r = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: location.href.split("#")[0] });
      return r.error ? { error: "The reset email could not be sent. Please try again later." } : { ok: true };
    },
    async signOut() { if (client()) await sb.auth.signOut(); }
  };
})(window.SP);
