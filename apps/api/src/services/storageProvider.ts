import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { env } from '../config/env';

const UPLOAD_DIR = path.resolve(process.cwd(), 'private-uploads');

export interface StoredObject {
  key: string;
  mimeType: string;
  sizeBytes: number;
}

export interface StorageProvider {
  putDataUrl(dataUrl: string, prefix: string): Promise<StoredObject>;
  getSignedPath(key: string, ttlSeconds?: number): string;
  verifySignedPath(key: string, expires: string, sig: string): boolean;
  readObject(key: string): Promise<{ buffer: Buffer; mimeType: string } | null>;
}

function signKey(key: string, expires: number): string {
  return crypto
    .createHmac('sha256', env.JWT_ACCESS_SECRET)
    .update(`${key}:${expires}`)
    .digest('hex');
}

class LocalSignedStorageProvider implements StorageProvider {
  private memoryFallback = new Map<string, { buffer: Buffer; mimeType: string }>();

  async putDataUrl(dataUrl: string, prefix: string): Promise<StoredObject> {
    const match = /^data:(image\/(jpeg|jpg|png|webp)|application\/pdf);base64,(.+)$/i.exec(dataUrl);
    if (!match) {
      throw new Error('Unsupported file type. Only JPG, PNG, WebP, or PDF allowed.');
    }
    const mimeType = match[1].toLowerCase();
    const ext = mimeType.includes('pdf') ? 'pdf' : mimeType.split('/')[1];
    const buffer = Buffer.from(match[3], 'base64');
    if (buffer.byteLength > 5 * 1024 * 1024) {
      throw new Error('File exceeds 5 MB limit');
    }

    const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
    const key = `${safePrefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    this.memoryFallback.set(key, { buffer, mimeType });

    try {
      await fs.mkdir(UPLOAD_DIR, { recursive: true });
      await fs.writeFile(path.join(UPLOAD_DIR, key), buffer);
    } catch {
      // Keep in-memory fallback if filesystem is read-only
    }
    return { key, mimeType, sizeBytes: buffer.byteLength };
  }

  getSignedPath(key: string, ttlSeconds = 900): string {
    const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
    const sig = signKey(key, expires);
    return `/v1/files/${encodeURIComponent(key)}?expires=${expires}&sig=${sig}`;
  }

  verifySignedPath(key: string, expires: string, sig: string): boolean {
    const expNum = Number(expires);
    if (!Number.isFinite(expNum) || expNum < Math.floor(Date.now() / 1000)) return false;
    const expected = signKey(key, expNum);
    const a = Buffer.from(expected);
    const b = Buffer.from(sig || '');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  async readObject(key: string): Promise<{ buffer: Buffer; mimeType: string } | null> {
    const safeKey = path.basename(key);
    const mem = this.memoryFallback.get(safeKey);
    if (mem) return mem;
    try {
      const buffer = await fs.readFile(path.join(UPLOAD_DIR, safeKey));
      const ext = path.extname(safeKey).toLowerCase();
      const mimeType =
        ext === '.pdf' ? 'application/pdf' : ext === '.png' ? 'image/png' : 'image/jpeg';
      return { buffer, mimeType };
    } catch {
      return null;
    }
  }
}

export const storageProvider: StorageProvider = new LocalSignedStorageProvider();
