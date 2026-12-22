// Connection to the shared Work Orders database (docs/adr/0001).
// The publishable key is meant to be public: it only lets the page talk to
// Supabase, and every table is protected by sign-in and row-level security.
window.WO_CONFIG = {
  supabaseUrl: 'https://avxwgovqpycycrziiyxp.supabase.co',
  supabaseKey: 'sb_publishable_gqTABDSj2xk0wVtqSlCpTA_hiN1xdhu',

  // Sending Work Order emails from Outlook (docs/adr/0004). The client ID of
  // the app registered in the company's Microsoft 365; it is not a secret.
  // If it is empty, the app opens a pre-filled Outlook email instead.
  outlookClientId: 'f6addf37-c973-42a1-834f-c5b1b9a6cec5',
  outlookTenant: '87d43799-384e-4c18-9a44-784829a7daa2',
};
