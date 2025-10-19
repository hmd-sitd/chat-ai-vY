// src/hooks/usePersistentSessionStorage.ts
// ✅ NEW: Persist session ID across tab switches and page reloads
import { useEffect, useRef, useCallback } from 'react';

const SESSION_STORAGE_KEY = 'chat_session_id';
const SESSION_PROJECT_KEY = 'chat_session_project';
const SESSION_TIMESTAMP_KEY = 'chat_session_timestamp';
const SESSION_TIMEOUT = 30 * 60 * 1000; // 30 minutes

interface SessionData {
  sessionId: string;
  projectId: string;
  timestamp: number;
}

export function usePersistentSessionStorage(projectId: string) {
  const sessionIdRef = useRef<string | null>(null);
  const projectIdRef = useRef<string>(projectId);

  // ✅ Load session from localStorage on mount
  useEffect(() => {
    try {
      const storedSessionId = localStorage.getItem(SESSION_STORAGE_KEY);
      const storedProjectId = localStorage.getItem(SESSION_PROJECT_KEY);
      const storedTimestamp = localStorage.getItem(SESSION_TIMESTAMP_KEY);

      if (storedSessionId && storedProjectId && storedTimestamp) {
        const timestamp = parseInt(storedTimestamp, 10);
        const now = Date.now();
        
        // Check if session is for the same project and not expired
        if (storedProjectId === projectId && (now - timestamp) < SESSION_TIMEOUT) {
          sessionIdRef.current = storedSessionId;
          console.log('✅ Restored session from storage:', storedSessionId);
          console.log('📊 Session age:', Math.round((now - timestamp) / 1000), 'seconds');
        } else {
          // Session expired or different project
          console.log('⚠️ Session expired or different project, clearing...');
          clearStoredSession();
        }
      }
    } catch (error) {
      console.error('Error loading session from storage:', error);
    }
  }, [projectId]);

  // ✅ Update projectId ref when it changes
  useEffect(() => {
    projectIdRef.current = projectId;
  }, [projectId]);

  // ✅ Save session to localStorage whenever it changes
  const saveSession = useCallback((sessionId: string) => {
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, sessionId);
      localStorage.setItem(SESSION_PROJECT_KEY, projectIdRef.current);
      localStorage.setItem(SESSION_TIMESTAMP_KEY, Date.now().toString());
      console.log('💾 Session saved to storage:', sessionId);
    } catch (error) {
      console.error('Error saving session to storage:', error);
    }
  }, []);

  // ✅ Clear session from localStorage
  const clearStoredSession = useCallback(() => {
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      localStorage.removeItem(SESSION_PROJECT_KEY);
      localStorage.removeItem(SESSION_TIMESTAMP_KEY);
      console.log('🗑️ Session cleared from storage');
    } catch (error) {
      console.error('Error clearing session from storage:', error);
    }
  }, []);

  // ✅ Get or create session
  const getOrCreateSession = useCallback(() => {
    // If we already have a session in ref, return it
    if (sessionIdRef.current) {
      console.log('♻️ Reusing existing session:', sessionIdRef.current);
      return sessionIdRef.current;
    }

    // Create new session
    const newSessionId = `sess_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    sessionIdRef.current = newSessionId;
    saveSession(newSessionId);
    console.log('🆕 Created new session:', newSessionId);
    return newSessionId;
  }, [saveSession]);

  // ✅ Reset session
  const resetSession = useCallback(() => {
    sessionIdRef.current = null;
    clearStoredSession();
    console.log('🔄 Session reset');
  }, [clearStoredSession]);

  // ✅ Get current session (without creating)
  const getCurrentSession = useCallback(() => {
    return sessionIdRef.current;
  }, []);

  // ✅ Update session timestamp on activity
  const updateSessionActivity = useCallback(() => {
    if (sessionIdRef.current) {
      try {
        localStorage.setItem(SESSION_TIMESTAMP_KEY, Date.now().toString());
      } catch (error) {
        console.error('Error updating session timestamp:', error);
      }
    }
  }, []);

  // ✅ Monitor page visibility to detect tab switches
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!document.hidden && sessionIdRef.current) {
        console.log('👁️ Tab visible again, checking session...');
        
        // Verify session is still valid
        try {
          const storedSessionId = localStorage.getItem(SESSION_STORAGE_KEY);
          const storedTimestamp = localStorage.getItem(SESSION_TIMESTAMP_KEY);
          
          if (storedSessionId && storedTimestamp) {
            const timestamp = parseInt(storedTimestamp, 10);
            const now = Date.now();
            
            if ((now - timestamp) < SESSION_TIMEOUT) {
              sessionIdRef.current = storedSessionId;
              console.log('✅ Session verified:', storedSessionId);
            } else {
              console.log('⚠️ Session expired during alt-tab');
              resetSession();
            }
          }
        } catch (error) {
          console.error('Error checking session on visibility change:', error);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [resetSession]);

  // ✅ Monitor window focus
  useEffect(() => {
    const handleFocus = () => {
      if (sessionIdRef.current) {
        console.log('🎯 Window focused, session active:', sessionIdRef.current);
        updateSessionActivity();
      }
    };

    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
    };
  }, [updateSessionActivity]);

  // ✅ Clean up expired sessions periodically
  useEffect(() => {
    const interval = setInterval(() => {
      try {
        const storedTimestamp = localStorage.getItem(SESSION_TIMESTAMP_KEY);
        if (storedTimestamp) {
          const timestamp = parseInt(storedTimestamp, 10);
          const now = Date.now();
          
          if ((now - timestamp) >= SESSION_TIMEOUT) {
            console.log('⏰ Session expired (timeout)');
            resetSession();
          }
        }
      } catch (error) {
        console.error('Error in session cleanup:', error);
      }
    }, 60000); // Check every minute

    return () => clearInterval(interval);
  }, [resetSession]);

  return {
    getOrCreateSession,
    resetSession,
    getCurrentSession,
    updateSessionActivity,
  };
}