import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ExternalLink,
  FolderOpen,
  ImagePlus,
  Loader2,
  LocateFixed,
  MapPin,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCog,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  buildRxFileName,
  computeFileSha256,
  computeImageDHash,
  createCompressedPreview,
  hammingDistanceHex,
  saveLocalPhotoPreview,
  SIMILAR_DHASH_THRESHOLD,
} from '../lib/photoStore';
import {
  AI_FLAG_LABELS,
  formatAiFlags,
  formatDoctorCategory,
  formatSignedDiff,
  formatTodayIso,
  getMonthFolder,
  getPreviousMonthFolder,
  inferMainAndSubCategory,
  LIMITS,
  MAIN_CATEGORIES,
  MBBS_SUB_CATEGORIES,
  parseFieldCode,
  type AiVerifyStatus,
  type AiWarningFlag,
  type Doctor,
  type FieldRole,
  type Lang,
  type MainDoctorCategory,
  type Product,
  type RxAiCheckResult,
  type RxSubmission,
  type SilvaConfig,
} from '../types/silva';

interface RxSubmitViewProps {
  lang: Lang;
  config: SilvaConfig;
  doctors: Doctor[];
  products: Product[];
  submissions: RxSubmission[];
  defaultMpoName: string;
  defaultFieldCode: string;
  defaultPhone?: string;
  isSignedIn: boolean;
  onEditProfile: () => void;
  onCheckDuplicateHash: (hash: string) => Promise<{ duplicate: boolean; monthFolder?: string; fileName?: string }>;
  onSubmitRx: (payload: {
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
  }) => Promise<void>;
  onRequireSignIn: () => void;
}

export const RxSubmitView: React.FC<RxSubmitViewProps> = ({
  lang,
  config,
  doctors,
  products,
  submissions,
  defaultMpoName,
  defaultFieldCode,
  defaultPhone,
  isSignedIn,
  onEditProfile,
  onCheckDuplicateHash,
  onSubmitRx,
  onRequireSignIn,
}) => {
  const [doctorQuery, setDoctorQuery] = useState('');
  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [mainCategory, setMainCategory] = useState<MainDoctorCategory>('MBBS');
  const [subCategory, setSubCategory] = useState('');
  const [rxDate, setRxDate] = useState(formatTodayIso());
  const [selectedProducts, setSelectedProducts] = useState<string[]>(['', '', '', '', '']);
  const [notes, setNotes] = useState('');

  const [locationLat, setLocationLat] = useState<number | null>(null);
  const [locationLng, setLocationLng] = useState<number | null>(null);
  const [locationAccuracy, setLocationAccuracy] = useState<number | null>(null);
  const [locationText, setLocationText] = useState('');
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoHash, setPhotoHash] = useState('');
  const [photoDHash, setPhotoDHash] = useState('');
  const [photoSizeKb, setPhotoSizeKb] = useState(0);
  const [photoMime, setPhotoMime] = useState('image/jpeg');
  const [hashing, setHashing] = useState(false);
  const [verifyingAi, setVerifyingAi] = useState(false);
  const [aiResult, setAiResult] = useState<RxAiCheckResult | null>(null);
  const [warningAcknowledged, setWarningAcknowledged] = useState(false);
  const [duplicateInfo, setDuplicateInfo] = useState<{ duplicate: boolean; monthFolder?: string; fileName?: string } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const suggestionWrapRef = useRef<HTMLDivElement | null>(null);

  const mpoName = defaultMpoName;
  const fieldCode = defaultFieldCode;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (suggestionWrapRef.current && !suggestionWrapRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const parsedCode = useMemo(() => parseFieldCode(fieldCode), [fieldCode]);

  const subCategoryOptions = useMemo(() => {
    return Array.isArray(config.subCategories) && config.subCategories.length > 0
      ? config.subCategories
      : MBBS_SUB_CATEGORIES;
  }, [config.subCategories]);

  const productOptions = useMemo(() => {
    const active = products.filter((p) => p.active).map((p) => p.name);
    return active.length > 0 ? active : config.defaultProducts;
  }, [products, config.defaultProducts]);

  const filteredDoctors = useMemo(() => {
    const q = doctorQuery.trim().toLowerCase();
    if (!q) return doctors.slice(0, 8);
    return doctors
      .filter(
        (d) =>
          d.nameLower.includes(q) ||
          d.category.toLowerCase().includes(q) ||
          (d.mainCategory || '').toLowerCase().includes(q) ||
          (d.subCategory || '').toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [doctors, doctorQuery]);

  const exactDoctorMatch = useMemo(() => {
    const q = doctorQuery.trim().toLowerCase();
    if (!q) return null;
    return doctors.find((d) => d.nameLower === q) || null;
  }, [doctors, doctorQuery]);

  const monthFolder = getMonthFolder(rxDate);
  const todayStr = formatTodayIso();
  const thisMonthKey = todayStr.slice(0, 7);
  const lastMonthKey = getPreviousMonthFolder(thisMonthKey);
  const todayCount = useMemo(() => submissions.filter((s) => s.rxDate === todayStr).length, [submissions, todayStr]);
  const thisMonthCount = useMemo(() => submissions.filter((s) => s.monthFolder === thisMonthKey).length, [submissions, thisMonthKey]);
  const lastMonthCount = useMemo(() => submissions.filter((s) => s.monthFolder === lastMonthKey).length, [submissions, lastMonthKey]);
  const diffTodayVsLastMonth = todayCount - lastMonthCount;
  const diffMonthVsLastMonth = thisMonthCount - lastMonthCount;

  const captureLocation = (silent = false) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      if (!silent) {
        setLocationError(
          lang === 'bn'
            ? 'এই ব্রাউজারে GPS লোকেশন সাপোর্ট নেই। নিচে এলাকার নাম লিখতে পারেন।'
            : 'Geolocation is not supported in this browser. You can enter the area name below.',
        );
      }
      return;
    }
    setLocating(true);
    if (!silent) setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocationLat(pos.coords.latitude);
        setLocationLng(pos.coords.longitude);
        setLocationAccuracy(Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null);
        setLocationError(null);
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (silent) return;
        if (err.code === err.PERMISSION_DENIED) {
          setLocationError(
            lang === 'bn'
              ? 'লোকেশন পারমিশন বন্ধ আছে। ব্রাউজার সেটিংস থেকে চালু করুন অথবা নিচে এলাকার নাম লিখুন।'
              : 'Location permission denied. Enable it in browser settings or enter the area name below.',
          );
        } else {
          setLocationError(
            lang === 'bn'
              ? 'বর্তমান লোকেশন পাওয়া যায়নি। আবার চেষ্টা করুন অথবা এলাকার নাম লিখুন।'
              : 'Could not determine your location. Retry or enter the area name below.',
          );
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  const findSimilarSubmission = (dHash: string, sha: string) => {
    if (!dHash || dHash.length !== 16) return null;
    let best: { sub: RxSubmission; dist: number } | null = null;
    for (const s of submissions) {
      if (!s.photoDHash || s.photoDHash.length !== 16) continue;
      if (s.photoHash === sha) continue;
      const dist = hammingDistanceHex(dHash, s.photoDHash);
      if (dist <= SIMILAR_DHASH_THRESHOLD && (!best || dist < best.dist)) {
        best = { sub: s, dist };
      }
    }
    return best;
  };

  const runAiVerification = async (
    previewDataUrl: string,
    dHash: string,
    sha: string,
  ) => {
    const similar = findSimilarSubmission(dHash, sha);
    setVerifyingAi(true);
    setWarningAcknowledged(false);
    try {
      let token = await auth.currentUser?.getIdToken();
      if (!token) {
        setAiResult({
          status: similar ? 'warning' : 'unverified',
          flags: similar ? ['similar_rx'] : [],
          isPrescription: true,
          hasPadHeader: true,
          hasDoctorSeal: true,
          hasDoctorSignature: true,
          isScreenOrEdited: false,
          isBlurryOrUnreadable: false,
          confidence: 0,
          summaryBn: '',
          summaryEn: '',
          similarWarning: !!similar,
          similarMatchDate: similar?.sub.rxDate,
          similarMatchDoctor: similar?.sub.doctorName,
          similarDistance: similar?.dist,
          errorMessage:
            lang === 'bn'
              ? 'সাইন-ইন সেশন যাচাই করা যায়নি। AI চেক সম্পন্ন হয়নি।'
              : 'Could not verify sign-in session for AI check.',
        });
        return;
      }

      const sendVerify = async (bearerToken: string) => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 25000);
        try {
          return await fetch('/api/verify-rx', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${bearerToken}`,
            },
            body: JSON.stringify({ imageDataUrl: previewDataUrl }),
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timeoutId);
        }
      };

      let resp = await sendVerify(token);
      if (resp.status === 401 && auth.currentUser) {
        token = await auth.currentUser.getIdToken(true);
        resp = await sendVerify(token);
      }

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setAiResult({
          status: similar ? 'warning' : 'unverified',
          flags: similar ? ['similar_rx'] : [],
          isPrescription: true,
          hasPadHeader: true,
          hasDoctorSeal: true,
          hasDoctorSignature: true,
          isScreenOrEdited: false,
          isBlurryOrUnreadable: false,
          confidence: 0,
          summaryBn: '',
          summaryEn: '',
          similarWarning: !!similar,
          similarMatchDate: similar?.sub.rxDate,
          similarMatchDoctor: similar?.sub.doctorName,
          similarDistance: similar?.dist,
          errorMessage:
            typeof data?.error === 'string' && data.error
              ? data.error
              : lang === 'bn'
                ? 'এই মুহূর্তে AI যাচাই সম্পন্ন করা যায়নি।'
                : 'AI verification is currently unavailable.',
        });
        return;
      }

      const flagsSet = new Set<AiWarningFlag>();
      if (Array.isArray(data.flags)) {
        for (const f of data.flags) {
          if (typeof f === 'string' && f in AI_FLAG_LABELS) {
            flagsSet.add(f as AiWarningFlag);
          }
        }
      }
      if (similar) {
        flagsSet.add('similar_rx');
      }
      const combinedFlags = Array.from(flagsSet);
      const status: AiVerifyStatus = combinedFlags.length > 0 ? 'warning' : 'ok';

      setAiResult({
        status,
        flags: combinedFlags,
        isPrescription: data.isPrescription === true,
        hasPadHeader: data.hasPadHeader === true,
        hasDoctorSeal: data.hasDoctorSeal === true,
        hasDoctorSignature: data.hasDoctorSignature === true,
        isScreenOrEdited: data.isScreenOrEdited === true,
        isBlurryOrUnreadable: data.isBlurryOrUnreadable === true,
        confidence: typeof data.confidence === 'number' ? data.confidence : 0,
        summaryBn: typeof data.summaryBn === 'string' ? data.summaryBn : '',
        summaryEn: typeof data.summaryEn === 'string' ? data.summaryEn : '',
        similarWarning: !!similar,
        similarMatchDate: similar?.sub.rxDate,
        similarMatchDoctor: similar?.sub.doctorName,
        similarDistance: similar?.dist,
      });
    } catch {
      setAiResult({
        status: similar ? 'warning' : 'unverified',
        flags: similar ? ['similar_rx'] : [],
        isPrescription: true,
        hasPadHeader: true,
        hasDoctorSeal: true,
        hasDoctorSignature: true,
        isScreenOrEdited: false,
        isBlurryOrUnreadable: false,
        confidence: 0,
        summaryBn: '',
        summaryEn: '',
        similarWarning: !!similar,
        similarMatchDate: similar?.sub.rxDate,
        similarMatchDoctor: similar?.sub.doctorName,
        similarDistance: similar?.dist,
        errorMessage:
          lang === 'bn'
            ? 'ইন্টারনেট বা সার্ভার সংযোগে সমস্যা — AI যাচাই সম্পন্ন হয়নি।'
            : 'Network error — AI verification could not complete.',
      });
    } finally {
      setVerifyingAi(false);
    }
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setDuplicateInfo(null);
    setAiResult(null);
    setWarningAcknowledged(false);
    setHashing(true);
    if (locationLat === null && locationLng === null && !locating) {
      captureLocation(true);
    }
    try {
      const [hash, preview] = await Promise.all([
        computeFileSha256(file),
        createCompressedPreview(file, 960, 0.72),
      ]);
      const dHash = await computeImageDHash(preview);
      setPhotoFile(file);
      setPhotoHash(hash);
      setPhotoDHash(dHash);
      setPhotoPreview(preview);
      setPhotoSizeKb(Math.max(1, Math.round(file.size / 1024)));
      setPhotoMime((file.type || 'image/jpeg').slice(0, 40));

      let isExactDup = false;
      if (config.blockDuplicatePhoto) {
        const dup = await onCheckDuplicateHash(hash);
        setDuplicateInfo(dup);
        isExactDup = dup.duplicate;
      } else {
        setDuplicateInfo({ duplicate: false });
      }
      setHashing(false);

      if (!isExactDup && isSignedIn) {
        void runAiVerification(preview, dHash, hash);
      }
    } catch {
      setHashing(false);
      setFeedback({
        type: 'err',
        text: lang === 'bn' ? 'ছবি প্রসেস করা যায়নি। অন্য ছবি দিন।' : 'Could not process image. Please try another photo.',
      });
    }
  };

  const clearPhoto = () => {
    setPhotoFile(null);
    setPhotoPreview(null);
    setPhotoHash('');
    setPhotoDHash('');
    setPhotoSizeKb(0);
    setDuplicateInfo(null);
    setAiResult(null);
    setVerifyingAi(false);
    setWarningAcknowledged(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleReset = () => {
    setDoctorQuery('');
    setSelectedDoctor(null);
    setMainCategory('MBBS');
    setSubCategory('');
    setSelectedProducts(['', '', '', '', '']);
    setNotes('');
    setLocationLat(null);
    setLocationLng(null);
    setLocationAccuracy(null);
    setLocationText('');
    setLocationError(null);
    setRxDate(formatTodayIso());
    clearPhoto();
    setFeedback(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!isSignedIn) {
      onRequireSignIn();
      return;
    }

    const cleanMpo = mpoName.trim().slice(0, LIMITS.MPO_NAME_MAX);
    const cleanDoctor = doctorQuery.trim().slice(0, LIMITS.DOCTOR_NAME_MAX);
    const chosenProducts = selectedProducts.map((p) => p.trim()).filter(Boolean);

    if (!cleanMpo || !parsedCode.valid) {
      onEditProfile();
      return;
    }
    if (cleanDoctor.length < LIMITS.DOCTOR_NAME_MIN) {
      setFeedback({ type: 'err', text: lang === 'bn' ? 'সঠিক ডাক্তারের নাম লিখুন।' : 'Please enter a valid doctor name.' });
      return;
    }
    if (!photoFile || !photoHash || !photoPreview) {
      setFeedback({ type: 'err', text: lang === 'bn' ? 'Rx ছবি যুক্ত করুন।' : 'Please capture or attach an Rx photo.' });
      return;
    }
    if (config.blockDuplicatePhoto && duplicateInfo?.duplicate) {
      setFeedback({
        type: 'err',
        text:
          lang === 'bn'
            ? 'ডুপ্লিকেট ছবি! এই ছবিটি আগেও জমা দেওয়া হয়েছে।'
            : 'Duplicate photo detected! This exact Rx file was already submitted.',
      });
      return;
    }
    if (chosenProducts.length === 0) {
      setFeedback({
        type: 'err',
        text: lang === 'bn' ? 'কমপক্ষে প্রোডাক্ট ১ নির্বাচন করুন।' : 'Please select at least Product 1.',
      });
      return;
    }

    if (aiResult?.status === 'warning' && !warningAcknowledged) {
      setFeedback({
        type: 'err',
        text:
          lang === 'bn'
            ? 'অনুগ্রহ করে সতর্কবার্তাটি পড়ে নিশ্চিত করুন অথবা নতুন/পরিষ্কার প্রেসক্রিপশনের ছবি তুলুন।'
            : 'Please acknowledge the warning banner or retake a valid prescription photo.',
      });
      return;
    }

    const finalSub = mainCategory === 'MBBS' ? subCategory.trim().slice(0, LIMITS.SUB_CATEGORY_MAX) : '';
    const combinedCategory = formatDoctorCategory(mainCategory, finalSub);
    const ext = photoFile.name.split('.').pop() || 'jpg';
    const fileName = buildRxFileName(rxDate, cleanDoctor, parsedCode.normalized, ext);
    const matchedDoc = selectedDoctor?.nameLower === cleanDoctor.toLowerCase() ? selectedDoctor : exactDoctorMatch;

    const computedAiNote = aiResult
      ? (
          (lang === 'bn' ? aiResult.summaryBn : aiResult.summaryEn) ||
          formatAiFlags(aiResult.flags, lang) ||
          aiResult.errorMessage ||
          ''
        ).slice(0, LIMITS.AI_NOTE_MAX)
      : '';
    const hasVerdictDetails = aiResult && !aiResult.errorMessage;

    setSubmitting(true);
    try {
      await onSubmitRx({
        mpoName: cleanMpo,
        fieldCode: parsedCode.normalized,
        zoneCode: parsedCode.zoneCode,
        managerCode: parsedCode.managerCode,
        role: parsedCode.role,
        doctorId: matchedDoc?.id || '',
        doctorName: cleanDoctor,
        isNewDoctor: !matchedDoc,
        mainCategory,
        subCategory: finalSub,
        category: combinedCategory,
        rxDate,
        monthFolder,
        photoFileName: fileName,
        photoHash,
        ...(photoDHash && photoDHash.length === 16 ? { photoDHash } : {}),
        photoSizeKb,
        photoMime,
        photoPreviewDataUrl: photoPreview,
        products: chosenProducts.slice(0, LIMITS.MAX_PRODUCTS_PER_RX),
        notes: notes.trim().slice(0, LIMITS.NOTES_MAX),
        ...(locationLat !== null && locationLng !== null
          ? {
              locationLat,
              locationLng,
              ...(locationAccuracy !== null ? { locationAccuracy } : {}),
            }
          : {}),
        ...(locationText.trim()
          ? { locationText: locationText.trim().slice(0, LIMITS.LOCATION_TEXT_MAX) }
          : {}),
        ...(aiResult
          ? {
              aiStatus: aiResult.status,
              aiFlags: aiResult.flags.slice(0, LIMITS.AI_FLAGS_MAX),
              ...(computedAiNote ? { aiNote: computedAiNote } : {}),
              similarWarning: aiResult.similarWarning,
              ...(hasVerdictDetails
                ? {
                    aiIsPrescription: aiResult.isPrescription,
                    aiHasHeader: aiResult.hasPadHeader,
                    aiHasSeal: aiResult.hasDoctorSeal,
                    aiHasSignature: aiResult.hasDoctorSignature,
                  }
                : {}),
            }
          : {}),
      });
      await saveLocalPhotoPreview(photoHash, photoPreview);
      const isWarnSaved = aiResult?.status === 'warning';
      setFeedback({
        type: 'ok',
        text: isWarnSaved
          ? lang === 'bn'
            ? `সতর্ক ফ্ল্যাগসহ জমা হয়েছে (${formatAiFlags(aiResult?.flags, 'bn')}) · অ্যাডমিন রিভিউ ও গুগল শিটে সতর্ক হিসেবে চিহ্নিত হবে।`
            : `Submitted with warning flag (${formatAiFlags(aiResult?.flags, 'en')}) · flagged for review & Google Sheets.`
          : lang === 'bn'
            ? `সফলভাবে জমা হয়েছে · ${parsedCode.normalized} (জোন ${parsedCode.zoneCode}, ম্যানেজার ${parsedCode.managerCode}) · ${cleanDoctor}`
            : `Rx submitted · ${parsedCode.normalized} (Zone ${parsedCode.zoneCode}, Manager ${parsedCode.managerCode}) · ${cleanDoctor}`,
      });
      setDoctorQuery('');
      setSelectedDoctor(null);
      setMainCategory('MBBS');
      setSubCategory('');
      setSelectedProducts(['', '', '', '', '']);
      setNotes('');
      setLocationLat(null);
      setLocationLng(null);
      setLocationAccuracy(null);
      setLocationText('');
      setLocationError(null);
      clearPhoto();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setFeedback({
        type: 'err',
        text:
          msg ||
          (lang === 'bn' ? 'জমা দেওয়া যায়নি। আবার চেষ্টা করুন।' : 'Could not submit Rx. Please try again.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-8 rounded-2xl bg-white border border-[#DCE3F0] p-5 md:p-7 space-y-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#DCE3F0] pb-4">
          <div>
            <h1 className="text-xl md:text-2xl font-semibold tracking-tight text-[#0F1C36]">
              {lang === 'bn' ? 'নতুন Rx জমা দিন' : 'New Rx Submission'}
            </h1>
            <p className="mt-1 text-xs text-[#4E5E7A]">
              {lang === 'bn'
                ? 'ফিল্ড কোড, ডাক্তার (MBBS/DMF/RMP), Rx ছবি ও প্রোডাক্ট ১–৫'
                : 'Field Code, Doctor (MBBS/DMF/RMP), Rx Photo & Products 1–5'}
              <span aria-hidden="true"> · </span>
              <span className="font-mono tabular-nums">{monthFolder}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-[#4E5E7A] hover:bg-[#F4F6FA] hover:text-[#0F1C36] transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
          </button>
        </div>

        {feedback && (
          <div
            role="alert"
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm ${
              feedback.type === 'ok'
                ? 'bg-[#E8EFFA] border-[#B8C8E6] text-[#0D2B6B]'
                : 'bg-[#FEF1F1] border-[#F4C7C7] text-[#9B1C1C]'
            }`}
          >
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
            ) : (
              <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Auto-attached Officer Identity & Date */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
          <div className="sm:col-span-8 rounded-xl bg-[#F4F6FA] px-4 py-3 flex items-center justify-between gap-3">
            {isSignedIn && parsedCode.valid && mpoName.trim() ? (
              <div className="min-w-0 space-y-0.5">
                <div className="text-sm font-semibold text-[#0F1C36] truncate">
                  {mpoName}
                  <span aria-hidden="true" className="text-[#667691] font-normal"> · </span>
                  <span className="font-mono text-[#0D2B6B]">{parsedCode.normalized}</span>
                </div>
                <div className="text-xs text-[#4E5E7A] tabular-nums">
                  {lang === 'bn' ? parsedCode.roleLabelBn : parsedCode.roleLabelEn}
                  <span aria-hidden="true"> · </span>
                  {lang === 'bn' ? 'জোন' : 'Zone'} <span className="font-mono text-[#0F1C36]">{parsedCode.zoneCode}</span>
                  <span aria-hidden="true"> · </span>
                  {lang === 'bn' ? 'ম্যানেজার' : 'Mgr'} <span className="font-mono text-[#0F1C36]">{parsedCode.managerCode}</span>
                  {defaultPhone && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className="font-mono text-[#0F1C36]">{defaultPhone}</span>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-xs text-[#4E5E7A]">
                {isSignedIn
                  ? lang === 'bn'
                    ? 'আপনার নাম ও ফিল্ড কোড একবার সেট করুন—তারপর থেকে স্বয়ংক্রিয়ভাবে যুক্ত হবে।'
                    : 'Set your name and field code once — it will auto-attach on every submission.'
                  : lang === 'bn'
                    ? 'সাইন-ইন করলে আপনার নাম, কোড, জোন ও ম্যানেজার স্বয়ংক্রিয়ভাবে যুক্ত হবে।'
                    : 'Sign in once and your name, code, zone, and manager attach automatically.'}
              </div>
            )}
            {isSignedIn && (
              <button
                type="button"
                onClick={onEditProfile}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-[#0D2B6B] hover:bg-white transition-colors shrink-0 whitespace-nowrap"
              >
                <UserCog className="h-3.5 w-3.5" />
                <span>
                  {parsedCode.valid && mpoName.trim()
                    ? lang === 'bn' ? 'বদলান' : 'Edit'
                    : lang === 'bn' ? 'সেট করুন' : 'Set up'}
                </span>
              </button>
            )}
          </div>

          <div className="sm:col-span-4">
            <label htmlFor="rxDate" className="block text-xs font-medium text-[#4E5E7A] mb-1">
              {lang === 'bn' ? 'তারিখ' : 'Rx Date'} *
            </label>
            <input
              id="rxDate"
              type="date"
              required
              value={rxDate}
              onChange={(e) => setRxDate(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-[#CBD5E8] bg-white px-3.5 text-sm font-mono tabular-nums text-[#0F1C36] focus:border-[#0D2B6B] focus:outline-none focus:ring-2 focus:ring-[#0D2B6B]/20"
            />
          </div>
        </div>

        {/* Doctor searchable autocomplete + Main Category + Optional MBBS Sub-category */}
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
            <div ref={suggestionWrapRef} className="relative sm:col-span-7">
              <label htmlFor="doctorName" className="block text-sm font-medium text-[#0F1C36] mb-1.5">
                {lang === 'bn' ? 'ডাক্তারের নাম' : "Doctor's Name"} *
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#667691]" />
                <input
                  id="doctorName"
                  type="text"
                  required
                  autoComplete="off"
                  maxLength={LIMITS.DOCTOR_NAME_MAX}
                  value={doctorQuery}
                  onFocus={() => setShowSuggestions(true)}
                  onChange={(e) => {
                    setDoctorQuery(e.target.value);
                    setSelectedDoctor(null);
                    setShowSuggestions(true);
                  }}
                  placeholder={lang === 'bn' ? 'ডাক্তার খুঁজুন বা নতুন লিখুন' : 'Search or type new doctor'}
                  className="w-full min-h-[44px] rounded-xl border border-[#CBD5E8] bg-white pl-9 pr-3.5 text-sm text-[#0F1C36] focus:border-[#0D2B6B] focus:outline-none focus:ring-2 focus:ring-[#0D2B6B]/20"
                />
              </div>
              {doctorQuery.trim().length >= 2 && !exactDoctorMatch && (
                <p className="mt-1 text-xs text-[#0D2B6B]">
                  {lang === 'bn'
                    ? 'নতুন ডাক্তার হিসেবে Doctors তালিকায় স্বয়ংক্রিয়ভাবে যুক্ত হবে।'
                    : 'New doctor — will be added automatically to Doctors directory.'}
                </p>
              )}
              {showSuggestions && filteredDoctors.length > 0 && (
                <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-[#DCE3F0] bg-white shadow-lg divide-y divide-[#EDF1F8]">
                  {filteredDoctors.map((doc) => {
                    const label = formatDoctorCategory(doc.mainCategory, doc.subCategory, doc.category);
                    return (
                      <li key={doc.id}>
                        <button
                          type="button"
                          onClick={() => {
                            const inferred = inferMainAndSubCategory(doc.mainCategory, doc.subCategory, doc.category);
                            setDoctorQuery(doc.name);
                            setSelectedDoctor(doc);
                            setMainCategory(inferred.main);
                            setSubCategory(inferred.sub);
                            setShowSuggestions(false);
                          }}
                          className="flex min-h-[44px] w-full flex-col items-start justify-center px-3.5 py-2 text-left hover:bg-[#F4F6FA] transition-colors"
                        >
                          <span className="text-sm font-medium text-[#0F1C36]">{doc.name}</span>
                          <span className="text-xs text-[#4E5E7A]">{label}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="sm:col-span-5">
              <label className="block text-sm font-medium text-[#0F1C36] mb-1.5">
                {lang === 'bn' ? 'মূল ক্যাটাগরি' : 'Main Category'} *
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#ECF0F8]">
                {MAIN_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setMainCategory(cat);
                      if (cat !== 'MBBS') setSubCategory('');
                    }}
                    className={`min-h-[36px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      mainCategory === cat
                        ? 'bg-[#0D2B6B] text-white shadow-xs'
                        : 'text-[#334563] hover:text-[#0F1C36]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {mainCategory === 'MBBS' && (
            <div>
              <label htmlFor="subCategory" className="block text-xs font-medium text-[#4E5E7A] mb-1">
                {lang === 'bn' ? 'MBBS সাব-ক্যাটাগরি (ঐচ্ছিক)' : 'MBBS Sub-category (Optional)'}
              </label>
              <select
                id="subCategory"
                value={subCategory}
                onChange={(e) => setSubCategory(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E8] bg-white px-3.5 text-sm text-[#0F1C36] focus:border-[#0D2B6B] focus:outline-none focus:ring-2 focus:ring-[#0D2B6B]/20"
              >
                <option value="">{lang === 'bn' ? '— ঐচ্ছিক / সাধারণ MBBS —' : '— Optional / General MBBS —'}</option>
                {subCategoryOptions.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Rx Photo Capture */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="rxPhoto" className="text-sm font-medium text-[#0F1C36]">
              {lang === 'bn' ? 'Rx ছবি' : 'Rx Photo'} *
            </label>
            <span className="text-xs text-[#4E5E7A]">
              {config.cameraOnly
                ? lang === 'bn'
                  ? 'শুধু ক্যামেরা চালু'
                  : 'Camera only enforced'
                : lang === 'bn'
                  ? 'ক্যামেরা ও গ্যালারি অনুমোদিত'
                  : 'Camera & gallery allowed'}
            </span>
          </div>

          <input
            ref={fileInputRef}
            id="rxPhoto"
            type="file"
            accept="image/*"
            capture={config.cameraOnly ? 'environment' : undefined}
            onChange={handlePhotoChange}
            className="sr-only"
          />

          {!photoPreview ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[148px] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#A3B1C9] bg-[#F7F9FC] px-4 py-6 text-center hover:border-[#0D2B6B] hover:bg-[#EDF2FA] transition-colors"
            >
              {config.cameraOnly ? (
                <Camera className="h-7 w-7 text-[#0D2B6B]" />
              ) : (
                <ImagePlus className="h-7 w-7 text-[#0D2B6B]" />
              )}
              <span className="text-sm font-semibold text-[#0F1C36]">
                {config.cameraOnly
                  ? lang === 'bn'
                    ? 'ক্যামেরা দিয়ে Rx ছবি তুলুন'
                    : 'Capture Rx Photo with Camera'
                  : lang === 'bn'
                    ? 'Rx ছবি তুলুন বা নির্বাচন করুন'
                    : 'Capture or Select Rx Photo'}
              </span>
              <span className="text-xs text-[#4E5E7A]">
                {config.blockDuplicatePhoto
                  ? lang === 'bn'
                    ? 'SHA-256 হ্যাশ দ্বারা ডুপ্লিকেট ছবি স্বয়ংক্রিয়ভাবে যাচাই হবে'
                    : 'Automatic SHA-256 duplicate photo check enabled'
                  : lang === 'bn'
                    ? 'ছবি শুধু নিরাপদ মেটাডেটা ও স্থানীয় প্রিভিউতে সংরক্ষিত হবে'
                    : 'Stored with compressed local preview & metadata'}
              </span>
            </button>
          ) : (
            <div className="rounded-2xl border border-[#DCE3F0] bg-[#F7F9FC] p-3 space-y-3">
              <div className="relative overflow-hidden rounded-xl bg-black/5">
                <img
                  src={photoPreview}
                  alt="Captured Rx preview"
                  referrerPolicy="no-referrer"
                  className="max-h-72 w-full object-contain bg-[#0F1E3A]"
                />
                <button
                  type="button"
                  onClick={clearPhoto}
                  className="absolute right-2.5 top-2.5 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-white/95 px-3 text-xs font-semibold text-[#9B1C1C] shadow-sm hover:bg-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{lang === 'bn' ? 'বাদ দিন' : 'Remove'}</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="text-[#4E5E7A] font-mono tabular-nums">
                  {photoSizeKb} KB · {photoHash ? `${photoHash.slice(0, 12)}…` : 'hashing'}
                </div>
                {hashing ? (
                  <span className="text-[#4E5E7A]">{lang === 'bn' ? 'যাচাই হচ্ছে...' : 'Checking hash...'}</span>
                ) : duplicateInfo?.duplicate ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#9B1C1C]">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    {lang === 'bn'
                      ? `ডুপ্লিকেট (${duplicateInfo.monthFolder || 'আগে জমা'})`
                      : `Duplicate (${duplicateInfo.monthFolder || 'existing'})`}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-medium text-[#0D2B6B]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {lang === 'bn' ? 'ইউনিক ফাইল হ্যাশ নিশ্চিত' : 'Unique file hash'}
                  </span>
                )}
              </div>

              {/* AI & Similar Rx Verification Status */}
              {!duplicateInfo?.duplicate && verifyingAi && (
                <div className="flex items-center gap-2 rounded-xl border border-[#B8C8E6] bg-[#E8EFFA] px-3.5 py-2.5 text-xs font-medium text-[#0D2B6B]">
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? 'AI দিয়ে প্রেসক্রিপশন যাচাই হচ্ছে (হেডার, সিল, সাইন ও সাদৃশ্য)...'
                      : 'Verifying prescription with AI (header, seal, signature & similarity)...'}
                  </span>
                </div>
              )}

              {!duplicateInfo?.duplicate && !verifyingAi && aiResult && (
                <div className="space-y-2.5">
                  {!aiResult.errorMessage && (
                    <div className="grid grid-cols-3 gap-2 text-[11px]">
                      {[
                        {
                          label: lang === 'bn' ? 'প্যাড হেডার' : 'Pad Header',
                          ok: aiResult.hasPadHeader,
                        },
                        {
                          label: lang === 'bn' ? 'ডাক্তার সিল' : 'Doctor Seal',
                          ok: aiResult.hasDoctorSeal,
                        },
                        {
                          label: lang === 'bn' ? 'ডাক্তার সাইন' : 'Signature',
                          ok: aiResult.hasDoctorSignature,
                        },
                      ].map((chk) => (
                        <div
                          key={chk.label}
                          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 font-medium ${
                            chk.ok
                              ? 'border-[#B8C8E6] bg-[#E8EFFA] text-[#0D2B6B]'
                              : 'border-[#F4C7C7] bg-[#FEF1F1] text-[#9B1C1C]'
                          }`}
                        >
                          {chk.ok ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span className="truncate">{chk.label}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {aiResult.status === 'ok' && (
                    <div className="flex items-start gap-2 rounded-xl border border-[#B8C8E6] bg-[#E8EFFA] px-3.5 py-2.5 text-xs text-[#0D2B6B]">
                      <ShieldCheck className="h-4 w-4 mt-0.5 shrink-0" />
                      <div>
                        <div className="font-semibold">
                          {lang === 'bn'
                            ? 'প্রেসক্রিপশন যাচাই সফল (হেডার, সিল ও সাইন পাওয়া গেছে)'
                            : 'Prescription verified (header, seal & signature found)'}
                        </div>
                        {(lang === 'bn' ? aiResult.summaryBn : aiResult.summaryEn) && (
                          <div className="mt-0.5 text-[#334563]">
                            {lang === 'bn' ? aiResult.summaryBn : aiResult.summaryEn}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {aiResult.status === 'warning' && (
                    <div className="rounded-xl border border-[#E5B85C] bg-[#FFF8E6] p-3.5 space-y-2.5 text-xs text-[#7A4B00]">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-[#B45309]" />
                        <div className="space-y-1">
                          <div className="font-semibold text-[#92400E]">
                            {lang === 'bn'
                              ? 'সতর্কতা: একই ছবি বা অগ্রহণযোগ্য ছবি গ্রহণ করা হবে না!'
                              : 'Warning: Duplicate or unacceptable images will not be accepted!'}
                          </div>
                          <ul className="list-disc pl-4 space-y-0.5 text-[#78350F]">
                            {aiResult.flags.map((flag) => (
                              <li key={flag}>
                                {lang === 'bn' ? AI_FLAG_LABELS[flag].bn : AI_FLAG_LABELS[flag].en}
                                {flag === 'similar_rx' && aiResult.similarMatchDate && (
                                  <span className="font-mono">
                                    {' '}
                                    ({aiResult.similarMatchDate}
                                    {aiResult.similarMatchDoctor ? ` · ${aiResult.similarMatchDoctor}` : ''})
                                  </span>
                                )}
                              </li>
                            ))}
                          </ul>
                          {(lang === 'bn' ? aiResult.summaryBn : aiResult.summaryEn) && (
                            <p className="text-[#78350F]">
                              {lang === 'bn' ? aiResult.summaryBn : aiResult.summaryEn}
                            </p>
                          )}
                          <p className="font-medium text-[#92400E]">
                            {lang === 'bn'
                              ? 'এই ছবিটি "সতর্ক" হিসেবে চিহ্নিত থাকবে এবং গুগল শিটেও সতর্ক ফ্ল্যাগ যুক্ত হবে।'
                              : 'If submitted, this record will be marked as a warning and flagged in Google Sheets.'}
                          </p>
                        </div>
                      </div>

                      <label className="flex items-start gap-2 pt-2 border-t border-[#F0D394] cursor-pointer text-[#78350F] font-medium">
                        <input
                          type="checkbox"
                          checked={warningAcknowledged}
                          onChange={(e) => setWarningAcknowledged(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-[#B45309] text-[#0D2B6B] focus:ring-[#0D2B6B]"
                        />
                        <span>
                          {lang === 'bn'
                            ? 'আমি বুঝেছি — একই বা অগ্রহণযোগ্য ছবি গ্রহণ হবে না; তবুও সতর্ক ফ্ল্যাগসহ রিভিউয়ের জন্য জমা দিতে চাই।'
                            : 'I understand duplicate or invalid images are not accepted; submit flagged for review.'}
                        </span>
                      </label>
                    </div>
                  )}

                  {aiResult.errorMessage && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE3F0] bg-white px-3.5 py-2.5 text-xs text-[#4E5E7A]">
                      <span>{aiResult.errorMessage}</span>
                      <button
                        type="button"
                        onClick={() => photoPreview && void runAiVerification(photoPreview, photoDHash, photoHash)}
                        className="inline-flex items-center gap-1 font-semibold text-[#0D2B6B] hover:underline shrink-0"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>{lang === 'bn' ? 'আবার যাচাই করুন' : 'Retry check'}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Location Capture */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="rxLocationText" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0F1C36]">
              <MapPin className="h-4 w-4 text-[#0D2B6B]" />
              <span>{lang === 'bn' ? 'লোকেশন' : 'Location'}</span>
            </label>
            <button
              type="button"
              disabled={locating}
              onClick={() => captureLocation(false)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CBD5E8] bg-white px-3 text-xs font-semibold text-[#0D2B6B] hover:bg-[#E8EFFA] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {locating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LocateFixed className="h-3.5 w-3.5" />
              )}
              <span>
                {locating
                  ? lang === 'bn'
                    ? 'নেওয়া হচ্ছে...'
                    : 'Locating...'
                  : locationLat !== null
                    ? lang === 'bn'
                      ? 'আপডেট করুন'
                      : 'Refresh GPS'
                    : lang === 'bn'
                      ? 'বর্তমান লোকেশন নিন'
                      : 'Capture GPS'}
              </span>
            </button>
          </div>

          {locationLat !== null && locationLng !== null && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#B8C8E6] bg-[#E8EFFA] px-3.5 py-2.5 text-xs">
              <div className="font-mono tabular-nums text-[#0F1C36]">
                {locationLat.toFixed(5)}, {locationLng.toFixed(5)}
                {locationAccuracy !== null && (
                  <span className="text-[#4E5E7A]"> · ±{Math.round(locationAccuracy)}m</span>
                )}
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={`https://www.google.com/maps?q=${locationLat},${locationLng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#0D2B6B] hover:underline"
                >
                  <span>{lang === 'bn' ? 'ম্যাপে দেখুন' : 'View Map'}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setLocationLat(null);
                    setLocationLng(null);
                    setLocationAccuracy(null);
                  }}
                  className="font-medium text-[#9B1C1C] hover:underline"
                >
                  {lang === 'bn' ? 'বাদ দিন' : 'Clear'}
                </button>
              </div>
            </div>
          )}

          {locationError && (
            <p className="rounded-xl border border-[#F4C7C7] bg-[#FEF1F1] px-3.5 py-2 text-xs text-[#9B1C1C]">
              {locationError}
            </p>
          )}

          <input
            id="rxLocationText"
            type="text"
            maxLength={LIMITS.LOCATION_TEXT_MAX}
            value={locationText}
            onChange={(e) => setLocationText(e.target.value)}
            placeholder={
              lang === 'bn'
                ? 'এলাকা, হাসপাতাল বা চেম্বারের নাম (ঐচ্ছিক)'
                : 'Area, hospital, or chamber name (optional)'
            }
            className="w-full min-h-[44px] rounded-xl border border-[#CBD5E8] bg-white px-3.5 text-sm text-[#0F1C36] focus:border-[#0D2B6B] focus:outline-none focus:ring-2 focus:ring-[#0D2B6B]/20"
          />
        </div>

        {/* Products 1-5 */}
        <div className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-semibold text-[#0F1C36]">
              {lang === 'bn' ? 'প্রোডাক্ট ১–৫' : 'Products 1–5'}
            </h2>
            <span className="text-xs text-[#4E5E7A]">
              {lang === 'bn' ? 'প্রোডাক্ট ১ আবশ্যক' : 'Product 1 required'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {selectedProducts.map((val, idx) => (
              <div key={idx} className={idx === 0 ? 'sm:col-span-2' : ''}>
                <label
                  htmlFor={`prod_${idx}`}
                  className="block text-xs font-medium text-[#4E5E7A] mb-1"
                >
                  {lang === 'bn' ? `প্রোডাক্ট ${idx + 1}` : `Product ${idx + 1}`}
                  {idx === 0 ? ' *' : ''}
                </label>
                <select
                  id={`prod_${idx}`}
                  required={idx === 0}
                  value={val}
                  onChange={(e) => {
                    const next = [...selectedProducts];
                    next[idx] = e.target.value;
                    setSelectedProducts(next);
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-[#CBD5E8] bg-white px-3 text-sm text-[#0F1C36] focus:border-[#0D2B6B] focus:outline-none focus:ring-2 focus:ring-[#0D2B6B]/20"
                >
                  <option value="">
                    {idx === 0
                      ? lang === 'bn'
                        ? 'প্রোডাক্ট নির্বাচন করুন'
                        : 'Select product'
                      : lang === 'bn'
                        ? '— ঐচ্ছিক —'
                        : '— Optional —'}
                  </option>
                  {productOptions.map((pName) => (
                    <option key={pName} value={pName}>
                      {pName}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>

        {/* Optional Notes */}
        <div>
          <label htmlFor="rxNotes" className="block text-sm font-medium text-[#0F1C36] mb-1.5">
            {lang === 'bn' ? 'মন্তব্য (ঐচ্ছিক)' : 'Notes (Optional)'}
          </label>
          <textarea
            id="rxNotes"
            rows={2}
            maxLength={LIMITS.NOTES_MAX}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={lang === 'bn' ? 'চেম্বার বা ভিজিট নোট লিখতে পারেন' : 'Optional visit or chamber note'}
            className="w-full rounded-xl border border-[#CBD5E8] bg-white px-3.5 py-2.5 text-sm text-[#0F1C36] focus:border-[#0D2B6B] focus:outline-none focus:ring-2 focus:ring-[#0D2B6B]/20"
          />
        </div>

        <button
          type="submit"
          disabled={
            submitting ||
            hashing ||
            verifyingAi ||
            (config.blockDuplicatePhoto && !!duplicateInfo?.duplicate) ||
            (aiResult?.status === 'warning' && !warningAcknowledged) ||
            (isSignedIn && !parsedCode.valid)
          }
          className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#0D2B6B] px-6 text-sm font-semibold text-white hover:bg-[#091F4F] disabled:opacity-50 active:scale-[0.99] transition-all"
        >
          {submitting
            ? lang === 'bn'
              ? 'জমা হচ্ছে...'
              : 'Submitting...'
            : verifyingAi
              ? lang === 'bn'
                ? 'AI যাচাই চলছে...'
                : 'Verifying photo...'
              : isSignedIn
                ? aiResult?.status === 'warning'
                  ? lang === 'bn'
                    ? 'সতর্ক ফ্ল্যাগসহ Rx জমা দিন'
                    : 'Submit Rx with Warning Flag'
                  : lang === 'bn'
                    ? 'Rx জমা দিন'
                    : 'Submit Rx'
                : lang === 'bn'
                  ? 'জমা দিতে Google সাইন-ইন করুন'
                  : 'Sign in with Google to Submit'}
        </button>
      </form>

      {/* Right sidebar summary */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="rounded-2xl bg-white border border-[#DCE3F0] p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#0F1C36]">
            {lang === 'bn' ? 'আপনার সারসংক্ষেপ' : 'Your Summary'}
          </h2>
          <div className="grid grid-cols-2 gap-4 pt-1">
            <div>
              <div className="text-2xl font-bold tabular-nums text-[#0F1C36]">{todayCount}</div>
              <div className="text-xs text-[#4E5E7A]">{lang === 'bn' ? 'আজকের Rx' : "Today's Rx"}</div>
            </div>
            <div>
              <div className="text-2xl font-bold tabular-nums text-[#0F1C36]">{lastMonthCount}</div>
              <div className="text-xs text-[#4E5E7A]">
                {lang === 'bn' ? `গত মাস (${lastMonthKey})` : `Last Month (${lastMonthKey})`}
              </div>
            </div>
            <div className="col-span-2 rounded-xl border border-[#DCE3F0] bg-[#F7F9FC] px-3.5 py-3 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-[#4E5E7A]">
                  {lang === 'bn' ? 'পার্থক্য (আজ বনাম গত মাস)' : 'Diff (Today vs Last Month)'}
                </span>
                <span
                  className={`text-sm font-bold font-mono tabular-nums ${
                    diffTodayVsLastMonth > 0
                      ? 'text-[#0D2B6B]'
                      : diffTodayVsLastMonth < 0
                        ? 'text-[#9B1C1C]'
                        : 'text-[#4E5E7A]'
                  }`}
                >
                  {formatSignedDiff(diffTodayVsLastMonth)}{' '}
                  <span className="font-sans text-[11px] font-medium">
                    {diffTodayVsLastMonth > 0
                      ? lang === 'bn' ? 'বেশি' : 'more'
                      : diffTodayVsLastMonth < 0
                        ? lang === 'bn' ? 'কম' : 'less'
                        : lang === 'bn' ? 'সমান' : 'equal'}
                  </span>
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 border-t border-[#DCE3F0] pt-2 text-xs">
                <span className="text-[#4E5E7A]">
                  {lang === 'bn' ? `চলতি মাস (${thisMonthKey})` : `This Month (${thisMonthKey})`}
                </span>
                <span className="font-mono tabular-nums text-[#0F1C36] font-medium">
                  {thisMonthCount}{' '}
                  <span className={diffMonthVsLastMonth < 0 ? 'text-[#9B1C1C]' : 'text-[#0D2B6B]'}>
                    ({formatSignedDiff(diffMonthVsLastMonth)})
                  </span>
                </span>
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold tabular-nums text-[#0F1C36]">{doctors.length}</div>
              <div className="text-xs text-[#4E5E7A]">{lang === 'bn' ? 'ডাক্তার তালিকা' : 'Doctors'}</div>
            </div>
            <div>
              <div className="text-2xl font-bold tabular-nums text-[#0F1C36]">{productOptions.length}</div>
              <div className="text-xs text-[#4E5E7A]">{lang === 'bn' ? 'সক্রিয় প্রোডাক্ট' : 'Active Products'}</div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#DCE3F0] p-5 space-y-3 text-xs text-[#4E5E7A]">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0F1C36]">
            <FolderOpen className="h-4 w-4 text-[#0D2B6B]" />
            <span>{lang === 'bn' ? 'ফিল্ড টিম কোড ফরম্যাট' : 'Field Code Format'}</span>
          </div>
          <ul className="space-y-2 leading-relaxed">
            <li className="flex justify-between gap-2 border-b border-[#EDF1F8] pb-2">
              <span className="font-mono font-medium text-[#0F1C36]">CB17</span>
              <span>{lang === 'bn' ? 'জোন CB · ম্যানেজার CB10 · MPO' : 'Zone CB · Mgr CB10 · MPO'}</span>
            </li>
            <li className="flex justify-between gap-2 border-b border-[#EDF1F8] pb-2">
              <span className="font-mono font-medium text-[#0F1C36]">CB10</span>
              <span>{lang === 'bn' ? 'জোন CB · ফিল্ড ম্যানেজার' : 'Zone CB · Field Manager'}</span>
            </li>
            <li className="flex justify-between gap-2 border-b border-[#EDF1F8] pb-2">
              <span className="font-mono font-medium text-[#0F1C36]">CB / CB00</span>
              <span>{lang === 'bn' ? 'জোন CB · জোনাল ম্যানেজার' : 'Zone CB · Zonal Manager'}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span>{lang === 'bn' ? 'ডাক্তার ক্যাটাগরি' : 'Doctor Category'}</span>
              <span className="font-medium text-[#0F1C36]">MBBS / DMF / RMP(PC)</span>
            </li>
          </ul>
        </div>
      </aside>
    </div>
  );
};
