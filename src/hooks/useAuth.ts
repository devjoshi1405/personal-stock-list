import { useCallback, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { getSupabaseErrorMessage, supabase } from '../lib/supabase';
import { seedDefaultCategoriesForUser } from './useCategories';

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(supabase));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let active = true;

    supabase.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) {
          setError(getSupabaseErrorMessage(sessionError));
        }
        setSession(data.session);
        setUser(data.session?.user ?? null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(getSupabaseErrorMessage(err));
        setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setLoading(false);
      setError(null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) {
      return { error: 'Supabase is not configured. Please check your .env file.' };
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (signInError) {
      return { error: getSupabaseErrorMessage(signInError) };
    }
    return { error: null };
  }, []);

  const signUp = useCallback(async (email: string, password: string) => {
    if (!supabase) {
      return { error: 'Supabase is not configured. Please check your .env file.', needsEmailConfirmation: false };
    }
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });
    if (signUpError) {
      return { error: getSupabaseErrorMessage(signUpError), needsEmailConfirmation: false };
    }
    if (data.user && data.session) {
      void seedDefaultCategoriesForUser(data.user.id);
    }
    // If email confirmations are enabled, Supabase returns a user without a session.
    const needsEmailConfirmation = Boolean(data.user && !data.session);
    return { error: null, needsEmailConfirmation };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return { error: null };
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      return { error: getSupabaseErrorMessage(signOutError) };
    }
    return { error: null };
  }, []);

  return {
    session,
    user,
    loading,
    error,
    signIn,
    signUp,
    signOut,
  };
}
