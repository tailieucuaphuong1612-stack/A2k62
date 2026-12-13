import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  ADMIN_BOOTSTRAP_EMAIL,
  OperationType,
  handleFirestoreError,
} from '../firebase';
import {
  SiteSettings,
  UserAccount,
  UserRole,
  MemberProfile,
  SeatingChart,
  EmotionPost,
  PhotoAlbum,
  PhotoMemory,
  VideoMemory,
  TimelineEvent,
  FutureLetter,
  ClassEvent,
  ToastMessage,
  NavSection,
} from '../types';
import { DEFAULT_SITE_SETTINGS, applyThemeVariables } from '../themes/themeConfig';
import {
  SAMPLE_MEMBERS,
  SAMPLE_SEATING_CHARTS,
  SAMPLE_POSTS,
  SAMPLE_ALBUMS,
  SAMPLE_PHOTOS,
  SAMPLE_VIDEOS,
  SAMPLE_TIMELINE,
  SAMPLE_FUTURE_LETTERS,
  SAMPLE_EVENTS,
} from '../data/sampleData';

interface AppContextValue {
  user: User | null;
  authReady: boolean;
  userAccount: UserAccount | null;
  role: UserRole;
  isAdmin: boolean;
  isMember: boolean;
  isDark: boolean;
  toggleDark: () => void;
  activeSection: NavSection;
  setActiveSection: (section: NavSection) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  siteSettings: SiteSettings;
  previewSettings: SiteSettings | null;
  setPreviewSettings: (s: SiteSettings | null) => void;
  saveSiteSettings: (next: Partial<SiteSettings>) => Promise<void>;
  showSampleData: boolean;
  setShowSampleData: (v: boolean) => void;
  firestoreConnected: boolean;
  loadingData: boolean;

  // Merged datasets (live Firestore + optional sample data clearly marked isSample: true)
  members: MemberProfile[];
  liveMembersCount: number;
  seatingCharts: SeatingChart[];
  posts: EmotionPost[];
  albums: PhotoAlbum[];
  photos: PhotoMemory[];
  videos: VideoMemory[];
  favoriteVideoIds: string[];
  timelineEvents: TimelineEvent[];
  futureLetters: FutureLetter[];
  classEvents: ClassEvent[];
  allUsers: UserAccount[];

  // Actions
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  joinWithClassCode: (code: string) => Promise<boolean>;
  updateUserRoleByAdmin: (targetUid: string, targetName: string, nextRole: UserRole) => Promise<void>;
  refreshAllData: () => Promise<void>;
  refreshCollection: (
    name:
      | 'members'
      | 'seatingCharts'
      | 'posts'
      | 'albums'
      | 'photos'
      | 'videos'
      | 'timelineEvents'
      | 'futureLetters'
      | 'classEvents'
      | 'favorites'
      | 'users'
  ) => Promise<void>;
  exportFullBackupJson: () => void;
  selectedMemberForModal: MemberProfile | null;
  setSelectedMemberForModal: (m: MemberProfile | null) => void;
  coverModalOpen: boolean;
  setCoverModalOpen: (v: boolean) => void;
  authModalOpen: boolean;
  setAuthModalOpen: (v: boolean) => void;

  // Toasts
  toasts: ToastMessage[];
  addToast: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const LOCAL_THEME_KEY = 'a2k62_local_settings_v1';
const LOCAL_DARK_KEY = 'a2k62_dark_mode_v1';
const LOCAL_SAMPLE_KEY = 'a2k62_show_sample_v1';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [role, setRole] = useState<UserRole>('guest');

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LOCAL_DARK_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [showSampleData, setShowSampleDataState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_SAMPLE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [globalSearch, setGlobalSearch] = useState('');
  const [firestoreConnected, setFirestoreConnected] = useState(true);
  const [loadingData, setLoadingData] = useState(true);

  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() => {
    try {
      const cached = localStorage.getItem(LOCAL_THEME_KEY);
      if (cached) {
        return { ...DEFAULT_SITE_SETTINGS, ...JSON.parse(cached) };
      }
    } catch {
      // ignore
    }
    return DEFAULT_SITE_SETTINGS;
  });

  const [previewSettings, setPreviewSettings] = useState<SiteSettings | null>(null);
  const [selectedMemberForModal, setSelectedMemberForModal] = useState<MemberProfile | null>(null);
  const [coverModalOpen, setCoverModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Live Firestore states
  const [liveMembers, setLiveMembers] = useState<MemberProfile[]>([]);
  const [liveCharts, setLiveCharts] = useState<SeatingChart[]>([]);
  const [livePosts, setLivePosts] = useState<EmotionPost[]>([]);
  const [liveAlbums, setLiveAlbums] = useState<PhotoAlbum[]>([]);
  const [livePhotos, setLivePhotos] = useState<PhotoMemory[]>([]);
  const [liveVideos, setLiveVideos] = useState<VideoMemory[]>([]);
  const [favoriteVideoIds, setFavoriteVideoIds] = useState<string[]>([]);
  const [liveTimeline, setLiveTimeline] = useState<TimelineEvent[]>([]);
  const [liveLetters, setLiveLetters] = useState<FutureLetter[]>([]);
  const [liveEvents, setLiveEvents] = useState<ClassEvent[]>([]);
  const [allUsers, setAllUsers] = useState<UserAccount[]>([]);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const setShowSampleData = useCallback((v: boolean) => {
    setShowSampleDataState(v);
    try {
      localStorage.setItem(LOCAL_SAMPLE_KEY, String(v));
    } catch {
      // ignore
    }
  }, []);

  const toggleDark = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(LOCAL_DARK_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Apply theme CSS variables and dark class whenever settings/preview/isDark change
  const effectiveSettings = previewSettings ?? siteSettings;
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    applyThemeVariables(effectiveSettings, isDark);
  }, [effectiveSettings, isDark]);

  // Check URL invite code param (?join=A2K62)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('join')) {
      setAuthModalOpen(true);
    }
  }, []);

  const isAdmin = role === 'admin';
  const isMember = role === 'member' || role === 'admin';

  // Fetch user profile & role after auth changes
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setUserAccount(null);
        setRole('guest');
        setFavoriteVideoIds([]);
        setAllUsers([]);
        setAuthReady(true);
        return;
      }

      try {
        const isBootstrappedAdmin =
          firebaseUser.emailVerified &&
          firebaseUser.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase();

        // Check /admins/{uid}
        let hasAdminDoc = false;
        try {
          const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
          hasAdminDoc = adminSnap.exists();
        } catch {
          hasAdminDoc = false;
        }

        const userRef = doc(db, 'users', firebaseUser.uid);
        const userSnap = await getDoc(userRef);

        if (userSnap.exists()) {
          const data = userSnap.data() as UserAccount;
          const resolvedRole: UserRole =
            isBootstrappedAdmin || hasAdminDoc ? 'admin' : data.role;
          setUserAccount({ ...data, role: resolvedRole });
          setRole(resolvedRole);
        } else {
          const initialRole: UserRole = isBootstrappedAdmin || hasAdminDoc ? 'admin' : 'guest';
          const newAccount: UserAccount = {
            uid: firebaseUser.uid,
            displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Thành viên A2K62',
            photoUrl: firebaseUser.photoURL || '',
            role: initialRole,
            joinedWithCode: initialRole === 'admin',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (firebaseUser.emailVerified) {
            await setDoc(userRef, newAccount);
          }
          setUserAccount(newAccount);
          setRole(initialRole);
        }
      } catch (err) {
        console.error('Auth profile sync error:', err);
        setRole('guest');
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, []);

  // Load site settings from Firestore
  const loadSiteSettings = useCallback(async () => {
    try {
      const snap = await getDoc(doc(db, 'settings', 'site'));
      if (snap.exists()) {
        const remote = snap.data() as Partial<SiteSettings>;
        const merged = { ...DEFAULT_SITE_SETTINGS, ...remote };
        setSiteSettings(merged);
        try {
          localStorage.setItem(LOCAL_THEME_KEY, JSON.stringify(merged));
        } catch {
          // ignore
        }
      }
      setFirestoreConnected(true);
    } catch {
      setFirestoreConnected(false);
    }
  }, []);

  // Individual collection loader (quota-efficient, security-rule-compliant queries)
  const refreshCollection = useCallback(
    async (
      name:
        | 'members'
        | 'seatingCharts'
        | 'posts'
        | 'albums'
        | 'photos'
        | 'videos'
        | 'timelineEvents'
        | 'futureLetters'
        | 'classEvents'
        | 'favorites'
        | 'users'
    ) => {
      const canSeePrivateClass = role === 'admin' || role === 'member';
      const buildScopedQuery = (colName: string, maxDocs = 80) => {
        const ref = collection(db, colName);
        return canSeePrivateClass
          ? query(ref, limit(maxDocs))
          : query(ref, where('isPublic', '==', true), limit(maxDocs));
      };

      try {
        if (name === 'members') {
          const snap = await getDocs(buildScopedQuery('members', 100));
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<MemberProfile, 'id'>), isSample: false }))
            .sort((a, b) => (a.orderIndex ?? 999) - (b.orderIndex ?? 999));
          setLiveMembers(list);
        } else if (name === 'seatingCharts') {
          const snap = await getDocs(buildScopedQuery('seatingCharts', 30));
          setLiveCharts(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SeatingChart, 'id'>), isSample: false }))
          );
        } else if (name === 'posts') {
          const snap = await getDocs(buildScopedQuery('posts', 60));
          const list = snap.docs
            .map((d) => {
              const raw = d.data() as Omit<EmotionPost, 'id'> & { createdAt?: { toDate?: () => Date } };
              const dateLabel = raw.createdAt?.toDate
                ? raw.createdAt.toDate().toLocaleDateString('vi-VN')
                : 'Vừa đăng';
              return { id: d.id, ...raw, createdDateLabel: dateLabel, isSample: false };
            })
            .sort((a, b) => Number(b.isPinned) - Number(a.isPinned));
          setLivePosts(list);
        } else if (name === 'albums') {
          const snap = await getDocs(buildScopedQuery('albums', 40));
          setLiveAlbums(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PhotoAlbum, 'id'>), isSample: false }))
          );
        } else if (name === 'photos') {
          const snap = await getDocs(buildScopedQuery('photos', 100));
          setLivePhotos(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PhotoMemory, 'id'>), isSample: false }))
          );
        } else if (name === 'videos') {
          const snap = await getDocs(buildScopedQuery('videos', 50));
          setLiveVideos(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoMemory, 'id'>), isSample: false }))
          );
        } else if (name === 'timelineEvents') {
          const snap = await getDocs(buildScopedQuery('timelineEvents', 60));
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<TimelineEvent, 'id'>), isSample: false }))
            .sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || ''));
          setLiveTimeline(list);
        } else if (name === 'futureLetters') {
          if (!user || !user.emailVerified) {
            setLiveLetters([]);
            return;
          }
          const combined = new Map<string, FutureLetter>();
          const mapDoc = (d: { id: string; data: () => Record<string, unknown> }): FutureLetter => {
            const raw = d.data();
            const openAtObj = raw.openAt as { toMillis?: () => number } | undefined;
            const openAtMs = openAtObj?.toMillis
              ? openAtObj.toMillis()
              : new Date(String(raw.openDate || '2026-01-01')).getTime();
            return {
              id: d.id,
              authorUid: String(raw.authorUid || ''),
              authorName: String(raw.authorName || ''),
              recipientType: (raw.recipientType as FutureLetter['recipientType']) || 'self',
              recipientName: String(raw.recipientName || ''),
              title: String(raw.title || ''),
              openDate: String(raw.openDate || ''),
              openAtMs,
              visibility: (raw.visibility as 'private' | 'class') || 'private',
              hasImage: Boolean(raw.hasImage),
              createdAt: raw.createdAt,
              isSample: false,
            };
          };
          // Own letters
          const ownSnap = await getDocs(
            query(collection(db, 'futureLetters'), where('authorUid', '==', user.uid), limit(40))
          );
          ownSnap.docs.forEach((d) => combined.set(d.id, mapDoc(d)));
          // Class-shared letters (if class member)
          if (canSeePrivateClass) {
            const classSnap = await getDocs(
              query(collection(db, 'futureLetters'), where('visibility', '==', 'class'), limit(50))
            );
            classSnap.docs.forEach((d) => combined.set(d.id, mapDoc(d)));
          }
          setLiveLetters(
            Array.from(combined.values()).sort((a, b) => a.openAtMs - b.openAtMs)
          );
        } else if (name === 'classEvents') {
          const snap = await getDocs(buildScopedQuery('classEvents', 60));
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ClassEvent, 'id'>), isSample: false }))
            .sort((a, b) => (a.eventDate || '').localeCompare(b.eventDate || ''));
          setLiveEvents(list);
        } else if (name === 'favorites') {
          if (!user) {
            setFavoriteVideoIds([]);
            return;
          }
          const snap = await getDocs(query(collection(db, 'users', user.uid, 'favorites'), limit(60)));
          setFavoriteVideoIds(snap.docs.map((d) => d.id));
        } else if (name === 'users') {
          if (role !== 'admin') {
            setAllUsers([]);
            return;
          }
          const snap = await getDocs(query(collection(db, 'users'), limit(100)));
          setAllUsers(snap.docs.map((d) => d.data() as UserAccount));
        }
      } catch (err) {
        console.warn(`Unable to refresh ${name}:`, err);
      }
    },
    [role, user]
  );

  const refreshAllData = useCallback(async () => {
    setLoadingData(true);
    await loadSiteSettings();
    await Promise.all([
      refreshCollection('members'),
      refreshCollection('seatingCharts'),
      refreshCollection('posts'),
      refreshCollection('albums'),
      refreshCollection('photos'),
      refreshCollection('videos'),
      refreshCollection('timelineEvents'),
      refreshCollection('futureLetters'),
      refreshCollection('classEvents'),
      refreshCollection('favorites'),
      refreshCollection('users'),
    ]);
    setLoadingData(false);
  }, [loadSiteSettings, refreshCollection]);

  useEffect(() => {
    if (!authReady) return;
    void refreshAllData();
  }, [authReady, role, user?.uid, refreshAllData]);

  // Actions
  const loginWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      addToast('success', 'Đăng nhập thành công! Chào mừng bạn trở lại ngôi nhà A2K62.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể đăng nhập bằng Google.';
      if (!msg.includes('popup-closed-by-user')) {
        addToast('error', 'Đăng nhập không thành công. Vui lòng cho phép cửa sổ bật lên và thử lại.');
      }
    }
  }, [addToast]);

  const logout = useCallback(async () => {
    await signOut(auth);
    addToast('info', 'Bạn đã đăng xuất khỏi tài khoản.');
  }, [addToast]);

  const joinWithClassCode = useCallback(
    async (code: string): Promise<boolean> => {
      if (!user) {
        addToast('error', 'Vui lòng đăng nhập bằng Google trước khi nhập mã lớp.');
        return false;
      }
      const expected = (siteSettings.inviteCode || 'A2K62').trim().toUpperCase();
      if (code.trim().toUpperCase() !== expected) {
        addToast('error', `Mã lớp chưa chính xác. Gợi ý: nhập mã lớp ${expected}.`);
        return false;
      }
      if (role === 'admin' || role === 'member') {
        addToast('info', 'Tài khoản của bạn đã là thành viên chính thức của lớp A2K62.');
        return true;
      }
      const path = `users/${user.uid}`;
      try {
        const userRef = doc(db, 'users', user.uid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          await updateDoc(userRef, {
            role: 'member',
            joinedWithCode: true,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(userRef, {
            uid: user.uid,
            displayName: user.displayName || 'Thành viên A2K62',
            photoUrl: user.photoURL || '',
            role: 'member',
            joinedWithCode: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        setRole('member');
        setUserAccount((prev) =>
          prev
            ? { ...prev, role: 'member', joinedWithCode: true }
            : {
                uid: user.uid,
                displayName: user.displayName || 'Thành viên A2K62',
                photoUrl: user.photoURL || '',
                role: 'member',
                joinedWithCode: true,
              }
        );
        addToast('success', 'Chào mừng thành viên chính thức của tập thể A2K62!');
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [user, siteSettings.inviteCode, role, addToast]
  );

  const updateUserRoleByAdmin = useCallback(
    async (targetUid: string, targetName: string, nextRole: UserRole) => {
      if (!isAdmin || !user) return;
      const userPath = `users/${targetUid}`;
      try {
        await updateDoc(doc(db, 'users', targetUid), {
          role: nextRole,
          updatedAt: serverTimestamp(),
        });
        if (nextRole === 'admin') {
          await setDoc(doc(db, 'admins', targetUid), {
            uid: targetUid,
            displayName: targetName,
            grantedBy: user.uid,
            createdAt: serverTimestamp(),
          });
        } else {
          try {
            await deleteDoc(doc(db, 'admins', targetUid));
          } catch {
            // Admin doc may not exist
          }
        }
        await refreshCollection('users');
        addToast('success', `Đã cập nhật vai trò của ${targetName} thành ${nextRole}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      }
    },
    [isAdmin, user, refreshCollection, addToast]
  );

  const saveSiteSettings = useCallback(
    async (partial: Partial<SiteSettings>) => {
      const next: SiteSettings = { ...siteSettings, ...partial };
      setSiteSettings(next);
      setPreviewSettings(null);
      try {
        localStorage.setItem(LOCAL_THEME_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }

      if (isAdmin && user) {
        const path = 'settings/site';
        try {
          const payload = {
            themeId: next.themeId,
            customBgColor: next.customBgColor || '',
            customTextColor: next.customTextColor || '',
            customAccentColor: next.customAccentColor || '',
            decorativeEffect: next.decorativeEffect || 'none',
            backgroundPattern: next.backgroundPattern || 'none',
            coverUrl: next.coverUrl,
            previousCoverUrl: next.previousCoverUrl || '',
            coverZoom: Number(next.coverZoom) || 1,
            coverPosX: Number(next.coverPosX ?? 50),
            coverPosY: Number(next.coverPosY ?? 50),
            classGroupPhotoUrl: next.classGroupPhotoUrl || '',
            openingDate: next.openingDate || '2023-09-05',
            slogan: next.slogan || DEFAULT_SITE_SETTINGS.slogan,
            allowAnonymousPosts: Boolean(next.allowAnonymousPosts),
            inviteCode: next.inviteCode || 'A2K62',
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          };
          await setDoc(doc(db, 'settings', 'site'), payload);
          addToast('success', 'Đã lưu giao diện và cấu hình trang lên máy chủ cho toàn lớp.');
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, path);
        }
      } else {
        addToast(
          'info',
          'Đã lưu tùy chọn giao diện trên thiết bị của bạn. Chỉ Quản trị viên mới có thể áp dụng mặc định cho cả lớp.'
        );
      }
    },
    [siteSettings, isAdmin, user, addToast]
  );

  // Merge live + sample (with clear isSample tag so live always appears first)
  const members = useMemo(
    () => (showSampleData ? [...liveMembers, ...SAMPLE_MEMBERS] : liveMembers),
    [liveMembers, showSampleData]
  );
  const seatingCharts = useMemo(
    () => (showSampleData ? [...liveCharts, ...SAMPLE_SEATING_CHARTS] : liveCharts),
    [liveCharts, showSampleData]
  );
  const posts = useMemo(
    () => (showSampleData ? [...livePosts, ...SAMPLE_POSTS] : livePosts),
    [livePosts, showSampleData]
  );
  const albums = useMemo(
    () => (showSampleData ? [...liveAlbums, ...SAMPLE_ALBUMS] : liveAlbums),
    [liveAlbums, showSampleData]
  );
  const photos = useMemo(
    () => (showSampleData ? [...livePhotos, ...SAMPLE_PHOTOS] : livePhotos),
    [livePhotos, showSampleData]
  );
  const videos = useMemo(
    () => (showSampleData ? [...liveVideos, ...SAMPLE_VIDEOS] : liveVideos),
    [liveVideos, showSampleData]
  );
  const timelineEvents = useMemo(
    () => (showSampleData ? [...liveTimeline, ...SAMPLE_TIMELINE] : liveTimeline),
    [liveTimeline, showSampleData]
  );
  const futureLetters = useMemo(
    () => (showSampleData ? [...liveLetters, ...SAMPLE_FUTURE_LETTERS] : liveLetters),
    [liveLetters, showSampleData]
  );
  const classEvents = useMemo(
    () => (showSampleData ? [...liveEvents, ...SAMPLE_EVENTS] : liveEvents),
    [liveEvents, showSampleData]
  );

  const exportFullBackupJson = useCallback(() => {
    const backup = {
      exportedAt: new Date().toISOString(),
      project: 'A2K62 – THANH XUÂN CỦA CHÚNG TA',
      siteSettings,
      liveData: {
        members: liveMembers,
        seatingCharts: liveCharts,
        posts: livePosts,
        albums: liveAlbums,
        photos: livePhotos,
        videos: liveVideos,
        timelineEvents: liveTimeline,
        futureLetters: liveLetters,
        classEvents: liveEvents,
      },
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `A2K62_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    addToast('success', 'Đã tải xuống tệp sao lưu toàn bộ dữ liệu A2K62 (.json).');
  }, [
    siteSettings,
    liveMembers,
    liveCharts,
    livePosts,
    liveAlbums,
    livePhotos,
    liveVideos,
    liveTimeline,
    liveLetters,
    liveEvents,
    addToast,
  ]);

  const value: AppContextValue = {
    user,
    authReady,
    userAccount,
    role,
    isAdmin,
    isMember,
    isDark,
    toggleDark,
    activeSection,
    setActiveSection,
    globalSearch,
    setGlobalSearch,
    siteSettings,
    previewSettings,
    setPreviewSettings,
    saveSiteSettings,
    showSampleData,
    setShowSampleData,
    firestoreConnected,
    loadingData,
    members,
    liveMembersCount: liveMembers.length,
    seatingCharts,
    posts,
    albums,
    photos,
    videos,
    favoriteVideoIds,
    timelineEvents,
    futureLetters,
    classEvents,
    allUsers,
    loginWithGoogle,
    logout,
    joinWithClassCode,
    updateUserRoleByAdmin,
    refreshAllData,
    refreshCollection,
    exportFullBackupJson,
    selectedMemberForModal,
    setSelectedMemberForModal,
    coverModalOpen,
    setCoverModalOpen,
    authModalOpen,
    setAuthModalOpen,
    toasts,
    addToast,
    dismissToast,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
