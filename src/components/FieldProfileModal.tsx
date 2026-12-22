import React, { useEffect, useMemo, useState } from 'react';
import { Phone, ShieldAlert, UserCheck, X } from 'lucide-react';
import { LIMITS, parseFieldCode, type Lang, type ParsedFieldCode } from '../types/silva';

interface FieldProfileModalProps {
  lang: Lang;
  open: boolean;
  required: boolean;
  initialName: string;
  initialCode: string;
  initialPhone: string;
  initialTerritory: string;
  photoUrl: string;
  onClose: () => void;
  onSave: (payload: {
    mpoName: string;
    parsed: ParsedFieldCode;
    phone: string;
    territory: string;
  }) => Promise<void>;
}

export const FieldProfileModal: React.FC<FieldProfileModalProps> = ({
  lang,
  open,
  required,
  initialName,
  initialCode,
  initialPhone,
  initialTerritory,
  photoUrl,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(initialName);
  const [code, setCode] = useState(initialCode);
  const [phone, setPhone] = useState(initialPhone);
  const [territory, setTerritory] = useState(initialTerritory);
  const [imgFailed, setImgFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setCode(initialCode);
      setPhone(initialPhone);
      setTerritory(initialTerritory);
      setImgFailed(false);
      setError(null);
    }
  }, [open, initialName, initialCode, initialPhone, initialTerritory]);

  const parsed = useMemo(() => parseFieldCode(code), [code]);

  if (!open) return null;

  const initials = (name || 'S').trim().charAt(0).toUpperCase();
  const digitsOnly = phone.replace(/\D/g, '');
  const phoneValid = digitsOnly.length >= 7 && digitsOnly.length <= 15 && phone.trim().length <= LIMITS.PHONE_MAX;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanName = name.trim().slice(0, LIMITS.MPO_NAME_MAX);
    const cleanPhone = phone.trim().slice(0, LIMITS.PHONE_MAX);
    if (!cleanName) {
      setError(lang === 'bn' ? 'আপনার নাম লিখুন।' : 'Please enter your name.');
      return;
    }
    if (!parsed.valid) {
      setError(lang === 'bn' ? parsed.errorBn || 'সঠিক কোড দিন।' : parsed.errorEn || 'Enter a valid field code.');
      return;
    }
    if (!phoneValid) {
      setError(
        lang === 'bn'
          ? 'সঠিক ফোন নাম্বার দিন (যেমন 01XXXXXXXXX)।'
          : 'Please enter a valid phone number (e.g. 01XXXXXXXXX).',
      );
      return;
    }
    setSaving(true);
    try {
      await onSave({
        mpoName: cleanName,
        parsed,
        phone: cleanPhone,
        territory: territory.trim().slice(0, LIMITS.MPO_NAME_MAX),
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : lang === 'bn'
            ? 'প্রোফাইল সংরক্ষণ করা যায়নি।'
            : 'Could not save profile.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 backdrop-blur-xs">
      <div className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white p-5 md:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {photoUrl && !imgFailed ? (
              <img
                src={photoUrl}
                alt={name || 'Profile'}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-12 w-12 rounded-full object-cover border border-[#DCE3F0] shrink-0"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#0D2B6B] text-base font-bold text-white shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-[#0F1C36]">
                {required
                  ? lang === 'bn'
                    ? 'ফিল্ড কোডসহ রেজিস্ট্রেশন'
                    : 'Complete Field Team Profile'
                  : lang === 'bn'
                    ? 'প্রোফাইল ও কোড আপডেট'
                    : 'Update Field Profile'}
              </h2>
              <p className="mt-0.5 text-xs text-[#4E5E7A] leading-relaxed">
                {lang === 'bn'
                  ? 'একবার তথ্য দিলে পরের বার সব স্বয়ংক্রিয়ভাবে যুক্ত হবে।'
                  : 'Fill once — attached automatically on every Rx submission.'}
              </p>
            </div>
          </div>
          {!required && (
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#4E5E7A] hover:bg-[#F4F6FA] shrink-0"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="profName" className="block text-sm font-medium text-[#0F1C36] mb-1">
              {lang === 'bn' ? 'অফিসারের নাম' : 'Officer Name'} *
            </label>
            <input
              id="profName"
              type="text"
              required
              maxLength={LIMITS.MPO_NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={lang === 'bn' ? 'আপনার পূর্ণ নাম' : 'Your full name'}
              className="w-full min-h-[44px] rounded-xl border border-[#CBD5E8] bg-white px-3.5 text-sm text-[#0F1C36] focus:border-[#0D2B6B] focus:outline-none focus:ring-2 focus:ring-[#0D2B6B]/20"
            />
          </div>

          <div>
            <label htmlFor="profPhone" className="block text-sm font-medium text-[#0F1C36] mb-1">
              {lang === 'bn' ? 'ফোন নাম্বার' : 'Phone Number'} *
            </label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#667691]" />
              <input
                id="profPhone"
                type="tel"
                inputMode="tel"
                required
                maxLength={LIMITS.PHONE_MAX}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/[^0-9+\-\s()]/g, ''))}
                placeholder="01XXXXXXXXX"
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E8] bg-white pl-9 pr-3.5 text-sm font-mono tabular-nums text-[#0F1C36] focus:border-[#0D2B6B] focus:outline-none focus:ring-2 focus:ring-[#0D2B6B]/20"
              />
            </div>
            <p className="mt-1 text-[11px] text-[#4E5E7A]">
              {lang === 'bn'
                ? 'Google সাইন-ইন নিরাপত্তার কারণে ফোন নম্বর সরাসরি শেয়ার করে না, তাই একবার এখানে লিখে নিন।'
                : 'Google Sign-In does not share phone numbers by default — enter it once here.'}
            </p>
          </div>

          <div>
            <label htmlFor="profCode" className="block text-sm font-medium text-[#0F1C36] mb-1">
              {lang === 'bn' ? 'ফিল্ড কোড' : 'Field Code'} *
            </label>
            <input
              id="profCode"
              type="text"
              required
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              placeholder="CB17 / CB10 / CB00"
              className="w-full min-h-[44px] rounded-xl border border-[#CBD5E8] bg-white px-3.5 text-sm font-mono uppercase tracking-wider text-[#0F1C36] focus:border-[#0D2B6B] focus:outline-none focus:ring-2 focus:ring-[#0D2B6B]/20"
            />
            {code.trim().length > 0 && parsed.valid && (
              <div className="mt-2 rounded-xl bg-[#E8EFFA] border border-[#B8C8E6] px-3.5 py-2.5 text-xs text-[#0D2B6B] space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <UserCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>{lang === 'bn' ? parsed.roleLabelBn : parsed.roleLabelEn}</span>
                </div>
                <div className="font-mono tabular-nums text-[#0F1C36]">
                  {lang === 'bn' ? 'জোন' : 'Zone'}: <strong>{parsed.zoneCode}</strong>
                  <span aria-hidden="true"> · </span>
                  {lang === 'bn' ? 'ম্যানেজার' : 'Manager'}: <strong>{parsed.managerCode}</strong>
                  <span aria-hidden="true"> · </span>
                  {lang === 'bn' ? 'নিজের কোড' : 'Code'}: <strong>{parsed.normalized}</strong>
                </div>
              </div>
            )}
            {code.trim().length >= 2 && !parsed.valid && (
              <p className="mt-1.5 flex items-start gap-1.5 text-xs text-[#9B1C1C]">
                <ShieldAlert className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                <span>{lang === 'bn' ? parsed.errorBn : parsed.errorEn}</span>
              </p>
            )}
          </div>

          <div>
            <label htmlFor="profTerritory" className="block text-sm font-medium text-[#0F1C36] mb-1">
              {lang === 'bn' ? 'টেরিটরি / এলাকা (ঐচ্ছিক)' : 'Territory / Area (Optional)'}
            </label>
            <input
              id="profTerritory"
              type="text"
              maxLength={LIMITS.MPO_NAME_MAX}
              value={territory}
              onChange={(e) => setTerritory(e.target.value)}
              placeholder={lang === 'bn' ? 'যেমন: মিরপুর-১০' : 'e.g. Mirpur-10'}
              className="w-full min-h-[44px] rounded-xl border border-[#CBD5E8] bg-white px-3.5 text-sm text-[#0F1C36] focus:border-[#0D2B6B] focus:outline-none focus:ring-2 focus:ring-[#0D2B6B]/20"
            />
          </div>

          <div className="rounded-xl bg-[#F4F6FA] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#4E5E7A] space-y-0.5">
            <div className="font-semibold text-[#0F1C36]">
              {lang === 'bn' ? 'কোডের নিয়মাবলী:' : 'Code Hierarchy Rules:'}
            </div>
            <div>• <span className="font-mono">CB17</span> → {lang === 'bn' ? 'জোন CB, ম্যানেজার CB10, MPO কোড CB17' : 'Zone CB, Manager CB10, MPO CB17'}</div>
            <div>• <span className="font-mono">CB10</span> → {lang === 'bn' ? 'জোন CB, ফিল্ড ম্যানেজার (FM)' : 'Zone CB, Field Manager (FM)'}</div>
            <div>• <span className="font-mono">CB / CB00</span> → {lang === 'bn' ? 'জোন CB, জোনাল ম্যানেজার (ZM)' : 'Zone CB, Zonal Manager (ZM)'}</div>
          </div>

          {error && (
            <p className="rounded-lg bg-[#FEF1F1] px-3 py-2 text-xs text-[#9B1C1C]">{error}</p>
          )}

          <button
            type="submit"
            disabled={saving || !parsed.valid || !phoneValid}
            className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#0D2B6B] px-4 text-sm font-semibold text-white hover:bg-[#091F4F] disabled:opacity-50 transition-colors"
          >
            {saving
              ? lang === 'bn'
                ? 'সংরক্ষণ হচ্ছে...'
                : 'Saving...'
              : lang === 'bn'
                ? 'সংরক্ষণ করুন'
                : 'Save Field Profile'}
          </button>
        </form>
      </div>
    </div>
  );
};
