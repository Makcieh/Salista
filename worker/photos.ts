const ALLOWED_MIMES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const MAX_BYTES = 5 * 1024 * 1024; // 5MB

export async function maybeStorePhotoInR2(
  bucket: R2Bucket | undefined,
  userId: string,
  photoInput: string,
): Promise<string> {
  if (!bucket || !photoInput.startsWith('data:image/')) {
    return photoInput;
  }

  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(photoInput);
  if (!match) return photoInput;

  const mime = match[1].toLowerCase();
  const ext = ALLOWED_MIMES[mime];
  if (!ext) return photoInput;

  const binaryStr = atob(match[2]);
  if (binaryStr.length > MAX_BYTES) {
    throw new Error('Watch photo exceeds 5MB limit');
  }

  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i += 1) {
    bytes[i] = binaryStr.charCodeAt(i);
  }

  const filename = `${crypto.randomUUID()}.${ext}`;
  const key = `photos/${userId}/${filename}`;

  await bucket.put(key, bytes, {
    httpMetadata: {
      contentType: mime,
      cacheControl: 'public, max-age=31536000, immutable',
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
      cacheControl: 'public, max-age=31536000, immutable',
    },
  });

  return `/api/photos/${encodeURIComponent(userId)}/${encodeURIComponent(filename)}`;
}
