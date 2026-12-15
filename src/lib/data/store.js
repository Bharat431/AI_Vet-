import fs from 'fs/promises';
import path from 'path';

/**
 * Minimal JSON-file data store for local persisted use.
 * This lets the app run immediately with no external DB.
 *
 * For production, replace this module with a real database (Postgres, etc.)
 * and keep the same repository-style function signatures.
 */

const DATA_DIR = path.join(process.cwd(), 'data');

async function ensureDataDir() {
  await fs.mkdir(DATA_DIR, { recursive: true });
}

function filePath(name) {
  return path.join(DATA_DIR, name);
}

export async function readJsonFile(name, fallback) {
  await ensureDataDir();
  const full = filePath(name);
  try {
    const raw = await fs.readFile(full, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err && err.code === 'ENOENT') {
      await fs.writeFile(full, JSON.stringify(fallback, null, 2), 'utf8');
      return fallback;
    }
    throw err;
  }
}

export async function writeJsonFile(name, data) {
  await ensureDataDir();
  const full = filePath(name);
  const tmp = `${full}.tmp`;
  // Atomic-ish write to reduce corruption risk during local dev.
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
  await fs.rename(tmp, full);
  return data;
}

export async function updateJsonFile(name, fallback, updater) {
  const current = await readJsonFile(name, fallback);
  const next = await updater(current);
  await writeJsonFile(name, next);
  return next;
}
