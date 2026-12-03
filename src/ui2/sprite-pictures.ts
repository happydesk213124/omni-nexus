import type { CharacterRecord } from '../core/types';
import { risuHost } from '../core/host';
import { currentEmotionBot, findSprite, subscribeSprites, type EmotionBot } from '../services/emotion-assets';
import { faceCardFor } from './chars-voice';

/**
 * A costume with no picture of its own is shown by its 기본 (neutral) expression picture, when 감정 에셋 has one for
 * the bot whose chat is open: a tile of a person in that costume, not a letter on a plain tile. It stands in on the
 * tiles only (캐릭터, the 옷장, 이 채팅 노트 › 인물); 닮게 그리기 still sends the costume's own picture, never this one.
 * Read once per person and costume; a picture drawn or changed in 감정 에셋 is read again.
 */
type Who = Pick<CharacterRecord, 'name'> & Partial<Pick<CharacterRecord, 'id' | 'given_name' | 'aliases' | 'given_name_variants'>>;

const urls = new Map<string, string>(), asking = new Set<string>();
let bot: Promise<EmotionBot | null> | null = null, botAt = 0;
let watching = false;

function forget(): void {
  for (const url of urls.values()) if (url) URL.revokeObjectURL(url);
  urls.clear();
}

/** The 기본 expression picture of this person in this costume, as an object URL; '' until it is read, or when there is none. */
export function spritePicture(who: Who, costume: number, changed: () => void): string {
  if (!watching) { watching = true; subscribeSprites(forget); }
  const key = `${who.id || who.name}|${costume}`;
  const kept = urls.get(key);
  if (kept !== undefined) return kept;
  if (asking.has(key) || !who.name) return '';
  asking.add(key);
  // The open bot is asked for again after a minute: the chat may have changed under the window.
  if (!bot || Date.now() - botAt > 60_000) { bot = currentEmotionBot().catch(() => null); botAt = Date.now(); }
  void bot.then(async open => {
    if (!open) return '';
    // Their voice card's, else their own (no TTS needed): a tile shows what 표정 drew either way.
    const card = faceCardFor(who as CharacterRecord, open.id);
    if (!card) return '';
    const row = await findSprite(card, 'neutral', open, costume).catch(() => null);
    if (!row?.path) return '';
    const raw = await Promise.resolve(risuHost()?.readImage?.(row.path)).catch(() => null);
    const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
    return bytes?.byteLength ? URL.createObjectURL(new Blob([bytes.slice()])) : '';
  }).then(url => { urls.set(key, url); if (url) changed(); }, () => { urls.set(key, ''); }).finally(() => { asking.delete(key); });
  return '';
}
