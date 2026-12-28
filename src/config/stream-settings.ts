// Keep the old switches readable by the frozen client and imported presets.
// Only one mode owns automatic jobs. The after-reply and rescue preferences are independent.
export function normalizeStreamSettings(card: Record<string, unknown>, patch: Record<string, unknown> = card): void {
  const legacy = !('stream_timing' in patch) &&
    ['stream_inline_tags','stream_lines_enabled','stream_keywords_enabled','omni_helper_prompt'].some(key => key in patch);
  card.picture_favorites = card.picture_favorites === true;
  const main = card.stream_inline_tags === true;
  const places = card.stream_lines_enabled === true || card.omni_helper_prompt === true;
  const keyword = !main && !places && card.stream_keywords_enabled === true;
  const during = legacy || !card.stream_timing ? main || places || keyword : card.stream_timing === 'during';
  const writer = legacy || !card.stream_writer ? (places || keyword) && !main ? 'aux' : 'main' : card.stream_writer === 'aux' ? 'aux' : 'main';
  const basis = legacy || !card.stream_basis ? keyword ? 'keyword' : 'places' : card.stream_basis === 'keyword' ? 'keyword' : 'places';
  card.stream_timing = during ? 'during' : 'after';
  card.stream_writer = writer;
  card.stream_basis = basis;
  card.stream_batch_size = Math.max(1, Math.min(20, Math.trunc(Number(card.stream_batch_size)) || 2));
  card.stream_rescue = card.stream_rescue == null ? card.auto_gen_on_reply !== false : !['false','0','off'].includes(String(card.stream_rescue));
  card.stream_inline_tags = during && writer === 'main';
  card.omni_helper_prompt = during && writer === 'aux' && basis === 'places';
  card.stream_keywords_enabled = during && writer === 'aux' && basis === 'keyword';
  // Keep retired line preferences in backups. Runtime never selects them for a migrated card.
}
