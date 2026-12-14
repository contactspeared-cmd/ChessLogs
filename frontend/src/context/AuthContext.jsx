import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../lib/api';
import { fetchChesscomProfile } from '../lib/chesscom';
import {
  isSupabaseConfigured,
  supabase,
  refreshSupabaseToken,
  getSupabaseSession,
} from '../lib/supabase';
import {
  createSiteAccount,
  verifySiteCredentials,
  updateSiteAccount,
  findSiteAccountById,
  getSiteAccounts,
} from '../lib/authStore';

const AuthContext = createContext(null);

const STORAGE_KEY_LOCAL_USER = 'chesslogs_active_profile';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  
  const fetchProfile = useCallback(async (userId) => {
    try {
      const data = await api.auth.getProfile(userId);
      if (data && data.id) {
        localStorage.setItem(STORAGE_KEY_LOCAL_USER, JSON.stringify(data));
        updateSiteAccount(userId, data);
        return data;
      }
    } catch {
    }

    try {
      const saved = localStorage.getItem(STORAGE_KEY_LOCAL_USER);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.id === userId) return parsed;
      }
    } catch {
    }

    const siteAcc = findSiteAccountById(userId);
    if (siteAcc) {
      const safe = { ...siteAcc };
      delete safe.password_hash;
      delete safe.salt;
      return safe;
    }

    return null;
  }, []);

  
  useEffect(() => {
    let mounted = true;

    async function initialize() {
      getSiteAccounts();

      let restored = false;

      // 1. If Supabase is configured, refresh auth token and restore session
      if (isSupabaseConfigured) {
        try {
          const session = (await refreshSupabaseToken()) || (await getSupabaseSession());
          if (session?.user && mounted) {
            setUser({
              id: session.user.id,
              email: session.user.email || `${session.user.id}@supabase.user`,
            });
            const freshProfile = await fetchProfile(session.user.id);
            if (freshProfile && mounted) {
              setProfile(freshProfile);
              restored = true;
            }
          }
        } catch {}
      }

      // 2. If not restored via Supabase, restore active profile from local storage / API
      if (!restored) {
        const saved = localStorage.getItem(STORAGE_KEY_LOCAL_USER);
        if (saved) {
          try {
            const parsed = JSON.parse(saved);
            if (parsed && parsed.id) {
              let freshProfile = null;
              try {
                freshProfile = await fetchProfile(parsed.id);
              } catch {
                freshProfile = parsed;
              }

              const active = freshProfile || parsed;
              if (mounted) {
                setUser({
                  id: active.id,
                  email: active.email || `${active.chesscom_username || active.role}@chesslogs.local`,
                });
                setProfile(active);
                restored = true;
              }
            }
          } catch {
            if (mounted) {
              setUser(null);
              setProfile(null);
            }
          }
        }
      }

      if (!restored && mounted) {
        setUser(null);
        setProfile(null);
      }

      if (mounted) setLoading(false);
    }

    initialize();

    let authSub = null;
    if (isSupabaseConfigured) {
      const { data } = supabase.auth.onAuthStateChange(async (event, session) => {
        if (!mounted) return;
        if (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') {
          if (session?.user) {
            setUser({
              id: session.user.id,
              email: session.user.email || `${session.user.id}@supabase.user`,
            });
            const fresh = await fetchProfile(session.user.id);
            if (fresh && mounted) setProfile(fresh);
          }
        } else if (event === 'SIGNED_OUT') {
          setUser(null);
          setProfile(null);
          localStorage.removeItem(STORAGE_KEY_LOCAL_USER);
        }
      });
      authSub = data?.subscription;
    }

    return () => {
      mounted = false;
      if (authSub && typeof authSub.unsubscribe === 'function') {
        authSub.unsubscribe();
      }
    };
  }, [fetchProfile]);

  
  const signInWithEmail = async (email, password) => {
    const cleanEmail = (email || '').trim().toLowerCase();

    try {
      const res = await api.auth.login(cleanEmail, password);
      if (res?.user && res?.profile) {
        setUser(res.user);
        setProfile(res.profile);
        localStorage.setItem(STORAGE_KEY_LOCAL_USER, JSON.stringify(res.profile));
        updateSiteAccount(res.profile.id, res.profile);
        return res;
      }
    } catch {
    }

    try {
      const siteResult = await verifySiteCredentials(cleanEmail, password);
      if (siteResult?.user && siteResult?.profile) {
        setUser(siteResult.user);
        setProfile(siteResult.profile);
        localStorage.setItem(STORAGE_KEY_LOCAL_USER, JSON.stringify(siteResult.profile));
        return siteResult;
      }
      throw new Error('Login failed. Please try again.');
    } catch (localErr) {
      if (localErr && localErr.message) {
        throw localErr;
      }
      throw new Error('Invalid email or password. Please verify your credentials.');
    }
  };

  const signUpWithEmail = async ({
    firstName,
    middleInitial,
    lastName,
    suffix = '',
    dateOfBirth,
    email,
    chesscomUsername = '',
    password,
    confirmPassword,
    role = 'student',
  }) => {
    if (!password) {
      throw new Error('Password is required.');
    }
    if (confirmPassword !== undefined && password !== confirmPassword) {
      throw new Error('Passwords do not match. Please re-enter.');
    }

    const cleanEmail = (email || '').trim().toLowerCase();

    try {
      const res = await api.auth.signup({
        firstName,
        middleInitial,
        lastName,
        suffix,
        dateOfBirth,
        email: cleanEmail,
        chesscomUsername,
        password,
        confirmPassword,
        role,
      });

      if (res?.user && res?.profile) {
        setUser(res.user);
        setProfile(res.profile);
        localStorage.setItem(STORAGE_KEY_LOCAL_USER, JSON.stringify(res.profile));
        return res;
      }
    } catch (apiErr) {
      if (apiErr?.status === 409 || apiErr?.data?.error?.toLowerCase().includes('already exists')) {
        throw new Error('An account with this email already exists. Please sign in instead.');
      }
      if (apiErr?.status === 400 && apiErr?.data?.error) {
        throw new Error(apiErr.data.error);
      }
    }

    try {
      const { user: siteUser, profile: siteProfile } = await createSiteAccount({
        firstName,
        middleInitial,
        lastName,
        suffix,
        dateOfBirth,
        email: cleanEmail,
        chesscomUsername,
        password,
        role,
      });

      setUser(siteUser);
      setProfile(siteProfile);
      localStorage.setItem(STORAGE_KEY_LOCAL_USER, JSON.stringify(siteProfile));
      return { user: siteUser, profile: siteProfile, session: true };
    } catch (localErr) {
      throw new Error(localErr.message || 'Registration failed. Please try again.');
    }
  };

  
  const signInWithChesscom = async (username) => {
    if (!username || !username.trim()) {
      throw new Error('Please enter your Chess.com username.');
    }
    const cleanUsername = username.trim();
    const liveProfile = await fetchChesscomProfile(cleanUsername);
    if (!liveProfile) {
      throw new Error(`Chess.com username "${cleanUsername}" was not found.`);
    }
    const canonicalUsername = liveProfile.username || cleanUsername;

    try {
      const res = await api.auth.chesscom(canonicalUsername, {
        displayName: liveProfile.name || canonicalUsername,
        avatarUrl:
          liveProfile.avatar ||
          'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
        bio: liveProfile.location ? `Chess.com member from ${liveProfile.location}` : '',
      });

      if (res?.user && res?.profile) {
        setUser(res.user);
        setProfile(res.profile);
        localStorage.setItem(STORAGE_KEY_LOCAL_USER, JSON.stringify(res.profile));
        return res;
      }
    } catch (apiErr) {
      void apiErr;
    }

    let finalId = `chesscom-${canonicalUsername.toLowerCase()}`;
    let finalProfile = {
      id: finalId,
      role: 'student',
      first_name: liveProfile.name ? liveProfile.name.split(' ')[0] : canonicalUsername,
      middle_initial: '',
      last_name: liveProfile.name ? liveProfile.name.split(' ').slice(1).join(' ') : '',
      suffix: '',
      date_of_birth: '',
      display_name: liveProfile.name || canonicalUsername,
      avatar_url:
        liveProfile.avatar ||
        'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
      chesscom_username: canonicalUsername,
      bio: liveProfile.location ? `Chess.com member from ${liveProfile.location}` : '',
      created_at: new Date().toISOString(),
    };

    const sessionUser = {
      id: finalProfile.id,
      email: finalProfile.email || `${canonicalUsername.toLowerCase()}@chess.com`,
    };

    setUser(sessionUser);
    setProfile(finalProfile);
    localStorage.setItem(STORAGE_KEY_LOCAL_USER, JSON.stringify(finalProfile));
    return { user: sessionUser, profile: finalProfile };
  };

  
  const signInWithGoogle = async () => {
    const mockGoogleUser = {
      id: `google-${Date.now()}`,
      role: 'student',
      first_name: 'Google',
      middle_initial: '',
      last_name: 'Student',
      suffix: '',
      date_of_birth: '',
      display_name: 'Google Student',
      avatar_url: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
      chesscom_username: '',
      bio: '',
      created_at: new Date().toISOString(),
    };
    setUser({ id: mockGoogleUser.id, email: 'student@gmail.com' });
    setProfile(mockGoogleUser);
    localStorage.setItem(STORAGE_KEY_LOCAL_USER, JSON.stringify(mockGoogleUser));
    return { user: { id: mockGoogleUser.id, email: 'student@gmail.com' } };
  };

  
  const signOut = async () => {
    if (isSupabaseConfigured) {
      try {
        await supabase.auth.signOut();
      } catch {}
    }
    setUser(null);
    setProfile(null);
    localStorage.removeItem(STORAGE_KEY_LOCAL_USER);
  };

  
  const updateProfile = async (updates) => {
    if (!profile) return null;

    try {
      const updated = await api.auth.updateProfile(profile.id, updates);
      if (updated && updated.id) {
        setProfile(updated);
        localStorage.setItem(STORAGE_KEY_LOCAL_USER, JSON.stringify(updated));
        updateSiteAccount(profile.id, updated);
        return updated;
      }
    } catch {
    }

    const updated = updateSiteAccount(profile.id, updates);
    const resolvedProfile = updated || {
      ...profile,
      ...updates,
      updated_at: new Date().toISOString(),
    };

    setProfile(resolvedProfile);
    localStorage.setItem(STORAGE_KEY_LOCAL_USER, JSON.stringify(resolvedProfile));
    return resolvedProfile;
  };

  const role = profile?.role || 'student';
  const isAdmin = role === 'admin';
  const isCoach = role === 'coach';
  const isStudent = role === 'student';
  const isCoachOrStudent = isCoach || isStudent;

  const switchDemoRole = async (targetRole) => {
    if (!profile) return;
    const updated = await updateProfile({ role: targetRole });
    return updated;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        role,
        isAdmin,
        isCoach,
        isStudent,
        isCoachOrStudent,
        switchDemoRole,
        loading,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        signInWithChesscom,
        signOut,
        updateProfile,
        isSupabaseConfigured,
        refreshSupabaseToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
