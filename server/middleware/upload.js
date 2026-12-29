import multer from 'multer';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { writeFile, unlink, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { root } from '../db/database.js';
import { requireValue } from './errorHandler.js';

const types = new Map([
  ['image/jpeg', 'jpeg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
]);
const parse = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024, files: 1, fields: 3, fieldSize: 4096 },
}).single('image');
export function upload(req, res, next) {
  if (!req.is('multipart/form-data')) return next();
  parse(req, res, (err) => {
    if (!err) return next();
    const large = err.code === 'LIMIT_FILE_SIZE';
    res
      .status(large ? 413 : 400)
      .json({ error: large ? 'Choose an image up to 3 MB.' : 'Invalid upload. Attach one image.' });
  });
}

const directory = join(root, 'public/uploads');
export async function saveImage(file) {
  if (!file) return null;
  requireValue(types.has(file.mimetype), 'Use a JPEG, PNG or WebP image.', 415);
  let bytes;
  try {
    const image = sharp(file.buffer, { limitInputPixels: 20000000, failOn: 'warning' });
    const meta = await image.metadata();
    if (meta.format !== types.get(file.mimetype) || meta.pages > 1) throw Error('Invalid format');
    // Decode and re-encode to strip metadata, discard the supplied filename and bound dimensions.
    bytes = await image
      .rotate()
      .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84 })
      .toBuffer();
  } catch {
    requireValue(false, 'The image is invalid, animated or larger than 20 megapixels.', 415);
  }
  const name = randomUUID() + '.webp';
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, name), bytes, { flag: 'wx' });
  return '/uploads/' + name;
}
export async function removeImage(url) {
  if (!url || !/^\/uploads\/[a-f0-9-]{36}\.webp$/.test(url)) return;
  try {
    await unlink(join(root, 'public', url));
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Image cleanup failed', error.code);
  }
}
