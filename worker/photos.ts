const ALLOWED_MIMES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export class PhotoInputError extends Error {}

const MAX_BYTES = 5 * 1024 * 1024; // 5MB

export async function maybeStorePhotoInR2(
  bucket: R2Bucket | undefined,
  userId: string,
  photoInput: string,
): Promise<string> {
  if (!photoInput.startsWith('data:')) return photoInput;
  const comma = photoInput.indexOf(',');
  const mime = photoInput.slice(0, comma).match(/^data:(image\/\w+);base64$/i)?.[1].toLowerCase();
  if (!mime || !ALLOWED_MIMES[mime]) {
    throw new PhotoInputError('Use a JPEG, PNG or WebP image.');
  }
  const ext = ALLOWED_MIMES[mime];
  // Leave room in the D1 row for base64 expansion and other fields.
  const limit = bucket ? MAX_BYTES : 1024 * 1024;
  const payload = photoInput.slice(comma + 1);
  if (payload.length > Math.ceil(limit / 3) * 4) {
    throw new PhotoInputError('Photo is too large. Choose a smaller image.');
  }
  let binaryStr: string;
  try {
    binaryStr = atob(payload);
  } catch {
    throw new PhotoInputError('Could not read this photo.');
  }
  if (!binaryStr.length || binaryStr.length > limit) {
    throw new PhotoInputError('Choose a smaller, valid photo.');
  }
  if (!bucket) return photoInput;

  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i += 1) {
    bytes[i] = binaryStr.charCodeAt(i);
  }

  const filename = `${crypto.randomUUID()}.${ext}`;
  const key = `photos/${userId}/${filename}`;

  await bucket.put(key, bytes, {
    httpMetadata: {
      contentType: mime,
      cacheControl: 'private, no-store',
    },
  });

  return `/api/photos/${encodeURIComponent(userId)}/${encodeURIComponent(filename)}`;
}

export async function storeRawFileInR2(
  bucket: R2Bucket,
  userId: string,
  file: { type: string; size: number; arrayBuffer: () => Promise<ArrayBuffer> },
): Promise<string> {
  const mime = file.type.toLowerCase();
  const ext = ALLOWED_MIMES[mime];
  if (!ext) {
    throw new Error('Unsupported image format. Use JPEG, PNG, or WebP.');
  }
  if (file.size > MAX_BYTES) {
    throw new Error('Watch photo exceeds 5MB limit.');
  }

  const filename = `${crypto.randomUUID()}.${ext}`;
  const key = `photos/${userId}/${filename}`;
  const arrayBuffer = await file.arrayBuffer();

  await bucket.put(key, arrayBuffer, {
    httpMetadata: {
      contentType: mime,
      cacheControl: 'private, no-store',
    },
  });

  return `/api/photos/${encodeURIComponent(userId)}/${encodeURIComponent(filename)}`;
}

// Legacy records can share photos across avatars, posters and diary entries.
// Delete only objects that belong to this user and have no remaining references.
export async function cleanupPhotos(
  db: D1Database, bucket: R2Bucket | undefined, userId: string, urls: string[],
) {
  if (!bucket) return;
  const prefix = '/api/photos/' + encodeURIComponent(userId) + '/';
  for (const url of new Set(urls)) {
    if (!url.startsWith(prefix)) continue;
    const filename = url.slice(prefix.length);
    if (!/^[\w-]+\.(jpg|png|webp)$/.test(filename)) continue;
    try {
      const used = await db.prepare(
        `SELECT 1 FROM watch_memories WHERE user_id = ? AND (photo_url = ? OR completion_poster = ?)
         UNION ALL SELECT 1 FROM users WHERE id = ? AND avatar_url = ?
         UNION ALL SELECT 1 FROM movies WHERE user_id = ? AND (poster_url = ? OR backdrop_url = ?)
         UNION ALL SELECT 1 FROM watchlist WHERE user_id = ? AND poster_url = ?
         UNION ALL SELECT 1 FROM series WHERE user_id = ? AND (poster_url = ? OR backdrop_url = ?)
         LIMIT 1`,
      ).bind(userId, url, url, userId, url, userId, url, url, userId, url, userId, url, url).first();
      if (!used) await bucket.delete(`photos/${userId}/${filename}`);
    } catch (error) {
      console.error('Photo cleanup failed', error);
    }
  }
}
