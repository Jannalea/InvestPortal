import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { sha256 } from "./hash";
import { prisma } from "./db";

/**
 * Dateiablage mit zwei Varianten (STORAGE_DRIVER):
 * - "filesystem": lokales Dateisystem unter STORAGE_DIR (Standard bei lokalem Betrieb)
 * - "database":   Dateiinhalt in PostgreSQL (Tabelle StoredBlob) – Standard auf Vercel,
 *                 dort ist das Dateisystem nur lesbar.
 * Die Schnittstelle ist bewusst schmal gehalten, damit später z. B.
 * SharePoint, ein DMS oder ein S3-kompatibler Speicher angebunden werden kann.
 */
export interface StoredFile {
  storageKey: string;
  sha256: string;
  size: number;
}

/** true, wenn die Anwendung auf Vercel läuft. */
export const onVercel = Boolean(process.env.VERCEL);

function storageDriver(): "filesystem" | "database" {
  const d = process.env.STORAGE_DRIVER ?? (onVercel ? "database" : "filesystem");
  if (d !== "filesystem" && d !== "database") throw new Error(`Unbekannter STORAGE_DRIVER „${d}“.`);
  return d;
}

/**
 * Höchstgröße je Upload in MB. Vercel begrenzt Anfragen auf 4,5 MB – dort deshalb standardmäßig 4 MB.
 */
export const MAX_UPLOAD_MB = Number(process.env.MAX_UPLOAD_MB) || (onVercel ? 4 : 15);
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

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

export async function storeFile(bytes: Uint8Array, opts: { area: "uploads" | "pdf" | "signaturen"; extension: string }): Promise<StoredFile> {
  const year = new Date().getFullYear();
  const key = `${opts.area}/${year}/${randomUUID()}${opts.extension.toLowerCase()}`;
  const full = resolveKey(key);
  if (storageDriver() === "database") {
    await prisma.storedBlob.create({ data: { key, data: Buffer.from(bytes), size: bytes.byteLength } });
  } else {
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, bytes, { flag: "wx" });
  }
  return { storageKey: key, sha256: sha256(bytes), size: bytes.byteLength };
}

export async function readStoredFile(key: string): Promise<Buffer> {
  const full = resolveKey(key);
  if (storageDriver() === "database") {
    const blob = await prisma.storedBlob.findUnique({ where: { key } });
    if (blob) return Buffer.from(blob.data);
    // Fallback: Datei aus der Zeit vor der Umstellung im Dateisystem
  }
  return readFile(full);
}

/** Datei aus der Ablage entfernen (fehlende Dateien werden ignoriert). */
export async function deleteStoredFile(key: string): Promise<void> {
  const full = resolveKey(key);
  await prisma.storedBlob.deleteMany({ where: { key } });
  await rm(full, { force: true });
}

export function validateUpload(file: File): string | null {
  if (file.size === 0) return "Die Datei ist leer.";
  if (file.size > MAX_UPLOAD_BYTES) return `Die Datei ist größer als ${MAX_UPLOAD_MB} MB.`;
  if (!ALLOWED_MIME_TYPES[file.type]) return `Dateityp „${file.type || "unbekannt"}“ ist nicht erlaubt (PDF, Bilder, Office-Dokumente).`;
  return null;
}

export function outboxDir(): string {
  return path.join(root(), "outbox");
}
