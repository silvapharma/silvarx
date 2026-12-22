import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckSquare,
  Copy,
  Download,
  PackageOpen,
  Save,
  Square,
} from 'lucide-react';
import {
  downloadFullKitZip,
  generateAssetLinksTemplate,
  generateGenericCodeGs,
  generateGenericIndexHtml,
  generateSilvaCodeGs,
  generateSilvaIndexHtml,
  generateWrapperIndexHtml,
  generateWrapperManifestJson,
  generateWrapperSwJs,
  inferGenericFields,
} from '../lib/kitTemplates';
import {
  LIMITS,
  SETUP_STEPS,
  TROUBLESHOOTING_ITEMS,
  type Lang,
  type SilvaConfig,
} from '../types/silva';

interface KitBuilderViewProps {
  lang: Lang;
  config: SilvaConfig;
  isAdmin: boolean;
  checkedStepIds: string[];
  onSaveConfig: (next: SilvaConfig) => Promise<void>;
  onToggleChecklistStep: (stepId: string) => void;
}

type KitFileTab =
  | 'code_gs'
  | 'apps_index'
  | 'gh_index'
  | 'gh_manifest'
  | 'gh_sw'
  | 'assetlinks'
  | 'generic_code'
  | 'generic_index';

export const KitBuilderView: React.FC<KitBuilderViewProps> = ({
  lang,
  config,
  isAdmin,
  checkedStepIds,
  onSaveConfig,
  onToggleChecklistStep,
}) => {
  const [draft, setDraft] = useState<SilvaConfig>(config);
  const [categoriesText, setCategoriesText] = useState(config.categories.join('\n'));

  useEffect(() => {
    setDraft(config);
    setCategoriesText(config.categories.join('\n'));
  }, [config]);
  const [activeFile, setActiveFile] = useState<KitFileTab>('code_gs');
  const [genericTitle, setGenericTitle] = useState('Field Visit Form');
  const [genericHeaders, setGenericHeaders] = useState(
    'Timestamp | কর্মীর নাম | মোবাইল | তারিখ | ঠিকানা | ছবি | মন্তব্য (ঐচ্ছিক)',
  );
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const mergedConfig: SilvaConfig = useMemo(() => {
    const parsedCats = categoriesText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, LIMITS.MAX_CATEGORIES);
    return {
      ...draft,
      categories: parsedCats.length > 0 ? parsedCats : config.categories,
    };
  }, [draft, categoriesText, config.categories]);

  const files: { id: KitFileTab; label: string; filename: string; content: string }[] = useMemo(
    () => [
      { id: 'code_gs', label: 'Code.gs', filename: 'Code.gs', content: generateSilvaCodeGs(mergedConfig) },
      { id: 'apps_index', label: 'Index.html', filename: 'Index.html', content: generateSilvaIndexHtml(mergedConfig) },
      { id: 'gh_index', label: 'GH index.html', filename: 'index.html', content: generateWrapperIndexHtml(mergedConfig) },
      { id: 'gh_manifest', label: 'manifest.json', filename: 'manifest.json', content: generateWrapperManifestJson(mergedConfig) },
      { id: 'gh_sw', label: 'sw.js', filename: 'sw.js', content: generateWrapperSwJs() },
      { id: 'assetlinks', label: 'assetlinks.json', filename: 'assetlinks.json', content: generateAssetLinksTemplate(mergedConfig) },
      {
        id: 'generic_code',
        label: 'Generic Code.gs',
        filename: 'Generic_Code.gs',
        content: generateGenericCodeGs(genericTitle, mergedConfig.sheetId, mergedConfig.folderId, genericHeaders),
      },
      {
        id: 'generic_index',
        label: 'Generic Index.html',
        filename: 'Generic_Index.html',
        content: generateGenericIndexHtml(genericTitle, genericHeaders),
      },
    ],
    [mergedConfig, genericTitle, genericHeaders],
  );

  const currentFile = files.find((f) => f.id === activeFile) || files[0];
  const inferredFields = useMemo(() => inferGenericFields(genericHeaders), [genericHeaders]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownloadSingle = () => {
    const blob = new Blob([currentFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = currentFile.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = async () => {
    setZipping(true);
    try {
      await downloadFullKitZip(mergedConfig, genericTitle, genericHeaders);
    } finally {
      setZipping(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveMsg(null);
    try {
      await onSaveConfig(mergedConfig);
      setSaveMsg(lang === 'bn' ? 'সেটিংস সংরক্ষিত হয়েছে।' : 'Settings saved.');
    } catch (err) {
      setSaveMsg(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const doneCount = checkedStepIds.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-semibold tracking-tight text-[#0F1C36]">
            {lang === 'bn' ? 'Apps Script ও GitHub Pages কিট' : 'Apps Script & GitHub Pages Kit'}
          </h1>
          <p className="mt-1 text-xs text-[#4E5E7A]">
            {lang === 'bn'
              ? 'ধাপ A–D সেটআপ চেকলিস্ট, Code.gs, Android মোড়ক ও Generic Form টেমপ্লেট'
              : 'Steps A–D checklist, Code.gs, Android PWA wrapper & Generic Form generator'}
          </p>
        </div>
        <button
          type="button"
          disabled={zipping}
          onClick={handleDownloadZip}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0D2B6B] px-5 text-xs font-semibold text-white hover:bg-[#091F4F] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <PackageOpen className="h-4 w-4" />
          <span>{zipping ? (lang === 'bn' ? 'তৈরি হচ্ছে...' : 'Bundling...') : lang === 'bn' ? 'সম্পূর্ণ কিট (.zip) ডাউনলোড' : 'Download Full Kit (.zip)'}</span>
        </button>
      </div>

      {/* Config Settings */}
      <section className="rounded-2xl bg-white border border-[#DCE3F0] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE3F0] pb-3">
          <h2 className="text-sm font-semibold text-[#0F1C36]">
            {lang === 'bn' ? 'Silva Pharmaceuticals PLC সেটিংস (Code.gs ও PWABuilder)' : 'Silva Pharmaceuticals PLC Settings (Code.gs & PWABuilder)'}
          </h2>
          {isAdmin && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#0D2B6B] px-3.5 text-xs font-semibold text-white hover:bg-[#091F4F] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? '...' : lang === 'bn' ? 'ক্লাউডে সেভ করুন' : 'Save Settings'}</span>
            </button>
          )}
        </div>
        {saveMsg && <p className="text-xs font-medium text-[#0D2B6B]">{saveMsg}</p>}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#4E5E7A] mb-1">SHEET_ID</label>
            <input
              type="text"
              maxLength={LIMITS.SHEET_ID_MAX}
              value={draft.sheetId}
              onChange={(e) => setDraft({ ...draft, sheetId: e.target.value })}
              placeholder="/d/ আর /edit-এর মাঝের অংশ"
              className="w-full min-h-[42px] rounded-lg border border-[#CBD5E8] px-3 text-xs font-mono focus:border-[#0D2B6B] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4E5E7A] mb-1">SHEET_GID</label>
            <input
              type="text"
              maxLength={LIMITS.SHEET_GID_MAX}
              value={draft.sheetGid}
              onChange={(e) => setDraft({ ...draft, sheetGid: e.target.value })}
              placeholder="0"
              className="w-full min-h-[42px] rounded-lg border border-[#CBD5E8] px-3 text-xs font-mono focus:border-[#0D2B6B] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4E5E7A] mb-1">FOLDER_ID</label>
            <input
              type="text"
              maxLength={LIMITS.FOLDER_ID_MAX}
              value={draft.folderId}
              onChange={(e) => setDraft({ ...draft, folderId: e.target.value })}
              placeholder="/folders/-এর পরের অংশ"
              className="w-full min-h-[42px] rounded-lg border border-[#CBD5E8] px-3 text-xs font-mono focus:border-[#0D2B6B] focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#4E5E7A] mb-1">Web App URL (/exec)</label>
            <input
              type="url"
              maxLength={LIMITS.WEB_APP_URL_MAX}
              value={draft.webAppUrl}
              onChange={(e) => setDraft({ ...draft, webAppUrl: e.target.value })}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="w-full min-h-[42px] rounded-lg border border-[#CBD5E8] px-3 text-xs font-mono focus:border-[#0D2B6B] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4E5E7A] mb-1">Package ID</label>
            <input
              type="text"
              maxLength={LIMITS.PACKAGE_ID_MAX}
              value={draft.packageId}
              onChange={(e) => setDraft({ ...draft, packageId: e.target.value })}
              placeholder="com.silvapharma.rx"
              className="w-full min-h-[42px] rounded-lg border border-[#CBD5E8] px-3 text-xs font-mono focus:border-[#0D2B6B] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4E5E7A] mb-1">App Name</label>
            <input
              type="text"
              maxLength={LIMITS.APP_NAME_MAX}
              value={draft.appName}
              onChange={(e) => setDraft({ ...draft, appName: e.target.value })}
              className="w-full min-h-[42px] rounded-lg border border-[#CBD5E8] px-3 text-xs focus:border-[#0D2B6B] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4E5E7A] mb-1">GitHub Repo</label>
            <input
              type="text"
              maxLength={LIMITS.REPO_NAME_MAX}
              value={draft.repoName}
              onChange={(e) => setDraft({ ...draft, repoName: e.target.value })}
              placeholder="username.github.io"
              className="w-full min-h-[42px] rounded-lg border border-[#CBD5E8] px-3 text-xs font-mono focus:border-[#0D2B6B] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#4E5E7A] mb-1">
              {lang === 'bn' ? 'CATEGORIES (প্রতি লাইনে একটি)' : 'CATEGORIES (one per line)'}
            </label>
            <textarea
              rows={2}
              value={categoriesText}
              onChange={(e) => setCategoriesText(e.target.value)}
              className="w-full rounded-lg border border-[#CBD5E8] px-3 py-2 text-xs focus:border-[#0D2B6B] focus:outline-none"
            />
          </div>
        </div>

        {/* Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
          {[
            { key: 'monthSubfolder', label: 'MONTH_SUBFOLDER', desc: lang === 'bn' ? 'মাসভিত্তিক সাব-ফোল্ডার' : 'YYYY-MM Drive folders' },
            { key: 'blockDuplicatePhoto', label: 'BLOCK_DUPLICATE_PHOTO', desc: lang === 'bn' ? 'একই ছবি দ্বিতীয়বার নয়' : 'SHA-256 duplicate block' },
            { key: 'cameraOnly', label: 'CAMERA_ONLY', desc: lang === 'bn' ? 'শুধু ক্যামেরা, গ্যালারি বন্ধ' : 'Disable gallery upload' },
            { key: 'sharePhotosByLink', label: 'SHARE_PHOTOS_BY_LINK', desc: lang === 'bn' ? 'নিরাপত্তার জন্য false রাখুন' : 'Keep false for privacy' },
          ].map((item) => {
            const k = item.key as 'monthSubfolder' | 'blockDuplicatePhoto' | 'cameraOnly' | 'sharePhotosByLink';
            return (
              <label
                key={k}
                className="flex items-start gap-2.5 rounded-xl border border-[#DCE3F0] bg-[#F7F9FC] p-3 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={draft[k]}
                  onChange={(e) => setDraft({ ...draft, [k]: e.target.checked })}
                  className="mt-1 h-4 w-4 accent-[#0D2B6B]"
                />
                <span className="text-xs">
                  <span className="block font-mono font-medium text-[#0F1C36]">{item.label}</span>
                  <span className="text-[#4E5E7A]">{item.desc}</span>
                </span>
              </label>
            );
          })}
        </div>
      </section>

      {/* Generic Form Header Generator */}
      <section className="rounded-2xl bg-white border border-[#DCE3F0] p-5 space-y-3">
        <h2 className="text-sm font-semibold text-[#0F1C36]">
          {lang === 'bn' ? '৩. নতুন ফর্ম-অ্যাপ জেনারেটর (3-Generic-Form-Template)' : '3. Generic Form Template Generator'}
        </h2>
        <p className="text-xs text-[#4E5E7A]">
          {lang === 'bn'
            ? 'শিটের প্রথম রো-এর হেডার লিখুন (| দিয়ে আলাদা)। ছবি, তারিখ, মোবাইল, ঠিকানা/মন্তব্য, টাকা/পরিমাণ, Timestamp নিজে থেকেই চিনে নেবে।'
            : 'Paste Sheet header row separated by |. Automatically detects Photo, Date, Phone, Notes/Address, Amount, and Timestamp fields.'}
        </p>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            value={genericTitle}
            onChange={(e) => setGenericTitle(e.target.value)}
            placeholder="App Title"
            className="md:col-span-4 min-h-[42px] rounded-lg border border-[#CBD5E8] px-3 text-xs focus:border-[#0D2B6B] focus:outline-none"
          />
          <input
            type="text"
            value={genericHeaders}
            onChange={(e) => setGenericHeaders(e.target.value)}
            className="md:col-span-8 min-h-[42px] rounded-lg border border-[#CBD5E8] px-3 text-xs focus:border-[#0D2B6B] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#4E5E7A] pt-1">
          {inferredFields.map((f) => (
            <span key={f.key}>
              <span className="font-medium text-[#0F1C36]">{f.header}</span>
              <span className="font-mono"> ({f.kind}{f.required ? '' : ', opt'})</span>
            </span>
          ))}
        </div>
      </section>

      {/* Code Viewer */}
      <section className="rounded-2xl bg-white border border-[#DCE3F0] overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-[#DCE3F0] px-4 py-3 overflow-x-auto">
          <div className="flex items-center gap-1">
            {files.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFile(f.id)}
                className={`min-h-[38px] rounded-lg px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  activeFile === f.id
                    ? 'bg-[#0D2B6B] text-white'
                    : 'text-[#4E5E7A] hover:bg-[#F4F6FA] hover:text-[#0F1C36]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#DCE3F0] px-3 text-xs font-medium text-[#0F1C36] hover:bg-[#F4F6FA]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#0D2B6B]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? (lang === 'bn' ? 'কপি হয়েছে' : 'Copied') : lang === 'bn' ? 'কপি' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSingle}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#DCE3F0] px-3 text-xs font-medium text-[#0F1C36] hover:bg-[#F4F6FA]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{lang === 'bn' ? 'ডাউনলোড' : 'Save'}</span>
            </button>
          </div>
        </div>
        <pre className="max-h-96 overflow-auto bg-[#0D1B36] p-4 text-xs leading-relaxed font-mono text-[#D4DFF2]">
          <code>{currentFile.content}</code>
        </pre>
      </section>

      {/* Setup Checklist & Troubleshooting */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 rounded-2xl bg-white border border-[#DCE3F0] p-5 space-y-4">
          <div className="flex items-baseline justify-between border-b border-[#DCE3F0] pb-3">
            <h2 className="text-sm font-semibold text-[#0F1C36]">
              {lang === 'bn' ? 'সেটআপ চেকলিস্ট (ধাপ A–D ও নিরাপত্তা)' : 'Setup Checklist (Steps A–D & Security)'}
            </h2>
            <span className="text-xs font-mono tabular-nums text-[#4E5E7A]">
              {doneCount} / {SETUP_STEPS.length}
            </span>
          </div>
          <div className="divide-y divide-[#EDF1F8]">
            {SETUP_STEPS.map((step) => {
              const checked = checkedStepIds.includes(step.id);
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => onToggleChecklistStep(step.id)}
                  className="flex min-h-[48px] w-full items-start gap-3 py-3 text-left hover:bg-[#F7F9FC] transition-colors"
                >
                  {checked ? (
                    <CheckSquare className="h-5 w-5 text-[#0D2B6B] mt-0.5 shrink-0" />
                  ) : (
                    <Square className="h-5 w-5 text-[#94A3BD] mt-0.5 shrink-0" />
                  )}
                  <span className="min-w-0">
                    <span className={`block text-sm font-medium ${checked ? 'line-through text-[#667691]' : 'text-[#0F1C36]'}`}>
                      {step.phase}. {lang === 'bn' ? step.titleBn : step.titleEn}
                    </span>
                    <span className="block mt-0.5 text-xs leading-relaxed text-[#4E5E7A]">
                      {lang === 'bn' ? step.detailBn : step.detailEn}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-2xl bg-white border border-[#DCE3F0] p-5 space-y-3">
          <h2 className="text-sm font-semibold text-[#0F1C36] border-b border-[#DCE3F0] pb-3">
            {lang === 'bn' ? 'সমস্যা ও সমাধান' : 'Troubleshooting'}
          </h2>
          <div className="divide-y divide-[#EDF1F8]">
            {TROUBLESHOOTING_ITEMS.map((item) => (
              <div key={item.issueEn} className="py-3 space-y-1">
                <div className="text-xs font-semibold text-[#0F1C36]">
                  {lang === 'bn' ? item.issueBn : item.issueEn}
                </div>
                <div className="text-xs leading-relaxed text-[#4E5E7A]">
                  {lang === 'bn' ? item.fixBn : item.fixEn}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
