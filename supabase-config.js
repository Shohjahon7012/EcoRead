const SUPABASE_URL = "https://gqcwwmnexlycoluhbjzz.supabase.co/rest/v1/";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_Ak9Nh0qvsCUJQ3DyCLIJig_4LwsKs1u";

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

console.log("EcoRead Supabase ulanishi tayyor.");
