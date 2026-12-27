/** Safe in the browser: the project address and publishable key. The database does the guarding. */
export const PUBLIC_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://fuyvrcfejiwwqttcqdfa.supabase.co";
export const PUBLIC_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_u8NCKn25BzwU73yPQfMlaA_aPJ2arAP";
