import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { avatarIds, avatarModels, type AvatarId } from '../src/avatar-models';
import { ariaEmotes } from '../src/aria-emotes';

const privateAssets = fileURLToPath(new URL('../private-assets/', import.meta.url));
const siblingAvatar = fileURLToPath(new URL('../../../aria-upstream/frontend/public/AvatarSample_I.vrm', import.meta.url));
const siblingEmotes = fileURLToPath(new URL('../../../aria-upstream/frontend/public/', import.meta.url));

export function avatarEndpoint(): Plugin {
 const assets = new Map<AvatarId, Promise<Buffer>>();

 async function load(id: AvatarId) {
  const model = avatarModels[id];
  const override = {
   'aria-2': process.env.NIGHTSHIFT_ARIA_2_FILE,
   'sample-b': process.env.NIGHTSHIFT_ARIA_SAMPLE_B_FILE,
   'pink-aria': process.env.NIGHTSHIFT_ARIA_FILE,
  }[id];
  const fallback = id === 'pink-aria' ? siblingAvatar : join(homedir(), 'Downloads', model.filename);
  for (const path of override ? [override] : [join(privateAssets, model.filename), fallback]) {
   try {
    const info = await stat(path);
    if (!info.isFile() || info.size !== model.size) continue;
    const bytes = await readFile(path);
    if (createHash('sha256').update(bytes).digest('hex') === model.hash) return bytes;
   } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
   }
  }
  throw Object.assign(new Error('No matching model file.'), { code: 'ENOENT' });
 }

 async function handler(req: IncomingMessage, res: ServerResponse, next: () => void) {
  const path = req.url?.split('?')[0];
  const id = avatarIds.find(id => path === '/api/nightshift' + avatarModels[id].endpoint);
  const emote = ariaEmotes.find(emote => path === '/api/nightshift/emote/' + emote.id);
  if (!id && !emote) return next();
  if (req.method !== 'GET') {
   res.writeHead(405, {Allow: 'GET'}).end();
   return;
  }
  if (emote) {
   try {
    const override = process.env.NIGHTSHIFT_ARIA_EMOTES_DIR;
    let bytes: Buffer | undefined;
    for (const directory of override ? [override] : [privateAssets, siblingEmotes]) {
     const path = join(directory, emote.filename);
     try {
      const info = await stat(path);
      if (!info.isFile() || info.size > 32 * 1024 * 1024) continue;
      bytes = await readFile(path);
      break;
     } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
     }
    }
    if (!bytes) throw new Error('No matching emote file.');
    res.writeHead(200, {'Content-Type': 'application/octet-stream', 'Content-Length': bytes.length}).end(bytes);
   } catch {
    res.writeHead(404).end('This original ARIA emote is unavailable.');
   }
   return;
  }
  if (!id) return next();
  let asset = assets.get(id);
  if (!asset) {
   asset = load(id);
   assets.set(id, asset);
  }
  try {
   const bytes = await asset;
   res.writeHead(200, {'Content-Type': 'model/gltf-binary', 'Content-Length': bytes.length, 'Cache-Control': 'private, max-age=300'}).end(bytes);
  } catch (error) {
   if (assets.get(id) === asset) assets.delete(id);
   res.statusCode = (error as NodeJS.ErrnoException).code === 'ENOENT' ? 404 : 422;
   res.end('This local avatar is unavailable.');
  }
 }
 return {
  name: 'nightshift-local-avatar',
  configureServer(server) { server.middlewares.use(handler); },
  configurePreviewServer(server) { server.middlewares.use(handler); },
 };
}
