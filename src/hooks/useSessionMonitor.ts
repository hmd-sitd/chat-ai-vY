// src/hooks/useSessionMonitor.ts - NEW SESSION MONITORING HOOK
import { useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';

interface UseSessionMonitorOptions {
  onSessionExpired?: () => void;
  onSessionRestored?: () => void;
  checkInterval?: number; // in milliseconds
}

/**
 * Hook to monitor session health across tabs and page visibility changes
 */
export function useSessionMonitor(options: UseSessionMonitorOptions = {}) {
  const {
    onSessionExpired,
    onSessionRestored,
    checkInterval = 30000, // Check every 30 seconds by default
  } = options;

  const lastSessionState = useRef<boolean | null>(null);
  const checkTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Check session health
  const checkSession = useCallback(async () => {
    try {
      const { data: { session }, error } = await supabase.auth.getSession();

      if (error) {
        console.warn('Session check error:', error);
        return;
      }

      const hasSession = !!session;

      // Detect state changes
      if (lastSessionState.current !== null && lastSessionState.current !== hasSession) {
        if (hasSession) {
          console.log('✅ Session restored');
          onSessionRestored?.();
        } else {
          console.log('⚠️ Session expired');
          onSessionExpired?.();
        }
      }

      lastSessionState.current = hasSession;
    } catch (error) {
      console.error('Session check failed:', error);
    }
  }, [onSessionExpired, onSessionRestored]);

  // ✅ Monitor visibility changes
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        console.log('👁️ Tab became visible, checking session...');
        checkSession();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [checkSession]);

  // ✅ Monitor window focus
  useEffect(() => {
    const handleFocus = () => {
      console.log('🎯 Window focused, checking session...');
      checkSession();
    };

    window.addEventListener('focus', handleFocus);

    return () => {
      window.removeEventListener('focus', handleFocus);
    };
  }, [checkSession]);

  // ✅ Monitor storage events from other tabs
  useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key?.includes('sb-auth-')) {
        console.log('📡 Auth storage changed in another tab');
        checkSession();
      }
    };

    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [checkSession]);

  // ✅ Periodic session check
  useEffect(() => {
    // Initial check
    checkSession();

    // Set up interval
    checkTimeoutRef.current = setInterval(() => {
      if (!document.hidden) {
        checkSession();
      }
    }, checkInterval);

    return () => {
      if (checkTimeoutRef.current) {
        clearInterval(checkTimeoutRef.current);
      }
    };
  }, [checkSession, checkInterval]);

  return {
    checkSession,
  };
}