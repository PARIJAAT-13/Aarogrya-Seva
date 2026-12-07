import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { FamilyMember, UserSummary, UserRole } from '../types';
import { api, setToken, removeToken, getToken } from '../services/api';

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

interface AuthContextType {
  user: UserSummary | null;
  token: string | null;
  isLoading: boolean;
  selectedLanguage: string;
  simpleMode: boolean;
  isOnline: boolean;
  familyMembers: FamilyMember[];
  activeFamilyMember: FamilyMember | null;
  setActiveFamilyMember: (member: FamilyMember | null) => void;
  refreshFamilyMembers: () => Promise<void>;
  setLanguage: (lang: string) => Promise<void>;
  toggleSimpleMode: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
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
  const [selectedLanguage, setSelectedLanguage] = useState<string>(() => {
    return localStorage.getItem('aarogya_lang') || 'English';
  });
  const [simpleMode, setSimpleMode] = useState<boolean>(() => {
    return localStorage.getItem('aarogya_simple_mode') === 'true';
  });
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([]);
  const [activeFamilyMember, setActiveFamilyMemberState] = useState<FamilyMember | null>(() => {
    const raw = localStorage.getItem('aarogya_active_family_member');
    return raw ? JSON.parse(raw) : null;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('simple-mode', simpleMode);
    localStorage.setItem('aarogya_simple_mode', String(simpleMode));
  }, [simpleMode]);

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

  const logout = useCallback(() => {
    removeToken();
    setTokenState(null);
    setUser(null);
    setFamilyMembers([]);
    setActiveFamilyMember(null);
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
      await refreshFamilyMembers();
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

  const login = async (email: string, password: string) => {
    setIsLoading(true);
    try {
      const res = await api.login({ email, password });
      setToken(res.access_token);
      setTokenState(res.access_token);
      setUser(res.user);
      localStorage.setItem('aarogya_user', JSON.stringify(res.user));
      if (res.user.preferred_language) {
        setSelectedLanguage(res.user.preferred_language);
        localStorage.setItem('aarogya_lang', res.user.preferred_language);
      }
      if (typeof res.user.simple_mode === 'boolean') {
        setSimpleMode(res.user.simple_mode);
      }
      await refreshFamilyMembers();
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
      setToken(res.access_token);
      setTokenState(res.access_token);
      setUser(res.user);
      localStorage.setItem('aarogya_user', JSON.stringify(res.user));
      if (res.user.preferred_language) {
        setSelectedLanguage(res.user.preferred_language);
        localStorage.setItem('aarogya_lang', res.user.preferred_language);
      }
      await refreshFamilyMembers();
    } finally {
      setIsLoading(false);
    }
  };

  const registerWorker = async (data: any) => {
    setIsLoading(true);
    try {
      const res = await api.registerWorker(data);
      setToken(res.access_token);
      setTokenState(res.access_token);
      setUser(res.user);
      localStorage.setItem('aarogya_user', JSON.stringify(res.user));
      if (res.user.preferred_language) {
        setSelectedLanguage(res.user.preferred_language);
        localStorage.setItem('aarogya_lang', res.user.preferred_language);
      }
      await refreshFamilyMembers();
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

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        selectedLanguage,
        simpleMode,
        isOnline,
        familyMembers,
        activeFamilyMember,
        setActiveFamilyMember,
        refreshFamilyMembers,
        setLanguage,
        toggleSimpleMode,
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
