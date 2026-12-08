/**
 * 기본 목소리 48칸: beside the woman's and the man's default, one voice per kind of person, a kind being a gender (2),
 * an age (4) and a manner (6). With 「기본 목소리만 쓰기」 on, a speaker with no voice of their own reads with the voice
 * of their kind, found from what is already known of them (a card's gender and tags, or the emoji a line opened with):
 * no model is asked. An empty kind falls back to its gender's default.
 *
 * The words here are the ones 첫 대사 이모지 gives (cue-emoji.ts) and the voice library's ages. Every word that table
 * can give is placed below, the plain ones too: a word left out would read as 보통 without anyone having decided so
 * (tests/default-slots).
 */
import type { VoiceSlot, VoiceSlotAge as SlotAge, VoiceSlotGender as SlotGender, VoiceSlotMood as SlotMood } from '../../core/tts-types';
import presetSlots from '../../config/tts-default-slots.json';

export type { VoiceSlot, SlotAge, SlotGender, SlotMood };
export const SLOT_GENDERS: readonly SlotGender[] = ['female', 'male'];
export const SLOT_AGES: readonly SlotAge[] = ['child', 'young', 'middle', 'elder'];
export const SLOT_MOODS: readonly SlotMood[] = ['plain', 'bright', 'timid', 'cool', 'sly', 'rough'];
/** A kind's slot. (The narration is no slot here: it is the narrator card's voice.) */
export type KindSlot = `${SlotGender}.${SlotAge}.${SlotMood}`;

export const SLOT_GENDER_NAME: Record<SlotGender, string> = { female: '여', male: '남' };
export const SLOT_AGE_NAME: Record<SlotAge, string> = { child: '어린애', young: '청년', middle: '중년', elder: '노인' };
export const SLOT_MOOD_NAME: Record<SlotMood, string> = { plain: '보통', bright: '밝은', timid: '소심', cool: '쿨', sly: '영악', rough: '거친' };

export const KIND_SLOTS: readonly KindSlot[] = SLOT_GENDERS.flatMap(gender => SLOT_AGES.flatMap(age => SLOT_MOODS.map((mood): KindSlot => `${gender}.${age}.${mood}`)));
const ALL = new Set<string>([...SLOT_GENDERS, ...KIND_SLOTS]);
/**
 * 기본 프리셋: the sample voice each slot comes with, by its id at Fish (the woman's, the man's and the narration's
 * too). Picked by ear, slot by slot, so it is a table and not a rule: the nearest-voice fill below only stands in for a
 * slot whose own voice has left the list. Every id is one of the sample voices (tests/default-slots).
 */
export const PRESET_SLOTS: Readonly<Partial<Record<VoiceSlot | 'narration', string>>> = presetSlots;
export const isVoiceSlot = (key: unknown): key is VoiceSlot => typeof key === 'string' && ALL.has(key);
export const slotGender = (slot: VoiceSlot): SlotGender => (slot.startsWith('male') ? 'male' : 'female');
/** 여 · 청년 · 밝은 (a gender's default: 여 기본). */
export function slotName(slot: VoiceSlot): string {
  const [gender, age, mood] = slot.split('.') as [SlotGender, SlotAge | undefined, SlotMood | undefined];
  return age && mood ? `${SLOT_GENDER_NAME[gender]} · ${SLOT_AGE_NAME[age]} · ${SLOT_MOOD_NAME[mood]}` : `${SLOT_GENDER_NAME[gender]} 기본`;
}

/**
 * The two emoji that lead to a kind: the age-gender ones the cue prompt names, and one manner emoji each (the six the
 * prompt gives under 기본 목소리만 쓰기). Shown on an empty kind's tile, and read back to the same kind (tests/default-slots).
 */
const AGE_EMOJI: Record<SlotGender, Record<SlotAge, string>> = {
  female: { child: '👧', young: '👩', middle: '👩\u200d🦰', elder: '👵' },
  male: { child: '👦', young: '👨', middle: '👨\u200d🦰', elder: '👴' },
};
export const SLOT_MOOD_EMOJI: Record<SlotMood, string> = { plain: '🙂', bright: '😄', timid: '🥺', cool: '😎', sly: '😏', rough: '😠' };
export function slotEmoji(slot: KindSlot): string {
  const [gender, age, mood] = slot.split('.') as [SlotGender, SlotAge, SlotMood];
  return AGE_EMOJI[gender][age] + SLOT_MOOD_EMOJI[mood];
}

const AGE_WORDS: Record<string, SlotAge> = { 어린이: 'child', '10대': 'young', 청년: 'young', 성인: 'middle', 중년: 'middle', 성숙한: 'middle', 노인: 'elder' };
const MOOD_WORDS: Record<string, SlotMood> = {};
const place = (mood: SlotMood, words: string): void => { for (const word of words.split(',')) MOOD_WORDS[word.trim()] = mood; };
// 보통: warm, calm or simply how a voice sounds (its pitch, its pace), none of which is a manner of its own.
place('plain', '친근한, 차분함, 따뜻한, 부드러운, 편안한, 감정 표현이 풍부한, 친밀한, 순진한, 순수한, 지적인, 전문가, 우아한, 고풍스러운, 상냥한, 다정한, 드라마틱, 몽환적인, 신비로운, 존댓말, 높음, 맑은, 낮음, 깊은, 달콤한, 소프트, 빠른 말투, 또박또박, 느릿느릿, 느림, 나른한, 피곤한, 영웅적인');
place('bright', '밝은, 명랑한, 활기찬, 텐션 높은, 신난, 아이돌, 열정적인, 수다스러운, 애교, 귀여운, 엉뚱한, 허당, 당당한');
place('timid', '소심한, 수줍은, 겁먹은, 울먹이는, 슬픈, 찡찡대는, 우울한');
place('cool', '쿨함, 무덤덤한, 단조로운, 냉철한, 차가운, 과묵한, 무뚝뚝한, 도도한, 귀찮은, 기계적인, 어두운, 자신감 있는, 진지한, 권위 있는, 위엄 있는, 오만한');
place('sly', '장난기 있는, 능글맞은, 여유로운, 요염한, 섹시한, 얀데레');
place('rough', '거친 목소리, 툴툴대는, 츤데레, 화난, 광기, 허스키, 악당');

/** Whether a tag word has a place here: an age, or a manner (보통 included). */
export const slotWordKnown = (word: string): boolean => word in AGE_WORDS || word in MOOD_WORDS;
/** The age the tags say (the first that says one); nobody's age said: 청년. */
export function slotAge(tags: readonly string[]): SlotAge {
  for (const tag of tags) { const age = AGE_WORDS[tag]; if (age) return age; }
  return 'young';
}
/** The manner: the first tag that says one other than 보통. A tag that says none (an emoji kept as it is) is passed by. */
export function slotMood(tags: readonly string[]): SlotMood {
  for (const tag of tags) { const mood = MOOD_WORDS[tag]; if (mood && mood !== 'plain') return mood; }
  return 'plain';
}
/**
 * The slots to try for someone, in order. `kinds` (기본 목소리만 쓰기): their kind first, then their gender's default;
 * without it the gender's default alone, as it always was. A gender that is not a man's is a woman's.
 */
export function voiceSlots(gender: unknown, tags: readonly string[] | undefined, kinds: boolean): VoiceSlot[] {
  const base: SlotGender = gender === 'male' ? 'male' : 'female';
  return kinds ? [`${base}.${slotAge(tags ?? [])}.${slotMood(tags ?? [])}`, base] : [base];
}
/**
 * 기본 목소리만 쓰기 › 목소리를 정한 캐릭터도: whether a line passes by the voice its card holds, for the voice of the
 * card's kind. A named speaker's line only: the narrator and a monologue keep their cards' voices, a voice named
 * outright (`named`: one tried from the list) is that voice, and an audition is said by what is being tried.
 */
export function cardVoiceAside(settings: { defaultOnly?: boolean; defaultOverCard?: boolean }, line: { card: boolean; role: boolean; named: boolean; audition: boolean }): boolean {
  return settings.defaultOnly === true && settings.defaultOverCard === true && line.card && !line.role && !line.named && !line.audition;
}
/**
 * Whose kind a line is read as: a card says it (its gender and tags), and with no card the emoji do. A card passed by
 * (above) goes by the emoji alone, line by line, whatever the card says: 😠 on one line is the rough voice, 🥺 on the
 * next the timid one (asked for: the switch means 「the emoji decide」). The card says only what the emoji leave
 * unsaid: the gender when no person stands among them, the age the same way, and everything when the line and the
 * ones before it carry no emoji at all (`hint` null). The manner is never the card's while there are emoji: 🙂 is 보통.
 */
export function kindSource(card: { gender?: unknown; tags?: readonly string[] } | null | undefined, hint: { gender?: string; tags?: readonly string[] } | null | undefined, aside: boolean): { gender: unknown; tags: readonly string[] | undefined } {
  if (!card) return { gender: hint?.gender, tags: hint?.tags };
  if (!aside || !hint) return { gender: card.gender, tags: card.tags };
  const said = hint.tags ?? [], aged = said.some(tag => tag in AGE_WORDS);
  return { gender: hint.gender ?? card.gender, tags: aged ? said : [...said, ...(card.tags ?? []).filter(tag => tag in AGE_WORDS)] };
}

/** A voice of the list, as far as placing it in a kind goes. */
export interface SlotCandidate { key: string; gender: string; tags: readonly string[] }
/** The manners a voice's tags say, in the order they stand (none: a plain voice). */
function manners(tags: readonly string[]): SlotMood[] {
  const out: SlotMood[] = [];
  for (const tag of tags) { const mood = MOOD_WORDS[tag]; if (mood && mood !== 'plain' && !out.includes(mood)) out.push(mood); }
  return out;
}
/**
 * How far a voice is from a kind, or null when it is no stand-in for it. The gender is the kind's own. The age may be
 * one step off (a young voice for a child, a middle-aged one for an elder), never two. The manner must be the voice's:
 * its first (0) or one it also has (1); a plain kind takes a plain voice only. The age weighs more than which of the
 * voice's manners it is: a child with the manner second is nearer than a grown-up with it first.
 */
function slotDistance(slot: KindSlot, voice: SlotCandidate): number | null {
  const [gender, age, mood] = slot.split('.') as [SlotGender, SlotAge, SlotMood];
  if (voice.gender !== gender) return null;
  const years = Math.abs(SLOT_AGES.indexOf(age) - SLOT_AGES.indexOf(slotAge(voice.tags)));
  if (years > 1) return null;
  const has = manners(voice.tags), at = mood === 'plain' ? (has.length ? -1 : 0) : has.indexOf(mood);
  return at < 0 ? null : years * 2 + Math.min(at, 1);
}
/** The kind a voice is exactly, by its gender and what its tags say; a voice of no gender is of no kind. */
export function voiceKind(voice: SlotCandidate): KindSlot | null {
  return voice.gender === 'female' || voice.gender === 'male' ? `${voice.gender}.${slotAge(voice.tags)}.${slotMood(voice.tags)}` : null;
}
/**
 * Sample voices that join a list after its kinds were filled take the kind each is: an empty one, or one a stand-in
 * holds (`samples`: the sample voices already in the list; one of another kind sits there only because nothing nearer
 * was to be had). A voice the reader brought is never a stand-in, and with no kind filled at all nobody is seated:
 * 빈 칸 채우기 does that when asked.
 */
export function seatNewVoices(held: Partial<Record<VoiceSlot, string>>, added: readonly SlotCandidate[], samples: readonly SlotCandidate[]): Partial<Record<VoiceSlot, string>> {
  if (!KIND_SLOTS.some(slot => held[slot])) return held;
  const out = { ...held };
  for (const voice of added) {
    const slot = voiceKind(voice), now = slot ? out[slot] : undefined, holder = now ? samples.find(one => one.key === now) : undefined;
    if (slot && (!now || (holder && voiceKind(holder) !== slot))) out[slot] = voice.key;
  }
  return out;
}
/**
 * 빈 칸 채우기: the empty kinds filled from a list of voices, each with the nearest one. `held`: what the slots hold
 * now; a kind that holds a voice is left as it is. The exact fits are placed first, then the nearer stand-ins, and a
 * voice goes to one kind only while another will do; when none is left unused, the nearest one is used again (the
 * only middle-aged sly man is the sly old man too). `left`: the kinds no voice of the list is near enough for.
 */
export function fillKindSlots(voices: readonly SlotCandidate[], held: Partial<Record<VoiceSlot, string>> = {}): { filled: Partial<Record<KindSlot, string>>; left: KindSlot[] } {
  const filled: Partial<Record<KindSlot, string>> = {}, used = new Set(Object.values(held).filter(Boolean));
  const open = (): KindSlot[] => KIND_SLOTS.filter(slot => !held[slot] && !filled[slot]);
  for (let step = 0; step <= 3; step++) for (const slot of open()) {
    const voice = voices.find(one => !used.has(one.key) && slotDistance(slot, one) === step);
    if (voice) { filled[slot] = voice.key; used.add(voice.key); }
  }
  for (const slot of open()) {
    let best: SlotCandidate | undefined, least = Infinity;
    for (const one of voices) { const far = slotDistance(slot, one); if (far !== null && far < least) { best = one; least = far; } }
    if (best) filled[slot] = best.key;
  }
  return { filled, left: open() };
}
