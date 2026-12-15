import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { sha256 } from "./hash";

/**
 * Dateiablage. Prototyp: lokales Dateisystem (STORAGE_DIR).
 * Die Schnittstelle ist bewusst schmal gehalten, damit später z. B.
 * SharePoint, ein DMS oder ein S3-kompatibler Speicher angebunden werden kann.
 */
export interface StoredFile {
  storageKey: string;
  sha256: string;
  size: number;
}

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export const ALLOWED_MIME_TYPES: Record<string, string> = {
  "application/pdf": ".pdf",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/heic": ".heic",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.ms-excel": ".xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
  "text/plain": ".txt",
};

function root(): string {
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.STORAGE_DIR ?? "./storage");
}

function resolveKey(key: string): string {
  if (!/^[a-z]+\/[0-9]{4}\/[a-f0-9-]+\.[a-z0-9]+$/i.test(key)) throw new Error("Ungültiger Speicherschlüssel");
  return path.join(root(), key);
}

export async function storeFile(bytes: Uint8Array, opts: { area: "uploads" | "pdf"; extension: string }): Promise<StoredFile> {
  const year = new Date().getFullYear();
  const key = `${opts.area}/${year}/${randomUUID()}${opts.extension.toLowerCase()}`;
  const full = resolveKey(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, bytes, { flag: "wx" });
  return { storageKey: key, sha256: sha256(bytes), size: bytes.byteLength };
}

export async function readStoredFile(key: string): Promise<Buffer> {
  return readFile(resolveKey(key));
}

export function validateUpload(file: File): string | null {
  if (file.size === 0) return "Die Datei ist leer.";
  if (file.size > MAX_UPLOAD_BYTES) return "Die Datei ist größer als 15 MB.";
  if (!ALLOWED_MIME_TYPES[file.type]) return `Dateityp „${file.type || "unbekannt"}“ ist nicht erlaubt (PDF, Bilder, Office-Dokumente).`;
  return null;
}

export function outboxDir(): string {
  return path.join(root(), "outbox");
}
