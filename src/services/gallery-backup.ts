import { sessionIdHash, uuid } from '../core/util/text';
import { isPngBytes, isWebpBytes } from '../core/util/bytes';
import { risuHost } from '../core/host';
import { putShotAsset, readShotAssetBytes, resolveShotOwner } from '../storage/shot-character';
import { shareableJson } from './export';
import {
  assignGalleryExportFiles, buildGalleryManifest, galleryImageExt, storeZipParts, withGalleryExt,
  galleryArchive, type GalleryExportItem, type ZipEntryInput,
} from '../ui-contract/gallery-zip';

export interface BackupShot extends GalleryExportItem { id: string; asset_path: string }
type Progress = (done: number, total: number) => void;

// A part is a complete gallery ZIP. Only the current part and one lookahead picture are live.
export async function* galleryVolumes(rows: BackupShot[], progress: Progress, limit = 48 * 1024 ** 2) {
  const items = assignGalleryExportFiles(rows, { nest: 'character-chat' });
  let named: GalleryExportItem[] = [], entries: ZipEntryInput[] = [], size = 0, done = 0;
  function finish() {
    const data = new TextEncoder().encode(shareableJson(buildGalleryManifest(named)));
    const parts = storeZipParts([{ name: 'manifest.json', data }, ...entries]);
    const blob = new Blob(parts as BlobPart[], { type: 'application/zip' });
    const count = entries.length;
    named = []; entries = []; size = 0;
    return { blob, count };
  }
  for (const item of items) {
    progress(done, items.length);
    const raw = await readShotAssetBytes(String(item.asset_path));
    if (!raw?.byteLength) throw new Error(`원본을 읽을 수 없어 백업을 중단했어요 · ${item.id}`);
    if (entries.length && (size + raw.byteLength > limit || entries.length >= 500)) yield finish();
    const file = withGalleryExt(item.file!, galleryImageExt(raw));
    named.push({ ...item, file });
    entries.push({ name: file, data: new Uint8Array(raw) });
    size += raw.byteLength;
    done++;
  }
  progress(done, items.length);
  if (entries.length) yield finish();
}

// Import copies only. Never trust a ZIP to choose a bot or overwrite a card or a message.
export async function restoreGallery(files: File[], progress: Progress) {
  const host = risuHost();
  const owner = await resolveShotOwner();
  const chatIndex = await host?.getCurrentChatIndex?.();
  const bot = await host?.getCharacterFromIndex?.(owner.index);
  const chat = bot?.chats?.[Number(chatIndex)];
  if (!chat?.id || String(bot?.chaId || bot?.id) !== owner.id) throw new Error('그림을 가져올 채팅을 먼저 열어 주세요');
  const session = 'risu_' + sessionIdHash(owner.id + '|' + chat.id);
  let done = 0;
  for (const file of files) {
    const archive = await galleryArchive(file);
    const total = done + archive.length;
    for (const read of archive) {
      progress(done, total);
      const bytes = await read();
      if (!isPngBytes(bytes) && !isWebpBytes(bytes) && !(bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255))
        throw new Error('백업 안에 이미지가 아닌 파일이 있어요');
      await putShotAsset(uuid(), bytes, session, owner);
      done++;
      progress(done, total);
    }
  }
  return done;
}
