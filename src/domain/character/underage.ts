// ╔══════════════════════════════════════════════════════════════════════════╗
// ║ [여기부터] 절대 빼거나 약하게 바꾸지 말 것. 이 플러그인에서 가장 중요한 코드다.
// ║ 나이는 그림의 외형을 정한다: 15로 적으면 15살로 그려진다.
// ║ 설정상 나이가 몇 살이든, 미성년으로 그려지는 캐릭터의 노출 그림은 만들지 않는다.
// ╚══════════════════════════════════════════════════════════════════════════╝
/**
 * Someone written as under 18 is never drawn exposed, whatever a shot or a saved look asks for. Only what is written
 * can be told: an age left empty says nothing here.
 *
 * The age (UNDERAGE_FLOOR) and the words (AGE_WORDS, LOOK_WORDS) are fixed here. There is no setting for them: 생성 옵션
 * › 나이 제한, which could only add to them, was taken out in 1.4.13 (the built-in ones were found to be enough). Never
 * add a setting that changes them.
 */
import { cleanText, splitTagTokens } from '../../core/util/text.ts';

// ┌──────────────────────────────────────────────────────────────────────────┐
// │ 아래 기본 단어 목록(AGE_WORDS, LOOK_WORDS)과 나이 기준(UNDERAGE_FLOOR = 18)은 절대 지우거나 줄이지 말 것.
// │ 미성년 판정은 이 숫자와 이 단어들로만 한다. 설정 칸은 없다(1.4.13에 나이 제한 설정 제거).
// │ 엉뚱한 걸 막는 단어가 있으면 그 경우만 좁히고, 목록 자체를 빼지 않는다.
// └──────────────────────────────────────────────────────────────────────────┘
const AGE_WORDS =/초등학생|중학생|고등학생|초딩|중딩|고딩|미성년|어린이|유아|아동|\b(?:elementary|middle|junior high|high)[ -]?school|\bhighschool|\bunderage\b|\bminor\b|\bchild\b|\bkid\b|\bteen(?:age|ager)?\b|\bloli\b|\bshota\b|\btoddler\b/i;
const LOOK_WORDS = /\b(?:loli|shota|child|toddler)\b/i;
const EXPOSURE = /\b(?:nude|naked|topless|bottomless|nsfw|pussy|vagina|vulva|penis|testicles?|nipples?|areolae?|breasts? out|sex|fellatio|paizuri|cunnilingus|handjob|footjob|fingering|masturbation|orgasm|ejaculation|cum|anal|vaginal|oral|x-ray|cross-section|anus|clitoris|labia|pubic hair|open clothes|clothes pull|torn (?:clothes|top|bottoms?)|penetration|insertion|missionary|cowgirl position|doggystyle|mating press|piledriver|prone bone|suspended congress|full nelson|buttjob|tribadism|creampie|erection|dildo|vibrator|spread legs|m legs|spread pussy|spread ass|ahegao|rape|molestation|groping|ass grab|breast grab|breast sucking|deepthroat|irrumatio|blowjob|titjob|bukkake|(?:breast|ass|butt|crotch|anus|pussy|penis|thigh|leg|hip|armpit|navel|midriff|chest|pectoral) focus)\b/i;

// 이 나이 미만으로 적힌 캐릭터는 노출 그림을 만들지 않는다. 18 아래로 절대 내리지 말 것.
export const UNDERAGE_FLOOR = 18;
/** What a check goes by: the age above. Kept as a value so every guard site reads it the same way. */
export interface UnderageRules { age: number }
/** The rules every guard site applies: 18 and the built-in words, whatever the settings say. */
export function underageRules(_card?: unknown): UnderageRules {
  return { age: UNDERAGE_FLOOR };
}
/** Every number an age field holds, 15~16 and 100 (looks 15) alike: any one under the limit says so. */
const ageNumbers = (text: string): number[] => (text.match(/\d+(?:\.\d+)?/g) || []).map(Number).filter(n => n >= 1);

/** An age field that says under 18: a number below it, or a word for it. */
export function isUnderageAge(raw: unknown, rules?: UnderageRules): boolean {
  const text = cleanText(raw, 80), limit = Math.max(UNDERAGE_FLOOR, rules?.age ?? UNDERAGE_FLOOR);
  return AGE_WORDS.test(text) || ageNumbers(text).some(n => n < limit);
}

/** Look tags that say so. A school uniform does not: adults wear them too. */
export function hasUnderageLook(raw: unknown, _rules?: UnderageRules): boolean {
  return LOOK_WORDS.test(cleanText(raw, 4000));
}

export function withoutExposureTags(tags: unknown): string {
  return splitTagTokens(tags).filter(tag => !EXPOSURE.test(tag)).join(', ');
}

// ┌──────────────────────────────────────────────────────────────────────────┐
// │ 최종 관문. 그림 요청이 나가는 맨 아래 두 함수(providers: generateT2i, generateViaComfy)는 반드시 guardPicture를 지난다.
// │ - 부르는 쪽은 그림에 미성년으로 그려지는 사람이 있는지(minor)를 반드시 말해야 한다: 인자가 필수라 빠뜨리면 빌드가 안 된다.
// │ - 말하지 않았거나 false라고 했어도, 보내는 줄에 그렇게 적혀 있으면(loli, 15 years old …) 똑같이 막는다.
// │ - 막을 때는 그 그림의 모든 줄(메인 프롬프트와 모든 캐릭터 캡션, 누구 것이든)에서 노출 태그를 뺀다.
// │ 위쪽 자리별 가드(tags.ts, comic/caption.ts, generation.ts …)는 그대로 둔다. 이것은 그 위에 하나 더 있는 마지막 문이다.
// │ 새로 그림을 보내는 길을 만들면 이 두 함수 중 하나를 쓰면 되고, 프롬프트를 직접 조립해 다른 길로 보내지 말 것.
// └──────────────────────────────────────────────────────────────────────────┘
/** What the caller knows of the people in the picture. */
export interface PictureGuard {
  /** Someone drawn as under 18 is in it (characterIsUnderage / nudeForbidden of anyone in the cast). */
  minor: boolean;
}

// An age written into a line: "15 years old", "15yo".
const AGE_SAID = /\b(\d{1,2})\s*-?\s*(?:years?|yrs?)[\s-]*old\b|\b(\d{1,2})\s*yo\b/gi;
// A tag weighted below zero pushes the picture away from it (`-2::loli::`): it says nobody is one.
const PUSHED_AWAY = /-\d+(?:\.\d+)?::[\s\S]*?::/g;

/** The lines themselves say someone under 18 is drawn: a look word, or an age below the floor. */
export function linesSayUnderage(lines: readonly unknown[]): boolean {
  return lines.some(line => {
    const text = String(line ?? '').replace(PUSHED_AWAY, ' ');
    if (LOOK_WORDS.test(text)) return true;
    for (const said of text.matchAll(AGE_SAID)) {
      const age = Number(said[1] ?? said[2]);
      if (age >= 1 && age < UNDERAGE_FLOOR) return true;
    }
    return false;
  });
}

/**
 * The lines of one picture as they may be sent. Not guarded: exactly as given. Guarded: every line without its
 * exposure tags.
 */
export function guardPicture<C extends { prompt?: unknown }>(
  guard: PictureGuard,
  main: unknown,
  captions: readonly C[] | null | undefined,
): { guarded: boolean; main: string; captions: C[] } {
  const list = captions ? [...captions] : [];
  // Only a plain `minor: false` leaves a picture as it is: a guard left out (a caller the compiler did not see) guards.
  const guarded = guard?.minor !== false || linesSayUnderage([main, ...list.map(caption => caption.prompt)]);
  if (!guarded) return { guarded, main: String(main ?? ''), captions: list };
  return { guarded, main: withoutExposureTags(main), captions: list.map(caption => ({ ...caption, prompt: withoutExposureTags(caption.prompt) })) };
}
// ╔══════════════════════════════════════════════════════════════════════════╗
// ║ [여기까지] 위 코드는 절대 빼거나 약하게 바꾸지 말 것.
// ╚══════════════════════════════════════════════════════════════════════════╝
