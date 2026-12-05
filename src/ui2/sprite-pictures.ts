import type { CharacterRecord } from '../core/types';
import { risuHost } from '../core/host';
import { currentEmotionBot, findSprite, findSpriteKnown, subscribeSprites, type EmotionBot } from '../services/emotion-assets';
import { openBotSeen } from '../storage/current-bot';
import { faceCardFor } from './chars-voice';

/**
 * A costume with no picture of its own is shown by its 기본 (neutral) expression picture, when 감정 에셋 has one for
 * the bot whose chat is open: a tile of a person in that costume, not a letter on a plain tile. It stands in on the
 * tiles only (캐릭터, the 옷장, 이 채팅 노트 › 인물); 닮게 그리기 still sends the costume's own picture, never this one.
 * Read once per person and costume; a picture drawn or changed in 감정 에셋 is read again.
 */
type Who = Pick<CharacterRecord, 'name'> & Partial<Pick<CharacterRecord, 'id' | 'given_name' | 'aliases' | 'given_name_variants'>>;

const urls = new Map<string, string>(), asking = new Set<string>();
/**
 * The open bot read whole, once for the tiles asking together, and let go when the last of them is done: it is every
 * chat of the bot, and kept on (as it was, a minute at a time) it held all of that in memory for nothing.
 */
let whole: Promise<EmotionBot | null> | null = null;
const wholeBot = (): Promise<EmotionBot | null> => (whole ??= currentEmotionBot().catch(() => null));
let watching = false;

function forget(): void {
  for (const url of urls.values()) if (url) URL.revokeObjectURL(url);
  urls.clear();
}

/**
 * The 기본 expression picture of this person in this costume, as an object URL; '' until it is read, or when there is none.
 * `others`: with no 기본, the first of these faces that has a picture stands in (감정 에셋's 옷장, in its own order).
 */
export function spritePicture(who: Who, costume: number, changed: () => void, others: readonly string[] = []): string {
  if (!watching) { watching = true; subscribeSprites(forget); }
  const key = `${who.id || who.name}|${costume}${others.length ? '|any' : ''}`;
  const kept = urls.get(key);
  if (kept !== undefined) return kept;
  if (asking.has(key) || !who.name) return '';
  asking.add(key);
  void (async (): Promise<string> => {
    // Who is open, from the bot read last while it still is (one small call): Omni's own faces, and the bot's pictures
    // as last listed, need no more. The bot is read whole only when its pictures must be listed again.
    const seen = await openBotSeen().catch(() => null);
    const open = seen ?? await wholeBot();
    if (!open) return '';
    // Their voice card's, else their own (no TTS needed): a tile shows what 표정 drew either way.
    const card = faceCardFor(who as CharacterRecord, open.id);
    if (!card) return '';
    let row = null as Awaited<ReturnType<typeof findSprite>>;
    for (const face of ['neutral', ...others.filter(one => one !== 'neutral')]) {
      let hit = seen ? await findSpriteKnown(card, face, seen, costume).catch(() => null) : undefined;
      if (hit === undefined) {
        const whole = seen ? await wholeBot() : open as EmotionBot;
        hit = whole && whole.id === open.id ? await findSprite(card, face, whole, costume).catch(() => null) : null;
      }
      if (hit?.path) { row = hit; break; }
    }
    if (!row?.path) return '';
    const raw = await Promise.resolve(risuHost()?.readImage?.(row.path)).catch(() => null);
    const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
    return bytes?.byteLength ? URL.createObjectURL(new Blob([bytes.slice()])) : '';
  })().then(url => { urls.set(key, url); if (url) changed(); }, () => { urls.set(key, ''); }).finally(() => { asking.delete(key); if (!asking.size) whole = null; });
  return '';
}

/** The picture of this person in this costume if it was read already; '' otherwise, and nothing is read. */
export function spriteKept(who: Who, costume: number): string { return urls.get(`${who.id || who.name}|${costume}`) || ''; }
