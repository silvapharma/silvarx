import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, ExternalLink, Eye, MapPin, Search, Trash2, X } from 'lucide-react';
import { exportSubmissionsCsv } from '../lib/csvExport';
import { getLocalPhotoPreview } from '../lib/photoStore';
import {
  formatAiFlags,
  formatDoctorCategory,
  formatSignedDiff,
  formatTodayIso,
  getPreviousMonthFolder,
  getRoleLabel,
  type Lang,
  type RxSubmission,
} from '../types/silva';

interface HistoryViewProps {
  lang: Lang;
  submissions: RxSubmission[];
  currentUid: string | null;
  isAdmin: boolean;
  onDeleteSubmission: (item: RxSubmission) => Promise<void>;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  lang,
  submissions,
  currentUid,
  isAdmin,
  onDeleteSubmission,
}) => {
  const [query, setQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState('all');
  const [zoneFilter, setZoneFilter] = useState('all');
  const [managerFilter, setManagerFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'warning' | 'ok'>('all');
  const [selectedItem, setSelectedItem] = useState<RxSubmission | null>(null);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const months = useMemo(() => {
    const set = new Set<string>();
    submissions.forEach((s) => {
      if (s.monthFolder) set.add(s.monthFolder);
    });
    return Array.from(set).sort().reverse();
  }, [submissions]);

  const zones = useMemo(() => {
    const set = new Set<string>();
    submissions.forEach((s) => {
      if (s.zoneCode) set.add(s.zoneCode);
    });
    return Array.from(set).sort();
  }, [submissions]);

  const managers = useMemo(() => {
    const set = new Set<string>();
    submissions.forEach((s) => {
      if (!s.managerCode) return;
      if (zoneFilter !== 'all' && s.zoneCode !== zoneFilter) return;
      set.add(s.managerCode);
    });
    return Array.from(set).sort();
  }, [submissions, zoneFilter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return submissions.filter((s) => {
      if (monthFilter !== 'all' && s.monthFolder !== monthFilter) return false;
      if (zoneFilter !== 'all' && s.zoneCode !== zoneFilter) return false;
      if (managerFilter !== 'all' && s.managerCode !== managerFilter) return false;
      if (statusFilter === 'warning' && s.aiStatus !== 'warning') return false;
      if (statusFilter === 'ok' && s.aiStatus !== 'ok') return false;
      if (!q) return true;
      return (
        s.doctorName.toLowerCase().includes(q) ||
        s.mpoName.toLowerCase().includes(q) ||
        (s.fieldCode || '').toLowerCase().includes(q) ||
        (s.managerCode || '').toLowerCase().includes(q) ||
        (s.zoneCode || '').toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.products.some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [submissions, query, monthFilter, zoneFilter, managerFilter, statusFilter]);

  const warningCount = useMemo(
    () => submissions.filter((s) => s.aiStatus === 'warning').length,
    [submissions],
  );

  const uniqueDoctorsCount = useMemo(
    () => new Set(filtered.map((f) => f.doctorName.toLowerCase())).size,
    [filtered],
  );

  const comparison = useMemo(() => {
    const todayStr = formatTodayIso();
    const thisMonthKey = todayStr.slice(0, 7);
    const lastMonthKey = getPreviousMonthFolder(thisMonthKey);
    const todayCount = submissions.filter((s) => s.rxDate === todayStr).length;
    const thisMonthCount = submissions.filter((s) => s.monthFolder === thisMonthKey).length;
    const lastMonthCount = submissions.filter((s) => s.monthFolder === lastMonthKey).length;
    return {
      todayStr,
      thisMonthKey,
      lastMonthKey,
      todayCount,
      thisMonthCount,
      lastMonthCount,
      diffTodayVsLast: todayCount - lastMonthCount,
      diffMonthVsLast: thisMonthCount - lastMonthCount,
    };
  }, [submissions]);

  useEffect(() => {
    let active = true;
    if (!selectedItem) {
      setPreviewSrc(null);
      return;
    }
    getLocalPhotoPreview(selectedItem.photoHash).then((dataUrl) => {
      if (active) setPreviewSrc(dataUrl);
    });
    return () => {
      active = false;
    };
  }, [selectedItem]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-semibold tracking-tight text-[#0F1C36]">
            {lang === 'bn' ? 'জমাকৃত Rx হিস্ট্রি' : 'Rx Submission History'}
          </h1>
          <p className="mt-1 text-xs text-[#4E5E7A] tabular-nums">
            <span>
              {filtered.length} {lang === 'bn' ? 'টি Rx' : 'entries'}
            </span>
            <span aria-hidden="true"> · </span>
            <span>
              {uniqueDoctorsCount} {lang === 'bn' ? 'জন ডাক্তার' : 'doctors'}
            </span>
            <span aria-hidden="true"> · </span>
            <span>{isAdmin ? (lang === 'bn' ? 'সকল টিম' : 'All Team') : lang === 'bn' ? 'আপনার এন্ট্রি' : 'Your entries'}</span>
            {warningCount > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-semibold text-[#B45309]">
                  {warningCount} {lang === 'bn' ? 'টি সতর্কিত' : 'flagged'}
                </span>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={filtered.length === 0}
          onClick={() => exportSubmissionsCsv(filtered)}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#DCE3F0] bg-white px-4 text-xs font-semibold text-[#0F1C36] hover:bg-[#EEF3FA] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="h-4 w-4 text-[#0D2B6B]" />
          <span>{lang === 'bn' ? 'CSV ডাউনলোড (Sheet)' : 'Export CSV'}</span>
        </button>
      </div>

      {/* Monthly Comparison Strip (Today vs Last Month & Month vs Last Month) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white border border-[#DCE3F0] p-4">
          <div className="text-xs text-[#4E5E7A]">{lang === 'bn' ? 'আজকের Rx' : "Today's Rx"}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-[#0F1C36]">{comparison.todayCount}</div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#667691]">{comparison.todayStr}</div>
        </div>
        <div className="rounded-2xl bg-white border border-[#DCE3F0] p-4">
          <div className="text-xs text-[#4E5E7A]">{lang === 'bn' ? 'চলতি মাস' : 'This Month'}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-[#0F1C36]">{comparison.thisMonthCount}</div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#667691]">
            {comparison.thisMonthKey} ({formatSignedDiff(comparison.diffMonthVsLast)})
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-[#DCE3F0] p-4">
          <div className="text-xs text-[#4E5E7A]">{lang === 'bn' ? 'গত মাস' : 'Last Month'}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-[#0F1C36]">{comparison.lastMonthCount}</div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-[#667691]">{comparison.lastMonthKey}</div>
        </div>
        <div className="rounded-2xl bg-white border border-[#DCE3F0] p-4">
          <div className="text-xs text-[#4E5E7A]">
            {lang === 'bn' ? 'পার্থক্য (আজ বনাম গত মাস)' : 'Diff (Today vs Last Month)'}
          </div>
          <div
            className={`mt-1 text-2xl font-bold font-mono tabular-nums ${
              comparison.diffTodayVsLast > 0
                ? 'text-[#0D2B6B]'
                : comparison.diffTodayVsLast < 0
                  ? 'text-[#9B1C1C]'
                  : 'text-[#4E5E7A]'
            }`}
          >
            {formatSignedDiff(comparison.diffTodayVsLast)}
          </div>
          <div className="mt-0.5 text-[11px] text-[#4E5E7A]">
            {comparison.diffTodayVsLast > 0
              ? lang === 'bn' ? 'গত মাসের চেয়ে বেশি' : 'More than last month'
              : comparison.diffTodayVsLast < 0
                ? lang === 'bn' ? 'গত মাসের চেয়ে কম' : 'Less than last month'
                : lang === 'bn' ? 'গত মাসের সমান' : 'Equal to last month'}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="relative sm:col-span-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#667691]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={lang === 'bn' ? 'কোড, ডাক্তার বা প্রোডাক্ট খুঁজুন...' : 'Search code, doctor, or product...'}
            className="w-full min-h-[44px] rounded-xl border border-[#DCE3F0] bg-white pl-9 pr-3.5 text-sm text-[#0F1C36] focus:border-[#0D2B6B] focus:outline-none"
          />
        </div>
        <select
          value={zoneFilter}
          onChange={(e) => {
            setZoneFilter(e.target.value);
            setManagerFilter('all');
          }}
          className="sm:col-span-2 min-h-[44px] rounded-xl border border-[#DCE3F0] bg-white px-3 text-sm font-mono text-[#0F1C36] focus:border-[#0D2B6B] focus:outline-none"
        >
          <option value="all">{lang === 'bn' ? 'সব জোন' : 'All zones'}</option>
          {zones.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
        <select
          value={managerFilter}
          onChange={(e) => setManagerFilter(e.target.value)}
          className="sm:col-span-2 min-h-[44px] rounded-xl border border-[#DCE3F0] bg-white px-3 text-sm font-mono text-[#0F1C36] focus:border-[#0D2B6B] focus:outline-none"
        >
          <option value="all">{lang === 'bn' ? 'সব ম্যানেজার' : 'All managers'}</option>
          {managers.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <select
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          className="sm:col-span-2 min-h-[44px] rounded-xl border border-[#DCE3F0] bg-white px-3 text-sm font-mono tabular-nums text-[#0F1C36] focus:border-[#0D2B6B] focus:outline-none"
        >
          <option value="all">{lang === 'bn' ? 'সব মাস' : 'All months'}</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'warning' | 'ok')}
          className="sm:col-span-2 min-h-[44px] rounded-xl border border-[#DCE3F0] bg-white px-3 text-sm text-[#0F1C36] focus:border-[#0D2B6B] focus:outline-none"
        >
          <option value="all">{lang === 'bn' ? 'সব স্ট্যাটাস' : 'All status'}</option>
          <option value="warning">{lang === 'bn' ? 'সতর্কিত Rx' : 'Flagged'}</option>
          <option value="ok">{lang === 'bn' ? 'যাচাইকৃত (OK)' : 'Verified (OK)'}</option>
        </select>
      </div>

      {/* List */}
      <div className="rounded-2xl bg-white border border-[#DCE3F0] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm font-medium text-[#0F1C36]">
              {lang === 'bn' ? 'কোনো Rx এন্ট্রি পাওয়া যায়নি' : 'No Rx submissions found'}
            </p>
            <p className="mt-1 text-xs text-[#4E5E7A]">
              {lang === 'bn' ? 'নতুন Rx জমা দিলে এখানে তালিকা দেখা যাবে।' : 'Submit a prescription to see it listed here.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#EDF1F8]">
            {filtered.map((item) => {
              const canDelete = isAdmin || (currentUid && item.submittedByUid === currentUid);
              const catLabel = formatDoctorCategory(item.mainCategory, item.subCategory, item.category);
              const isWarn = item.aiStatus === 'warning';
              return (
                <div
                  key={item.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 md:px-5 py-4 transition-colors ${
                    isWarn ? 'bg-[#FFFBEB] hover:bg-[#FEF3C7]/60' : 'hover:bg-[#F7F9FC]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedItem(item)}
                    className="flex-1 text-left space-y-1 min-w-0"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-[#0F1C36]">
                      <span className="truncate">{item.doctorName}</span>
                      {isWarn && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#B45309]">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>{lang === 'bn' ? 'সতর্ক' : 'Warning'}</span>
                        </span>
                      )}
                      {item.aiStatus === 'ok' && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0D2B6B]">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span>{lang === 'bn' ? 'যাচাইকৃত' : 'Verified'}</span>
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#4E5E7A] flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                      <span>{catLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{item.rxDate}</span>
                      {item.fieldCode && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[#0D2B6B]">
                            {item.zoneCode} / {item.managerCode} / {item.fieldCode}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{item.mpoName}</span>
                    </div>
                    <div className="text-xs text-[#334563] truncate">
                      {item.products.join(' · ')}
                    </div>
                    {isWarn && item.aiFlags && item.aiFlags.length > 0 && (
                      <div className="text-[11px] font-medium text-[#92400E] truncate">
                        {formatAiFlags(item.aiFlags, lang)}
                      </div>
                    )}
                    {(item.locationText || (typeof item.locationLat === 'number' && typeof item.locationLng === 'number')) && (
                      <div className="text-[11px] text-[#4E5E7A] flex items-center gap-1 truncate tabular-nums">
                        <MapPin className="h-3 w-3 shrink-0 text-[#0D2B6B]" />
                        <span className="truncate">
                          {item.locationText || `${item.locationLat!.toFixed(5)}, ${item.locationLng!.toFixed(5)}`}
                        </span>
                      </div>
                    )}
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="hidden md:inline font-mono text-[11px] text-[#667691] tabular-nums">
                      {item.photoHash.slice(0, 8)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#DCE3F0] bg-white text-[#0F1C36] hover:bg-[#EEF3FA]"
                      aria-label={lang === 'bn' ? 'বিস্তারিত দেখুন' : 'View details'}
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={async () => {
                          setDeletingId(item.id);
                          try {
                            await onDeleteSubmission(item);
                          } finally {
                            setDeletingId(null);
                          }
                        }}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#DCE3F0] bg-white text-[#9B1C1C] hover:bg-[#FEF1F1] disabled:opacity-40"
                        aria-label={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete'}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Details modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
          <div className="w-full sm:max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white p-5 md:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#0F1C36]">{selectedItem.doctorName}</h2>
                <p className="text-xs text-[#4E5E7A] tabular-nums">
                  {formatDoctorCategory(selectedItem.mainCategory, selectedItem.subCategory, selectedItem.category)} · {selectedItem.rxDate} · {selectedItem.mpoName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#4E5E7A] hover:bg-[#F4F6FA]"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {previewSrc ? (
              <img
                src={previewSrc}
                alt={selectedItem.photoFileName}
                referrerPolicy="no-referrer"
                className="w-full max-h-72 rounded-xl object-contain bg-[#0F1E3A]"
              />
            ) : (
              <div className="rounded-xl bg-[#F4F6FA] p-6 text-center text-xs text-[#4E5E7A]">
                {lang === 'bn'
                  ? 'এই ডিভাইসে ছবির লোকাল প্রিভিউ নেই। SHA-256 হ্যাশ ও মেটাডেটা নিরাপদে সংরক্ষিত আছে।'
                  : 'Local photo preview not cached on this device. Metadata & SHA-256 hash are stored.'}
              </div>
            )}

            <dl className="divide-y divide-[#EDF1F8] text-sm">
              {selectedItem.fieldCode && (
                <>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#4E5E7A]">{lang === 'bn' ? 'পদবি ও কোড' : 'Role & Code'}</dt>
                    <dd className="font-mono text-right font-medium text-[#0F1C36]">
                      {selectedItem.fieldCode} · {getRoleLabel(selectedItem.role, lang)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4">
                    <dt className="text-[#4E5E7A]">{lang === 'bn' ? 'জোন / ম্যানেজার' : 'Zone / Manager'}</dt>
                    <dd className="font-mono text-right text-[#0F1C36]">
                      {selectedItem.zoneCode} / {selectedItem.managerCode}
                    </dd>
                  </div>
                </>
              )}
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#4E5E7A]">{lang === 'bn' ? 'প্রোডাক্ট' : 'Products'}</dt>
                <dd className="text-right font-medium text-[#0F1C36]">{selectedItem.products.join(', ')}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#4E5E7A]">{lang === 'bn' ? 'ফোল্ডার' : 'Month Folder'}</dt>
                <dd className="font-mono text-[#0F1C36]">{selectedItem.monthFolder}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#4E5E7A]">{lang === 'bn' ? 'ফাইলের নাম' : 'Filename'}</dt>
                <dd className="font-mono text-xs text-right break-all text-[#0F1C36]">{selectedItem.photoFileName}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-4">
                <dt className="text-[#4E5E7A]">SHA-256</dt>
                <dd className="font-mono text-[11px] text-right break-all text-[#4E5E7A]">{selectedItem.photoHash}</dd>
              </div>
              {(selectedItem.locationText || (typeof selectedItem.locationLat === 'number' && typeof selectedItem.locationLng === 'number')) && (
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#4E5E7A]">{lang === 'bn' ? 'লোকেশন' : 'Location'}</dt>
                  <dd className="text-right space-y-1">
                    {selectedItem.locationText && (
                      <div className="text-[#0F1C36] font-medium">{selectedItem.locationText}</div>
                    )}
                    {typeof selectedItem.locationLat === 'number' && typeof selectedItem.locationLng === 'number' && (
                      <a
                        href={`https://www.google.com/maps?q=${selectedItem.locationLat},${selectedItem.locationLng}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-xs text-[#0D2B6B] hover:underline tabular-nums"
                      >
                        <span>
                          {selectedItem.locationLat.toFixed(5)}, {selectedItem.locationLng.toFixed(5)}
                        </span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </dd>
                </div>
              )}
              {selectedItem.aiStatus && (
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#4E5E7A]">{lang === 'bn' ? 'যাচাই স্ট্যাটাস' : 'Verification'}</dt>
                  <dd className="text-right space-y-0.5">
                    <div
                      className={`font-semibold ${
                        selectedItem.aiStatus === 'warning'
                          ? 'text-[#B45309]'
                          : selectedItem.aiStatus === 'ok'
                            ? 'text-[#0D2B6B]'
                            : 'text-[#4E5E7A]'
                      }`}
                    >
                      {selectedItem.aiStatus === 'warning'
                        ? lang === 'bn'
                          ? 'সতর্ক — রিভিউ প্রয়োজন'
                          : 'Warning — Needs Review'
                        : selectedItem.aiStatus === 'ok'
                          ? lang === 'bn'
                            ? 'যাচাইকৃত (OK)'
                            : 'Verified (OK)'
                          : lang === 'bn'
                            ? 'অযাচাইকৃত'
                            : 'Unverified'}
                    </div>
                    {selectedItem.aiFlags && selectedItem.aiFlags.length > 0 && (
                      <div className="text-xs text-[#92400E]">
                        {formatAiFlags(selectedItem.aiFlags, lang)}
                      </div>
                    )}
                    {selectedItem.aiNote && (
                      <div className="text-xs text-[#4E5E7A]">{selectedItem.aiNote}</div>
                    )}
                  </dd>
                </div>
              )}
              {selectedItem.notes && (
                <div className="py-2.5 flex justify-between gap-4">
                  <dt className="text-[#4E5E7A]">{lang === 'bn' ? 'মন্তব্য' : 'Notes'}</dt>
                  <dd className="text-right text-[#0F1C36]">{selectedItem.notes}</dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
};
