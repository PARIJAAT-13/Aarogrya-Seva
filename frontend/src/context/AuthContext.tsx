import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { FamilyMember, FoundationCapabilities, TokenResponse, UserSummary, UserRole } from '../types';
import { API_BASE, api, setToken, setRefreshToken, removeToken, getToken } from '../services/api';

export interface LanguageOption {
  code: string;
  name: string;
  native: string;
  bcp47: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'English', name: 'English', native: 'English', bcp47: 'en-IN' },
  { code: 'Hindi', name: 'Hindi', native: 'हिन्दी', bcp47: 'hi-IN' },
  { code: 'Telugu', name: 'Telugu', native: 'తెలుగు', bcp47: 'te-IN' },
  { code: 'Marathi', name: 'Marathi', native: 'मराठी', bcp47: 'mr-IN' },
  { code: 'Gujarati', name: 'Gujarati', native: 'ગુજરાતી', bcp47: 'gu-IN' },
  { code: 'Bengali', name: 'Bengali', native: 'বাংলা', bcp47: 'bn-IN' },
  { code: 'Tamil', name: 'Tamil', native: 'தமிழ்', bcp47: 'ta-IN' },
  { code: 'Kannada', name: 'Kannada', native: 'ಕನ್ನಡ', bcp47: 'kn-IN' },
];

export interface PendingMfaChallenge {
  token: string;
  enrollmentRequired: boolean;
  user: UserSummary;
}

interface AuthContextType {
  user: UserSummary | null;
  token: string | null;
  isLoading: boolean;
  pendingMfaChallenge: PendingMfaChallenge | null;
  clearMfaChallenge: () => void;
  selectedLanguage: string;
  simpleMode: boolean;
  highContrast: boolean;
  isOnline: boolean;
  familyMembers: FamilyMember[];
  activeFamilyMember: FamilyMember | null;
  capabilities: FoundationCapabilities | null;
  canAccessAdminPortal: boolean;
  canAccessProfessionalPortal: boolean;
  canAccessWorkerPortal: boolean;
  setActiveFamilyMember: (member: FamilyMember | null) => void;
  refreshFamilyMembers: () => Promise<void>;
  setLanguage: (lang: string) => Promise<void>;
  toggleSimpleMode: () => Promise<void>;
  toggleHighContrast: () => void;
  completeAuthSession: (res: TokenResponse) => Promise<void>;
  login: (identifier: string, password: string, rememberMe?: boolean) => Promise<void>;
  demoLogin: (role: UserRole | 'asha_worker') => Promise<void>;
  registerPatient: (data: any) => Promise<void>;
  registerWorker: (data: any) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserSummary | null>(() => {
    const cached = localStorage.getItem('aarogya_user');
    return cached ? JSON.parse(cached) : null;
  });
  const [token, setTokenState] = useState<string | null>(() => getToken());
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [pendingMfaChallenge, setPendingMfaChallenge] = useState<PendingMfaChallenge | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState<string>(() => {
    return localStorage.getItem('aarogya_lang') || 'English';
  });
  const [simpleMode, setSimpleMode] = useState<boolean>(() => {
    return localStorage.getItem('aarogya_simple_mode') === 'true';
  });
  const [highContrast, setHighContrast] = useState<boolean>(() => {
    return localStorage.getItem('aarogya_high_contrast') === 'true';
  });
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
  const [capabilities, setCapabilities] = useState<FoundationCapabilities | null>(null);
  const [activeFamilyMember, setActiveFamilyMemberState] = useState<FamilyMember | null>(() => {
    const raw = localStorage.getItem('aarogya_active_family_member');
    return raw ? JSON.parse(raw) : null;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('simple-mode', simpleMode);
    localStorage.setItem('aarogya_simple_mode', String(simpleMode));
  }, [simpleMode]);

  useEffect(() => {
    document.documentElement.classList.toggle('high-contrast', highContrast);
    localStorage.setItem('aarogya_high_contrast', String(highContrast));
  }, [highContrast]);

  const toggleHighContrast = () => {
    setHighContrast((prev) => !prev);
  };

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const setActiveFamilyMember = (member: FamilyMember | null) => {
    setActiveFamilyMemberState(member);
    if (member) {
      localStorage.setItem('aarogya_active_family_member', JSON.stringify(member));
    } else {
      localStorage.removeItem('aarogya_active_family_member');
    }
  };

  const refreshFamilyMembers = useCallback(async () => {
    if (!getToken()) {
      setFamilyMembers([]);
      return;
    }
    try {
      const list = await api.listFamilyMembers(false);
      setFamilyMembers(list);
      setActiveFamilyMemberState((prev) => {
        if (!prev) return null;
        const updated = list.find((m: FamilyMember) => m.id === prev.id) || null;
        if (updated) {
          localStorage.setItem('aarogya_active_family_member', JSON.stringify(updated));
        } else {
          localStorage.removeItem('aarogya_active_family_member');
        }
        return updated;
      });
    } catch {
      // Fail quietly when offline
    }
  }, []);

  const refreshCapabilities = useCallback(async () => {
    if (!getToken()) {
      setCapabilities(null);
      return;
    }
    try {
      const caps = await api.getCapabilities();
      setCapabilities(caps);
    } catch {
      // Keep graceful offline/fallback role checks
    }
  }, []);

  const logout = useCallback(() => {
    const activeTok = getToken();
    if (activeTok) {
      fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${activeTok}`, 'Content-Type': 'application/json' },
      }).catch(() => {});
    }
    removeToken();
    setTokenState(null);
    setPendingMfaChallenge(null);
    setUser(null);
    setFamilyMembers([]);
    setCapabilities(null);
    setActiveFamilyMember(null);
  }, []);

  const clearMfaChallenge = useCallback(() => {
    setPendingMfaChallenge(null);
  }, []);

  const refreshUser = async () => {
    if (!getToken()) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const u = await api.getMe();
      setUser(u);
      localStorage.setItem('aarogya_user', JSON.stringify(u));
      if (u.preferred_language) {
        setSelectedLanguage(u.preferred_language);
        localStorage.setItem('aarogya_lang', u.preferred_language);
      }
      if (typeof u.simple_mode === 'boolean') {
        setSimpleMode(u.simple_mode);
      }
      await Promise.all([refreshFamilyMembers(), refreshCapabilities()]);
    } catch {
      if (navigator.onLine) {
        logout();
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();

    const handleUnauthorized = () => {
      setUser(null);
      setTokenState(null);
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('auth:unauthorized', handleUnauthorized);
  }, []);

  const completeAuthSession = async (res: TokenResponse) => {
    if (res.mfa_required && res.mfa_challenge_token) {
      setPendingMfaChallenge({
        token: res.mfa_challenge_token,
        enrollmentRequired: Boolean(res.mfa_enrollment_required),
        user: res.user,
      });
      return;
    }
    if (!res.access_token) {
      throw new Error('Authentication response missing access token.');
    }
    setToken(res.access_token);
    setTokenState(res.access_token);
    if (res.refresh_token) {
      setRefreshToken(res.refresh_token);
    }
    setPendingMfaChallenge(null);
    setUser(res.user);
    localStorage.setItem('aarogya_user', JSON.stringify(res.user));
    if (res.user.preferred_language) {
      setSelectedLanguage(res.user.preferred_language);
      localStorage.setItem('aarogya_lang', res.user.preferred_language);
    }
    if (typeof res.user.simple_mode === 'boolean') {
      setSimpleMode(res.user.simple_mode);
    }
    await Promise.all([refreshFamilyMembers(), refreshCapabilities()]);
  };

  const login = async (identifier: string, password: string, rememberMe = false) => {
    setIsLoading(true);
    try {
      const clean = identifier.trim();
      const res = await api.login({
        identifier: clean,
        email: clean.includes('@') ? clean.toLowerCase() : undefined,
        password,
        remember_me: rememberMe,
      });
      await completeAuthSession(res);
    } finally {
      setIsLoading(false);
    }
  };

  const demoLogin = async (role: UserRole | 'asha_worker') => {
    if (role === 'admin') {
      await login('admin@ruralhealth.org', 'Admin@12345');
    } else if (role === 'asha_worker') {
      await login('sunita.devi@asha.in', 'Asha@12345');
    } else if (role === 'healthcare_worker') {
      await login('dr.rajesh@phc.in', 'Doctor@12345');
    } else {
      await login('ramesh.kumar@rural.in', 'Patient@12345');
    }
  };

  const registerPatient = async (data: any) => {
    setIsLoading(true);
    try {
      const res = await api.registerPatient(data);
      await completeAuthSession(res);
    } finally {
      setIsLoading(false);
    }
  };

  const registerWorker = async (data: any) => {
    setIsLoading(true);
    try {
      const res = await api.registerWorker(data);
      await completeAuthSession(res);
    } finally {
      setIsLoading(false);
    }
  };

  const setLanguage = async (lang: string) => {
    setSelectedLanguage(lang);
    localStorage.setItem('aarogya_lang', lang);
    if (user) {
      try {
        await api.updateProfile({ preferred_language: lang });
        const updated = { ...user, preferred_language: lang };
        setUser(updated);
        localStorage.setItem('aarogya_user', JSON.stringify(updated));
      } catch (err) {
        console.error('Failed to persist language preference on backend:', err);
      }
    }
  };

  const toggleSimpleMode = async () => {
    const nextVal = !simpleMode;
    setSimpleMode(nextVal);
    if (user) {
      try {
        await api.updateProfile({ simple_mode: nextVal });
        const updated = { ...user, simple_mode: nextVal };
        setUser(updated);
        localStorage.setItem('aarogya_user', JSON.stringify(updated));
      } catch (err) {
        console.error('Failed to persist simple mode preference:', err);
      }
    }
  };

  const adminRoles = [
    'admin',
    'super_admin',
    'platform_admin',
    'operations_admin',
    'clinical_reviewer',
    'user_support_admin',
    'content_manager',
    'security_auditor',
  ];
  const canAccessAdminPortal = Boolean(
    capabilities?.portals?.admin ?? (user?.role && adminRoles.includes(user.role))
  );
  const canAccessProfessionalPortal = Boolean(
    capabilities?.portals?.professional ??
      (user?.role && (user.role === 'healthcare_professional' || adminRoles.includes(user.role)))
  );
  const canAccessWorkerPortal = Boolean(
    capabilities?.portals?.worker ??
      (user?.role && (user.role === 'healthcare_worker' || adminRoles.includes(user.role)))
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        pendingMfaChallenge,
        clearMfaChallenge,
        selectedLanguage,
        simpleMode,
        highContrast,
        isOnline,
        familyMembers,
        activeFamilyMember,
        capabilities,
        canAccessAdminPortal,
        canAccessProfessionalPortal,
        canAccessWorkerPortal,
        setActiveFamilyMember,
        refreshFamilyMembers,
        setLanguage,
        toggleSimpleMode,
        toggleHighContrast,
        completeAuthSession,
        login,
        demoLogin,
        registerPatient,
        registerWorker,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
