import React, { useCallback, useEffect, useState } from 'react';
import {
  ClipboardPlus,
  History,
  LogIn,
  LogOut,
  Package,
  Stethoscope,
  UserCog,
  Wrench,
  X,
} from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DoctorsView, ProductsView } from './components/DoctorsProductsView';
import { FieldProfileModal } from './components/FieldProfileModal';
import { HistoryView } from './components/HistoryView';
import { HomeView } from './components/HomeView';
import { KitBuilderView } from './components/KitBuilderView';
import { OfflineBanner, PWAInstallButton } from './components/PWAControls';
import { RxSubmitView } from './components/RxSubmitView';
import {
  auth,
  db,
  formatFriendlyError,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import {
  DEFAULT_CONFIG,
  DEFAULT_PRODUCTS,
  formatDoctorCategory,
  formatTodayIso,
  getRoleLabel,
  isAdminEmail,
  LIMITS,
  makeSafeDocId,
  parseFieldCode,
  type AiVerifyStatus,
  type AppTab,
  type Doctor,
  type FieldRole,
  type Lang,
  type MainDoctorCategory,
  type ParsedFieldCode,
  type Product,
  type RxSubmission,
  type SilvaConfig,
} from './types/silva';

const LOGO_SRC = '/assets/aistudio/Gemini_Generated_Image_6aa8ebeae6afe7e1_187fc40b.jpeg';
const SIGNIN_BG_SRC = '/src/assets/images/silva_rx_sign_in_bg_1797853418837.jpg';
const MPO_STORAGE_KEY = 'silva_rx_mpo_name';
const CODE_STORAGE_KEY = 'silva_rx_field_code';
const PHONE_STORAGE_KEY = 'silva_rx_phone';
const LANG_STORAGE_KEY = 'silva_rx_lang';
const CHECKLIST_STORAGE_KEY = 'silva_rx_checklist_local';

function readLocalChecklist(): string[] {
  try {
    const raw = localStorage.getItem(CHECKLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => {
    try {
      return localStorage.getItem(LANG_STORAGE_KEY) === 'en' ? 'en' : 'bn';
    } catch {
      return 'bn';
    }
  });
  const [tab, setTab] = useState<AppTab>('submit');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showSignInModal, setShowSignInModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileRequired, setProfileRequired] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [dataError, setDataError] = useState<string | null>(null);

  const [config, setConfig] = useState<SilvaConfig>(DEFAULT_CONFIG);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [submissions, setSubmissions] = useState<RxSubmission[]>([]);
  const [checkedStepIds, setCheckedStepIds] = useState<string[]>(readLocalChecklist);
  const [defaultMpoName, setDefaultMpoName] = useState<string>(() => {
    try {
      return localStorage.getItem(MPO_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [defaultFieldCode, setDefaultFieldCode] = useState<string>(() => {
    try {
      return localStorage.getItem(CODE_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [defaultPhone, setDefaultPhone] = useState<string>(() => {
    try {
      return localStorage.getItem(PHONE_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [defaultPhotoUrl, setDefaultPhotoUrl] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [defaultTerritory, setDefaultTerritory] = useState('');

  useEffect(() => {
    testConnection();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser && !defaultMpoName && nextUser.displayName) {
        setDefaultMpoName(nextUser.displayName.slice(0, LIMITS.MPO_NAME_MAX));
      }
      if (!nextUser) {
        setIsAdmin(false);
        setProfileRequired(false);
        setShowProfileModal(false);
        setDefaultPhotoUrl('');
        setAvatarFailed(false);
        setDoctors([]);
        setProducts([]);
        setSubmissions([]);
      } else {
        const gPhoto = nextUser.photoURL && nextUser.photoURL.startsWith('https://')
          ? nextUser.photoURL.slice(0, LIMITS.PHOTO_URL_MAX)
          : '';
        setDefaultPhotoUrl(gPhoto);
        setAvatarFailed(false);
        if (nextUser.phoneNumber) {
          setDefaultPhone((prev) => prev || nextUser.phoneNumber!.slice(0, LIMITS.PHONE_MAX));
        }
      }
    });
    return unsub;
  }, [defaultMpoName]);

  const loadWorkspaceData = useCallback(async (activeUser: User) => {
    setDataError(null);
    const emailIsBootstrappedAdmin =
      isAdminEmail(activeUser.email) && activeUser.emailVerified;

    let adminFlag = emailIsBootstrappedAdmin;
    if (!adminFlag) {
      try {
        const adminDoc = await getDoc(doc(db, 'admins', activeUser.uid));
        adminFlag = adminDoc.exists();
      } catch {
        adminFlag = false;
      }
    }
    setIsAdmin(adminFlag);

    // Load shared config
    try {
      const cfgSnap = await getDoc(doc(db, 'config', 'silvaRx'));
      if (cfgSnap.exists()) {
        const d = cfgSnap.data() as Partial<SilvaConfig>;
        setConfig({
          ...DEFAULT_CONFIG,
          ...d,
          sheetId: d.sheetId?.trim() || DEFAULT_CONFIG.sheetId,
          folderId: d.folderId?.trim() || DEFAULT_CONFIG.folderId,
          appName:
            !d.appName || d.appName.trim() === 'Silva Rx'
              ? DEFAULT_CONFIG.appName
              : d.appName,
          categories:
            Array.isArray(d.categories) && d.categories.length > 0
              ? d.categories
              : DEFAULT_CONFIG.categories,
          subCategories:
            Array.isArray(d.subCategories) && d.subCategories.length > 0
              ? d.subCategories
              : DEFAULT_CONFIG.subCategories,
          defaultProducts:
            Array.isArray(d.defaultProducts) && d.defaultProducts.length > 0
              ? d.defaultProducts
              : DEFAULT_CONFIG.defaultProducts,
        });
      }
    } catch (err) {
      console.warn('Config load skipped:', err);
    }

    // Load checklist
    try {
      const chkSnap = await getDoc(doc(db, 'kitChecklists', activeUser.uid));
      if (chkSnap.exists()) {
        const data = chkSnap.data();
        if (Array.isArray(data.checkedStepIds)) {
          setCheckedStepIds(data.checkedStepIds.filter((s): s is string => typeof s === 'string'));
        }
      }
    } catch {
      // ignore optional checklist read failure
    }

    // Load private officer profile — enforce code + phone onboarding if missing
    try {
      const gPhoto = activeUser.photoURL && activeUser.photoURL.startsWith('https://')
        ? activeUser.photoURL.slice(0, LIMITS.PHOTO_URL_MAX)
        : '';
      const profSnap = await getDoc(doc(db, 'users', activeUser.uid, 'private', 'profile'));
      if (profSnap.exists()) {
        const p = profSnap.data();
        if (typeof p.mpoName === 'string' && p.mpoName) {
          setDefaultMpoName(p.mpoName);
        }
        if (typeof p.territory === 'string') {
          setDefaultTerritory(p.territory);
        }
        const savedPhone = typeof p.phone === 'string' ? p.phone.trim() : (activeUser.phoneNumber || '');
        if (savedPhone) setDefaultPhone(savedPhone);
        const savedPhoto = typeof p.photoUrl === 'string' && p.photoUrl.startsWith('https://')
          ? p.photoUrl
          : gPhoto;
        if (savedPhoto) {
          setDefaultPhotoUrl(savedPhoto);
          setAvatarFailed(false);
        }
        const savedCode = typeof p.fieldCode === 'string' ? p.fieldCode : '';
        if (savedCode && parseFieldCode(savedCode).valid && savedPhone.replace(/\D/g, '').length >= 7) {
          setDefaultFieldCode(savedCode);
          setProfileRequired(false);
        } else {
          if (savedCode && parseFieldCode(savedCode).valid) {
            setDefaultFieldCode(savedCode);
          }
          setProfileRequired(true);
          setShowProfileModal(true);
        }
      } else {
        if (gPhoto) setDefaultPhotoUrl(gPhoto);
        if (activeUser.phoneNumber) setDefaultPhone(activeUser.phoneNumber.slice(0, LIMITS.PHONE_MAX));
        setProfileRequired(true);
        setShowProfileModal(true);
      }
    } catch {
      // ignore profile read failure
    }

    // Load shared Doctors
    try {
      const dq = query(collection(db, 'doctors'), where('scope', '==', 'shared'), limit(250));
      const dSnap = await getDocs(dq);
      const list = dSnap.docs.map((snap) => ({
        id: snap.id,
        ...(snap.data() as Omit<Doctor, 'id'>),
      }));
      list.sort((a, b) => a.name.localeCompare(b.name));
      setDoctors(list);
    } catch (err) {
      setDataError(formatFriendlyError(err, lang));
      handleFirestoreError(err, OperationType.LIST, 'doctors');
    }

    // Load shared Products
    try {
      const pq = query(collection(db, 'products'), where('scope', '==', 'shared'), limit(150));
      const pSnap = await getDocs(pq);
      const list = pSnap.docs.map((snap) => ({
        id: snap.id,
        ...(snap.data() as Omit<Product, 'id'>),
      }));
      list.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
      setProducts(list);
    } catch (err) {
      console.warn('Products load error:', err);
    }

    // Load Rx Submissions (admin gets all, officers get own)
    try {
      const sq = adminFlag
        ? query(collection(db, 'rxSubmissions'), limit(200))
        : query(
            collection(db, 'rxSubmissions'),
            where('submittedByUid', '==', activeUser.uid),
            limit(200),
          );
      const sSnap = await getDocs(sq);
      const list = sSnap.docs.map((snap) => ({
        id: snap.id,
        ...(snap.data() as Omit<RxSubmission, 'id'>),
      }));
      list.sort((a, b) => b.rxDate.localeCompare(a.rxDate) || b.id.localeCompare(a.id));
      setSubmissions(list);
    } catch (err) {
      setDataError(formatFriendlyError(err, lang));
    }
  }, [lang]);

  useEffect(() => {
    if (authReady && user) {
      loadWorkspaceData(user).catch((err) => {
        setDataError(formatFriendlyError(err, lang));
      });
    }
  }, [authReady, user, loadWorkspaceData, lang]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setShowSignInModal(false);
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      if (!raw.includes('popup-closed-by-user')) {
        setAuthError(
          lang === 'bn'
            ? 'Google সাইন-ইন সম্পন্ন হয়নি। আবার চেষ্টা করুন।'
            : 'Google Sign-In did not complete. Please try again.',
        );
      }
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleSaveFieldProfile = async (payload: {
    mpoName: string;
    parsed: ParsedFieldCode;
    phone: string;
    territory: string;
  }) => {
    if (!user) return;
    const safePhoto =
      (user.photoURL && user.photoURL.startsWith('https://') ? user.photoURL : defaultPhotoUrl)
        .slice(0, LIMITS.PHOTO_URL_MAX);
    const cleanPhone = payload.phone.trim().slice(0, LIMITS.PHONE_MAX);
    try {
      await setDoc(doc(db, 'users', user.uid, 'private', 'profile'), {
        ownerId: user.uid,
        mpoName: payload.mpoName,
        fieldCode: payload.parsed.normalized,
        zoneCode: payload.parsed.zoneCode,
        managerCode: payload.parsed.managerCode,
        role: payload.parsed.role,
        phone: cleanPhone,
        photoUrl: safePhoto.startsWith('https://') ? safePhoto : '',
        territory: payload.territory,
        email: (user.email || '').slice(0, 120),
        updatedAt: serverTimestamp(),
      });
      setDefaultMpoName(payload.mpoName);
      setDefaultFieldCode(payload.parsed.normalized);
      setDefaultPhone(cleanPhone);
      setDefaultPhotoUrl(safePhoto.startsWith('https://') ? safePhoto : '');
      setDefaultTerritory(payload.territory);
      setProfileRequired(false);
      try {
        localStorage.setItem(MPO_STORAGE_KEY, payload.mpoName);
        localStorage.setItem(CODE_STORAGE_KEY, payload.parsed.normalized);
        localStorage.setItem(PHONE_STORAGE_KEY, cleanPhone);
      } catch {
        // ignore
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private/profile`);
    }
  };

  const handleCheckDuplicateHash = useCallback(
    async (hash: string): Promise<{ duplicate: boolean; monthFolder?: string; fileName?: string }> => {
      if (!user) return { duplicate: false };
      const localMatch = submissions.find((s) => s.photoHash === hash);
      if (localMatch) {
        return { duplicate: true, monthFolder: localMatch.monthFolder, fileName: localMatch.photoFileName };
      }
      try {
        const snap = await getDoc(doc(db, 'rxHashes', hash));
        if (snap.exists()) {
          const data = snap.data();
          return {
            duplicate: true,
            monthFolder: typeof data.monthFolder === 'string' ? data.monthFolder : undefined,
            fileName: typeof data.photoFileName === 'string' ? data.photoFileName : undefined,
          };
        }
        return { duplicate: false };
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `rxHashes/${hash}`);
      }
    },
    [user, submissions],
  );

  const handleSubmitRx = async (payload: {
    mpoName: string;
    fieldCode: string;
    zoneCode: string;
    managerCode: string;
    role: FieldRole;
    doctorId: string;
    doctorName: string;
    isNewDoctor: boolean;
    mainCategory: MainDoctorCategory;
    subCategory: string;
    category: string;
    rxDate: string;
    monthFolder: string;
    photoFileName: string;
    photoHash: string;
    photoDHash?: string;
    photoSizeKb: number;
    photoMime: string;
    photoPreviewDataUrl: string;
    products: string[];
    notes: string;
    locationLat?: number;
    locationLng?: number;
    locationAccuracy?: number;
    locationText?: string;
    aiStatus?: AiVerifyStatus;
    aiFlags?: string[];
    aiNote?: string;
    aiIsPrescription?: boolean;
    aiHasHeader?: boolean;
    aiHasSeal?: boolean;
    aiHasSignature?: boolean;
    similarWarning?: boolean;
  }) => {
    if (!user) {
      setShowSignInModal(true);
      return;
    }

    try {
      localStorage.setItem(MPO_STORAGE_KEY, payload.mpoName);
      localStorage.setItem(CODE_STORAGE_KEY, payload.fieldCode);
    } catch {
      // ignore
    }
    setDefaultMpoName(payload.mpoName);
    setDefaultFieldCode(payload.fieldCode);

    const hashRef = doc(db, 'rxHashes', payload.photoHash);
    let hashExists = false;
    try {
      const hashSnap = await getDoc(hashRef);
      hashExists = hashSnap.exists();
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `rxHashes/${payload.photoHash}`);
    }

    if (hashExists && config.blockDuplicatePhoto) {
      throw new Error(
        lang === 'bn'
          ? 'এই Rx ছবিটি আগেই জমা দেওয়া হয়েছে।'
          : 'This exact Rx photo has already been submitted.',
      );
    }

    const batch = writeBatch(db);
    let doctorId = payload.doctorId;

    if (payload.isNewDoctor) {
      doctorId = makeSafeDocId('doc');
      const doctorRef = doc(db, 'doctors', doctorId);
      batch.set(doctorRef, {
        name: payload.doctorName,
        nameLower: payload.doctorName.toLowerCase(),
        category: payload.category,
        mainCategory: payload.mainCategory,
        subCategory: payload.subCategory,
        addedByMpo: payload.mpoName,
        addedByCode: payload.fieldCode,
        addedByUid: user.uid,
        addedDate: formatTodayIso(),
        scope: 'shared',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (!hashExists) {
      batch.set(hashRef, {
        photoHash: payload.photoHash,
        monthFolder: payload.monthFolder,
        photoFileName: payload.photoFileName,
        submittedByUid: user.uid,
        createdAt: serverTimestamp(),
      });
    }

    const hasGps =
      typeof payload.locationLat === 'number' &&
      Number.isFinite(payload.locationLat) &&
      payload.locationLat >= -90 &&
      payload.locationLat <= 90 &&
      typeof payload.locationLng === 'number' &&
      Number.isFinite(payload.locationLng) &&
      payload.locationLng >= -180 &&
      payload.locationLng <= 180;
    const hasAccuracy =
      hasGps &&
      typeof payload.locationAccuracy === 'number' &&
      Number.isFinite(payload.locationAccuracy) &&
      payload.locationAccuracy >= 0 &&
      payload.locationAccuracy <= 100000;
    const cleanLocationText = (payload.locationText || '').trim().slice(0, LIMITS.LOCATION_TEXT_MAX);
    const cleanDHash =
      payload.photoDHash && /^[a-f0-9]{16}$/.test(payload.photoDHash)
        ? payload.photoDHash
        : '';
    const cleanAiStatus: AiVerifyStatus | undefined =
      payload.aiStatus === 'ok' || payload.aiStatus === 'warning' || payload.aiStatus === 'unverified'
        ? payload.aiStatus
        : undefined;
    const cleanAiFlags = Array.isArray(payload.aiFlags)
      ? payload.aiFlags.filter((f): f is string => typeof f === 'string' && f.length > 0).slice(0, LIMITS.AI_FLAGS_MAX)
      : undefined;
    const cleanAiNote = (payload.aiNote || '').trim().slice(0, LIMITS.AI_NOTE_MAX);

    const subId = makeSafeDocId('rx');
    const subRef = doc(db, 'rxSubmissions', subId);
    const aiFields = {
      ...(cleanDHash ? { photoDHash: cleanDHash } : {}),
      ...(cleanAiStatus ? { aiStatus: cleanAiStatus } : {}),
      ...(cleanAiFlags ? { aiFlags: cleanAiFlags } : {}),
      ...(cleanAiNote ? { aiNote: cleanAiNote } : {}),
      ...(typeof payload.aiIsPrescription === 'boolean' ? { aiIsPrescription: payload.aiIsPrescription } : {}),
      ...(typeof payload.aiHasHeader === 'boolean' ? { aiHasHeader: payload.aiHasHeader } : {}),
      ...(typeof payload.aiHasSeal === 'boolean' ? { aiHasSeal: payload.aiHasSeal } : {}),
      ...(typeof payload.aiHasSignature === 'boolean' ? { aiHasSignature: payload.aiHasSignature } : {}),
      ...(typeof payload.similarWarning === 'boolean' ? { similarWarning: payload.similarWarning } : {}),
    };

    batch.set(subRef, {
      mpoName: payload.mpoName,
      fieldCode: payload.fieldCode,
      zoneCode: payload.zoneCode,
      managerCode: payload.managerCode,
      role: payload.role,
      doctorId,
      doctorName: payload.doctorName,
      category: payload.category,
      mainCategory: payload.mainCategory,
      subCategory: payload.subCategory,
      rxDate: payload.rxDate,
      monthFolder: payload.monthFolder,
      photoFileName: payload.photoFileName,
      photoHash: payload.photoHash,
      photoSizeKb: payload.photoSizeKb,
      photoMime: payload.photoMime,
      products: payload.products,
      notes: payload.notes,
      ...(hasGps ? { locationLat: payload.locationLat, locationLng: payload.locationLng } : {}),
      ...(hasAccuracy ? { locationAccuracy: payload.locationAccuracy } : {}),
      ...(cleanLocationText ? { locationText: cleanLocationText } : {}),
      ...aiFields,
      submittedByUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const safePhoto =
      (user.photoURL && user.photoURL.startsWith('https://') ? user.photoURL : defaultPhotoUrl)
        .slice(0, LIMITS.PHOTO_URL_MAX);
    const profRef = doc(db, 'users', user.uid, 'private', 'profile');
    batch.set(profRef, {
      ownerId: user.uid,
      mpoName: payload.mpoName,
      fieldCode: payload.fieldCode,
      zoneCode: payload.zoneCode,
      managerCode: payload.managerCode,
      role: payload.role,
      phone: defaultPhone.slice(0, LIMITS.PHONE_MAX),
      photoUrl: safePhoto.startsWith('https://') ? safePhoto : '',
      territory: defaultTerritory,
      email: (user.email || '').slice(0, 120),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'rxSubmissions');
    }

    if (payload.isNewDoctor) {
      setDoctors((prev) =>
        [
          ...prev,
          {
            id: doctorId,
            name: payload.doctorName,
            nameLower: payload.doctorName.toLowerCase(),
            category: payload.category,
            mainCategory: payload.mainCategory,
            subCategory: payload.subCategory,
            addedByMpo: payload.mpoName,
            addedByCode: payload.fieldCode,
            addedByUid: user.uid,
            addedDate: formatTodayIso(),
            scope: 'shared' as const,
          },
        ].sort((a, b) => a.name.localeCompare(b.name)),
      );
    }

    setSubmissions((prev) => [
      {
        id: subId,
        mpoName: payload.mpoName,
        fieldCode: payload.fieldCode,
        zoneCode: payload.zoneCode,
        managerCode: payload.managerCode,
        role: payload.role,
        doctorId,
        doctorName: payload.doctorName,
        category: payload.category,
        mainCategory: payload.mainCategory,
        subCategory: payload.subCategory,
        rxDate: payload.rxDate,
        monthFolder: payload.monthFolder,
        photoFileName: payload.photoFileName,
        photoHash: payload.photoHash,
        photoSizeKb: payload.photoSizeKb,
        photoMime: payload.photoMime,
        products: payload.products,
        notes: payload.notes,
        ...(hasGps ? { locationLat: payload.locationLat, locationLng: payload.locationLng } : {}),
        ...(hasAccuracy ? { locationAccuracy: payload.locationAccuracy } : {}),
        ...(cleanLocationText ? { locationText: cleanLocationText } : {}),
        ...aiFields,
        submittedByUid: user.uid,
      },
      ...prev,
    ]);
  };

  const handleDeleteSubmission = async (item: RxSubmission) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'rxSubmissions', item.id));
      setSubmissions((prev) => prev.filter((s) => s.id !== item.id));
    } catch (err) {
      setDataError(formatFriendlyError(err, lang));
      handleFirestoreError(err, OperationType.DELETE, `rxSubmissions/${item.id}`);
    }
  };

  const handleAddDoctor = async (
    name: string,
    mainCategory: MainDoctorCategory,
    subCategory: string,
    mpoName: string,
    fieldCode: string,
  ) => {
    if (!user) return;
    const cleanLower = name.toLowerCase();
    if (doctors.some((d) => d.nameLower === cleanLower)) {
      throw new Error(lang === 'bn' ? 'এই ডাক্তার ইতোমধ্যে তালিকায় আছেন।' : 'Doctor already exists.');
    }
    const id = makeSafeDocId('doc');
    const finalSub = mainCategory === 'MBBS' ? subCategory.slice(0, LIMITS.SUB_CATEGORY_MAX) : '';
    const combined = formatDoctorCategory(mainCategory, finalSub);
    const parsed = parseFieldCode(fieldCode);
    const docData = {
      name: name.slice(0, LIMITS.DOCTOR_NAME_MAX),
      nameLower: cleanLower.slice(0, LIMITS.DOCTOR_NAME_MAX),
      category: combined.slice(0, LIMITS.CATEGORY_MAX),
      mainCategory,
      subCategory: finalSub,
      addedByMpo: mpoName.slice(0, LIMITS.MPO_NAME_MAX),
      addedByCode: parsed.valid ? parsed.normalized : '',
      addedByUid: user.uid,
      addedDate: formatTodayIso(),
      scope: 'shared' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'doctors', id), docData);
      setDoctors((prev) =>
        [...prev, { id, ...docData }].sort((a, b) => a.name.localeCompare(b.name)),
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `doctors/${id}`);
    }
  };

  const handleImportDoctors = async (
    rows: { name: string; mainCategory: MainDoctorCategory; subCategory: string; category: string }[],
    mpoName: string,
    fieldCode: string,
  ): Promise<number> => {
    if (!user) return 0;
    const existing = new Set(doctors.map((d) => d.nameLower));
    const toAdd = rows.filter((r) => {
      const low = r.name.toLowerCase();
      if (existing.has(low)) return false;
      existing.add(low);
      return true;
    });
    if (toAdd.length === 0) return 0;

    const batch = writeBatch(db);
    const addedDocs: Doctor[] = [];
    const today = formatTodayIso();
    const parsed = parseFieldCode(fieldCode);
    for (const row of toAdd.slice(0, 100)) {
      const id = makeSafeDocId('doc');
      const ref = doc(db, 'doctors', id);
      const data = {
        name: row.name,
        nameLower: row.name.toLowerCase(),
        category: row.category,
        mainCategory: row.mainCategory,
        subCategory: row.subCategory,
        addedByMpo: mpoName.slice(0, LIMITS.MPO_NAME_MAX),
        addedByCode: parsed.valid ? parsed.normalized : '',
        addedByUid: user.uid,
        addedDate: today,
        scope: 'shared' as const,
      };
      batch.set(ref, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      addedDocs.push({ id, ...data });
    }
    try {
      await batch.commit();
      setDoctors((prev) => [...prev, ...addedDocs].sort((a, b) => a.name.localeCompare(b.name)));
      return addedDocs.length;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'doctors');
    }
  };

  const handleDeleteDoctor = async (id: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'doctors', id));
      setDoctors((prev) => prev.filter((d) => d.id !== id));
    } catch (err) {
      setDataError(formatFriendlyError(err, lang));
      handleFirestoreError(err, OperationType.DELETE, `doctors/${id}`);
    }
  };

  const handleAddProduct = async (name: string, code: string) => {
    if (!user || !isAdmin) return;
    const id = makeSafeDocId('prod');
    const sortOrder = products.length + 1;
    const data = {
      name: name.slice(0, LIMITS.PRODUCT_NAME_MAX),
      code: code.slice(0, LIMITS.PRODUCT_CODE_MAX),
      active: true,
      sortOrder,
      scope: 'shared' as const,
      createdByUid: user.uid,
    };
    try {
      await setDoc(doc(db, 'products', id), {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setProducts((prev) => [...prev, { id, ...data }]);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `products/${id}`);
    }
  };

  const handleToggleProduct = async (prod: Product) => {
    if (!user || !isAdmin) return;
    const nextActive = !prod.active;
    try {
      await updateDoc(doc(db, 'products', prod.id), {
        active: nextActive,
        updatedAt: serverTimestamp(),
      });
      setProducts((prev) => prev.map((p) => (p.id === prod.id ? { ...p, active: nextActive } : p)));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${prod.id}`);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!user || !isAdmin) return;
    try {
      await deleteDoc(doc(db, 'products', id));
      setProducts((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `products/${id}`);
    }
  };

  const handleSeedDefaultProducts = async () => {
    if (!user || !isAdmin) return;
    const batch = writeBatch(db);
    const created: Product[] = [];
    DEFAULT_PRODUCTS.forEach((pName, idx) => {
      const id = makeSafeDocId('prod');
      const data = {
        name: pName,
        code: `SLV-${String(idx + 1).padStart(2, '0')}`,
        active: true,
        sortOrder: idx + 1,
        scope: 'shared' as const,
        createdByUid: user.uid,
      };
      batch.set(doc(db, 'products', id), {
        ...data,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      created.push({ id, ...data });
    });
    try {
      await batch.commit();
      setProducts(created);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    }
  };

  const handleSaveConfig = async (next: SilvaConfig) => {
    setConfig(next);
    if (!user || !isAdmin) return;
    try {
      await setDoc(doc(db, 'config', 'silvaRx'), {
        sheetId: next.sheetId.slice(0, LIMITS.SHEET_ID_MAX),
        sheetGid: next.sheetGid.slice(0, LIMITS.SHEET_GID_MAX),
        folderId: next.folderId.slice(0, LIMITS.FOLDER_ID_MAX),
        monthSubfolder: next.monthSubfolder,
        blockDuplicatePhoto: next.blockDuplicatePhoto,
        cameraOnly: next.cameraOnly,
        sharePhotosByLink: next.sharePhotosByLink,
        webAppUrl: next.webAppUrl.slice(0, LIMITS.WEB_APP_URL_MAX),
        githubUsername: next.githubUsername.slice(0, LIMITS.GITHUB_USER_MAX),
        repoName: next.repoName.slice(0, LIMITS.REPO_NAME_MAX),
        packageId: next.packageId.slice(0, LIMITS.PACKAGE_ID_MAX),
        appName: (next.appName || 'Silva Pharmaceuticals PLC').slice(0, LIMITS.APP_NAME_MAX),
        categories: next.categories.slice(0, LIMITS.MAX_CATEGORIES),
        subCategories: (next.subCategories || DEFAULT_CONFIG.subCategories || []).slice(0, LIMITS.MAX_SUB_CATEGORIES),
        defaultProducts: next.defaultProducts.slice(0, LIMITS.MAX_DEFAULT_PRODUCTS),
        updatedByUid: user.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'config/silvaRx');
    }
  };

  const handleToggleChecklistStep = async (stepId: string) => {
    const next = checkedStepIds.includes(stepId)
      ? checkedStepIds.filter((s) => s !== stepId)
      : [...checkedStepIds, stepId].slice(0, LIMITS.CHECKLIST_MAX);
    setCheckedStepIds(next);
    try {
      localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    if (user) {
      try {
        await setDoc(doc(db, 'kitChecklists', user.uid), {
          ownerId: user.uid,
          checkedStepIds: next,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Checklist sync skipped:', err);
      }
    }
  };

  const parsedCurrentCode = parseFieldCode(defaultFieldCode);
  const displayAppName =
    !config.appName || config.appName.trim() === 'Silva Rx'
      ? 'Silva Pharmaceuticals PLC'
      : config.appName;

  const navItems: { id: AppTab; labelBn: string; labelEn: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'submit', labelBn: 'জমা দিন', labelEn: 'Rx Form', icon: ClipboardPlus },
    { id: 'history', labelBn: 'হিস্ট্রি', labelEn: 'History', icon: History },
    { id: 'doctors', labelBn: 'ডাক্তার', labelEn: 'Doctors', icon: Stethoscope },
    { id: 'products', labelBn: 'প্রোডাক্ট', labelEn: 'Products', icon: Package },
    { id: 'kit', labelBn: 'কিট', labelEn: 'Kit Guide', icon: Wrench },
  ];

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-[#0F1C36] flex flex-col">
      {/* Top Bar Contract: 3 zones when signed in; Brand + Sign In only when signed out */}
      <header className="sticky top-0 z-30 h-[52px] md:h-16 bg-white/95 backdrop-blur-md border-b border-[#DCE3F0]">
        <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-4 md:gap-8 px-4 md:px-6">
          <button
            type="button"
            onClick={() => {
              if (user) setTab('submit');
            }}
            className="flex items-center gap-2.5 text-sm sm:text-base font-bold tracking-tight text-[#0F1C36] whitespace-nowrap min-w-0"
          >
            <img
              src={LOGO_SRC}
              alt={displayAppName}
              referrerPolicy="no-referrer"
              className="h-7 w-7 rounded-lg object-cover shrink-0"
            />
            <span className="truncate">{displayAppName}</span>
          </button>

          {user && (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4E5E7A]">
              {navItems.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                      active
                        ? 'border-[#0D2B6B] text-[#0D2B6B]'
                        : 'border-transparent hover:text-[#0F1C36]'
                    }`}
                  >
                    {lang === 'bn' ? item.labelBn : item.labelEn}
                  </button>
                );
              })}
            </nav>
          )}

          <div className="flex items-center shrink-0">
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#DCE3F0] bg-white px-3 text-xs font-semibold text-[#0F1C36] hover:bg-[#F4F6FA] whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{lang === 'bn' ? 'সাইন আউট' : 'Sign Out'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowSignInModal(true)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#0D2B6B] px-3.5 text-xs font-semibold text-white hover:bg-[#091F4F] whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{lang === 'bn' ? 'সাইন ইন' : 'Sign In'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Workspace utility strip (signed-in users only) */}
      {user && (
      <div className="mx-auto w-full max-w-6xl px-4 md:px-6 pt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#4E5E7A]">
          {user ? (
            <>
              {defaultPhotoUrl && !avatarFailed ? (
                <img
                  src={defaultPhotoUrl}
                  alt={defaultMpoName || user.displayName || 'Officer'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="h-6 w-6 rounded-full object-cover border border-[#DCE3F0] shrink-0"
                />
              ) : (
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0D2B6B] text-[10px] font-bold text-white shrink-0">
                  {(defaultMpoName || user.displayName || user.email || 'S').trim().charAt(0).toUpperCase()}
                </span>
              )}
              <span className="font-medium text-[#0F1C36]">{defaultMpoName || user.displayName || user.email}</span>
              {isAdmin && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#0D2B6B]">{lang === 'bn' ? 'অ্যাডমিন' : 'Admin'}</span>
                </>
              )}
              {parsedCurrentCode.valid ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[#0D2B6B]">
                    {parsedCurrentCode.normalized} ({parsedCurrentCode.zoneCode}/{parsedCurrentCode.managerCode})
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{getRoleLabel(parsedCurrentCode.role, lang)}</span>
                </>
              ) : (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#9B1C1C]">
                    {lang === 'bn' ? 'ফিল্ড কোড সেট করা হয়নি' : 'Field code required'}
                  </span>
                </>
              )}
              <button
                type="button"
                onClick={() => setShowProfileModal(true)}
                className="inline-flex items-center gap-1 ml-1 font-medium text-[#0D2B6B] hover:underline"
              >
                <UserCog className="h-3.5 w-3.5" />
                <span>{lang === 'bn' ? 'প্রোফাইল বদলান' : 'Edit Profile'}</span>
              </button>
            </>
          ) : (
            <span>
              {lang === 'bn'
                ? 'ক্লাউড সিঙ্ক ও Rx জমার জন্য Google সাইন-ইন করে আপনার ফিল্ড কোড (যেমন CB17) যুক্ত করুন'
                : 'Sign in with Google and register your field code (e.g. CB17) to submit Rx records'}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <PWAInstallButton lang={lang} compact />
          <div className="inline-flex items-center rounded-lg bg-[#E7EDF7] p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setLang('bn')}
              className={`min-h-[32px] rounded-md px-2.5 transition-colors whitespace-nowrap ${
                lang === 'bn' ? 'bg-white text-[#0F1C36] shadow-xs' : 'text-[#4E5E7A]'
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`min-h-[32px] rounded-md px-2.5 transition-colors whitespace-nowrap ${
                lang === 'en' ? 'bg-white text-[#0F1C36] shadow-xs' : 'text-[#4E5E7A]'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </div>
      )}

      {user && dataError && (
        <div className="mx-auto w-full max-w-6xl px-4 md:px-6 mt-3">
          <div className="flex items-center justify-between rounded-xl border border-[#F4C7C7] bg-[#FEF1F1] px-4 py-2.5 text-xs text-[#9B1C1C]">
            <span>{dataError}</span>
            <button type="button" onClick={() => setDataError(null)} className="ml-2">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className={`mx-auto w-full max-w-6xl flex-1 px-4 md:px-6 pt-4 ${user ? 'pb-24 md:pb-12' : 'pb-10'}`}>
        {!authReady ? (
          <div className="flex min-h-[50vh] items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#DCE3F0] border-t-[#0D2B6B]" />
          </div>
        ) : !user ? (
          <HomeView lang="bn" />
        ) : (
          <>
            {tab === 'submit' && (
          <RxSubmitView
            lang={lang}
            config={config}
            doctors={doctors}
            products={products}
            submissions={submissions}
            defaultMpoName={defaultMpoName}
            defaultFieldCode={defaultFieldCode}
            defaultPhone={defaultPhone}
            isSignedIn={!!user}
            onEditProfile={() => setShowProfileModal(true)}
            onCheckDuplicateHash={handleCheckDuplicateHash}
            onSubmitRx={handleSubmitRx}
            onRequireSignIn={() => setShowSignInModal(true)}
          />
        )}
        {tab === 'history' && (
          <HistoryView
            lang={lang}
            submissions={submissions}
            currentUid={user?.uid || null}
            isAdmin={isAdmin}
            onDeleteSubmission={handleDeleteSubmission}
          />
        )}
        {tab === 'doctors' && (
          <DoctorsView
            lang={lang}
            doctors={doctors}
            subCategories={config.subCategories || []}
            defaultMpoName={defaultMpoName}
            defaultFieldCode={defaultFieldCode}
            currentUid={user?.uid || null}
            isAdmin={isAdmin}
            onAddDoctor={handleAddDoctor}
            onDeleteDoctor={handleDeleteDoctor}
            onImportDoctors={handleImportDoctors}
            onRequireSignIn={() => setShowSignInModal(true)}
          />
        )}
        {tab === 'products' && (
          <ProductsView
            lang={lang}
            products={products}
            isAdmin={isAdmin}
            onAddProduct={handleAddProduct}
            onToggleProduct={handleToggleProduct}
            onDeleteProduct={handleDeleteProduct}
            onSeedDefaults={handleSeedDefaultProducts}
          />
        )}
        {tab === 'kit' && (
          <KitBuilderView
            lang={lang}
            config={config}
            isAdmin={isAdmin}
            checkedStepIds={checkedStepIds}
            onSaveConfig={handleSaveConfig}
            onToggleChecklistStep={handleToggleChecklistStep}
          />
        )}
          </>
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar (signed-in users only) */}
      {user && (
        <nav
          aria-label="Primary"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#DCE3F0] pb-safe"
        >
          <div className="grid grid-cols-5 h-[58px]">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                    active ? 'text-[#0D2B6B]' : 'text-[#5E6E8A]'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="truncate max-w-full px-0.5">
                    {lang === 'bn' ? item.labelBn : item.labelEn}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Sign In Modal */}
      {showSignInModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-xl">
            <div className="relative h-36 bg-[#0D2B6B]">
              <img
                src={SIGNIN_BG_SRC}
                alt={displayAppName}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#07173B]/80 via-[#07173B]/30 to-transparent" />
              <button
                type="button"
                onClick={() => setShowSignInModal(false)}
                className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#0F1C36]"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="absolute bottom-3 left-5 text-white">
                <h2 className="text-lg font-semibold">{displayAppName}</h2>
              </div>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm leading-relaxed text-[#4E5E7A]">
                {lang === 'bn'
                  ? 'Google দিয়ে সাইন-ইন করে আপনার ফিল্ড কোড (MPO: CB17, FM: CB10, বা ZM: CB/CB00) যুক্ত করে শুরু করুন।'
                  : 'Sign in with Google, then register your field code (MPO: CB17, FM: CB10, or ZM: CB/CB00) to continue.'}
              </p>
              {authError && (
                <p className="rounded-lg bg-[#FEF1F1] px-3 py-2 text-xs text-[#9B1C1C]">{authError}</p>
              )}
              <button
                type="button"
                onClick={handleSignIn}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0D2B6B] px-4 text-sm font-semibold text-white hover:bg-[#091F4F] transition-colors"
              >
                <LogIn className="h-4 w-4" />
                <span>{lang === 'bn' ? 'Google দিয়ে চালিয়ে যান' : 'Continue with Google'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Code-Based Onboarding / Edit Profile Modal */}
      <FieldProfileModal
        lang={lang}
        open={showProfileModal && !!user}
        required={profileRequired}
        initialName={defaultMpoName || user?.displayName || ''}
        initialCode={defaultFieldCode}
        initialPhone={defaultPhone || user?.phoneNumber || ''}
        initialTerritory={defaultTerritory}
        photoUrl={defaultPhotoUrl}
        onClose={() => {
          if (!profileRequired) setShowProfileModal(false);
        }}
        onSave={handleSaveFieldProfile}
      />

      <OfflineBanner lang={lang} />
    </div>
  );
}
