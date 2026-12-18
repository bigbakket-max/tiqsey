import React, { createContext, useContext, useState, useEffect } from 'react';
import { User, Booking, UserNotificationPreferences } from '../types';
import {
  APP_MODE,
  ADMIN_SITE_URL,
  isPublicProductionHost,
  resolveApiUrl,
} from '../utils/appConfig';

export interface ProfileUpdateInput {
  name?: string;
  phone?: string;
  location?: string;
  bio?: string;
  avatarUrl?: string;
  preferences?: Partial<UserNotificationPreferences>;
}

interface AuthContextType {
  user: User | null;
  isAuthReady: boolean;
  bookings: Booking[];
  isAuthModalOpen: boolean;
  setAuthModalOpen: (isOpen: boolean) => void;
  login: (email: string, password: string) => Promise<User>;
  claimAdminSetup: (email: string, password: string) => Promise<User>;
  completeAgentInvite: (token: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  loginWithGoogle: (email: string, name: string, avatarUrl: string) => Promise<User>;
  logout: () => void;
  updateProfile: (updates: ProfileUpdateInput) => Promise<User>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<string>;
  addBooking: (
    attractionId: string, 
    attractionName: string, 
    imageUrl: string, 
    city: string, 
    date: string, 
    count: number, 
    pricePerTicket: number, 
    guestInfo?: { name: string; email: string; passengers?: any[] },
    childCount?: number,
    childPrice?: number,
    passengers?: any[],
    totalPriceOverride?: number,
    timeslot?: string,
    paymentCurrency?: string,
    paymentPrice?: number,
    paymentSymbol?: string,
    paymentMeta?: {
      paymentMethod?: string;
      paymentProvider?: string;
      paymentStatus?: string;
      paypalOrderId?: string;
      paypalCaptureId?: string;
      payerEmail?: string;
    }
  ) => Promise<Booking>;
  rateBooking: (bookingId: string, rating: number) => Promise<void>;
  submitReview: (
    bookingId: string,
    attractionId: string,
    rating: number,
    comment: string
  ) => Promise<void>;
  cancelBooking: (bookingId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Default demo credentials (non-admin preview account)
const DEMO_EMAIL = 'demo@tiqsey.com';
const DEMO_PASSWORD = 'password123';
export const ADMIN_EMAILS = ['admin@tiqsey.com', 'superadmin@tiqsey.com', 'bigbakket@gmail.com'];

export const deriveNameFromEmail = (emailStr: string): string => {
  if (!emailStr) return '';
  const parts = emailStr.split('@')[0];
  if (!parts) return '';
  return parts
    .replace(/[._\-+]/g, ' ')
    .split(' ')
    .filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
    .trim();
};

const SESSION_STORAGE_KEY = 'tiqsey_current_session';

const safeStorageGet = (storage: Storage | undefined, key: string): string | null => {
  try {
    return storage ? storage.getItem(key) : null;
  } catch {
    return null;
  }
};

const safeStorageSet = (storage: Storage | undefined, key: string, value: string): boolean => {
  try {
    if (!storage) return false;
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};

const safeStorageRemove = (storage: Storage | undefined, key: string): void => {
  try {
    storage?.removeItem(key);
  } catch {
    // Ignore restricted storage errors
  }
};

const LEGACY_BROKEN_AVATAR_PREFIXES = [
  'https://images.unsplash.com/photo-1534528741775',
  'https://images.unsplash.com/photo-1535713875002',
  'https://images.unsplash.com/photo-1472099645785',
];

const sanitizeAvatarField = (rawUrl?: unknown): string => {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (
    trimmed.includes('images.unsplash.com') ||
    LEGACY_BROKEN_AVATAR_PREFIXES.some((prefix) => trimmed.startsWith(prefix))
  ) {
    return '';
  }
  return trimmed;
};

const sanitizeSessionUser = (raw: any): User | null => {
  if (!raw || typeof raw !== 'object' || typeof raw.email !== 'string' || !raw.email.trim()) {
    return null;
  }
  const { password: _removed, ...rest } = raw;
  const normalizedEmail = raw.email.trim().toLowerCase();
  const isAdmin =
    ADMIN_EMAILS.includes(normalizedEmail) ||
    Boolean(raw.isSuperAdmin) ||
    Boolean(raw.agentId) ||
    raw.role === 'admin';
  return {
    ...rest,
    avatarUrl: sanitizeAvatarField(raw.avatarUrl),
    id:
      raw.id ||
      (isAdmin
        ? normalizedEmail === 'bigbakket@gmail.com'
          ? 'admin-user-bigbakket'
          : 'admin-user-456'
        : `user-${Date.now()}`),
    name: raw.name || deriveNameFromEmail(raw.email),
    email: raw.email.trim(),
    role: isAdmin ? 'admin' : raw.role || 'user',
    isSuperAdmin: ADMIN_EMAILS.includes(normalizedEmail) || Boolean(raw.isSuperAdmin),
  } as User;
};

const readStoredSession = (): User | null => {
  if (typeof window === 'undefined') return null;
  const raw =
    safeStorageGet(window.localStorage, SESSION_STORAGE_KEY) ||
    safeStorageGet(window.sessionStorage, SESSION_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return sanitizeSessionUser(parsed);
  } catch {
    return null;
  }
};

const persistStoredSession = (sessionUser: User | null): void => {
  if (typeof window === 'undefined') return;
  if (!sessionUser) {
    safeStorageRemove(window.localStorage, SESSION_STORAGE_KEY);
    safeStorageRemove(window.sessionStorage, SESSION_STORAGE_KEY);
    return;
  }
  const clean = sanitizeSessionUser(sessionUser);
  if (!clean) return;
  const serialized = JSON.stringify(clean);
  safeStorageSet(window.localStorage, SESSION_STORAGE_KEY, serialized);
  safeStorageSet(window.sessionStorage, SESSION_STORAGE_KEY, serialized);
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const initial = readStoredSession();
    // Never trust an unverified cached admin or employee session before /api/auth/session confirms the HttpOnly cookie
    if (
      initial &&
      (initial.role === 'admin' ||
        Boolean(initial.agentId) ||
        Boolean(initial.isSuperAdmin) ||
        ADMIN_EMAILS.includes(initial.email.toLowerCase()))
    ) {
      return null;
    }
    return initial;
  });
  const [isAuthReady, setIsAuthReady] = useState<boolean>(() => {
    const initial = readStoredSession();
    if (!initial) return false;
    if (
      initial.role === 'admin' ||
      Boolean(initial.agentId) ||
      Boolean(initial.isSuperAdmin) ||
      ADMIN_EMAILS.includes(initial.email.toLowerCase())
    ) {
      return false;
    }
    return true;
  });
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isAuthModalOpen, setAuthModalOpen] = useState(false);

  const hydrateUserBookings = (loggedUser: User) => {
    const storedBookings = safeStorageGet(window.localStorage, `tiqsey_bookings_${loggedUser.id}`);
    let parsedBookings: Booking[] | null = null;
    if (storedBookings) {
      try {
        const parsed = JSON.parse(storedBookings);
        parsedBookings = Array.isArray(parsed) ? parsed : null;
      } catch {
        parsedBookings = null;
      }
    }
    if (parsedBookings && parsedBookings.length === 2 && loggedUser.email === DEMO_EMAIL) {
      parsedBookings.push({
        id: 'book-3',
        attractionId: 'louvre-museum',
        attractionName: 'Louvre Museum: Ultimate Priority Access & Audio Tour',
        attractionImageUrl: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&q=85&w=1200',
        city: 'Paris',
        bookingDate: '2026-04-10',
        ticketsCount: 3,
        totalPrice: 90,
        bookingRef: 'TQ-452109-FR',
        status: 'confirmed'
      });
      safeStorageSet(window.localStorage, `tiqsey_bookings_${loggedUser.id}`, JSON.stringify(parsedBookings));
    }
    if (parsedBookings) {
      setBookings(parsedBookings);
    } else if (loggedUser.email === DEMO_EMAIL) {
      const prePopulated: Booking[] = [
        {
          id: 'book-1',
          attractionId: 'sagrada-familia',
          attractionName: 'Sagrada Familia | Skip-The-Line Tickets + Audio Guide',
          attractionImageUrl: 'https://images.unsplash.com/photo-1511527661048-7fe73d85e9a4?auto=format&fit=crop&q=85&w=1200',
          city: 'Barcelona',
          bookingDate: '2026-06-15',
          ticketsCount: 2,
          totalPrice: 60,
          bookingRef: 'TQ-983105-ES',
          status: 'confirmed'
        },
        {
          id: 'book-2',
          attractionId: 'van-gogh',
          attractionName: 'Van Gogh Museum: Timed-entry Admission Ticket',
          attractionImageUrl: 'https://images.unsplash.com/photo-1572947650440-e8a97ef053b2?auto=format&fit=crop&q=85&w=1200',
          city: 'Amsterdam',
          bookingDate: '2026-06-12',
          ticketsCount: 1,
          totalPrice: 22,
          bookingRef: 'TQ-340120-NL',
          status: 'confirmed'
        },
        {
          id: 'book-3',
          attractionId: 'louvre-museum',
          attractionName: 'Louvre Museum: Ultimate Priority Access & Audio Tour',
          attractionImageUrl: 'https://images.unsplash.com/photo-1502602898657-3e91760cbb34?auto=format&fit=crop&q=85&w=1200',
          city: 'Paris',
          bookingDate: '2026-04-10',
          ticketsCount: 3,
          totalPrice: 90,
          bookingRef: 'TQ-452109-FR',
          status: 'confirmed'
        }
      ];
      safeStorageSet(window.localStorage, `tiqsey_bookings_${loggedUser.id}`, JSON.stringify(prePopulated));
      setBookings(prePopulated);
    }

    // Best-effort sync with authenticated backend bookings (never blocks UI or fails if offline/static)
    if (typeof window !== 'undefined' && !isPublicProductionHost()) {
      fetch(resolveApiUrl('/api/bookings'), {
        method: 'GET',
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      })
        .then(async (res) => {
          const ct = res.headers.get('content-type') || '';
          if (!res.ok || !ct.includes('application/json')) return;
          const data = await res.json().catch(() => null);
          const remoteList = Array.isArray(data) ? data : Array.isArray(data?.bookings) ? data.bookings : null;
          if (!remoteList) return;
          const normalizedEmail = loggedUser.email.trim().toLowerCase();
          const owned = remoteList.filter((b: any) => {
            const guestEmail = String(b?.guestInfo?.email || b?.customerEmail || '').trim().toLowerCase();
            return loggedUser.role === 'admin' || guestEmail === normalizedEmail;
          });
          if (owned.length > 0) {
            setBookings((prev) => {
              const map = new Map<string, Booking>();
              prev.forEach((b) => map.set(b.id, b));
              owned.forEach((b: Booking) => map.set(b.id, b));
              const merged = Array.from(map.values());
              safeStorageSet(window.localStorage, `tiqsey_bookings_${loggedUser.id}`, JSON.stringify(merged));
              return merged;
            });
          }
        })
        .catch(() => {});
    }
  };

  // Load user, seed defaults safely, and verify server cookie session if needed
  useEffect(() => {
    let active = true;

    // Prime the demo traveler user safely (never store admin credentials in client localStorage)
    const registeredUsers = safeStorageGet(window.localStorage, 'tiqsey_users');
    if (!registeredUsers) {
      const initialUsers = [
        {
          id: 'demo-user-123',
          name: 'Alex Mercer',
          email: DEMO_EMAIL,
          password: DEMO_PASSWORD,
          bio: 'Adventurer, photographer, and world traveler. Always looking for the next historic landmark or nature hike.',
          avatarUrl: '',
          createdAt: new Date().toLocaleDateString(),
          role: 'user',
        },
      ];
      safeStorageSet(window.localStorage, 'tiqsey_users', JSON.stringify(initialUsers));
    } else {
      try {
        const users = JSON.parse(registeredUsers);
        if (Array.isArray(users)) {
          const cleaned = users.filter((u: any) => !ADMIN_EMAILS.includes(String(u?.email || '').toLowerCase()));
          if (cleaned.length !== users.length) {
            safeStorageSet(window.localStorage, 'tiqsey_users', JSON.stringify(cleaned));
          }
        }
      } catch (e) {
        console.error('Failed to parse registered users', e);
      }
    }

    const storedUser = readStoredSession();
    const storedIsAdmin = Boolean(
      storedUser &&
        (storedUser.role === 'admin' ||
          Boolean(storedUser.agentId) ||
          Boolean(storedUser.isSuperAdmin) ||
          ADMIN_EMAILS.includes(storedUser.email.toLowerCase()))
    );

    const isAdminContext =
      typeof window !== 'undefined' &&
      (window.location.hostname.toLowerCase().startsWith('admin.') ||
        window.location.pathname.startsWith('/secure-panel'));

    if (storedUser && !storedIsAdmin) {
      // Standard customer session: apply cached state immediately, then hydrate from backend if reachable
      persistStoredSession(storedUser);
      setUser(storedUser);
      hydrateUserBookings(storedUser);
      setIsAuthReady(true);

      if (!isPublicProductionHost()) {
        void import('../utils/safeFetch').then(({ fetchJsonSafely }) => {
          fetchJsonSafely<{ authenticated?: boolean; user?: any }>('/api/auth/session', {
            method: 'GET',
            credentials: 'include',
          })
            .then((res) => {
              if (!active) return;
              const serverUser =
                res.ok && res.data?.authenticated && res.data?.user
                  ? sanitizeSessionUser(res.data.user)
                  : null;
              if (serverUser && serverUser.email.toLowerCase() === storedUser.email.toLowerCase()) {
                const merged = sanitizeSessionUser({ ...storedUser, ...serverUser });
                if (merged) {
                  persistStoredSession(merged);
                  setUser(merged);
                }
              }
            })
            .catch(() => {});
        });
      }
    } else if (!isAdminContext && !storedIsAdmin) {
      // Anonymous public storefront visitor: avoid firing cross-origin uncached /api/auth/session
      // requests from tiqsey.com to admin.tiqsey.com on every page view (prevents Hostinger 429s).
      setIsAuthReady(true);
    } else {
      // Admin context (or cached admin session): verify against server-signed HttpOnly session cookie via deduplicated safeFetch
      void import('../utils/safeFetch').then(({ fetchJsonSafely }) => {
        fetchJsonSafely<{ authenticated?: boolean; user?: any }>('/api/auth/session', {
          method: 'GET',
          credentials: 'include',
        })
          .then((res) => {
            if (!active) return;
            const reachable = res.isJson && res.status > 0 && res.status !== 429;
            const serverUser =
              res.ok && res.data?.authenticated && res.data?.user
                ? sanitizeSessionUser(res.data.user)
                : null;
            if (serverUser) {
              persistStoredSession(serverUser);
              setUser(serverUser);
              hydrateUserBookings(serverUser);
            } else if (reachable && storedIsAdmin) {
              // Backend confirmed no valid signed HttpOnly cookie exists; clear stale cached admin state
              persistStoredSession(null);
              setUser(null);
              setBookings([]);
            }
            setIsAuthReady(true);
          })
          .catch(() => {
            if (active) setIsAuthReady(true);
          });
      });
    }

    // Keep auth state synchronized across browser tabs
    const handleStorageSync = (e: StorageEvent) => {
      if (e.key !== SESSION_STORAGE_KEY) return;
      if (!e.newValue) {
        setUser(null);
        setBookings([]);
        return;
      }
      try {
        const synced = sanitizeSessionUser(JSON.parse(e.newValue));
        if (synced) {
          setUser(synced);
          hydrateUserBookings(synced);
        }
      } catch {
        // Ignore malformed cross-tab data
      }
    };

    window.addEventListener('storage', handleStorageSync);
    return () => {
      active = false;
      window.removeEventListener('storage', handleStorageSync);
    };
  }, []);
  // (bookings hydration handled by hydrateUserBookings above)

  const claimAdminSetup = async (email: string, password: string): Promise<User> => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      throw new Error('Please enter your administrator email and choose a password.');
    }

    const response = await fetch(resolveApiUrl('/api/auth/admin-setup'), {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ email: trimmedEmail, password }),
    });

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error('Admin setup requires the backend server to be running.');
    }

    const data = await response.json();
    if (!response.ok || !data?.success || !data?.user) {
      throw new Error(data?.error || 'Could not complete administrator setup.');
    }

    const userSession = sanitizeSessionUser({
      ...data.user,
      bio: 'Super Administrator.',
      createdAt: new Date().toLocaleDateString(),
      role: 'admin',
    });
    if (!userSession) {
      throw new Error('Invalid administrator session returned by server.');
    }

    persistStoredSession(userSession);
    setUser(userSession);
    setIsAuthReady(true);
    hydrateUserBookings(userSession);
    return userSession;
  };

  const completeAgentInvite = async (token: string, password: string): Promise<User> => {
    const cleanToken = String(token || '').trim();
    if (!cleanToken) {
      throw new Error('Missing invitation token.');
    }
    if (!password || password.length < 8) {
      throw new Error('Please choose a password with at least 8 characters.');
    }

    const response = await fetch(resolveApiUrl('/api/auth/agent-invite/complete'), {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ token: cleanToken, password }),
    });

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error('Invitation activation requires the backend server to be running.');
    }

    const data = await response.json();
    if (!response.ok || !data?.success || !data?.user) {
      throw new Error(data?.error || 'Could not activate employee account.');
    }

    const userSession = sanitizeSessionUser({
      ...data.user,
      bio: data.user.bio || (data.user.agentRoleName ? `${data.user.agentRoleName} · Tiqsey Team` : 'Tiqsey Team Member'),
      createdAt: data.user.createdAt || new Date().toLocaleDateString(),
      role: 'admin',
    });
    if (!userSession) {
      throw new Error('Invalid employee session returned by server.');
    }

    persistStoredSession(userSession);
    setUser(userSession);
    setIsAuthReady(true);
    hydrateUserBookings(userSession);
    return userSession;
  };

  const login = async (email: string, password: string): Promise<User> => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      throw new Error('Please fill in both email and password.');
    }

    const normalizedEmail = trimmedEmail.toLowerCase();
    const isAdmin = ADMIN_EMAILS.includes(normalizedEmail);
    const isAdminPortalContext =
      typeof window !== 'undefined' &&
      (APP_MODE === 'admin' ||
        window.location.hostname.toLowerCase().startsWith('admin.') ||
        window.location.pathname.startsWith('/secure-panel'));

    if (isAdmin && (APP_MODE === 'public' || isPublicProductionHost())) {
      throw new Error(`Administrator sign-in is only available at ${ADMIN_SITE_URL}.`);
    }

    // Server-side verification & signed HttpOnly session cookie
    try {
      const response = await fetch(resolveApiUrl('/api/auth/login'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ email: trimmedEmail, password }),
      });
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await response.json();
        if (response.ok && data?.success && data?.user) {
          const resolvedRole = isAdmin ? 'admin' : data.user.role || 'user';
          const userSession = sanitizeSessionUser({
            ...data.user,
            bio:
              data.user.bio ||
              (isAdmin
                ? 'Super Administrator.'
                : data.user.agentRoleName
                ? `${data.user.agentRoleName} · Tiqsey Team`
                : 'Explorer on Tiqsey'),
            createdAt: data.user.createdAt || new Date().toLocaleDateString(),
            role: resolvedRole,
          });
          if (userSession) {
            persistStoredSession(userSession);
            setUser(userSession);
            setIsAuthReady(true);
            hydrateUserBookings(userSession);
            return userSession;
          }
        }
        const serverMessage = String(data?.error || '');
        const isStaffOrStrictRejection =
          isAdmin ||
          isAdminPortalContext ||
          response.status === 403 ||
          Boolean(data?.needsSetup) ||
          /employee|agent|suspended|inactive|invitation|administrator/i.test(serverMessage);
        if (isStaffOrStrictRejection) {
          const err: any = new Error(
            serverMessage || 'Incorrect email or password. Please check your credentials.'
          );
          if (data?.needsSetup) err.needsSetup = true;
          err.fromAuthServer = true;
          throw err;
        }
      } else if (isAdmin || isAdminPortalContext) {
        const err: any = new Error('Administrator sign-in requires the backend server to verify credentials.');
        err.fromAuthServer = true;
        throw err;
      }
    } catch (err: any) {
      if (isAdmin || isAdminPortalContext || err?.fromAuthServer) {
        throw err instanceof Error
          ? err
          : new Error('Unable to verify credentials.');
      }
      // For standard customer accounts on static hosting, fall back seamlessly to local preview session
    }

    return new Promise((resolve, reject) => {
      setTimeout(() => {
        const usersRaw = safeStorageGet(window.localStorage, 'tiqsey_users') || '[]';
        let users: any[] = [];
        try {
          const parsedUsers = JSON.parse(usersRaw);
          users = Array.isArray(parsedUsers) ? parsedUsers : [];
        } catch (_) {
          users = [];
        }

        const matched = users.find((u: any) => u.email?.toLowerCase() === normalizedEmail);

        if (matched) {
          if (matched.password && matched.password !== password) {
            reject(new Error('Incorrect password. Please verify your credentials or use the demo password.'));
            return;
          }

          const { password: _, ...userSession } = matched;
          persistStoredSession(userSession);
          setUser(userSession);
          setIsAuthReady(true);
          hydrateUserBookings(userSession);
          resolve(userSession);
        } else {
          const tempUser: any = {
            id: `user-${Date.now()}`,
            name: deriveNameFromEmail(trimmedEmail),
            email: trimmedEmail,
            password: password,
            bio: 'New explorer on Tiqsey!',
            avatarUrl: '',
            createdAt: new Date().toLocaleDateString(),
            role: 'user',
          };
          users.push(tempUser);
          safeStorageSet(window.localStorage, 'tiqsey_users', JSON.stringify(users));

          const { password: _, ...userSession } = tempUser;
          persistStoredSession(userSession);
          setUser(userSession);
          setIsAuthReady(true);
          setBookings([]);
          resolve(userSession);
        }
      }, 300);
    });
  };

  const register = async (name: string, email: string, password: string): Promise<User> => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      throw new Error('Please fill in all required fields.');
    }

    // Check if account already exists locally
    const usersRaw = safeStorageGet(window.localStorage, 'tiqsey_users') || '[]';
    let users: any[] = [];
    try {
      users = JSON.parse(usersRaw);
    } catch (_) {
      users = [];
    }

    const emailExists = users.some((u: any) => u.email.toLowerCase() === trimmedEmail.toLowerCase());
    if (emailExists) {
      throw new Error('An account with this email is already registered. Please sign in instead.');
    }

    let backendUser: User | null = null;
    // Attempt backend sync safely without breaking if backend returns HTML (e.g. on static hosting like Hostinger)
    try {
      const response = await fetch(resolveApiUrl("/api/auth/register"), {
        method: "POST",
        credentials: 'include',
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({ name, email: trimmedEmail, password }),
      });
      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        const data = await response.json();
        if (response.ok && data?.user) {
          backendUser = sanitizeSessionUser(data.user);
        } else if (!response.ok && data?.error) {
          if (response.status === 409) {
            throw new Error(data.error);
          }
          console.warn("[Backend Register Warning]:", data.error);
        }
      }
    } catch (err: any) {
      if (err instanceof Error && err.message.includes('already registered')) {
        throw err;
      }
      // Backend unreachable or static hosting - proceed seamlessly
    }

    return new Promise((resolve) => {
      setTimeout(() => {
        const normalizedEmail = trimmedEmail.toLowerCase();
        const isAdmin = ADMIN_EMAILS.includes(normalizedEmail);

        const newUserDb = {
          id: backendUser?.id || `user-${Date.now()}`,
          name: backendUser?.name || name || deriveNameFromEmail(trimmedEmail),
          email: trimmedEmail,
          password,
          bio: backendUser?.bio || 'New explorer on Tiqsey! Adventure is just a booking away.',
          avatarUrl: backendUser?.avatarUrl || '',
          preferences: backendUser?.preferences,
          hasPassword: true,
          createdAt: backendUser?.createdAt || new Date().toLocaleDateString(),
          role: (isAdmin ? 'admin' : 'user') as 'admin' | 'user',
        };

        const updatedUsersList = [...users, newUserDb];
        safeStorageSet(window.localStorage, 'tiqsey_users', JSON.stringify(updatedUsersList));

        // Create active session
        const { password: _, ...userSession } = newUserDb;
        persistStoredSession(userSession);
        setUser(userSession);
        setIsAuthReady(true);
        setBookings([]); // starts blank

        resolve(userSession);
      }, 300);
    });
  };

  const loginWithGoogle = async (email: string, name: string, avatarUrl: string): Promise<User> => {
    return new Promise((resolve) => {
      // Small network loading simulation
      setTimeout(() => {
        const usersRaw = safeStorageGet(window.localStorage, 'tiqsey_users') || '[]';
        let users: any[] = [];
        try {
          const parsedUsers = JSON.parse(usersRaw);
          users = Array.isArray(parsedUsers) ? parsedUsers : [];
        } catch (_) {
          users = [];
        }
        
        const normalizedEmail = email.toLowerCase().trim();
        const isAdmin = ADMIN_EMAILS.includes(normalizedEmail);
        let matched = users.find((u: any) => u.email?.toLowerCase() === normalizedEmail);
        const derivedName = name || deriveNameFromEmail(email);
        
        if (!matched) {
          matched = {
            id: `google-${Date.now()}`,
            name: derivedName,
            email: normalizedEmail,
            password: `google-auth-${Date.now()}`,
            bio: 'Explorer signed in via Google Secure Identity Gateway.',
            avatarUrl,
            createdAt: new Date().toLocaleDateString(),
            role: isAdmin ? 'admin' : 'user',
          };
          users.push(matched);
        } else {
          matched.name = derivedName;
          matched.avatarUrl = avatarUrl;
          if (isAdmin) matched.role = 'admin';
        }
        
        safeStorageSet(window.localStorage, 'tiqsey_users', JSON.stringify(users));

        const { password: _, ...userSession } = matched;
        if (isAdmin) userSession.role = 'admin';
        persistStoredSession(userSession);
        setUser(userSession);
        setIsAuthReady(true);

        const storedBookings = safeStorageGet(window.localStorage, `tiqsey_bookings_${userSession.id}`);
        if (storedBookings) {
          try {
            const parsed = JSON.parse(storedBookings);
            setBookings(Array.isArray(parsed) ? parsed : []);
          } catch {
            setBookings([]);
          }
        } else {
          setBookings([]);
        }

        resolve(userSession);
      }, 500);
    });
  };

  const logout = () => {
    persistStoredSession(null);
    setUser(null);
    setBookings([]);
    fetch(resolveApiUrl('/api/auth/logout'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
    }).catch(() => {});
  };

  const updateProfile = async (updates: ProfileUpdateInput): Promise<User> => {
    if (!user) {
      throw new Error('No authenticated user');
    }

    const sanitizedName =
      updates.name !== undefined ? updates.name.trim() : user.name;
    if (!sanitizedName) {
      throw new Error('Display name cannot be empty.');
    }

    const payload: ProfileUpdateInput = {
      name: sanitizedName,
      phone: updates.phone !== undefined ? updates.phone.trim() : user.phone,
      location: updates.location !== undefined ? updates.location.trim() : user.location,
      bio: updates.bio !== undefined ? updates.bio.trim() : user.bio,
      avatarUrl: updates.avatarUrl !== undefined ? updates.avatarUrl : user.avatarUrl,
      preferences: updates.preferences
        ? {
            notifyBookingUpdates: user.preferences?.notifyBookingUpdates ?? true,
            notifyVoucherReady: user.preferences?.notifyVoucherReady ?? true,
            notifyTravelReminders: user.preferences?.notifyTravelReminders ?? true,
            notifyPromotions: user.preferences?.notifyPromotions ?? false,
            ...updates.preferences,
          }
        : user.preferences,
    };

    let serverUpdatedUser: User | null = null;
    try {
      const response = await fetch(resolveApiUrl('/api/auth/profile'), {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify(payload),
      });
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await response.json();
        if (response.ok && data?.success && data?.user) {
          serverUpdatedUser = sanitizeSessionUser(data.user);
        } else if (!response.ok) {
          // Enforce server validation errors cleanly unless caller has no backend cookie on static preview
          if (response.status !== 401 || user.role === 'admin') {
            throw new Error(data?.error || 'Failed to save profile changes.');
          }
        }
      }
    } catch (err: any) {
      if (err instanceof Error && err.message && !err.message.includes('Failed to fetch')) {
        throw err;
      }
    }

    // Always synchronize local session & localStorage mirror (preserving locked email strictly)
    const usersRaw = safeStorageGet(window.localStorage, 'tiqsey_users') || '[]';
    let users: any[] = [];
    try {
      const parsedUsers = JSON.parse(usersRaw);
      users = Array.isArray(parsedUsers) ? parsedUsers : [];
    } catch {
      users = [];
    }

    const resolvedPreferences: UserNotificationPreferences | undefined = payload.preferences
      ? {
          notifyBookingUpdates: payload.preferences.notifyBookingUpdates ?? true,
          notifyVoucherReady: payload.preferences.notifyVoucherReady ?? true,
          notifyTravelReminders: payload.preferences.notifyTravelReminders ?? true,
          notifyPromotions: payload.preferences.notifyPromotions ?? false,
        }
      : user.preferences;

    const mergedFields: User = sanitizeSessionUser({
      ...user,
      ...payload,
      preferences: resolvedPreferences,
      ...(serverUpdatedUser || {}),
      // Strict email immutability
      email: user.email,
    }) || {
      ...user,
      ...payload,
      preferences: resolvedPreferences,
      email: user.email,
    };

    let matchedIdx = users.findIndex((u: any) => u.id === user.id);
    if (matchedIdx === -1) {
      matchedIdx = users.findIndex((u: any) => String(u.email || '').toLowerCase() === user.email.toLowerCase());
    }

    if (matchedIdx !== -1) {
      const originalUser = users[matchedIdx];
      users[matchedIdx] = {
        ...originalUser,
        ...mergedFields,
        email: originalUser.email || user.email,
      };
    } else if (user.role !== 'admin') {
      users.push({
        ...mergedFields,
        avatarUrl: mergedFields.avatarUrl || '',
        createdAt: mergedFields.createdAt || new Date().toLocaleDateString(),
      });
    }

    safeStorageSet(window.localStorage, 'tiqsey_users', JSON.stringify(users));
    persistStoredSession(mergedFields);
    setUser(mergedFields);
    return mergedFields;
  };

  const changePassword = async (currentPassword: string, newPassword: string): Promise<void> => {
    if (!user) {
      throw new Error('Sign in required to change your password.');
    }
    if (!newPassword || newPassword.length < 8) {
      throw new Error('New password must be at least 8 characters long.');
    }

    let backendCompleted = false;
    try {
      const response = await fetch(resolveApiUrl('/api/auth/change-password'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error || 'Could not update password.');
        }
        backendCompleted = true;
      }
    } catch (err: any) {
      if (err instanceof Error && err.message && !err.message.includes('Failed to fetch')) {
        throw err;
      }
    }

    if (user.role === 'admin' && !backendCompleted) {
      throw new Error('Administrator password updates require an active server connection.');
    }

    // Update local user store for static preview consistency (non-admin only)
    if (user.role !== 'admin') {
      const usersRaw = safeStorageGet(window.localStorage, 'tiqsey_users') || '[]';
      try {
        const parsed = JSON.parse(usersRaw);
        if (Array.isArray(parsed)) {
          const idx = parsed.findIndex((u: any) => String(u.email || '').toLowerCase() === user.email.toLowerCase());
          if (idx !== -1) {
            if (!backendCompleted && parsed[idx].password && parsed[idx].password !== currentPassword) {
              throw new Error('Current password is incorrect.');
            }
            parsed[idx].password = newPassword;
            safeStorageSet(window.localStorage, 'tiqsey_users', JSON.stringify(parsed));
          }
        }
      } catch (err) {
        if (err instanceof Error && err.message === 'Current password is incorrect.') {
          throw err;
        }
      }
    }

    const updatedUser = { ...user, hasPassword: true };
    persistStoredSession(updatedUser);
    setUser(updatedUser);
  };

  const requestPasswordReset = async (email: string): Promise<string> => {
    const cleanEmail = (email || user?.email || '').trim().toLowerCase();
    if (!cleanEmail) {
      throw new Error('No email address associated with this account.');
    }
    const response = await fetch(resolveApiUrl('/api/auth/password-reset'), {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ email: cleanEmail }),
    });
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error('Email service requires the backend server to be running.');
    }
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error || 'Could not dispatch password reset email.');
    }
    return data?.message || 'Password reset instructions have been sent.';
  };


  const addBooking = async (
    attractionId: string, 
    attractionName: string, 
    imageUrl: string, 
    city: string, 
    date: string, 
    count: number, 
    pricePerTicket: number,
    guestInfo?: { name: string; email: string; passengers?: any[] },
    childCount?: number,
    childPrice?: number,
    passengers?: any[],
    totalPriceOverride?: number,
    timeslot?: string,
    paymentCurrency?: string,
    paymentPrice?: number,
    paymentSymbol?: string,
    paymentMeta?: {
      paymentMethod?: string;
      paymentProvider?: string;
      paymentStatus?: string;
      paypalOrderId?: string;
      paypalCaptureId?: string;
      payerEmail?: string;
    }
  ): Promise<Booking> => {
    let activeUser = user;
    if (!activeUser && guestInfo) {
      // Create an anonymous, lightweight guest session
      const guestId = `guest-${Date.now()}`;
      const newGuest: User = {
        id: guestId,
        name: guestInfo.name,
        email: guestInfo.email,
        createdAt: new Date().toLocaleDateString(),
        bio: 'Guest Voyager (Anonymous Checkout)'
      };
      // Save guest user state to DB
      const usersRaw = safeStorageGet(window.localStorage, 'tiqsey_users') || '[]';
      let users: any[] = [];
      try {
        const parsedUsers = JSON.parse(usersRaw);
        users = Array.isArray(parsedUsers) ? parsedUsers : [];
      } catch {
        users = [];
      }
      users.push(newGuest);
      safeStorageSet(window.localStorage, 'tiqsey_users', JSON.stringify(users));
      // Authenticate guest user session
      persistStoredSession(newGuest);
      setUser(newGuest);
      activeUser = newGuest;
    }
    
    if (!activeUser) {
      throw new Error('Please log in, register, or provide guest details to buy tickets.');
    }

    // Generate real secure unique IDs from the backend (with fallback for static hosting)
    let order_number = '';
    let pnr_number = '';
    try {
      const response = await fetch(resolveApiUrl('/api/bookings/generate-ids'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      const contentType = response.headers.get("content-type") || "";
      if (response.ok && contentType.includes("application/json")) {
        const data = await response.json();
        if (data.success) {
          order_number = data.orderNumber;
          pnr_number = data.pnrNumber;
        }
      }
    } catch (_) {}

    if (!order_number) {
      order_number = `OD${Date.now()}${Math.floor(100 + Math.random() * 900)}`;
    }
    if (!pnr_number) {
      pnr_number = `BK${Math.random().toString(36).substring(2, 9).toUpperCase()}`;
    }

    const now = new Date();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const formattedDate = `${now.getDate().toString().padStart(2, '0')} ${months[now.getMonth()]} ${now.getFullYear()}`;
    const formattedTime = now.toLocaleTimeString("en-US", { hour: '2-digit', minute: '2-digit', hour12: true });
    const createdAtStr = `${formattedDate} ${formattedTime}`;

    const newBooking: Booking = {
      id: `book-${Date.now()}`,
      attractionId,
      attractionName,
      attractionImageUrl: imageUrl,
      city,
      bookingDate: date,
      ticketsCount: count + (childCount || 0),
      totalPrice: totalPriceOverride !== undefined ? totalPriceOverride : (count * pricePerTicket) + ((childCount || 0) * (childPrice || 0)),
      bookingRef: pnr_number, // PNR is the bookingRef
      order_number, // OD...
      pnr_number,   // BK...
      timeslot,     // Set the selected timeslot
      status: 'confirmed',
      childCount: childCount || 0,
      guestInfo,
      passengers,
      createdAt: createdAtStr,
      paymentCurrency,
      paymentPrice,
      paymentSymbol,
      paymentMethod: paymentMeta?.paymentMethod || 'direct',
      paymentProvider: paymentMeta?.paymentProvider || (paymentMeta?.paymentMethod === 'paypal' ? 'paypal' : 'tiqsey'),
      paymentStatus: paymentMeta?.paymentStatus || (paymentMeta?.paypalCaptureId ? 'paid' : 'confirmed'),
      paypalOrderId: paymentMeta?.paypalOrderId || undefined,
      paypalCaptureId: paymentMeta?.paypalCaptureId || undefined,
      payerEmail: paymentMeta?.payerEmail || undefined,
    };
    
    const updatedBookings = [newBooking, ...bookings];
    safeStorageSet(window.localStorage, `tiqsey_bookings_${activeUser.id}`, JSON.stringify(updatedBookings));
    setBookings(updatedBookings);

    // Save/Sync the completed booking to the backend database if available
    let backendSyncedToSupabase = false;
    try {
      const saveResponse = await fetch(resolveApiUrl('/api/bookings'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify(newBooking)
      });
      const saveContentType = saveResponse.headers.get("content-type") || "";
      if (saveContentType.includes("application/json")) {
        const saveData = await saveResponse.json();
        if (saveData.success) {
          backendSyncedToSupabase = Boolean(saveData.supabaseSynced);
          console.log(`[Database Sync] Successfully saved booking ${newBooking.id} to backend.`);
        }
      }
    } catch (_) {
      // Backend not running on static host
    }

    // Direct Supabase sync fallback from client (only if backend did not already sync to Supabase)
    if (!backendSyncedToSupabase) {
      try {
        import('../lib/supabase').then(async ({ supabase, isSupabaseConfigured }) => {
          if (!isSupabaseConfigured || !supabase) return;
          try {
            const { error } = await supabase.from('bookings').upsert({
              id: newBooking.id,
              order_number: newBooking.order_number,
              pnr_number: newBooking.pnr_number,
              attraction_id: newBooking.attractionId,
              attraction_name: newBooking.attractionName,
              attraction_image_url: newBooking.attractionImageUrl,
              city: newBooking.city,
              booking_date: newBooking.bookingDate,
              tickets_count: newBooking.ticketsCount,
              total_price: newBooking.totalPrice,
              status: newBooking.status,
              child_count: newBooking.childCount,
              guest_name: newBooking.guestInfo?.name || '',
              guest_email: newBooking.guestInfo?.email || '',
              guest_phone: (newBooking.guestInfo as any)?.phone || '',
              passengers_json: JSON.stringify(newBooking.passengers || []),
              created_at: newBooking.createdAt,
              timeslot: newBooking.timeslot,
              payment_currency: newBooking.paymentCurrency,
              payment_price: newBooking.paymentPrice,
              payment_symbol: newBooking.paymentSymbol
            }, { onConflict: 'id' });
            if (error) console.warn('[Supabase Client Sync Warning]:', error.message);
            else console.log('[Supabase Client Sync]: Booking saved to Supabase successfully.');
          } catch (_) {}
        }).catch(() => {});
      } catch (_) {}
    }

    return newBooking;
  };

  const rateBooking = async (bookingId: string, rating: number): Promise<void> => {
    return new Promise((resolve, reject) => {
      const activeUser = user;
      if (!activeUser) {
        reject(new Error('No authenticated user'));
        return;
      }
      setTimeout(() => {
        const updatedBookings = bookings.map(b => 
          b.id === bookingId ? { ...b, rating } : b
        );
        safeStorageSet(window.localStorage, `tiqsey_bookings_${activeUser.id}`, JSON.stringify(updatedBookings));
        setBookings(updatedBookings);
        resolve();
      }, 300);
    });
  };

  const submitReview = async (
    bookingId: string,
    attractionId: string,
    rating: number,
    comment: string
  ): Promise<void> => {
    const activeUser = user || { id: 'anonymous', name: 'Verified Customer', email: '' };
    
    const now = new Date();
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const formattedDate = `${months[now.getMonth()]} ${now.getFullYear()}`;

    const reviewId = `rev-${Date.now()}`;
    try {
      let reviewSyncedToSupabase = false;
      try {
        const response = await fetch(resolveApiUrl('/api/reviews'), {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({
            id: reviewId,
            bookingId,
            attractionId,
            userId: activeUser.id,
            userName: activeUser.name,
            userEmail: activeUser.email,
            rating,
            comment,
            createdAt: formattedDate
          })
        });
        const contentType = response.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          const data = await response.json();
          reviewSyncedToSupabase = Boolean(data?.supabaseSynced);
        }
      } catch (_) {
        // Backend not running on static host
      }

      // Direct Supabase sync fallback for reviews (only if backend did not already sync)
      if (!reviewSyncedToSupabase) {
        try {
          import('../lib/supabase').then(async ({ supabase, isSupabaseConfigured }) => {
            if (!isSupabaseConfigured || !supabase) return;
            try {
              const { error } = await supabase.from('reviews').upsert({
                id: reviewId,
                booking_id: bookingId,
                attraction_id: attractionId,
                user_id: activeUser.id,
                user_name: activeUser.name,
                user_email: activeUser.email,
                rating: Number(rating),
                comment,
                created_at: new Date().toISOString()
              }, { onConflict: 'id' });
              if (error) console.warn('[Supabase Review Sync Warning]:', error.message);
            } catch (_) {}
          }).catch(() => {});
        } catch (_) {}
      }

      // Update local storage and state
      const updatedBookings = bookings.map(b => 
        b.id === bookingId ? { ...b, rating } : b
      );
      if (activeUser.id !== 'anonymous') {
        safeStorageSet(window.localStorage, `tiqsey_bookings_${activeUser.id}`, JSON.stringify(updatedBookings));
      }
      setBookings(updatedBookings);
    } catch (err: any) {
      console.error('Error in submitReview context method:', err);
      throw err;
    }
  };

  const cancelBooking = async (bookingId: string): Promise<void> => {
    return new Promise((resolve, reject) => {
      const activeUser = user;
      if (!activeUser) {
        reject(new Error('No authenticated user'));
        return;
      }
      setTimeout(() => {
        const updatedBookings = bookings.map(b => 
          b.id === bookingId ? { ...b, status: 'cancelled' as const } : b
        );
        safeStorageSet(window.localStorage, `tiqsey_bookings_${activeUser.id}`, JSON.stringify(updatedBookings));
        setBookings(updatedBookings);

        // Sync cancellation to backend (and fallback to direct Supabase if backend unavailable)
        fetch(resolveApiUrl(`/api/bookings/${encodeURIComponent(bookingId)}`), {
          method: 'PATCH',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({ status: 'cancelled' })
        })
          .then(async (res) => {
            const ct = res.headers.get('content-type') || '';
            if (res.ok && ct.includes('application/json')) {
              const data = await res.json().catch(() => ({}));
              if (data?.supabaseSynced) return;
            }
            const { supabase, isSupabaseConfigured } = await import('../lib/supabase');
            if (isSupabaseConfigured && supabase) {
              await supabase.from('bookings').update({ status: 'cancelled' }).eq('id', bookingId);
            }
          })
          .catch(async () => {
            try {
              const { supabase, isSupabaseConfigured } = await import('../lib/supabase');
              if (isSupabaseConfigured && supabase) {
                await supabase.from('bookings').update({ status: 'cancelled' }).eq('id', bookingId);
              }
            } catch (_) {}
          });

        resolve();
      }, 300);
    });
  };

  return (
    <AuthContext.Provider value={{ 
      user, 
      isAuthReady,
      bookings, 
      isAuthModalOpen, 
      setAuthModalOpen, 
      login,
      claimAdminSetup,
      completeAgentInvite,
      register, 
      loginWithGoogle,
      logout, 
      updateProfile,
      changePassword,
      requestPasswordReset,
      addBooking,
      rateBooking,
      submitReview,
      cancelBooking
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
