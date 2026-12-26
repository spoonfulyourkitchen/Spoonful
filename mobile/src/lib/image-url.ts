function isWikimedia(uri: string): boolean {
  return /(upload|thumb)\.wikimedia\.org\//.test(uri) || /commons\.wikimedia\.org\/wiki\/Special:FilePath\//.test(uri);
}

function wikimediaFile(uri: string): string | null {
  const clean = uri.split('?')[0];
  const parts = clean.split('/');
  const thumbAt = parts.indexOf('thumb');
  let raw: string | undefined;
  if (thumbAt >= 0 && parts.length >= thumbAt + 4) {
    // .../thumb/a/ab/File.jpg/390px-File.jpg -> File.jpg
    raw = parts[thumbAt + 3];
  } else {
    raw = parts[parts.length - 1];
  }
  if (!raw || raw.includes(':')) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

// Wikimedia only serves a small set of standard thumbnail widths. Special:FilePath
// redirects to the next allowed size (often 500 px, 50 KB+). Direct upload.wikimedia
// URLs with the md5 path skip both redirects and serve exactly the size we pick.
function md5(input: string): string {
  const bytes: number[] = [];
  const encoded = unescape(encodeURIComponent(input));
  for (let i = 0; i < encoded.length; i += 1) bytes.push(encoded.charCodeAt(i));
  const len = bytes.length;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  const bitLen = len * 8;
  bytes.push(bitLen & 0xff, (bitLen >>> 8) & 0xff, (bitLen >>> 16) & 0xff, (bitLen >>> 24) & 0xff, 0, 0, 0, 0);
  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;
  const S = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ];
  const K: number[] = [];
  for (let i = 0; i < 64; i += 1) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296);
  for (let off = 0; off < bytes.length; off += 64) {
    const M: number[] = [];
    for (let i = 0; i < 16; i += 1) {
      M[i] = bytes[off + i * 4] | (bytes[off + i * 4 + 1] << 8) | (bytes[off + i * 4 + 2] << 16) | (bytes[off + i * 4 + 3] << 24);
    }
    let A = a0;
    let B = b0;
    let C = c0;
    let D = d0;
    for (let i = 0; i < 64; i += 1) {
      let F = 0;
      let g = 0;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      const sum = (A + F + K[i] + M[g]) | 0;
      const rot = (sum << S[i]) | (sum >>> (32 - S[i]));
      A = D;
      D = C;
      C = B;
      B = (B + rot) | 0;
    }
    a0 = (a0 + A) | 0;
    b0 = (b0 + B) | 0;
    c0 = (c0 + C) | 0;
    d0 = (d0 + D) | 0;
  }
  const hex = (n: number) => {
    let out = '';
    for (let i = 0; i < 4; i += 1) out += ((n >>> (i * 8)) & 0xff).toString(16).padStart(2, '0');
    return out;
  };
  return hex(a0) + hex(b0) + hex(c0) + hex(d0);
}

// Wikimedia rejects thumbnail widths above the original file width (HTTP 400),
// so stay within the buckets that almost every Commons file can serve.
const WM_WIDTHS = [120, 250, 500];

function isCommonsSource(uri: string): boolean {
  const clean = uri.split('?')[0];
  if (clean.includes('commons.wikimedia.org/')) return true;
  return clean.includes('upload.wikimedia.org/wikipedia/commons/') || clean.includes('thumb.wikimedia.org/wikipedia/commons/');
}

function wikimediaDirect(uri: string, width: number): string | null {
  if (!/wikimedia\.org\//.test(uri) || !isCommonsSource(uri)) return null;
  const file = wikimediaFile(uri);
  if (!file || /\.(svg|gif|tiff?)$/i.test(file)) return null;
  const hash = md5(file.replace(/ /g, '_'));
  const bucket = WM_WIDTHS.find((w) => w >= width) ?? WM_WIDTHS[WM_WIDTHS.length - 1];
  const name = encodeURIComponent(file.replace(/ /g, '_'));
  return `https://upload.wikimedia.org/wikipedia/commons/thumb/${hash[0]}/${hash.slice(0, 2)}/${name}/${bucket}px-${name}`;
}

// Handles both Special:FilePath and already-hosted upload.wikimedia URLs.
// Anything not on Commons (other Wikimedia projects, files without a known
// name) is left untouched instead of being rewritten to a broken Commons path.
function wikimediaThumb(uri: string, width: number): string {
  const want = Math.max(120, Math.min(1200, Math.round(width)));
  const direct = wikimediaDirect(uri, want);
  if (direct) return direct;
  if (/commons\.wikimedia\.org\/wiki\/Special:FilePath\//.test(uri)) {
    const file = wikimediaFile(uri);
    if (file) return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(file)}?width=${want}`;
  }
  return uri;
}

function supabaseRender(uri: string, width: number, quality: number, resize = 'contain'): string {
  if (!/\/storage\/v1\/object\/public\//.test(uri)) return uri;
  const [base, query] = uri.split('?');
  const converted = base.replace('/storage/v1/object/public/', '/storage/v1/render/image/public/');
  const params = new URLSearchParams(query ?? '');
  params.set('width', String(width));
  params.set('quality', String(quality));
  params.set('resize', resize);
  return `${converted}?${params.toString()}`;
}

function supabaseThumb(uri: string, width: number): string {
  const want = Math.max(160, Math.min(900, Math.round(width * 1.5)));
  return supabaseRender(uri, want, 68);
}

export function thumbUrl(uri?: string | null, width = 480): string | undefined {
  const value = String(uri ?? '').trim();
  if (!value || !value.startsWith('http')) return value || undefined;
  try {
    if (isWikimedia(value)) return wikimediaThumb(value, width * 1.5);
    if (value.includes('/storage/v1/object/public/')) return supabaseThumb(value, width);
  } catch {}
  return value;
}

// Flickr serves every photo in fixed sizes; the stored _b (1024 px) has a
// small _m (240 px) sibling that keeps the aspect ratio.
function flickrTiny(uri: string): string | undefined {
  const match = /^https?:\/\/(?:live|farm\d*)\.staticflickr\.com\/(\d+)\/(\d+_[0-9a-z]+)(?:_[a-z0-9]+)?\.jpe?g$/i.exec(uri);
  if (!match) return undefined;
  return `https://live.staticflickr.com/${match[1]}/${match[2]}_m.jpg`;
}

/**
 * Tiny blurred preview (a few kB) that shows at once while the real photo
 * loads, so a card never waits on a skeleton or an empty box.
 */
export function tinyUrl(uri?: string | null): string | undefined {
  const value = String(uri ?? '').trim();
  if (!value.startsWith('http')) return undefined;
  try {
    if (isWikimedia(value)) {
      // Tiny previews only exist for Commons files we can address directly.
      return wikimediaDirect(value, 120) ?? undefined;
    }
    if (value.includes('/storage/v1/object/public/')) return supabaseRender(value, 24, 25, 'cover');
    if (value.includes('.staticflickr.com/')) return flickrTiny(value);
  } catch {}
  return undefined;
}

export function isThumbUrl(uri?: string | null): boolean {
  const value = String(uri ?? '');
  return /\/thumb\/.+\/\d+px-/.test(value) || value.includes('/render/image/') || value.includes('Special:FilePath');
}

export const IMAGE_HEADERS: Record<string, string> = {
  'User-Agent': 'Spoonful/1.0 (Android; React Native recipe app)',
};

export function imageSource(
  uri?: string | null,
  thumbWidth?: number,
  forceOriginal = false,
): { uri: string; headers: Record<string, string> } | undefined {
  const value = String(uri ?? '').trim();
  if (!value) return undefined;
  const finalUri = forceOriginal || !thumbWidth ? value : thumbUrl(value, thumbWidth) ?? value;
  return { uri: finalUri, headers: IMAGE_HEADERS };
}
