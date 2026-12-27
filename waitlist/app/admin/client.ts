"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { PUBLIC_KEY, PUBLIC_URL } from "@/lib/public";

let client: SupabaseClient | null = null;

/** The sign-in lives in this tab only: closing it signs you out. */
export function supabase() {
  client ??= createClient(PUBLIC_URL, PUBLIC_KEY, {
    auth: { storage: window.sessionStorage, storageKey: "mpm-admin", detectSessionInUrl: false },
  });
  return client;
}
