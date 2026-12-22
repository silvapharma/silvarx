import React, { useMemo, useRef, useState } from 'react';
import { Download, Plus, Search, Trash2, Upload } from 'lucide-react';
import { exportDoctorsCsv, exportProductsCsv, parseCsvDoctors } from '../lib/csvExport';
import {
  DEFAULT_PRODUCTS,
  formatDoctorCategory,
  inferMainAndSubCategory,
  LIMITS,
  MAIN_CATEGORIES,
  MBBS_SUB_CATEGORIES,
  type Doctor,
  type Lang,
  type MainDoctorCategory,
  type Product,
} from '../types/silva';

interface DoctorsViewProps {
  lang: Lang;
  doctors: Doctor[];
  subCategories: string[];
  defaultMpoName: string;
  defaultFieldCode: string;
  currentUid: string | null;
  isAdmin: boolean;
  onAddDoctor: (
    name: string,
    mainCategory: MainDoctorCategory,
    subCategory: string,
    mpoName: string,
    fieldCode: string,
  ) => Promise<void>;
  onDeleteDoctor: (id: string) => Promise<void>;
  onImportDoctors: (
    rows: { name: string; mainCategory: MainDoctorCategory; subCategory: string; category: string }[],
    mpoName: string,
    fieldCode: string,
  ) => Promise<number>;
  onRequireSignIn: () => void;
}

export const DoctorsView: React.FC<DoctorsViewProps> = ({
  lang,
  doctors,
  subCategories,
  defaultMpoName,
  defaultFieldCode,
  currentUid,
  isAdmin,
  onAddDoctor,
  onDeleteDoctor,
  onImportDoctors,
  onRequireSignIn,
}) => {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [newName, setNewName] = useState('');
  const [newMainCat, setNewMainCat] = useState<MainDoctorCategory>('MBBS');
  const [newSubCat, setNewSubCat] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const subCatList = subCategories.length > 0 ? subCategories : MBBS_SUB_CATEGORIES;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return doctors.filter((d) => {
      const inferred = inferMainAndSubCategory(d.mainCategory, d.subCategory, d.category);
      if (catFilter !== 'all' && inferred.main !== catFilter) return false;
      if (!q) return true;
      return (
        d.nameLower.includes(q) ||
        d.addedByMpo.toLowerCase().includes(q) ||
        (d.addedByCode || '').toLowerCase().includes(q) ||
        inferred.sub.toLowerCase().includes(q)
      );
    });
  }, [doctors, search, catFilter]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUid) {
      onRequireSignIn();
      return;
    }
    const clean = newName.trim();
    if (clean.length < LIMITS.DOCTOR_NAME_MIN) return;
    setBusy(true);
    setMsg(null);
    try {
      await onAddDoctor(
        clean,
        newMainCat,
        newMainCat === 'MBBS' ? newSubCat : '',
        defaultMpoName || 'Officer',
        defaultFieldCode || '',
      );
      setNewName('');
      setNewSubCat('');
      setMsg(lang === 'bn' ? 'ডাক্তার তালিকায় যুক্ত হয়েছে।' : 'Doctor added to directory.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!currentUid) {
      onRequireSignIn();
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const text = await file.text();
      const parsed = parseCsvDoctors(text, 'MBBS');
      if (parsed.length === 0) {
        setMsg(lang === 'bn' ? 'CSV ফাইলে কোনো ডাক্তারের নাম পাওয়া যায়নি।' : 'No doctor rows found in CSV.');
        return;
      }
      const added = await onImportDoctors(parsed, defaultMpoName || 'Admin', defaultFieldCode || '');
      setMsg(
        lang === 'bn'
          ? `${added} জন নতুন ডাক্তার ইমপোর্ট হয়েছে।`
          : `Imported ${added} new doctors.`,
      );
    } finally {
      setBusy(false);
      if (csvInputRef.current) csvInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-semibold tracking-tight text-[#0F1C36]">
            {lang === 'bn' ? 'ডাক্তার ডিরেক্টরি (Doctors ট্যাব)' : 'Doctors Directory'}
          </h1>
          <p className="mt-1 text-xs text-[#4E5E7A] tabular-nums">
            {doctors.length} {lang === 'bn' ? 'জন নিবন্ধিত ডাক্তার' : 'registered doctors'} · MBBS / DMF / RMP(PC)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input ref={csvInputRef} type="file" accept=".csv,text/csv" onChange={handleCsvFile} className="sr-only" />
          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            disabled={busy}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DCE3F0] bg-white px-3.5 text-xs font-semibold text-[#0F1C36] hover:bg-[#EEF3FA] whitespace-nowrap"
          >
            <Upload className="h-4 w-4 text-[#0D2B6B]" />
            <span>{lang === 'bn' ? 'CSV ইমপোর্ট' : 'Import CSV'}</span>
          </button>
          <button
            type="button"
            disabled={doctors.length === 0}
            onClick={() => exportDoctorsCsv(doctors)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DCE3F0] bg-white px-3.5 text-xs font-semibold text-[#0F1C36] hover:bg-[#EEF3FA] disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="h-4 w-4 text-[#0D2B6B]" />
            <span>{lang === 'bn' ? 'CSV ডাউনলোড' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      {/* Add new doctor form */}
      <form onSubmit={handleAdd} className="rounded-2xl bg-white border border-[#DCE3F0] p-4 md:p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <div className={newMainCat === 'MBBS' ? 'sm:col-span-4' : 'sm:col-span-6'}>
          <label htmlFor="newDocName" className="block text-xs font-medium text-[#4E5E7A] mb-1">
            {lang === 'bn' ? 'নতুন ডাক্তারের নাম' : 'New Doctor Name'}
          </label>
          <input
            id="newDocName"
            type="text"
            required
            maxLength={LIMITS.DOCTOR_NAME_MAX}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Dr. ..."
            className="w-full min-h-[44px] rounded-xl border border-[#CBD5E8] bg-white px-3.5 text-sm focus:border-[#0D2B6B] focus:outline-none"
          />
        </div>
        <div className="sm:col-span-3">
          <label htmlFor="newDocMainCat" className="block text-xs font-medium text-[#4E5E7A] mb-1">
            {lang === 'bn' ? 'মূল ক্যাটাগরি' : 'Main Category'}
          </label>
          <select
            id="newDocMainCat"
            value={newMainCat}
            onChange={(e) => {
              const v = e.target.value as MainDoctorCategory;
              setNewMainCat(v);
              if (v !== 'MBBS') setNewSubCat('');
            }}
            className="w-full min-h-[44px] rounded-xl border border-[#CBD5E8] bg-white px-3 text-sm focus:border-[#0D2B6B] focus:outline-none"
          >
            {MAIN_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        {newMainCat === 'MBBS' && (
          <div className="sm:col-span-3">
            <label htmlFor="newDocSubCat" className="block text-xs font-medium text-[#4E5E7A] mb-1">
              {lang === 'bn' ? 'সাব-ক্যাটাগরি (ঐচ্ছিক)' : 'Sub-category (Opt.)'}
            </label>
            <select
              id="newDocSubCat"
              value={newSubCat}
              onChange={(e) => setNewSubCat(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-[#CBD5E8] bg-white px-3 text-sm focus:border-[#0D2B6B] focus:outline-none"
            >
              <option value="">{lang === 'bn' ? '— ঐচ্ছিক —' : '— Optional —'}</option>
              {subCatList.map((sc) => (
                <option key={sc} value={sc}>
                  {sc}
                </option>
              ))}
            </select>
          </div>
        )}
        <button
          type="submit"
          disabled={busy}
          className={`${newMainCat === 'MBBS' ? 'sm:col-span-2' : 'sm:col-span-3'} inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#0D2B6B] px-4 text-sm font-semibold text-white hover:bg-[#091F4F] disabled:opacity-50`}
        >
          <Plus className="h-4 w-4" />
          <span>{lang === 'bn' ? 'যোগ করুন' : 'Add'}</span>
        </button>
      </form>

      {msg && <p className="text-xs font-medium text-[#0D2B6B]">{msg}</p>}

      {/* Search & Filter */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="relative sm:col-span-8">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#667691]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'bn' ? 'ডাক্তার, সাব-ক্যাটাগরি বা কোড খুঁজুন...' : 'Search doctor, specialty, or code...'}
            className="w-full min-h-[44px] rounded-xl border border-[#DCE3F0] bg-white pl-9 pr-3.5 text-sm focus:border-[#0D2B6B] focus:outline-none"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="sm:col-span-4 min-h-[44px] rounded-xl border border-[#DCE3F0] bg-white px-3.5 text-sm focus:border-[#0D2B6B] focus:outline-none"
        >
          <option value="all">{lang === 'bn' ? 'সব ক্যাটাগরি' : 'All categories'}</option>
          {MAIN_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Table/List */}
      <div className="rounded-2xl bg-white border border-[#DCE3F0] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#4E5E7A]">
            {lang === 'bn' ? 'কোনো ডাক্তার পাওয়া যায়নি। ওপরের ফর্ম থেকে যোগ করুন বা CSV ইমপোর্ট করুন।' : 'No doctors found yet. Add one above or import a CSV.'}
          </div>
        ) : (
          <div className="divide-y divide-[#EDF1F8]">
            {filtered.map((doc) => {
              const canDelete = isAdmin || (currentUid && doc.addedByUid === currentUid);
              const catLabel = formatDoctorCategory(doc.mainCategory, doc.subCategory, doc.category);
              return (
                <div key={doc.id} className="flex items-center justify-between gap-3 px-4 md:px-5 py-3.5">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#0F1C36] truncate">{doc.name}</div>
                    <div className="text-xs text-[#4E5E7A] tabular-nums">
                      {catLabel}
                      {doc.addedByCode ? ` · ${doc.addedByCode}` : ''}
                      {` · ${doc.addedByMpo} · ${doc.addedDate}`}
                    </div>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => onDeleteDoctor(doc.id)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#9B1C1C] hover:bg-[#FEF1F1]"
                      aria-label={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete doctor'}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

interface ProductsViewProps {
  lang: Lang;
  products: Product[];
  isAdmin: boolean;
  onAddProduct: (name: string, code: string) => Promise<void>;
  onToggleProduct: (product: Product) => Promise<void>;
  onDeleteProduct: (id: string) => Promise<void>;
  onSeedDefaults: () => Promise<void>;
}

export const ProductsView: React.FC<ProductsViewProps> = ({
  lang,
  products,
  isAdmin,
  onAddProduct,
  onToggleProduct,
  onDeleteProduct,
  onSeedDefaults,
}) => {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const displayedList = products.length > 0 ? products : [];

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onAddProduct(name.trim(), code.trim());
      setName('');
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-semibold tracking-tight text-[#0F1C36]">
            {lang === 'bn' ? 'প্রোডাক্ট তালিকা (Products ট্যাব)' : 'Product Catalog'}
          </h1>
          <p className="mt-1 text-xs text-[#4E5E7A] tabular-nums">
            {displayedList.length > 0
              ? `${displayedList.filter((p) => p.active).length} / ${displayedList.length} ${lang === 'bn' ? 'সক্রিয়' : 'active'}`
              : `${DEFAULT_PRODUCTS.length} ${lang === 'bn' ? 'ডিফল্ট প্রোডাক্ট ব্যবহৃত হচ্ছে' : 'default products active'}`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && displayedList.length === 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onSeedDefaults();
                } finally {
                  setBusy(false);
                }
              }}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[#0D2B6B] px-4 text-xs font-semibold text-white hover:bg-[#091F4F]"
            >
              {lang === 'bn' ? 'ডিফল্ট তালিকা লোড করুন' : 'Load Default Products'}
            </button>
          )}
          <button
            type="button"
            disabled={displayedList.length === 0}
            onClick={() => exportProductsCsv(displayedList)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#DCE3F0] bg-white px-3.5 text-xs font-semibold text-[#0F1C36] hover:bg-[#EEF3FA] disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="h-4 w-4 text-[#0D2B6B]" />
            <span>{lang === 'bn' ? 'CSV ডাউনলোড' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      {isAdmin ? (
        <form onSubmit={handleAdd} className="rounded-2xl bg-white border border-[#DCE3F0] p-4 md:p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-6">
            <label htmlFor="prodName" className="block text-xs font-medium text-[#4E5E7A] mb-1">
              {lang === 'bn' ? 'প্রোডাক্টের নাম' : 'Product Name'}
            </label>
            <input
              id="prodName"
              type="text"
              required
              maxLength={LIMITS.PRODUCT_NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Aerofen 100 ml Syp."
              className="w-full min-h-[44px] rounded-xl border border-[#CBD5E8] bg-white px-3.5 text-sm focus:border-[#0D2B6B] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="prodCode" className="block text-xs font-medium text-[#4E5E7A] mb-1">
              {lang === 'bn' ? 'কোড (ঐচ্ছিক)' : 'Code (Optional)'}
            </label>
            <input
              id="prodCode"
              type="text"
              maxLength={LIMITS.PRODUCT_CODE_MAX}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="SLV-01"
              className="w-full min-h-[44px] rounded-xl border border-[#CBD5E8] bg-white px-3.5 text-sm font-mono focus:border-[#0D2B6B] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="sm:col-span-3 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#0D2B6B] px-4 text-sm font-semibold text-white hover:bg-[#091F4F] disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>{lang === 'bn' ? 'যোগ করুন' : 'Add'}</span>
          </button>
        </form>
      ) : (
        <p className="text-xs text-[#4E5E7A]">
          {lang === 'bn'
            ? 'শুধু অ্যাডমিন প্রোডাক্ট তালিকা পরিবর্তন করতে পারেন।'
            : 'Only admins can modify the shared product catalog.'}
        </p>
      )}

      <div className="rounded-2xl bg-white border border-[#DCE3F0] overflow-hidden">
        {displayedList.length === 0 ? (
          <div className="divide-y divide-[#EDF1F8]">
            {DEFAULT_PRODUCTS.map((pName, i) => (
              <div key={pName} className="flex items-center justify-between px-4 md:px-5 py-3 text-sm">
                <span className="font-medium text-[#0F1C36]">{pName}</span>
                <span className="font-mono text-xs text-[#4E5E7A] tabular-nums">
                  {String(i + 1).padStart(2, '0')} · Default
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="divide-y divide-[#EDF1F8]">
            {displayedList.map((prod) => (
              <div key={prod.id} className="flex items-center justify-between gap-3 px-4 md:px-5 py-3.5">
                <div className="min-w-0">
                  <div className={`text-sm font-semibold truncate ${prod.active ? 'text-[#0F1C36]' : 'text-[#75859E] line-through'}`}>
                    {prod.name}
                  </div>
                  <div className="text-xs text-[#4E5E7A] font-mono">
                    {prod.code || '—'} · {prod.active ? (lang === 'bn' ? 'সক্রিয়' : 'Active') : lang === 'bn' ? 'নিষ্ক্রিয়' : 'Hidden'}
                  </div>
                </div>
                {isAdmin && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleProduct(prod)}
                      className="min-h-[40px] rounded-lg border border-[#DCE3F0] bg-white px-3 text-xs font-medium text-[#0F1C36] hover:bg-[#F4F6FA]"
                    >
                      {prod.active ? (lang === 'bn' ? 'লুকান' : 'Hide') : lang === 'bn' ? 'চালু করুন' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProduct(prod.id)}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#9B1C1C] hover:bg-[#FEF1F1]"
                      aria-label={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete product'}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
