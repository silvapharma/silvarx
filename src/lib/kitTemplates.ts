import JSZip from 'jszip';
import type { SilvaConfig } from '../types/silva';

export interface GenericFieldSpec {
  header: string;
  key: string;
  kind: 'timestamp' | 'photo' | 'date' | 'phone' | 'textarea' | 'number' | 'text';
  required: boolean;
}

export function inferGenericFields(headerLine: string): GenericFieldSpec[] {
  const cols = headerLine
    .split(/[|\t,]/)
    .map((c) => c.trim())
    .filter(Boolean);

  return cols.map((header, idx) => {
    const low = header.toLowerCase();
    const required = !/\(ঐচ্ছিক\)|\(optional\)/i.test(header);
    let kind: GenericFieldSpec['kind'] = 'text';
    if (/timestamp|জমার সময়/.test(low)) {
      kind = 'timestamp';
    } else if (/ছবি|photo|image|পিকচার/.test(low)) {
      kind = 'photo';
    } else if (/তারিখ|date/.test(low)) {
      kind = 'date';
    } else if (/মোবাইল|phone|mobile|নম্বর/.test(low)) {
      kind = 'phone';
    } else if (/ঠিকানা|মন্তব্য|address|note|comment|বিস্তারিত/.test(low)) {
      kind = 'textarea';
    } else if (/টাকা|পরিমাণ|amount|qty|quantity|count|মূল্য/.test(low)) {
      kind = 'number';
    }
    return {
      header,
      key: `col_${idx}`,
      kind,
      required: kind === 'timestamp' ? false : required,
    };
  });
}

function jsString(val: string): string {
  return JSON.stringify(val);
}

export function generateSilvaCodeGs(config: SilvaConfig): string {
  const mainCats = ['MBBS', 'DMF', 'RMP(PC)'];
  const subCats = config.subCategories && config.subCategories.length > 0
    ? config.subCategories
    : ['GP', 'Medicine', 'Cardiology', 'Gynecology & Obs', 'Pediatrics', 'Orthopedics', 'ENT', 'Surgery', 'Dermatology', 'Neurology'];
  const prods = config.defaultProducts.length > 0 ? config.defaultProducts : ['Aerofen 100 ml Syp.'];
  return `/**
 * Silva Pharmaceuticals PLC — Google Apps Script Backend
 * Supports Field Team Code Hierarchy (AB12/CB17 MPO -> Zone CB, Manager CB10; CB10 Field Manager; CB/CB00 Zonal Manager)
 * Doctor Main Category: MBBS / DMF / RMP(PC) + optional MBBS Sub-category
 */

var SHEET_ID = ${jsString(config.sheetId || 'PASTE_YOUR_SHEET_ID_HERE')};
var SHEET_GID = ${jsString(config.sheetGid || '0')};
var FOLDER_ID = ${jsString(config.folderId || 'PASTE_YOUR_DRIVE_FOLDER_ID_HERE')};
var APP_TITLE = ${jsString(config.appName || 'Silva Pharmaceuticals PLC')};

var MONTH_SUBFOLDER = ${config.monthSubfolder ? 'true' : 'false'};
var BLOCK_DUPLICATE_PHOTO = ${config.blockDuplicatePhoto ? 'true' : 'false'};
var CAMERA_ONLY = ${config.cameraOnly ? 'true' : 'false'};
var SHARE_PHOTOS_BY_LINK = ${config.sharePhotosByLink ? 'true' : 'false'};

var MAIN_CATEGORIES = ${JSON.stringify(mainCats)};
var MBBS_SUB_CATEGORIES = ${JSON.stringify(subCats, null, 2)};

var DEFAULT_PRODUCTS = ${JSON.stringify(prods, null, 2)};

function parseFieldCode_(raw) {
  var c = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^[A-Z]{2}$/.test(c)) {
    return { valid: true, code: c + '00', zone: c, manager: c + '00', role: 'ZM' };
  }
  var m = /^([A-Z]{2})(\\d{2})$/.exec(c);
  if (!m) return { valid: false };
  var zone = m[1];
  var num = Number(m[2]);
  if (num === 0) return { valid: true, code: zone + '00', zone: zone, manager: zone + '00', role: 'ZM' };
  var tens = String(Math.floor(num / 10) * 10);
  if (tens.length === 1) tens = '0' + tens;
  if (num % 10 === 0) return { valid: true, code: zone + tens, zone: zone, manager: zone + tens, role: 'FM' };
  return { valid: true, code: c, zone: zone, manager: zone + tens, role: 'MPO' };
}

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(APP_TITLE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function getSpreadsheet_() {
  return SpreadsheetApp.openById(SHEET_ID);
}

var RX_HEADERS = [
  'Timestamp', 'Field Code', 'Role', 'Zone', 'Manager Code',
  'Officer Name', 'Doctor Name', 'Main Category', 'MBBS Sub Category',
  'Rx Date', 'Photo Link', 'Product 1', 'Product 2',
  'Product 3', 'Product 4', 'Product 5', 'Location',
  'Latitude', 'Longitude', 'Notes',
  'Verify Status', 'Warning Flags', 'Sheet Warning', 'dHash'
];
var SIMILAR_DHASH_THRESHOLD = 10;
var SHEET_WARNING_TEXT = 'সতর্ক: একই ছবি বা অগ্রহণযোগ্য ছবি গ্রহণ হবে না';

function getTodayIso_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function getMonthKey_(isoDate) {
  if (isoDate && /^\\d{4}-\\d{2}/.test(String(isoDate))) {
    return String(isoDate).slice(0, 7);
  }
  return getTodayIso_().slice(0, 7);
}

function getPreviousMonthKey_(monthKey) {
  var m = /^(\\d{4})-(\\d{2})$/.exec(String(monthKey || ''));
  if (!m) return getPreviousMonthKey_(getTodayIso_().slice(0, 7));
  var year = Number(m[1]);
  var month = Number(m[2]) - 1;
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  return year + '-' + (month < 10 ? '0' + month : String(month));
}

function getMonthSheetName_(monthKey) {
  return 'Rx_' + monthKey;
}

function applyWarningConditionalFormat_(sh) {
  try {
    var rules = sh.getConditionalFormatRules() || [];
    var hasRule = rules.some(function (r) {
      var cond = r.getBooleanCondition();
      if (!cond) return false;
      var vals = cond.getCriteriaValues() || [];
      return vals.length > 0 && String(vals[0]).indexOf('$U2="WARNING"') >= 0;
    });
    if (!hasRule) {
      var range = sh.getRange(2, 1, 2000, RX_HEADERS.length);
      var rule = SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied('=$U2="WARNING"')
        .setBackground('#FFF8E6')
        .setFontColor('#92400E')
        .setRanges([range])
        .build();
      rules.push(rule);
      sh.setConditionalFormatRules(rules);
    }
  } catch (e) {
    Logger.log('Conditional format skipped: ' + e);
  }
}

function getOrCreateMonthSheet_(ss, monthKey) {
  var name = getMonthSheetName_(monthKey);
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(RX_HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, RX_HEADERS.length)
      .setBackground('#0D2B6B')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold');
  } else if (sh.getLastRow() === 0) {
    sh.appendRow(RX_HEADERS);
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < RX_HEADERS.length) {
    sh.getRange(1, 1, 1, RX_HEADERS.length).setValues([RX_HEADERS])
      .setBackground('#0D2B6B')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold');
  }
  applyWarningConditionalFormat_(sh);
  return sh;
}

function normalizeDateCell_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  var s = String(val).trim();
  return /^\\d{4}-\\d{2}-\\d{2}/.test(s) ? s.slice(0, 10) : s;
}

function countMonthSheet_(sh, todayIso, filterCode) {
  if (!sh || sh.getLastRow() < 2) {
    return { total: 0, today: 0, uniqueDoctors: 0, warnings: 0 };
  }
  var numCols = Math.min(21, Math.max(10, sh.getLastColumn()));
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, numCols).getValues();
  var total = 0;
  var today = 0;
  var warnings = 0;
  var docMap = {};
  var targetCode = String(filterCode || '').trim().toUpperCase();
  for (var i = 0; i < rows.length; i++) {
    var rowCode = String(rows[i][1] || '').trim().toUpperCase();
    var docName = String(rows[i][6] || '').trim().toLowerCase();
    var rowDate = normalizeDateCell_(rows[i][9]);
    var status = numCols >= 21 ? String(rows[i][20] || '').trim().toUpperCase() : '';
    if (targetCode && rowCode !== targetCode) continue;
    total++;
    if (status === 'WARNING') warnings++;
    if (docName) docMap[docName] = true;
    if (todayIso && rowDate === todayIso) today++;
  }
  return { total: total, today: today, uniqueDoctors: Object.keys(docMap).length, warnings: warnings };
}

function getMonthlyComparison_(ss, referenceDate, filterCode) {
  var todayIso = getTodayIso_();
  var currentMonth = getMonthKey_(referenceDate || todayIso);
  var prevMonth = getPreviousMonthKey_(currentMonth);
  var curSheet = ss.getSheetByName(getMonthSheetName_(currentMonth));
  var prevSheet = ss.getSheetByName(getMonthSheetName_(prevMonth));
  var curStats = countMonthSheet_(curSheet, todayIso, filterCode);
  var prevStats = countMonthSheet_(prevSheet, '', filterCode);
  return {
    todayIso: todayIso,
    currentMonth: currentMonth,
    prevMonth: prevMonth,
    todayCount: curStats.today,
    thisMonthCount: curStats.total,
    lastMonthCount: prevStats.total,
    diffTodayVsLastMonth: curStats.today - prevStats.total,
    diffMonthVsLastMonth: curStats.total - prevStats.total
  };
}

function formatDiff_(n) {
  if (n > 0) return '+' + n;
  if (n < 0) return '-' + Math.abs(n);
  return '0';
}

function updateMonthlySummary_(ss) {
  var summary = ss.getSheetByName('Monthly_Summary');
  if (!summary) {
    summary = ss.insertSheet('Monthly_Summary');
  }
  var sheets = ss.getSheets();
  var monthKeys = [];
  for (var i = 0; i < sheets.length; i++) {
    var name = sheets[i].getName();
    var match = /^Rx_(\\d{4}-\\d{2})$/.exec(name);
    if (match) monthKeys.push(match[1]);
  }
  monthKeys.sort();

  var todayIso = getTodayIso_();
  var rows = [['Month', 'Sheet Tab', 'Total Rx', 'Previous Month Rx', 'Diff vs Prev Month', 'Today Rx', 'Unique Doctors', 'Warning Rx']];
  for (var j = 0; j < monthKeys.length; j++) {
    var mk = monthKeys[j];
    var pm = getPreviousMonthKey_(mk);
    var cur = countMonthSheet_(ss.getSheetByName(getMonthSheetName_(mk)), todayIso, '');
    var prev = countMonthSheet_(ss.getSheetByName(getMonthSheetName_(pm)), '', '');
    rows.push([
      mk,
      getMonthSheetName_(mk),
      cur.total,
      prev.total,
      cur.total - prev.total,
      cur.today,
      cur.uniqueDoctors,
      cur.warnings
    ]);
  }
  summary.clear();
  summary.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  summary.setFrozenRows(1);
  summary.getRange(1, 1, 1, rows[0].length)
    .setBackground('#0D2B6B')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold');
}

function ensureAuxiliaryTabs_(ss) {
  var doctorsSheet = ss.getSheetByName('Doctors');
  if (!doctorsSheet) {
    doctorsSheet = ss.insertSheet('Doctors');
    doctorsSheet.appendRow(['Doctor Name', 'Main Category', 'MBBS Sub Category', 'Added By Code', 'Added By Officer', 'Added Date']);
    doctorsSheet.setFrozenRows(1);
  }
  var hashSheet = ss.getSheetByName('RxHash');
  if (!hashSheet) {
    hashSheet = ss.insertSheet('RxHash');
    hashSheet.appendRow(['SHA256', 'MonthFolder', 'Filename', 'FieldCode', 'Timestamp', 'dHash']);
    hashSheet.hideSheet();
  } else if (hashSheet.getLastColumn() < 6) {
    hashSheet.getRange(1, 6).setValue('dHash');
  }
  return { doctorsSheet: doctorsSheet, hashSheet: hashSheet };
}

function getProductList_(ss) {
  var prodSheet = ss.getSheetByName('Products');
  if (prodSheet && prodSheet.getLastRow() >= 2) {
    var values = prodSheet.getRange(2, 1, prodSheet.getLastRow() - 1, 1).getValues();
    var list = values.map(function (r) { return String(r[0] || '').trim(); }).filter(Boolean);
    if (list.length > 0) return list;
  }
  return DEFAULT_PRODUCTS;
}

function getDoctorList_(doctorsSheet) {
  var last = doctorsSheet.getLastRow();
  if (last < 2) return [];
  var vals = doctorsSheet.getRange(2, 1, last - 1, 3).getValues();
  return vals
    .map(function (r) {
      return {
        name: String(r[0] || '').trim(),
        mainCategory: String(r[1] || '').trim() || 'MBBS',
        subCategory: String(r[2] || '').trim()
      };
    })
    .filter(function (d) { return d.name.length > 0; });
}

function setup() {
  var ss = getSpreadsheet_();
  var currentMonth = getTodayIso_().slice(0, 7);
  var monthSheet = getOrCreateMonthSheet_(ss, currentMonth);
  var tabs = ensureAuxiliaryTabs_(ss);
  var folder = DriveApp.getFolderById(FOLDER_ID);
  var products = getProductList_(ss);
  var doctors = getDoctorList_(tabs.doctorsSheet);
  updateMonthlySummary_(ss);

  Logger.log('Active month sheet: ' + monthSheet.getName());
  Logger.log('Photo folder: ' + folder.getName());
  Logger.log('Doctors count: ' + doctors.length);
  Logger.log('Products count: ' + products.length);
  Logger.log('Monthly_Summary updated!');
  Logger.log('Setup complete!');
}

function getFormConfig(officerCode) {
  var ss = getSpreadsheet_();
  var tabs = ensureAuxiliaryTabs_(ss);
  var parsed = parseFieldCode_(officerCode);
  return {
    appTitle: APP_TITLE,
    cameraOnly: CAMERA_ONLY,
    blockDuplicatePhoto: BLOCK_DUPLICATE_PHOTO,
    categories: MAIN_CATEGORIES,
    subCategories: MBBS_SUB_CATEGORIES,
    products: getProductList_(ss),
    doctors: getDoctorList_(tabs.doctorsSheet),
    stats: getMonthlyComparison_(ss, getTodayIso_(), parsed.valid ? parsed.code : '')
  };
}

function getMonthlyStats(officerCode) {
  var ss = getSpreadsheet_();
  var parsed = parseFieldCode_(officerCode);
  return getMonthlyComparison_(ss, getTodayIso_(), parsed.valid ? parsed.code : '');
}

function getOrCreateMonthFolder_(rootFolder, isoDate) {
  if (!MONTH_SUBFOLDER) return rootFolder;
  var monthName = getMonthKey_(isoDate);
  var iter = rootFolder.getFoldersByName(monthName);
  if (iter.hasNext()) return iter.next();
  return rootFolder.createFolder(monthName);
}

function computeSha256Hex_(bytes) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes);
  return digest.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function isDuplicateHash_(hashSheet, sha) {
  var last = hashSheet.getLastRow();
  if (last < 2) return false;
  var hashes = hashSheet.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < hashes.length; i++) {
    if (String(hashes[i][0]).trim() === sha) return true;
  }
  return false;
}

var POPCOUNT_NIBBLE_ = [0,1,1,2,1,2,2,3,1,2,2,3,2,3,3,4];

function hammingDistanceHex_(a, b) {
  if (!a || !b || a.length !== 16 || b.length !== 16) return 64;
  var dist = 0;
  for (var i = 0; i < 16; i++) {
    var x = parseInt(a.charAt(i), 16);
    var y = parseInt(b.charAt(i), 16);
    if (isNaN(x) || isNaN(y)) return 64;
    dist += POPCOUNT_NIBBLE_[x ^ y];
  }
  return dist;
}

function findSimilarDHash_(hashSheet, dHash, currentSha) {
  if (!dHash || !/^[a-f0-9]{16}$/.test(dHash)) return null;
  var last = hashSheet.getLastRow();
  if (last < 2 || hashSheet.getLastColumn() < 6) return null;
  var vals = hashSheet.getRange(2, 1, last - 1, 6).getValues();
  for (var i = 0; i < vals.length; i++) {
    var rowSha = String(vals[i][0] || '').trim();
    var rowMonth = String(vals[i][1] || '').trim();
    var rowDHash = String(vals[i][5] || '').trim().toLowerCase();
    if (rowSha === currentSha || !/^[a-f0-9]{16}$/.test(rowDHash)) continue;
    var dist = hammingDistanceHex_(dHash, rowDHash);
    if (dist <= SIMILAR_DHASH_THRESHOLD) {
      return { month: rowMonth, dist: dist };
    }
  }
  return null;
}

function submitRx(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    var tabs = ensureAuxiliaryTabs_(ss);

    var parsed = parseFieldCode_(payload.fieldCode);
    if (!parsed.valid) {
      throw new Error('সঠিক ফিল্ড কোড দিন (যেমন CB17, CB10, বা CB00)।');
    }

    var mpoName = String(payload.mpoName || '').trim();
    var doctorName = String(payload.doctorName || '').trim();
    var mainCategory = MAIN_CATEGORIES.indexOf(payload.mainCategory) >= 0 ? payload.mainCategory : 'MBBS';
    var subCategory = mainCategory === 'MBBS' ? String(payload.subCategory || '').trim() : '';
    var rxDate = String(payload.rxDate || getTodayIso_()).trim();
    var notes = String(payload.notes || '').trim();
    var locationText = String(payload.locationText || '').trim();
    var lat = payload.locationLat !== undefined && payload.locationLat !== null ? payload.locationLat : '';
    var lng = payload.locationLng !== undefined && payload.locationLng !== null ? payload.locationLng : '';
    var products = Array.isArray(payload.products) ? payload.products.slice(0, 5) : [];
    var dHash = String(payload.photoDHash || '').trim().toLowerCase();
    if (!/^[a-f0-9]{16}$/.test(dHash)) dHash = '';

    if (!mpoName || !doctorName || !payload.photoBase64) {
      throw new Error('ফিল্ড কোড, নাম, ডাক্তারের নাম ও Rx ছবি আবশ্যক।');
    }

    var rawBytes = Utilities.base64Decode(payload.photoBase64);
    var sha = computeSha256Hex_(rawBytes);
    var monthLabel = getMonthKey_(rxDate);
    var monthSheet = getOrCreateMonthSheet_(ss, monthLabel);

    if (BLOCK_DUPLICATE_PHOTO && isDuplicateHash_(tabs.hashSheet, sha)) {
      return {
        ok: false,
        duplicate: true,
        message: 'সতর্কতা: এই একই Rx ছবিটি আগেও জমা দেওয়া হয়েছে। একই বা অগ্রহণযোগ্য ছবি গ্রহণ হবে না।'
      };
    }

    var similarMatch = findSimilarDHash_(tabs.hashSheet, dHash, sha);
    var flags = [];
    if (Array.isArray(payload.warningFlags)) {
      for (var fi = 0; fi < payload.warningFlags.length; fi++) {
        var ftxt = String(payload.warningFlags[fi] || '').trim();
        if (ftxt) flags.push(ftxt);
      }
    }
    if (similarMatch) {
      flags.push('একই রকম প্রেসক্রিপশন আগে জমা হয়েছে (' + similarMatch.month + ')');
    }

    var requestedStatus = String(payload.verifyStatus || '').trim().toUpperCase();
    var verifyStatus = (flags.length > 0 || requestedStatus === 'WARNING') ? 'WARNING' : (requestedStatus === 'OK' ? 'OK' : 'UNVERIFIED');
    var flagsText = flags.join('; ');
    var sheetWarning = verifyStatus === 'WARNING' ? SHEET_WARNING_TEXT : '';

    var rootFolder = DriveApp.getFolderById(FOLDER_ID);
    var targetFolder = getOrCreateMonthFolder_(rootFolder, rxDate);
    var safeFileName = (rxDate || 'rx') + '_' + parsed.code + '_' + doctorName.replace(/\\W+/g, '_') + '_' + Date.now() + '.jpg';
    var blob = Utilities.newBlob(rawBytes, payload.photoMime || 'image/jpeg', safeFileName);
    var file = targetFolder.createFile(blob);

    if (SHARE_PHOTOS_BY_LINK) {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    }

    var existingDoctors = getDoctorList_(tabs.doctorsSheet);
    var exists = existingDoctors.some(function (d) {
      return d.name.toLowerCase() === doctorName.toLowerCase();
    });
    if (!exists) {
      tabs.doctorsSheet.appendRow([doctorName, mainCategory, subCategory, parsed.code, mpoName, rxDate || getTodayIso_()]);
    }

    monthSheet.appendRow([
      new Date(),
      parsed.code,
      parsed.role,
      parsed.zone,
      parsed.manager,
      mpoName,
      doctorName,
      mainCategory,
      subCategory,
      rxDate,
      file.getUrl(),
      products[0] || '',
      products[1] || '',
      products[2] || '',
      products[3] || '',
      products[4] || '',
      locationText,
      lat,
      lng,
      notes,
      verifyStatus,
      flagsText,
      sheetWarning,
      dHash
    ]);

    if (verifyStatus === 'WARNING') {
      var lastRow = monthSheet.getLastRow();
      monthSheet.getRange(lastRow, 1, 1, RX_HEADERS.length).setBackground('#FFF8E6');
      monthSheet.getRange(lastRow, 21, 1, 3).setFontColor('#92400E').setFontWeight('bold');
    }

    tabs.hashSheet.appendRow([sha, monthLabel, safeFileName, parsed.code, new Date(), dHash]);
    updateMonthlySummary_(ss);

    var stats = getMonthlyComparison_(ss, rxDate, parsed.code);
    var summaryMsg =
      (verifyStatus === 'WARNING'
        ? '⚠️ সতর্ক ফ্ল্যাগসহ জমা হয়েছে (' + flagsText + ') · ' + SHEET_WARNING_TEXT + ' | '
        : '') +
      'Rx জমা হয়েছে (' + getMonthSheetName_(monthLabel) + ') · আজ: ' + stats.todayCount +
      ' · গত মাস (' + stats.prevMonth + '): ' + stats.lastMonthCount +
      ' · পার্থক্য: ' + formatDiff_(stats.diffTodayVsLastMonth);

    return {
      ok: true,
      warning: verifyStatus === 'WARNING',
      warningFlags: flags,
      message: summaryMsg,
      fileUrl: file.getUrl(),
      sheetName: getMonthSheetName_(monthLabel),
      stats: stats
    };
  } finally {
    lock.releaseLock();
  }
}
`;
}

export function generateSilvaIndexHtml(config: SilvaConfig): string {
  return `<!doctype html>
<html lang="bn">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${config.appName || 'Silva Pharmaceuticals PLC'}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #F4F6FA; color: #0F1C36; }
    .top { background: #0D2B6B; color: #fff; padding: 14px 16px; position: sticky; top: 0; z-index: 10; }
    .top h1 { margin: 0; font-size: 18px; }
    .wrap { max-width: 560px; margin: 0 auto; padding: 16px; }
    .card { background: #fff; border: 1px solid #DCE3F0; border-radius: 16px; padding: 16px; margin-bottom: 14px; }
    label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 6px; color: #22324F; }
    input, select, textarea { width: 100%; padding: 11px 12px; border: 1px solid #CBD5E8; border-radius: 10px; font-size: 15px; background: #fff; margin-bottom: 12px; }
    button { width: 100%; padding: 13px; border: 0; border-radius: 12px; background: #0D2B6B; color: #fff; font-size: 16px; font-weight: 600; cursor: pointer; }
    button:disabled { opacity: 0.6; }
    .hint { font-size: 12px; color: #0D2B6B; background: #E8EFFA; padding: 8px 10px; border-radius: 8px; margin: -6px 0 12px; display: none; }
    .msg { padding: 10px 12px; border-radius: 10px; font-size: 14px; margin-bottom: 12px; display: none; }
    .msg.ok { display: block; background: #E8EFFA; color: #0D2B6B; }
    .msg.warn { display: block; background: #FFF8E6; color: #92400E; border: 1px solid #E5B85C; }
    .msg.err { display: block; background: #FDECEC; color: #9F1D1D; }
    img.preview { width: 100%; max-height: 220px; object-fit: cover; border-radius: 10px; margin-bottom: 12px; display: none; }
  </style>
</head>
<body>
  <div class="top"><h1>${config.appName || 'Silva Pharmaceuticals PLC'}</h1></div>
  <div class="wrap">
    <div id="statsBox" class="card" style="display:none;padding:12px 14px;font-size:13px;background:#E8EFFA;border-color:#B8C8E6;color:#0F1C36;"></div>
    <div id="msg" class="msg"></div>
    <form id="rxForm" class="card">
      <label>ফিল্ড কোড * (CB17 / CB10 / CB00)</label>
      <input id="fieldCode" required maxlength="6" placeholder="CB17" style="text-transform:uppercase;font-family:monospace;" />
      <div id="codeHint" class="hint"></div>

      <label>অফিসারের নাম *</label>
      <input id="mpoName" required placeholder="আপনার নাম লিখুন" />

      <label>ডাক্তারের নাম *</label>
      <input id="doctorName" list="doctorList" required placeholder="ডাক্তার খুঁজুন বা নতুন লিখুন" />
      <datalist id="doctorList"></datalist>

      <label>মূল ক্যাটাগরি *</label>
      <select id="mainCategory" required>
        <option value="MBBS">MBBS</option>
        <option value="DMF">DMF</option>
        <option value="RMP(PC)">RMP(PC)</option>
      </select>

      <div id="subCatWrap">
        <label>MBBS সাব-ক্যাটাগরি (ঐচ্ছিক)</label>
        <select id="subCategory"></select>
      </div>

      <label>তারিখ *</label>
      <input id="rxDate" type="date" required />

      <label>Rx ছবি *</label>
      <input id="photo" type="file" accept="image/*" ${config.cameraOnly ? 'capture="environment"' : ''} required />
      <img id="preview" class="preview" alt="Rx preview" />

      <label>প্রোডাক্ট ১ *</label>
      <select id="prod1" required></select>
      <label>প্রোডাক্ট ২</label>
      <select id="prod2"></select>
      <label>প্রোডাক্ট ৩</label>
      <select id="prod3"></select>
      <label>প্রোডাক্ট ৪</label>
      <select id="prod4"></select>
      <label>প্রোডাক্ট ৫</label>
      <select id="prod5"></select>

      <label>মন্তব্য (ঐচ্ছিক)</label>
      <textarea id="notes" rows="2"></textarea>

      <button type="submit" id="submitBtn">Rx জমা দিন</button>
    </form>
  </div>
  <script>
    var photoBase64 = '';
    var photoMime = 'image/jpeg';
    var photoDHash = '';

    function showMsg(text, mode) {
      var el = document.getElementById('msg');
      el.textContent = text;
      var cls = mode === 'warn' ? 'warn' : (mode ? 'ok' : 'err');
      el.className = 'msg ' + cls;
      window.scrollTo(0, 0);
    }

    function computeDHashFromDataUrl(dataUrl, cb) {
      var img = new Image();
      img.onload = function () {
        try {
          var c = document.createElement('canvas');
          c.width = 9;
          c.height = 8;
          var ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, 9, 8);
          var d = ctx.getImageData(0, 0, 9, 8).data;
          var g = [];
          for (var i = 0; i < d.length; i += 4) {
            g.push(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114);
          }
          var bits = '';
          for (var r = 0; r < 8; r++) {
            for (var col = 0; col < 8; col++) {
              bits += g[r * 9 + col] < g[r * 9 + col + 1] ? '1' : '0';
            }
          }
          var hex = '';
          for (var j = 0; j < 64; j += 4) {
            hex += parseInt(bits.slice(j, j + 4), 2).toString(16);
          }
          cb(hex);
        } catch (err) {
          cb('');
        }
      };
      img.onerror = function () { cb(''); };
      img.src = dataUrl;
    }

    function updateCodeHint() {
      var raw = document.getElementById('fieldCode').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      var hint = document.getElementById('codeHint');
      var m2 = /^([A-Z]{2})$/.exec(raw);
      var m4 = /^([A-Z]{2})(\\d{2})$/.exec(raw);
      if (m2) {
        hint.style.display = 'block';
        hint.textContent = 'জোনাল ম্যানেজার (ZM) · জোন ' + m2[1] + ' · কোড ' + m2[1] + '00';
      } else if (m4) {
        var num = Number(m4[2]);
        var tens = String(Math.floor(num / 10) * 10);
        if (tens.length === 1) tens = '0' + tens;
        var role = num === 0 ? 'জোনাল ম্যানেজার (ZM)' : (num % 10 === 0 ? 'ফিল্ড ম্যানেজার (FM)' : 'MPO');
        hint.style.display = 'block';
        hint.textContent = role + ' · জোন ' + m4[1] + ' · ম্যানেজার ' + m4[1] + tens + ' · কোড ' + m4[1] + m4[2];
      } else {
        hint.style.display = 'none';
      }
    }

    function toggleSubCategory() {
      var main = document.getElementById('mainCategory').value;
      document.getElementById('subCatWrap').style.display = main === 'MBBS' ? 'block' : 'none';
      if (main !== 'MBBS') document.getElementById('subCategory').value = '';
    }

    function fillSelect(id, items, placeholder) {
      var sel = document.getElementById(id);
      sel.innerHTML = '';
      var opt = document.createElement('option');
      opt.value = '';
      opt.textContent = placeholder;
      sel.appendChild(opt);
      items.forEach(function (v) {
        var o = document.createElement('option');
        o.value = v;
        o.textContent = v;
        sel.appendChild(o);
      });
    }

    document.getElementById('rxDate').value = new Date().toISOString().slice(0, 10);
    document.getElementById('mpoName').value = localStorage.getItem('silva_mpo_name') || '';
    document.getElementById('fieldCode').value = localStorage.getItem('silva_field_code') || '';
    updateCodeHint();
    document.getElementById('fieldCode').addEventListener('input', updateCodeHint);
    document.getElementById('mainCategory').addEventListener('change', toggleSubCategory);

    function renderStats(st) {
      var box = document.getElementById('statsBox');
      if (!st) { box.style.display = 'none'; return; }
      var diff = st.diffTodayVsLastMonth || 0;
      var diffTxt = diff > 0 ? '+' + diff + ' বেশি' : (diff < 0 ? '-' + Math.abs(diff) + ' কম' : '0 সমান');
      box.style.display = 'block';
      box.textContent = '';
      var line1 = document.createElement('div');
      line1.textContent =
        'আজকের Rx: ' + Number(st.todayCount || 0) +
        ' · গত মাস (' + String(st.prevMonth || '') + '): ' + Number(st.lastMonthCount || 0) +
        ' · পার্থক্য: ' + diffTxt;
      line1.style.fontWeight = '600';
      var line2 = document.createElement('div');
      line2.textContent = 'চলতি মাস (' + String(st.currentMonth || '') + '): ' + Number(st.thisMonthCount || 0);
      line2.style.marginTop = '4px';
      line2.style.fontSize = '12px';
      line2.style.color = '#4E5E7A';
      box.appendChild(line1);
      box.appendChild(line2);
    }

    var savedCode = localStorage.getItem('silva_field_code') || '';
    google.script.run.withSuccessHandler(function (cfg) {
      fillSelect('subCategory', cfg.subCategories || [], '— ঐচ্ছিক —');
      fillSelect('prod1', cfg.products, 'প্রোডাক্ট নির্বাচন করুন');
      ['prod2', 'prod3', 'prod4', 'prod5'].forEach(function (id) {
        fillSelect(id, cfg.products, '— ঐচ্ছিক —');
      });
      renderStats(cfg.stats);
      var dl = document.getElementById('doctorList');
      cfg.doctors.forEach(function (d) {
        var o = document.createElement('option');
        o.value = d.name;
        dl.appendChild(o);
      });
      document.getElementById('doctorName').addEventListener('change', function () {
        var val = this.value.trim().toLowerCase();
        var match = cfg.doctors.find(function (d) { return d.name.toLowerCase() === val; });
        if (match) {
          document.getElementById('mainCategory').value = match.mainCategory || 'MBBS';
          toggleSubCategory();
          document.getElementById('subCategory').value = match.subCategory || '';
        }
      });
    }).withFailureHandler(function () {
      showMsg('ফর্ম লোড করা যায়নি।', false);
    }).getFormConfig(savedCode);

    document.getElementById('photo').addEventListener('change', function (e) {
      var file = e.target.files[0];
      if (!file) return;
      photoMime = file.type || 'image/jpeg';
      photoDHash = '';
      var reader = new FileReader();
      reader.onload = function () {
        var res = String(reader.result);
        photoBase64 = res.split(',')[1] || '';
        var img = document.getElementById('preview');
        img.src = res;
        img.style.display = 'block';
        computeDHashFromDataUrl(res, function (h) { photoDHash = h; });
      };
      reader.readAsDataURL(file);
    });

    document.getElementById('rxForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = document.getElementById('submitBtn');
      var mpoName = document.getElementById('mpoName').value.trim();
      var fieldCode = document.getElementById('fieldCode').value.trim().toUpperCase();
      localStorage.setItem('silva_mpo_name', mpoName);
      localStorage.setItem('silva_field_code', fieldCode);
      var products = ['prod1', 'prod2', 'prod3', 'prod4', 'prod5']
        .map(function (id) { return document.getElementById(id).value; })
        .filter(Boolean);
      btn.disabled = true;
      btn.textContent = 'জমা হচ্ছে...';
      google.script.run.withSuccessHandler(function (res) {
        btn.disabled = false;
        btn.textContent = 'Rx জমা দিন';
        if (res.ok) {
          showMsg(res.message, res.warning ? 'warn' : true);
          if (res.stats) renderStats(res.stats);
          document.getElementById('rxForm').reset();
          document.getElementById('mpoName').value = mpoName;
          document.getElementById('fieldCode').value = fieldCode;
          updateCodeHint();
          toggleSubCategory();
          document.getElementById('rxDate').value = new Date().toISOString().slice(0, 10);
          document.getElementById('preview').style.display = 'none';
          photoBase64 = '';
          photoDHash = '';
        } else {
          showMsg(res.message || 'জমা হয়নি।', false);
        }
      }).withFailureHandler(function (err) {
        btn.disabled = false;
        btn.textContent = 'Rx জমা দিন';
        showMsg(err.message || 'ত্রুটি হয়েছে।', false);
      }).submitRx({
        fieldCode: fieldCode,
        mpoName: mpoName,
        doctorName: document.getElementById('doctorName').value.trim(),
        mainCategory: document.getElementById('mainCategory').value,
        subCategory: document.getElementById('subCategory').value,
        rxDate: document.getElementById('rxDate').value,
        photoBase64: photoBase64,
        photoMime: photoMime,
        photoDHash: photoDHash,
        products: products,
        notes: document.getElementById('notes').value.trim()
      });
    });
  </script>
</body>
</html>
`;
}

export function generateWrapperIndexHtml(config: SilvaConfig): string {
  const execUrl = config.webAppUrl.trim() || 'PASTE_YOUR_WEB_APP_URL_HERE';
  return `<!doctype html>
<html lang="bn">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="theme-color" content="#0D2B6B" />
  <title>${config.appName || 'Silva Pharmaceuticals PLC'}</title>
  <link rel="manifest" href="manifest.json" />
  <link rel="apple-touch-icon" href="icons/icon-192.png" />
  <style>
    html, body { margin: 0; padding: 0; height: 100%; overflow: hidden; background: #F4F6FA; }
    iframe { border: 0; width: 100%; height: 100%; display: block; }
  </style>
</head>
<body>
  <iframe
    src="${execUrl}"
    allow="camera; microphone; geolocation"
    title="${config.appName || 'Silva Pharmaceuticals PLC'}">
  </iframe>
  <script>
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  </script>
</body>
</html>
`;
}

export function generateWrapperManifestJson(config: SilvaConfig): string {
  const isSubRepo = config.repoName && !config.repoName.endsWith('.github.io');
  const scopePath = isSubRepo ? `/${config.repoName.replace(/^\/|\/$/g, '')}/` : '/';
  const shortName = (config.appName || 'Silva Pharmaceuticals PLC').slice(0, 12);
  return JSON.stringify(
    {
      id: scopePath,
      name: config.appName || 'Silva Pharmaceuticals PLC',
      short_name: shortName,
      start_url: scopePath,
      scope: scopePath,
      display: 'standalone',
      background_color: '#F4F6FA',
      theme_color: '#0D2B6B',
      orientation: 'portrait',
      icons: [
        { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    null,
    2,
  );
}

export function generateWrapperSwJs(): string {
  return `const CACHE_NAME = 'silva-rx-wrapper-v1';
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(['./', 'index.html', 'manifest.json'])),
  );
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', (event) => {
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request)),
  );
});
`;
}

export function generateAssetLinksTemplate(config: SilvaConfig): string {
  return JSON.stringify(
    [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: config.packageId || 'com.silvapharma.rx',
          sha256_cert_fingerprints: ['REPLACE_WITH_SHA256_FINGERPRINT_FROM_PWABUILDER'],
        },
      },
    ],
    null,
    2,
  );
}

export function generateGenericCodeGs(appTitle: string, sheetId: string, folderId: string, headerLine: string): string {
  const fields = inferGenericFields(headerLine);
  return `/**
 * Generic Form Template — Auto-generated from Sheet headers
 * Run testSetup() once, then Deploy -> Web app (Execute as: Me, Anyone)
 */
var APP_TITLE = ${jsString(appTitle || 'Field Form')};
var SHEET_ID = ${jsString(sheetId || 'PASTE_YOUR_SHEET_ID_HERE')};
var FOLDER_ID = ${jsString(folderId || 'PASTE_YOUR_DRIVE_FOLDER_ID_HERE')};
var FIELDS = ${JSON.stringify(fields, null, 2)};

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(APP_TITLE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function testSetup() {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sheet = ss.getSheets()[0];
  var folder = DriveApp.getFolderById(FOLDER_ID);
  Logger.log('Sheet: ' + sheet.getName() + ', Columns: ' + sheet.getLastColumn());
  Logger.log('Folder: ' + folder.getName());
}

function getSchema() {
  return { appTitle: APP_TITLE, fields: FIELDS };
}

function submitEntry(payload) {
  var ss = SpreadsheetApp.openById(SHEET_ID);
  var sheet = ss.getSheets()[0];
  var folder = DriveApp.getFolderById(FOLDER_ID);
  var row = FIELDS.map(function (f) {
    if (f.kind === 'timestamp') return new Date();
    if (f.kind === 'photo' && payload[f.key] && payload[f.key].base64) {
      var blob = Utilities.newBlob(
        Utilities.base64Decode(payload[f.key].base64),
        payload[f.key].mime || 'image/jpeg',
        'photo_' + Date.now() + '.jpg'
      );
      return folder.createFile(blob).getUrl();
    }
    return payload[f.key] || '';
  });
  sheet.appendRow(row);
  return { ok: true, message: 'তথ্য সংরক্ষিত হয়েছে।' };
}
`;
}

export function generateGenericIndexHtml(appTitle: string, headerLine: string): string {
  const fields = inferGenericFields(headerLine);
  return `<!doctype html>
<html lang="bn">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${appTitle || 'Field Form'}</title>
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; background: #F4F6FA; color: #0F1C36; }
    .top { background: #0D2B6B; color: #fff; padding: 14px 16px; }
    .wrap { max-width: 560px; margin: 16px auto; padding: 16px; background: #fff; border-radius: 16px; border: 1px solid #DCE3F0; }
    label { display: block; font-size: 13px; font-weight: 600; margin-bottom: 5px; }
    input, textarea { width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #CBD5E8; border-radius: 10px; margin-bottom: 12px; font-size: 15px; }
    button { width: 100%; padding: 13px; border: 0; border-radius: 12px; background: #0D2B6B; color: #fff; font-size: 16px; font-weight: 600; }
  </style>
</head>
<body>
  <div class="top"><strong>${appTitle || 'Field Form'}</strong></div>
  <form class="wrap" id="f">
    ${fields
      .filter((f) => f.kind !== 'timestamp')
      .map((f) => {
        const req = f.required ? ' required' : '';
        if (f.kind === 'textarea') {
          return `<label>${f.header}</label><textarea name="${f.key}" rows="2"${req}></textarea>`;
        }
        if (f.kind === 'photo') {
          return `<label>${f.header}</label><input type="file" accept="image/*" name="${f.key}"${req} />`;
        }
        const type = f.kind === 'date' ? 'date' : f.kind === 'phone' ? 'tel' : f.kind === 'number' ? 'number' : 'text';
        return `<label>${f.header}</label><input type="${type}" name="${f.key}"${req} />`;
      })
      .join('\n    ')}
    <button type="submit">জমা দিন</button>
    <p id="status"></p>
  </form>
  <script>
    document.getElementById('f').addEventListener('submit', function (e) {
      e.preventDefault();
      var data = {};
      var formData = new FormData(e.target);
      var pending = 0;
      function send() {
        google.script.run.withSuccessHandler(function (r) {
          document.getElementById('status').textContent = r.message;
          e.target.reset();
        }).submitEntry(data);
      }
      formData.forEach(function (val, key) {
        if (val instanceof File && val.size > 0) {
          pending++;
          var reader = new FileReader();
          reader.onload = function () {
            data[key] = { base64: String(reader.result).split(',')[1], mime: val.type || 'image/jpeg' };
            pending--;
            if (pending === 0) send();
          };
          reader.readAsDataURL(val);
        } else {
          data[key] = String(val);
        }
      });
      if (pending === 0) send();
    });
  </script>
</body>
</html>
`;
}

export async function downloadFullKitZip(
  config: SilvaConfig,
  genericAppTitle: string,
  genericHeaderLine: string,
): Promise<void> {
  const zip = new JSZip();
  const apps = zip.folder('1-Silva-Rx-AppsScript');
  apps?.file('Code.gs', generateSilvaCodeGs(config));
  apps?.file('Index.html', generateSilvaIndexHtml(config));

  const gh = zip.folder('2-Android-App-GitHub');
  gh?.file('index.html', generateWrapperIndexHtml(config));
  gh?.file('manifest.json', generateWrapperManifestJson(config));
  gh?.file('sw.js', generateWrapperSwJs());
  gh?.file('.nojekyll', '');
  const wk = gh?.folder('.well-known');
  wk?.file('assetlinks.json', generateAssetLinksTemplate(config));

  const iconFiles = [
    { src: '/pwa-192x192.png', dest: 'icons/icon-192.png' },
    { src: '/pwa-512x512.png', dest: 'icons/icon-512.png' },
    { src: '/pwa-maskable-512x512.png', dest: 'icons/icon-maskable-512.png' },
  ];
  for (const item of iconFiles) {
    try {
      const resp = await fetch(item.src);
      if (resp.ok) {
        const blob = await resp.blob();
        gh?.file(item.dest, blob);
      }
    } catch {
      // Skip icon binary if unavailable offline
    }
  }

  const gen = zip.folder('3-Generic-Form-Template');
  gen?.file('Code.gs', generateGenericCodeGs(genericAppTitle, config.sheetId, config.folderId, genericHeaderLine));
  gen?.file('Index.html', generateGenericIndexHtml(genericAppTitle, genericHeaderLine));

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `silva-rx-kit-${new Date().toISOString().slice(0, 10)}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
