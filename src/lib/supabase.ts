import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const rawAnonKey = (
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) ??
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined) ??
  ''
).trim();

const looksLikePlaceholder = (value: string) =>
  !value ||
  value.includes('your-project-id') ||
  value.includes('your-anon-or-publishable-key');

export const isSupabaseConfigured =
  !looksLikePlaceholder(rawUrl) &&
  !looksLikePlaceholder(rawAnonKey) &&
  /^https?:\/\/.+/i.test(rawUrl);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(rawUrl, rawAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function getSupabaseErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (!error) return fallback;

  if (typeof error === 'object') {
    const err = error as { code?: string; message?: string; details?: string };
    const message = err.message ?? '';

    if (err.code === '23505' || message.toLowerCase().includes('duplicate key')) {
      return 'A product with this same name and variant already exists.';
    }
    if (err.code === '23514' || message.toLowerCase().includes('check constraint')) {
      return 'Please check that price and quantity are valid non-negative numbers.';
    }
    if (err.code === '42P01') {
      return 'Database tables are missing. Please run supabase/schema.sql in Supabase SQL Editor.';
    }
    if (err.code === '42883') {
      return 'Database function save_bill is missing. Please run supabase/schema.sql in Supabase SQL Editor.';
    }
    if (message.toLowerCase().includes('invalid login credentials')) {
      return 'Incorrect email or password. Please try again.';
    }
    if (message.toLowerCase().includes('email not confirmed')) {
      return 'Please confirm your email address first before logging in.';
    }
    if (message.toLowerCase().includes('user already registered')) {
      return 'An account with this email already exists. Try logging in instead.';
    }
    if (message.toLowerCase().includes('failed to fetch') || message.toLowerCase().includes('networkerror')) {
      return 'Could not reach the server. Check your internet connection and Supabase URL.';
    }
    if (message.trim()) {
      return message;
    }
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }

  return fallback;
}
