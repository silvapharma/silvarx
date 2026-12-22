export type AppTab = 'submit' | 'history' | 'doctors' | 'products' | 'kit';
export type Lang = 'bn' | 'en';
export type FieldRole = 'mpo' | 'fm' | 'zm';
export type MainDoctorCategory = 'MBBS' | 'DMF' | 'RMP(PC)';
export type AiVerifyStatus = 'ok' | 'warning' | 'unverified';
export type AiWarningFlag =
  | 'not_prescription'
  | 'missing_header'
  | 'missing_seal'
  | 'missing_signature'
  | 'similar_rx'
  | 'screen_or_edited'
  | 'blurry';

export const AI_FLAG_LABELS: Record<AiWarningFlag, { bn: string; en: string }> = {
  not_prescription: { bn: 'প্রেসক্রিপশন নয় / অগ্রহণযোগ্য ছবি', en: 'Not a prescription' },
  missing_header: { bn: 'প্যাডের হেডার নেই', en: 'Missing pad header' },
  missing_seal: { bn: 'ডাক্তারের সিল নেই', en: 'Missing doctor seal' },
  missing_signature: { bn: 'ডাক্তারের সাইন নেই', en: 'Missing doctor signature' },
  similar_rx: { bn: 'একই রকম প্রেসক্রিপশন আগে জমা হয়েছে', en: 'Similar Rx already submitted' },
  screen_or_edited: { bn: 'স্ক্রিন থেকে তোলা বা সন্দেহজনক ছবি', en: 'Screen capture or edited image' },
  blurry: { bn: 'ছবি ঝাপসা বা অস্পষ্ট', en: 'Blurry or unreadable image' },
};

export function formatAiFlags(flags: string[] | undefined, lang: Lang): string {
  if (!Array.isArray(flags) || flags.length === 0) return '';
  return flags
    .map((f) => {
      const entry = (AI_FLAG_LABELS as Record<string, { bn: string; en: string } | undefined>)[f];
      return entry ? (lang === 'bn' ? entry.bn : entry.en) : f;
    })
    .filter(Boolean)
    .join('; ');
}

export interface RxAiCheckResult {
  status: AiVerifyStatus;
  flags: AiWarningFlag[];
  isPrescription: boolean;
  hasPadHeader: boolean;
  hasDoctorSeal: boolean;
  hasDoctorSignature: boolean;
  isScreenOrEdited: boolean;
  isBlurryOrUnreadable: boolean;
  confidence: number;
  summaryBn: string;
  summaryEn: string;
  similarWarning: boolean;
  similarMatchDate?: string;
  similarMatchDoctor?: string;
  similarDistance?: number;
  errorMessage?: string;
}

export interface ParsedFieldCode {
  valid: boolean;
  normalized: string;
  zoneCode: string;
  managerCode: string;
  role: FieldRole;
  roleLabelBn: string;
  roleLabelEn: string;
  numericPart: number;
  officerDigit: number;
  errorBn?: string;
  errorEn?: string;
}

export interface SilvaConfig {
  sheetId: string;
  sheetGid: string;
  folderId: string;
  monthSubfolder: boolean;
  blockDuplicatePhoto: boolean;
  cameraOnly: boolean;
  sharePhotosByLink: boolean;
  webAppUrl: string;
  githubUsername: string;
  repoName: string;
  packageId: string;
  appName: string;
  categories: string[];
  subCategories?: string[];
  defaultProducts: string[];
  updatedByUid?: string;
  updatedAt?: unknown;
}

export interface Doctor {
  id: string;
  name: string;
  nameLower: string;
  category: string;
  mainCategory?: string;
  subCategory?: string;
  addedByMpo: string;
  addedByCode?: string;
  addedByUid: string;
  addedDate: string;
  scope: 'shared';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  name: string;
  code: string;
  active: boolean;
  sortOrder: number;
  scope: 'shared';
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RxSubmission {
  id: string;
  mpoName: string;
  fieldCode?: string;
  zoneCode?: string;
  managerCode?: string;
  role?: FieldRole;
  doctorId: string;
  doctorName: string;
  category: string;
  mainCategory?: string;
  subCategory?: string;
  rxDate: string;
  monthFolder: string;
  photoFileName: string;
  photoHash: string;
  photoDHash?: string;
  photoSizeKb: number;
  photoMime: string;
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
  submittedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RxHashRecord {
  photoHash: string;
  monthFolder: string;
  photoFileName: string;
  submittedByUid: string;
  createdAt?: unknown;
}

export interface PrivateProfile {
  ownerId: string;
  mpoName: string;
  fieldCode?: string;
  zoneCode?: string;
  managerCode?: string;
  role?: FieldRole;
  phone?: string;
  photoUrl?: string;
  territory: string;
  email: string;
  updatedAt?: unknown;
}

export const LIMITS = {
  APP_NAME_MAX: 40,
  SHEET_ID_MAX: 120,
  SHEET_GID_MAX: 32,
  FOLDER_ID_MAX: 120,
  WEB_APP_URL_MAX: 300,
  GITHUB_USER_MAX: 64,
  REPO_NAME_MAX: 80,
  PACKAGE_ID_MAX: 100,
  DOCTOR_NAME_MIN: 2,
  DOCTOR_NAME_MAX: 120,
  CATEGORY_MAX: 80,
  SUB_CATEGORY_MAX: 60,
  MPO_NAME_MAX: 80,
  PHONE_MAX: 24,
  PHOTO_URL_MAX: 500,
  FIELD_CODE_MAX: 10,
  ZONE_CODE_MAX: 4,
  MANAGER_CODE_MAX: 10,
  PRODUCT_NAME_MAX: 100,
  PRODUCT_CODE_MAX: 32,
  NOTES_MAX: 400,
  LOCATION_TEXT_MAX: 160,
  AI_NOTE_MAX: 300,
  AI_FLAGS_MAX: 10,
  MAX_PRODUCTS_PER_RX: 5,
  MAX_CATEGORIES: 20,
  MAX_SUB_CATEGORIES: 30,
  MAX_DEFAULT_PRODUCTS: 100,
  PHOTO_FILENAME_MAX: 160,
  CHECKLIST_MAX: 40,
} as const;

export const ADMIN_EMAIL = 'silvautube@gmail.com';
export const ADMIN_EMAILS: string[] = [
  'mailruhidhasan@gmail.com',
  'silvautube@gmail.com',
];

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export const MAIN_CATEGORIES: MainDoctorCategory[] = ['MBBS', 'DMF', 'RMP(PC)'];

export const MBBS_SUB_CATEGORIES: string[] = [
  'GP',
  'Medicine',
  'Cardiology',
  'Gynecology & Obs',
  'Pediatrics',
  'Orthopedics',
  'ENT',
  'Surgery',
  'Dermatology',
  'Neurology',
  'Ophthalmology',
  'Chest / Pulmonology',
  'Gastroenterology',
  'Diabetes & Endocrine',
  'Urology',
  'Psychiatry',
  'Dentistry',
];

export const DEFAULT_CATEGORIES: string[] = [...MAIN_CATEGORIES];

export const DEFAULT_PRODUCTS: string[] = [
  'Aerofen 100 ml Syp.',
  'Alvital Tab.',
  'Ambosil 100 ml Syp.',
  'Calsil Plus 60 Tab.',
  'Cipronil 500 mg Tab.',
  'Cipronil 60 ml PFS',
  'Domsil 10 mg Tab.',
  'DUET (500+65) mg Tab.',
  'Esosil 20 mg Tab',
  'Itranox 100 Cap',
  'Itranox 200 Tab',
  'Macrozith 500 Tab.',
  'Macrozith 15 ml GFS',
  'Macrozith 35 ml GFS',
  'Multi Gold Tab',
  'Multitonic 100 ml Syp.',
  'Multitonic 200 ml Syp.',
  'Neurex-B Tab.',
  'Omesil 20 Cap.',
  'Orifen 100 mg Tab.',
  'Pantosil 20 mg Tab.',
  'Probac 250 mg Tab',
  'Probac 500 mg Tab',
  'Probac Plus 250 mg Tab',
  'Probac Plus 500 mg Tab',
  'Respi-D',
  'Respi-M',
  'Sifena 120 mg Tab',
  'Silmon 10 mg Tab.',
  'Sicef 500 mg Cap.',
  'Sicef 100 ml PFS',
  'Supraxim 200 mg Cap.',
  'Supraxim 50 ml PFS',
  'Timem 50 mg Tab.',
  'Torolac 10 mg Tab.',
];

export const DEFAULT_CONFIG: SilvaConfig = {
  sheetId: '1jvvZ2vYdPeXOsJAFtMtWbHVYtBx4pqi_0rzHmH0bt3o',
  sheetGid: '0',
  folderId: '1tfQ8ZlwDIQ-5TYlDPKJUeOlU43ucvXju',
  monthSubfolder: true,
  blockDuplicatePhoto: true,
  cameraOnly: true,
  sharePhotosByLink: false,
  webAppUrl: '',
  githubUsername: '',
  repoName: 'silvarx.github.io',
  packageId: 'com.silvapharma.rx',
  appName: 'Silva Pharmaceuticals PLC',
  categories: [...MAIN_CATEGORIES],
  subCategories: [...MBBS_SUB_CATEGORIES],
  defaultProducts: [...DEFAULT_PRODUCTS],
};

/**
 * Parses a field team code following the hierarchy:
 * - "AB12" / "CB17" -> Zone "CB", Manager "CB10", Own "CB17", Role "mpo", officerDigit 7
 * - "CB10" / "AB20" -> Zone "CB", Manager "CB10", Own "CB10", Role "fm" (Field Manager)
 * - "CB" / "CB00"   -> Zone "CB", Manager "CB00", Own "CB00", Role "zm" (Zonal Manager)
 */
export function parseFieldCode(raw: string): ParsedFieldCode {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

  // Zonal Manager: 2 letters only (e.g. "CB")
  if (/^[A-Z]{2}$/.test(cleaned)) {
    return {
      valid: true,
      normalized: `${cleaned}00`,
      zoneCode: cleaned,
      managerCode: `${cleaned}00`,
      role: 'zm',
      roleLabelBn: 'জোনাল ম্যানেজার (ZM)',
      roleLabelEn: 'Zonal Manager (ZM)',
      numericPart: 0,
      officerDigit: 0,
    };
  }

  // Standard 2 letters + 2 digits (e.g. "CB00", "CB10", "CB17")
  const match = /^([A-Z]{2})(\d{2})$/.exec(cleaned);
  if (!match) {
    return {
      valid: false,
      normalized: cleaned,
      zoneCode: '',
      managerCode: '',
      role: 'mpo',
      roleLabelBn: '',
      roleLabelEn: '',
      numericPart: -1,
      officerDigit: -1,
      errorBn: 'সঠিক কোড দিন। উদাহরণ: MPO হলে AB12/CB17, ফিল্ড ম্যানেজার হলে CB10, জোনাল ম্যানেজার হলে CB বা CB00।',
      errorEn: 'Enter a valid code, e.g. AB12/CB17 (MPO), CB10 (Field Manager), or CB / CB00 (Zonal Manager).',
    };
  }

  const zoneCode = match[1];
  const num = Number(match[2]);
  const tens = Math.floor(num / 10) * 10;
  const unit = num % 10;
  const tensStr = String(tens).padStart(2, '0');

  if (num === 0) {
    return {
      valid: true,
      normalized: `${zoneCode}00`,
      zoneCode,
      managerCode: `${zoneCode}00`,
      role: 'zm',
      roleLabelBn: 'জোনাল ম্যানেজার (ZM)',
      roleLabelEn: 'Zonal Manager (ZM)',
      numericPart: 0,
      officerDigit: 0,
    };
  }

  if (unit === 0) {
    return {
      valid: true,
      normalized: `${zoneCode}${tensStr}`,
      zoneCode,
      managerCode: `${zoneCode}${tensStr}`,
      role: 'fm',
      roleLabelBn: 'ফিল্ড ম্যানেজার (FM)',
      roleLabelEn: 'Field Manager (FM)',
      numericPart: num,
      officerDigit: 0,
    };
  }

  return {
    valid: true,
    normalized: cleaned,
    zoneCode,
    managerCode: `${zoneCode}${tensStr}`,
    role: 'mpo',
    roleLabelBn: 'MPO',
    roleLabelEn: 'MPO',
    numericPart: num,
    officerDigit: unit,
  };
}

export function getRoleLabel(role: FieldRole | undefined, lang: Lang): string {
  if (role === 'zm') return lang === 'bn' ? 'জোনাল ম্যানেজার (ZM)' : 'Zonal Manager (ZM)';
  if (role === 'fm') return lang === 'bn' ? 'ফিল্ড ম্যানেজার (FM)' : 'Field Manager (FM)';
  return 'MPO';
}

export function formatDoctorCategory(mainCategory?: string, subCategory?: string, legacyCategory?: string): string {
  const main = (mainCategory || '').trim();
  const sub = (subCategory || '').trim();
  if (main) {
    return main === 'MBBS' && sub ? `MBBS (${sub})` : main;
  }
  return (legacyCategory || '').trim();
}

export function inferMainAndSubCategory(
  mainCategory?: string,
  subCategory?: string,
  legacyCategory?: string,
): { main: MainDoctorCategory; sub: string } {
  if (mainCategory === 'MBBS' || mainCategory === 'DMF' || mainCategory === 'RMP(PC)') {
    return {
      main: mainCategory,
      sub: mainCategory === 'MBBS' ? (subCategory || '').trim() : '',
    };
  }
  const legacy = (legacyCategory || '').trim();
  if (legacy === 'DMF') return { main: 'DMF', sub: '' };
  if (/^RMP/i.test(legacy)) return { main: 'RMP(PC)', sub: '' };
  const mbbsMatch = /^MBBS\s*\((.+)\)$/i.exec(legacy);
  if (mbbsMatch) return { main: 'MBBS', sub: mbbsMatch[1].trim() };
  if (/^MBBS$/i.test(legacy)) return { main: 'MBBS', sub: '' };
  if (MBBS_SUB_CATEGORIES.some((s) => s.toLowerCase() === legacy.toLowerCase())) {
    return { main: 'MBBS', sub: legacy };
  }
  return { main: 'MBBS', sub: '' };
}

export interface SetupStepItem {
  id: string;
  phase: 'A' | 'B' | 'C' | 'D' | 'S';
  titleBn: string;
  titleEn: string;
  detailBn: string;
  detailEn: string;
}

export const SETUP_STEPS: SetupStepItem[] = [
  {
    id: 'a1',
    phase: 'A',
    titleBn: 'Google Sheet খুলে Apps Script ওপেন করুন',
    titleEn: 'Open Extensions → Apps Script in Google Sheet',
    detailBn: 'আপনার নির্ধারিত Google Sheet খুলুন, তারপর Extensions → Apps Script-এ যান।',
    detailEn: 'Open your target Google Sheet and launch Extensions → Apps Script.',
  },
  {
    id: 'a2',
    phase: 'A',
    titleBn: 'Code.gs পেস্ট করুন',
    titleEn: 'Paste generated Code.gs',
    detailBn: 'Code.gs-এর পুরোনো লেখা মুছে এই কিট থেকে কপি বা ডাউনলোড করা Code.gs বসান।',
    detailEn: 'Replace existing Code.gs content with the configured Code.gs from this kit.',
  },
  {
    id: 'a3',
    phase: 'A',
    titleBn: 'Index.html ফাইল তৈরি করুন',
    titleEn: 'Create HTML file named exactly Index',
    detailBn: 'বাঁ পাশে + → HTML চাপুন। নাম দিন হুবহু Index (.html লাগবে না) এবং Index.html কোড পেস্ট করুন।',
    detailEn: 'Click + → HTML, name it exactly Index, and paste the generated Index.html code.',
  },
  {
    id: 'a4',
    phase: 'A',
    titleBn: 'setup ফাংশন Run করে অনুমতি দিন',
    titleEn: 'Run setup() and authorize permissions',
    detailBn: 'সেভ করে ফাংশন তালিকা থেকে setup বেছে Run চাপুন (Advanced → Go to … (unsafe) → Allow)। Log-এ কলাম ও ফোল্ডার যাচাই করুন।',
    detailEn: 'Save, select setup from the dropdown, run it, and approve access. Confirm folder and column checks in logs.',
  },
  {
    id: 'a5',
    phase: 'A',
    titleBn: 'Web app হিসেবে Deploy করুন (Anyone)',
    titleEn: 'Deploy as Web app with access set to Anyone',
    detailBn: 'Deploy → New deployment → Web app। Execute as: Me, Who has access: Anyone। প্রাপ্ত /exec লিংক কপি করুন।',
    detailEn: 'Deploy → New deployment → Web app. Execute as: Me, Who has access: Anyone. Copy the /exec URL.',
  },
  {
    id: 'b1',
    phase: 'B',
    titleBn: 'GitHub Pages wrapper-এ /exec লিংক বসান',
    titleEn: 'Paste /exec URL into wrapper index.html',
    detailBn: 'ওপরের কনফিগ ফিল্ডে /exec লিংক দিলে ডাউনলোড করা index.html-এ স্বয়ংক্রিয়ভাবে বসে যাবে।',
    detailEn: 'Entering your /exec URL above automatically injects it into the downloadable wrapper index.html.',
  },
  {
    id: 'b2',
    phase: 'B',
    titleBn: 'Public GitHub repository তৈরি করুন',
    titleEn: 'Create public repository (username.github.io)',
    detailBn: 'সব ছোট হাতের অক্ষরে Public repository বানান। নতুন অ্যাপের জন্য আলাদা নাম (যেমন attendance) ব্যবহার করুন।',
    detailEn: 'Create a lowercase Public repository named username.github.io (or a subpath repo for extra apps).',
  },
  {
    id: 'b3',
    phase: 'B',
    titleBn: 'সব ফাইল ও icons আপলোড করে Pages চালু করুন',
    titleEn: 'Upload wrapper files and enable GitHub Pages',
    detailBn: 'index.html, manifest.json, sw.js, .nojekyll ও icons/ ফোল্ডার আপলোড করে Settings → Pages থেকে main / (root) নির্বাচন করুন।',
    detailEn: 'Upload index.html, manifest.json, sw.js, .nojekyll, and icons/, then enable Pages on main / (root).',
  },
  {
    id: 'c1',
    phase: 'C',
    titleBn: 'PWABuilder দিয়ে APK তৈরি করুন',
    titleEn: 'Generate Android APK on pwabuilder.com',
    detailBn: 'pwabuilder.com-এ GitHub Pages লিংক দিন → Package for stores → Android। Package ID দিন com.silvapharma.rx।',
    detailEn: 'Paste your GitHub Pages URL in pwabuilder.com → Package for stores → Android with your Package ID.',
  },
  {
    id: 'c2',
    phase: 'C',
    titleBn: 'signing.keystore নিরাপদ স্থানে সংরক্ষণ করুন',
    titleEn: 'Safely archive signing.keystore and password',
    detailBn: 'প্রথমবার "New" চাবি বানান। পরের সব আপডেটে অবশ্যই "Use mine" বেছে আগের keystore ও পাসওয়ার্ড দিন।',
    detailEn: 'Generate a new key once, then always choose "Use mine" for future updates. Losing it prevents in-place updates.',
  },
  {
    id: 'd1',
    phase: 'D',
    titleBn: '.well-known/assetlinks.json যুক্ত করুন',
    titleEn: 'Add .well-known/assetlinks.json to hide URL bar',
    detailBn: 'PWABuilder zip-এর assetlinks.json ফাইলটি GitHub-এ .well-known/assetlinks.json নামে Commit করুন এবং ব্রাউজারে যাচাই করুন।',
    detailEn: 'Commit assetlinks.json under .well-known/assetlinks.json so Chrome removes the top address bar.',
  },
  {
    id: 's1',
    phase: 'S',
    titleBn: 'SHARE_PHOTOS_BY_LINK = false নিশ্চিত করুন',
    titleEn: 'Keep SHARE_PHOTOS_BY_LINK set to false',
    detailBn: 'Rx ছবিতে রোগীর সংবেদনশীল তথ্য থাকে। শুধু অনুমোদিত Drive ফোল্ডার অ্যাক্সেস থাকা ব্যক্তিরাই যেন ছবি দেখতে পান।',
    detailEn: 'Rx photos contain patient information. Keep link sharing disabled so only Drive editors can view them.',
  },
];

export const TROUBLESHOOTING_ITEMS = [
  {
    issueBn: 'GitHub-এ 404 "There isn\'t a GitHub Pages site here"',
    issueEn: 'GitHub 404 "There isn\'t a GitHub Pages site here"',
    fixBn: 'repository-র নাম ছোট হাতের অক্ষরে সঠিক কিনা, Public কিনা, Pages চালু আছে কিনা এবং ফাইল মূল root-এ আছে কিনা যাচাই করুন।',
    fixEn: 'Verify the repo name is lowercase, Public, Pages is enabled on main /(root), and files are not nested in a subfolder.',
  },
  {
    issueBn: 'অ্যাপ খোলে কিন্তু সাদা পাতা',
    issueEn: 'App opens to a blank white screen',
    fixBn: 'index.html-এ সঠিক /exec লিংক বসানো হয়েছে কিনা এবং Deployment-এ Who has access "Anyone" আছে কিনা দেখুন।',
    fixEn: 'Confirm the /exec URL is set in index.html and Apps Script access is set to "Anyone".',
  },
  {
    issueBn: 'Google লগইন চায় বা আটকে যায়',
    issueEn: 'Prompts for Google login or loops',
    fixBn: 'Deploy → Manage deployments → Edit → Who has access: Anyone করে New version দিন।',
    fixEn: 'Edit the existing deployment, set Who has access to Anyone, and save as New version.',
  },
  {
    issueBn: '"ফর্ম লোড করা যায়নি" ত্রুটি',
    issueEn: '"Could not load form" error',
    fixBn: 'SHEET_ID সঠিক কিনা এবং যে অ্যাকাউন্ট দিয়ে Deploy করেছেন তার শিটে Editor অ্যাক্সেস আছে কিনা দেখুন।',
    fixEn: 'Double-check SHEET_ID and verify the deploying account has Editor access to the Sheet.',
  },
  {
    issueBn: 'ছবি সেভ হয় না',
    issueEn: 'Rx photos fail to save',
    fixBn: 'FOLDER_ID সঠিক কিনা এবং ছবির Drive ফোল্ডারে Editor অ্যাক্সেস আছে কিনা যাচাই করুন।',
    fixEn: 'Double-check FOLDER_ID and ensure Editor permission on the destination Drive folder.',
  },
  {
    issueBn: 'ওপরের লিংকের বার সরে না',
    issueEn: 'Address bar stays visible in APK',
    fixBn: '.well-known/assetlinks.json সর্বশেষ APK-এর ফাইল কিনা, package_name মিলছে কিনা এবং root-এ .nojekyll আছে কিনা দেখুন। এরপর Chrome cache পরিষ্কার করে পুনঃইন্সটল করুন।',
    fixEn: 'Verify assetlinks.json matches the latest keystore & package_name, .nojekyll exists, then clear Chrome cache and reinstall.',
  },
];

export function formatTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getMonthFolder(isoDate: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return isoDate.slice(0, 7);
  }
  return formatTodayIso().slice(0, 7);
}

export function getPreviousMonthFolder(monthKey: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!m) {
    return getPreviousMonthFolder(formatTodayIso().slice(0, 7));
  }
  let year = Number(m[1]);
  let month = Number(m[2]) - 1;
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function formatSignedDiff(diff: number): string {
  if (diff > 0) return `+${diff}`;
  if (diff < 0) return `−${Math.abs(diff)}`;
  return '0';
}

export function sanitizeId(input: string): string {
  return input.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

export function makeSafeDocId(prefix: string): string {
  const rand = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
    : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now()}_${rand}`;
}
