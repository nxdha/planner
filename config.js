// Paste the two values from Supabase: Project Settings > API.
// Both are safe in the browser: the database rules in schema.sql protect your data.
// NEVER paste the secret or service_role key here.
// Leave them empty to run without sync (data stays on one device).
window.PLANNER_CONFIG = {
  supabaseUrl: "",
  supabaseKey: "", // publishable (or "anon") key
};
