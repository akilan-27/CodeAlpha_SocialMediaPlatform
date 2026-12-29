import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';

export const root = resolve(import.meta.dirname, '../..');
dotenv.config({ path: resolve(root, '.env'), quiet: true });
const schema = readFileSync(new URL('schema.sql', import.meta.url), 'utf8');

export function openDatabase(file = process.env.DB_FILE || 'orbit.sqlite') {
  const db = new Database(file === ':memory:' ? file : resolve(root, file));
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  db.exec(schema);
  return db;
}
