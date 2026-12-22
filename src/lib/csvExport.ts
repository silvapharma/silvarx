import {
  formatAiFlags,
  formatDoctorCategory,
  inferMainAndSubCategory,
  type Doctor,
  type Product,
  type RxSubmission,
} from '../types/silva';

function csvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerDownload(content: string, filename: string, mime = 'text/csv;charset=utf-8;'): void {
  const bom = '\uFEFF';
  const blob = new Blob([bom + content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportSubmissionsCsv(items: RxSubmission[]): void {
  const header = [
    'Rx Date',
    'Month Folder',
    'Field Code',
    'Role',
    'Zone',
    'Manager Code',
    'Officer Name',
    'Doctor Name',
    'Main Category',
    'MBBS Sub Category',
    'Category (Combined)',
    'Product 1',
    'Product 2',
    'Product 3',
    'Product 4',
    'Product 5',
    'Photo Filename',
    'Photo Hash (SHA-256)',
    'Photo dHash',
    'Location',
    'Latitude',
    'Longitude',
    'Accuracy (m)',
    'Verify Status',
    'Warning Flags',
    'Sheet Warning',
    'AI Check Note',
    'Notes',
  ];
  const rows = items.map((r) => {
    const inferred = inferMainAndSubCategory(r.mainCategory, r.subCategory, r.category);
    const roleLabel = r.role === 'zm' ? 'ZM' : r.role === 'fm' ? 'FM' : 'MPO';
    const flagsText = formatAiFlags(r.aiFlags, 'bn');
    const verifyLabel =
      r.aiStatus === 'warning' ? 'WARNING' : r.aiStatus === 'ok' ? 'OK' : 'UNVERIFIED';
    const sheetWarning =
      r.aiStatus === 'warning'
        ? 'সতর্ক: একই ছবি বা অগ্রহণযোগ্য ছবি গ্রহণ হবে না'
        : '';
    return [
      r.rxDate,
      r.monthFolder,
      r.fieldCode || '',
      roleLabel,
      r.zoneCode || '',
      r.managerCode || '',
      r.mpoName,
      r.doctorName,
      inferred.main,
      inferred.sub,
      formatDoctorCategory(inferred.main, inferred.sub, r.category),
      r.products[0] ?? '',
      r.products[1] ?? '',
      r.products[2] ?? '',
      r.products[3] ?? '',
      r.products[4] ?? '',
      r.photoFileName,
      r.photoHash,
      r.photoDHash || '',
      r.locationText || '',
      typeof r.locationLat === 'number' ? r.locationLat.toFixed(6) : '',
      typeof r.locationLng === 'number' ? r.locationLng.toFixed(6) : '',
      typeof r.locationAccuracy === 'number' ? Math.round(r.locationAccuracy) : '',
      verifyLabel,
      flagsText,
      sheetWarning,
      r.aiNote || '',
      r.notes,
    ];
  });
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
  triggerDownload(csv, `silva-rx-submissions-${new Date().toISOString().slice(0, 10)}.csv`);
}

export function exportDoctorsCsv(items: Doctor[]): void {
  const header = ['Doctor Name', 'Main Category', 'MBBS Sub Category', 'Added By Code', 'Added By Officer', 'Added Date'];
  const rows = items.map((d) => {
    const inferred = inferMainAndSubCategory(d.mainCategory, d.subCategory, d.category);
    return [d.name, inferred.main, inferred.sub, d.addedByCode || '', d.addedByMpo, d.addedDate];
  });
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
  triggerDownload(csv, `silva-rx-doctors-${new Date().toISOString().slice(0, 10)}.csv`);
}

export function exportProductsCsv(items: Product[]): void {
  const header = ['Product Name', 'Code', 'Active'];
  const rows = items.map((p) => [p.name, p.code, p.active ? 'YES' : 'NO']);
  const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
  triggerDownload(csv, `silva-rx-products-${new Date().toISOString().slice(0, 10)}.csv`);
}

export function parseCsvDoctors(
  text: string,
  fallbackMainCategory = 'MBBS',
): { name: string; mainCategory: 'MBBS' | 'DMF' | 'RMP(PC)'; subCategory: string; category: string }[] {
  const lines = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const out: { name: string; mainCategory: 'MBBS' | 'DMF' | 'RMP(PC)'; subCategory: string; category: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    const name = parts[0] ?? '';
    if (!name) continue;
    if (i === 0 && /^(doctor|name|ডাক্তার)/i.test(name)) continue;
    const col1 = parts[1] || fallbackMainCategory;
    const col2 = parts[2] || '';
    const inferred = inferMainAndSubCategory(undefined, undefined, col1);
    const subCategory = inferred.main === 'MBBS' ? (col2 || inferred.sub) : '';
    const category = formatDoctorCategory(inferred.main, subCategory);
    if (name.length >= 2) {
      out.push({
        name: name.slice(0, 120),
        mainCategory: inferred.main,
        subCategory: subCategory.slice(0, 60),
        category: category.slice(0, 80),
      });
    }
  }
  return out;
}
