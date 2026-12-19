// Connection to the shared Work Orders database (docs/adr/0001).
// The publishable key is meant to be public: it only lets the page talk to
// Supabase, and every table is protected by sign-in and row-level security.
window.WO_CONFIG = {
  supabaseUrl: 'https://avxwgovqpycycrziiyxp.supabase.co',
  supabaseKey: 'sb_publishable_gqTABDSj2xk0wVtqSlCpTA_hiN1xdhu',
};
