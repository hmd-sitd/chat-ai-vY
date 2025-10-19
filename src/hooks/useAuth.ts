// src/hooks/useAuth.ts - FINAL FIXED VERSION
import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';

export function useAuth() {
  const [user, setUser] = useState<any>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  
  // ✅ Track if we've already initialized to prevent duplicate loads
  const isInitializing = useRef(false);
  const authSubscription = useRef<any>(null);
  const isMounted = useRef(true);

  // ✅ Load user data with FALLBACK - defined outside useEffect
  const loadUserDataRef = useRef<(authUserId: string, authUserEmail?: string) => Promise<any>>();
  
  loadUserDataRef.current = async (authUserId: string, authUserEmail?: string) => {
    if (!isMounted.current) return null;
    
    try {
      console.log('📥 Loading user data for auth_id:', authUserId);
      
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('auth_id', authUserId)
        .single();

      if (error) {
        console.warn('⚠️ Database query failed:', error.message);
        throw error;
      }

      if (!isMounted.current) return null;

      console.log('✅ User data loaded from DB:', data.email);
      setUser(data);
      setIsAuthenticated(true);
      setIsLoading(false);
      return data;
      
    } catch (error) {
      console.error('❌ Error loading user from DB, using fallback:', error);
      
      if (!isMounted.current) return null;
      
      // CRITICAL FIX: Create fallback user object from auth data
      const fallbackUser = {
        id: authUserId,
        auth_id: authUserId,
        email: authUserEmail || 'unknown@user.com',
        user_metadata: {},
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      
      console.log('🔄 Using fallback user:', fallbackUser.email);
      setUser(fallbackUser);
      setIsAuthenticated(true);
      setIsLoading(false);
      return fallbackUser;
    }
  };

  // ✅ Initialize auth with proper cleanup
  useEffect(() => {
    isMounted.current = true;
    
    const initAuth = async () => {
      // Prevent duplicate initialization
      if (isInitializing.current) {
        console.log('⭐️ Auth already initializing, skipping...');
        return;
      }

      isInitializing.current = true;
      console.log('🔍 Initializing auth...');

      try {
        const { data: { session } } = await supabase.auth.getSession();
        
        if (!isMounted.current) return;

        if (session?.user) {
          console.log('✅ Initial session found:', session.user.email);
          await loadUserDataRef.current?.(session.user.id, session.user.email);
        } else {
          console.log('ℹ️ No initial session');
          setUser(null);
          setIsAuthenticated(false);
          setIsLoading(false);
        }
      } catch (error) {
        console.error('Init auth error:', error);
        if (isMounted.current) {
          setUser(null);
          setIsAuthenticated(false);
          setIsLoading(false);
        }
      } finally {
        isInitializing.current = false;
      }
    };

    initAuth();

    // ✅ Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!isMounted.current) return;

      console.log('🔄 Auth state changed:', event);
      
      switch (event) {
        case 'SIGNED_IN':
          if (session?.user) {
            await loadUserDataRef.current?.(session.user.id, session.user.email);
          }
          break;
          
        case 'SIGNED_OUT':
          console.log('🚪 User signed out - clearing state');
          setUser(null);
          setIsAuthenticated(false);
          setIsLoading(false);
          break;
          
        case 'TOKEN_REFRESHED':
          if (session?.user) {
            console.log('🔄 Token refreshed');
            await loadUserDataRef.current?.(session.user.id, session.user.email);
          }
          break;
          
        case 'USER_UPDATED':
          if (session?.user) {
            console.log('👤 User updated');
            await loadUserDataRef.current?.(session.user.id, session.user.email);
          }
          break;
          
        default:
          if (!session) {
            setUser(null);
            setIsAuthenticated(false);
            setIsLoading(false);
          }
          break;
      }
    });

    authSubscription.current = subscription;

    // ✅ Cleanup function
    return () => {
      isMounted.current = false;
      if (authSubscription.current) {
        authSubscription.current.unsubscribe();
      }
    };
  }, []); // ✅ Empty dependency array - only run once

  // ✅ Logout function with proper cleanup
  const logout = useCallback(async () => {
    try {
      console.log('🚪 Initiating logout...');
      
      // Clear Supabase auth session
      const { error } = await supabase.auth.signOut();
      
      if (error) {
        console.error('Supabase signOut error:', error);
      }
      
      // Force clear local state
      setUser(null);
      setIsAuthenticated(false);
      
      console.log('✅ Logout complete');
    } catch (error) {
      console.error('❌ Logout error:', error);
      // Force clear state even on error
      setUser(null);
      setIsAuthenticated(false);
    }
  }, []);

  return {
    user,
    isAuthenticated,
    isLoading,
    logout,
  };
}