/* SECoE Management Portal: configuration.
   Only PUBLIC values belong here. The Supabase "anon" key is designed to be public because the
   database enforces access with row level security. NEVER put the service_role key, passwords or
   any other secret in this file or anywhere in this repository. */
window.PORTAL_CONFIG = {
  // "preview": design preview. No sign-in is enforced and only data that is already public on the
  //            website is shown. For design review only. Do not use it for real work.
  // "live":    secure mode. Sign-in, roles and data all come from the Supabase backend.
  mode: "preview",
  supabaseUrl: "",       // for example https://abcdxyz.supabase.co
  supabaseAnonKey: "",   // the public anon key (Project Settings > API)
  idleMinutes: 30,       // live mode signs the user out after this many minutes without activity
  dataBase: "../data/"   // preview mode reads the website's public data files from here
};
