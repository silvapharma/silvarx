// SHA-256 photo hashing + local IndexedDB preview cache (never stores raw image blobs in Firestore)

const DB_NAME = 'silva_rx_local_photos';
const STORE_NAME = 'previews';
const DB_VERSION = 1;

function openPhotoDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalPhotoPreview(key: string, dataUrl: string): Promise<void> {
  try {
    const db = await openPhotoDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(dataUrl, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage quota or private browsing IndexedDB failures
  }
}

export async function getLocalPhotoPreview(key: string): Promise<string | null> {
  try {
    const db = await openPhotoDB();
    const result = await new Promise<string | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function computeFileSha256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function createCompressedPreview(file: File, maxDim = 960, quality = 0.72): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function buildRxFileName(rxDate: string, doctorName: string, mpoName: string, ext = 'jpg'): string {
  const cleanDoc = doctorName.replace(/[^a-zA-Z0-9\u0980-\u09FF]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'doctor';
  const cleanMpo = mpoName.replace(/[^a-zA-Z0-9\u0980-\u09FF]+/g, '_').replace(/^_|_$/g, '').slice(0, 24) || 'mpo';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(11, 19);
  const safeExt = ext.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || 'jpg';
  return `${rxDate}_${cleanMpo}_${cleanDoc}_${stamp}.${safeExt}`.slice(0, 160);
}

/**
 * Computes a 64-bit perceptual difference hash (dHash) returned as 16 lowercase hex chars.
 * Robust to recompression, resizing, and slight lighting differences.
 */
export async function computeImageDHash(dataUrl: string): Promise<string> {
  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = 9;
        const h = 8;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve('');
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);
        const gray: number[] = [];
        for (let i = 0; i < data.length; i += 4) {
          gray.push(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
        }
        let bits = '';
        for (let row = 0; row < h; row++) {
          for (let col = 0; col < 8; col++) {
            bits += gray[row * w + col] < gray[row * w + col + 1] ? '1' : '0';
          }
        }
        let hex = '';
        for (let i = 0; i < 64; i += 4) {
          hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
        }
        resolve(hex);
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = dataUrl;
  });
}

const POPCOUNT_NIBBLE = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];

/**
 * Hamming distance between two 16-char hex dHashes (0 = identical, 64 = completely opposite).
 * Returns 64 if either hash is invalid.
 */
export function hammingDistanceHex(a: string | undefined, b: string | undefined): number {
  if (!a || !b || a.length !== 16 || b.length !== 16) return 64;
  let dist = 0;
  for (let i = 0; i < 16; i++) {
    const x = parseInt(a[i], 16);
    const y = parseInt(b[i], 16);
    if (Number.isNaN(x) || Number.isNaN(y)) return 64;
    dist += POPCOUNT_NIBBLE[x ^ y];
  }
  return dist;
}

export const SIMILAR_DHASH_THRESHOLD = 10;

