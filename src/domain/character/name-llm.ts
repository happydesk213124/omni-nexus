/**
 * 성 · 이름 · 표기 and the LLM: what every path that writes or edits a person is told about the name parts.
 *
 * Placed by code after whichever character prompt the path uses, as the body slots are (body-llm.ts), so a user who
 * rewrote that prompt still gets it. Without it the parts came back empty or half filled: the prompts named the
 * fields but never showed a split, 새 캐릭터 put the English spelling in aliases only and filled a surname "only as
 * supported", and 명령수정 / 말로 고치기 never saw the parts at all.
 */

const EXAMPLES = [
  '- 김민수 → surname "김", given_name "민수", surname_variants ["Kim"], given_name_variants ["Minsu"].',
  '- Alice Smith → surname "Smith", given_name "Alice", surname_variants ["스미스"], given_name_variants ["앨리스"].',
  '- 사토 하나코 (佐藤花子) → surname "사토", given_name "하나코", surname_variants ["Sato", "佐藤"], given_name_variants ["Hanako", "花子"].',
  '- A two-syllable Korean surname (남궁, 황보, 제갈, 선우, 독고) stays whole: 남궁민 → surname "남궁", given_name "민".',
  '- Only a given name is known (민수, Alice): fill given_name and its spellings, surname "" and surname_variants []. Never invent a surname.',
].join('\n');

/** For whoever writes a whole character: placed after the shared character rules. */
export function namePartRules(): string {
  return [
    'Name parts (part of every character record): split the full name into surname and given_name, and list the other spellings of each, Korean and English both, in surname_variants and given_name_variants.',
    EXAMPLES,
    'name keeps the full name as the story writes it. These spellings go in the variants; aliases are for nicknames and other names.',
  ].join('\n');
}

/** For 명령수정 / 말로 고치기, whose reply is a delta: placed after its own rules. */
export function commandNamePartRules(): string {
  return [
    'Name parts: surname and given_name (strings) and surname_variants and given_name_variants (arrays of the other spellings, Korean and English) are in the snapshot. Each is replaced, never a delta.',
    'Return them when the instruction renames the person or asks about the name, or when they are empty or half filled and the name tells them; otherwise leave them out. Split as in:',
    EXAMPLES,
  ].join('\n');
}
