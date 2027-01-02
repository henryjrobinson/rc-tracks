import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../site/data');

export const TRACKS = resolve(DATA_DIR, 'tracks.json');
export const GEOCODED = resolve(DATA_DIR, 'tracks.geocoded.json');
/** What the websites of the venues say. Only the website crawler writes it, so the LiveRC crawl cannot lose it. */
export const WEBSITES = resolve(DATA_DIR, 'websites.json');
export const GEOCODE_CACHE = resolve(DATA_DIR, 'geocode-cache.json');

/** Reads a data file. Only a file that does not exist gives `missing`; a broken one is an error. */
export async function readJson<T>(file: string, missing?: T): Promise<T> {
  try {
    return JSON.parse(await readFile(file, 'utf-8')) as T;
  } catch (error) {
    if (missing !== undefined && (error as NodeJS.ErrnoException).code === 'ENOENT') return missing;
    throw error;
  }
}

/** Writes beside the file and then swaps, so a program that is stopped halfway leaves the old file whole. */
export async function saveJson(file: string, data: unknown): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(`${file}.tmp`, JSON.stringify(data, null, 2));
  await rename(`${file}.tmp`, file);
}
