import type { DebugEvent } from '../core/debug';

// Only stage labels from the plugin can leave the device. New/unrecognised events
// keep their timing and level, never a vendor's free-form message or identifiers.
const stages = new Set(`
asset-tags.best_look.fail asset-tags.chat.fail asset-tags.collect.fail asset-tags.done
asset-tags.getCharacter.fail asset-tags.inject asset-tags.inject.skip asset-tags.modules
asset-tags.modules.fail asset-tags.no_meta asset-tags.pool asset-tags.preview.fail asset-tags.read.fail
asset-tags.skip author-note.refresh author-note.refreshed autotag.done autotag.resize bgm.cache.limit
bgm.cache.put bgm.prefetch bgm.prefetch.pick bgm.scene bgm.youtube.fallback bgm.youtube.prepare
bgm.youtube.ready boot.data boot.inline-tags boot.omni-helper boot.ready.done boot.ready.start boot.settings
boot.storage cards.reroll_message.stop cast.roster.read.fail char-import.done char-import.lore.fail
char-import.lore.no_assets char-import.meta.fail char-import.read.fail char-import.text.fail
char-import.vision.fail char_ref.module.assets.unloaded char_ref.module.hide_icon char_ref.module.put
char_ref.module.read.fail char_ref.seed char_ref.seed.hydrate.fail char_ref.seed.import.fail
char_ref.seed.looks.fail char_ref.seed.merge.fail char_ref.seed.put.fail
character-image.analysis.unavailable chat-output.listener chat.bake comfy.char_ref comfy.generate.done
comfy.generate.start comfy.generate.submitted comfy.guard comfy.poll debug.lorefilter debug.lorefilter.fail
deck.cards.paint deck.cards.press display-css.sync emotion.background emotion.cutout emotion.register
emotion.register.shared emotion.sprite emotion.store.move folders.store gallery.rebind host.characters
image.char_ref.keep_original image.char_ref.png_fallback image.char_ref.webp image.data_url
image.data_url.defer image.director.webp image.original_data image.png.encode.fail image.preview.fail
image.publish image.webp image.webp.encode.fail image.webp_preview inline-cast.flush inline-cast.place
inline-cast.registered inline-tags.asset-meta inline-tags.chat inline-tags.replacer inline-tags.request
inline-tags.state inline.bake.unplaced inline.hook inline.signal input.compatibility
inray-display.ensure.fail job.bake.fail job.busy job.cancelled job.char_looks.done job.char_looks.fail
job.char_looks.messages job.char_looks.previews job.char_looks.targets job.comic.done job.comic.fail
job.fill_looks.failed job.fill_looks.made job.group.bake.fail job.inline_repair job.inline_repair.fail
job.lore.extra job.lorefilter job.lorefilter.fail job.partial.attach.fail job.partial.bake.fail job.place
job.preview.fail job.preview.unavailable job.retarget job.roster job.roster.split job.run job.set
job.shot.failed job.shot.nai4_fallback job.shot.nai_done job.shot.prepare job.shot.revealed job.shot.saved
job.slots job.spinner.keep.fail job.spinner.park.fail job.start job.stop_requested job.tagger.done
job.tagger.json_fail job.tagger.json_retry job.tagger.messages job.tagger.request_fail job.upscale.fail
job.user_stop job.wait.drop.fail jobs.prune jobs.reap_orphans llm.abort llm.call llm.call.start llm.config
llm.preset.hook llm.stream.deadline llm.stream.idle lorefilter.host_lore.fail lorefilter.seed
lorefilter.seed.empty lorefilter.seed.fail nai.abort nai.char_ref.cast nai.char_ref.prepare_fail
nai.char_ref.viewpoint nai.encode_vibe.done nai.encode_vibe.start nai.fetch.aborted nai.fetch.error
nai.fetch.returned nai.fetch.start nai.generate.dims nai.generate.start nai.guard nai.inflate
nai.inflate.done nai.inflate.start nai.payload nai.preset_ref.prepare_fail nai.probe nai.probe.start
nai.read_bytes nai.read_bytes.done nai.read_bytes.force nai.read_bytes.idle_complete nai.read_bytes.incomplete
nai.read_bytes.length_complete nai.read_bytes.progress nai.read_bytes.recover nai.read_bytes.start
nai.read_bytes.wait nai.read_bytes.zip_eocd nai.ref.drop_director nai.ref.drop_vibes nai.ref.prepare_fail
nai.resp.shape nai.test nai.test.anlas nai.unzip nai.unzip.clamp nai.unzip.entry nai.unzip.start
nai.vibe.char_ref_encode_fail nai.vibe.encode_fail nai.wait nai.watchdog net.fetch net.fetch.start
nightmare.catalog nightmare.flow note-store.convert note.shortcut persona.global power.boot power.sync
preset-from-image.done quick-setup.boot quick-setup.open roster-store.convert scroll.end.fail
session.census.save session.slice.foreign session.slice.read session.slice.skip shared_bg.module.write
shot.inlay.create.fail shot.inlay.create.slow shot.inlay.read.fail shot.inlay.readback.fail shot.inlay.tags
shot.module.asset-refresh.fail shot.module.asset-refresh.host.fail shot.module.assets.unloaded
shot.module.read.fail shot.module.readback.fail shot.pending.restore shot.store shots.asset.cast.fail
sound.save storage.migrate storage.migrate.cleanup storage.migrate.done storage.migrate.start storage.open
storage.persist.skip storage.savefile.remove storage.savefile.remove.skip storage.savefile.set storage.set
storage.set.large tagger.char_user tts.boot.failed tts.eleven tts.gemini tts.local viewer.ahead viewer.audio
viewer.back viewer.background viewer.baked viewer.behind viewer.bgm viewer.cast viewer.cg viewer.choice
viewer.elements viewer.face viewer.inspect viewer.key viewer.level viewer.log viewer.looks viewer.measure
viewer.msgs viewer.open viewer.pending viewer.picture viewer.place.pick viewer.pop viewer.preview
viewer.rate viewer.settings viewer.sfx.ahead viewer.sheet viewer.shortcut viewer.shot viewer.sound
viewer.sprites viewer.step viewer.sticker viewer.stream viewer.strip viewer.tags viewer.tap viewer.toggle
viewer.voice viewer.voice.ahead viewer.watch vision-autotag.done vision-autotag.llm.fail
vision-autotag.start wait.bake.retry wait.bulk.cleanup wait.bulk.fail wait.bulk.preview wait.click
wait.controls wait.controls.remove wait.picture.keep.fail wait.taps.sync works.auto.skip works.wardrobe.skip
`.trim().split(/\s+/));

const modes = new Map([
  ['stream-main', '답장 중 · 메인'], ['stream-aux', '답장 중 · 보조'], ['after', '답장 후'],
  ['wait-one', '한 장 생성'], ['wait-all', '모두 생성'], ['inline', '답장 중'], ['direct', '직접'],
  ['spinner', '스피너'], ['wait', '분홍 칸'],
]);
const trigger = new Map([['manual', '수동'], ['auto', '자동']]);
const stores = new Map([['inlay', '인레이'], ['asset', '봇 에셋'], ['failed', '저장 실패']]);
const reasons = new Map([
  ['ok', '성공'], ['no_asset', '그림 주소 없음'], ['no_slot', '그림 칸 없음'], ['slot_changed', '그림 칸 변경'],
  ['target_changed', '대상 메시지 변경'], ['write_failed', '채팅 쓰기 실패'], ['unconfirmed', '반영 미확인'],
  ['partial', '일부 누락'], ['no slot', '그림 칸 없음'], ['no asset', '그림 주소 없음'],
]);

// Messages can contain the user's dialogue, endpoints or model output. Map only
// recognisable causes to fixed descriptions, even for uncaught job errors.
function failure(e: DebugEvent): string {
  if (e.level === 'info') return '';
  const message = String(e.message ?? e.detail.err ?? '');
  if (/Slots missing/i.test(message)) return '그림 칸 없음';
  if (/(Message|Chat).*changed/i.test(message)) return '채팅 변경';
  if (/timeout|timed out|시간 초과/i.test(message)) return '시간 초과';
  if (/json|shot을 반환/i.test(message)) return 'JSON 오류';
  if (/empty response|응답이 비어|빈 응답/i.test(message)) return '빈 응답';
  if (/permission|권한/i.test(message)) return '권한 오류';
  if (/fetch failed|failed to fetch|network/i.test(message)) return '연결 실패';
  if (/quotaexceeded|저장 공간/i.test(message)) return '저장 공간 부족';
  if (/abort|취소/i.test(message)) return '요청 취소';
  const http = message.match(/\bHTTP\s+([45]\d{2})\b/i);
  return http ? 'HTTP ' + http[1] : '';
}

const amount = (n: unknown): string =>
  typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= 1e9 ? String(n) : '';
const clock = (at: number) => {
  const time = new Date(at);
  return [time.getHours(), time.getMinutes(), time.getSeconds()].map(n => String(n).padStart(2, '0')).join(':');
};
const states = new Set(['queued', 'tagging', 'generating', 'done', 'error', 'cancelled']);
const counters = ['shots', 'shot', 'msgs', 'raw_len', 'timeout_ms', 'chars', 'comics', 'attempts', 'block', 'lines', 'width', 'height', 'count'] as const;
function describe(e: DebugEvent): string {
  const d = e.detail;
  switch (e.stage) {
    case 'nai.read_bytes.incomplete': return '이미지 수신 불완전 · 예상 ' + (amount(d.content_length) || '?') + 'B';
    case 'inline-tags.request': {
      const chat = d.chat_state === 'timeout' ? '인물·노트 시간 초과' : d.chat_state === 'ready' ? '인물·노트 준비됨'
        : d.chat_state === 'empty' ? '인물·노트 없음' : d.chat_state === 'present' ? '이미 포함됨' : '';
      const assets = d.assets === 'timeout_cached' ? '에셋 시간 초과 · 캐시 사용' : d.assets === 'timeout' ? '에셋 시간 초과 · 캐시 없음'
        : d.assets === 'off' ? '에셋 끔' : d.assets === 'ready' ? '에셋 정보 있음' : d.assets === 'empty' ? '에셋 정보 없음'
        : d.assets === 'skipped' ? '에셋 조회 건너뜀' : '';
      return [chat, amount(d.listed) && '인물 후보 ' + amount(d.listed) + '명', assets].filter(Boolean).join(' · ');
    }
    case 'job.start': return [modes.get(String(d.mode)), trigger.get(String(d.trigger))].filter(Boolean).join(' · ');
    case 'job.set': return states.has(String(d.state)) ? String(d.state) : '';
    case 'job.slots': return (d.pink ? '분홍 칸 ' : '스피너 ') + (amount(d.total) || '?') + (d.ok ? '개 작성' : '개 작성 실패');
    case 'shot.store': return stores.get(String(d.store)) ?? '저장 위치 미확인';
    case 'chat.bake': return [modes.get(String(d.mode)), (amount(d.placed) || '?') + '/' + (amount(d.total) || '?') + '장', reasons.get(String(d.reason))].filter(Boolean).join(' · ');
    case 'inline.bake.unplaced': return reasons.get(String(d.reason)) ?? '';
    case 'shot.inlay.create.slow': return '인레이 응답 지연 · 봇 에셋으로 전환';
    case 'llm.stream.idle': return '수신 중단 · 받은 부분만 처리';
    case 'llm.stream.deadline': case 'llm.abort': return '응답 시간 초과';
    case 'job.tagger.json_fail': return 'JSON 오류';
    case 'job.tagger.json_retry': return 'JSON 재요청';
    default: return failure(e);
  }
}

/** The window may straddle several parallel jobs. Count file writes across the
 * window and label each last outcome separately instead of inventing one job. */
export function reportLog(events: readonly DebugEvent[]) {
  const latest = new Map<string, string>();
  const jobs = new Map<string, number>();
  let inlay = 0, asset = 0, failed = 0, warnings = 0, errors = 0;
  const lines = events.map(e => {
    const stage = stages.has(e.stage) ? e.stage : 'other';
    const when = clock(e.t);
    const info = describe(e);
    if (e.level === 'warn') warnings++;
    if (e.level === 'error') errors++;
    if (stage === 'shot.store') {
      if (e.detail.store === 'inlay') inlay++;
      if (e.detail.store === 'asset') asset++;
      if (e.detail.store === 'failed') failed++;
    }
    if (info && ['inline-tags.request', 'job.start', 'job.slots', 'chat.bake'].includes(stage)) latest.set(stage, when + '  ' + info);
    if (e.level !== 'info' && info) latest.set('issue', when + '  ' + info);
    if (e.job_id && !jobs.has(e.job_id)) jobs.set(e.job_id, jobs.size + 1);
    const extra = counters.flatMap(key => amount(e.detail[key]) ? [key + '=' + amount(e.detail[key])] : []);
    return [when, e.level === 'error' ? 'error' : e.level === 'warn' ? 'warn' : 'info',
      e.job_id ? '#' + jobs.get(e.job_id) : '', stage, info,
      amount(e.ms) && e.ms + 'ms', amount(e.bytes) && e.bytes + 'B',
      /^[1-5]\d\d$/.test(String(e.status)) ? 'HTTP ' + String(e.status) : '', ...extra,
    ].filter(Boolean).join(' ');
  });
  const summary = [
    latest.has('inline-tags.request') && '최근 메인 요청 준비  ' + latest.get('inline-tags.request'),
    latest.has('job.start') && '최근 생성 요청  ' + latest.get('job.start'),
    latest.has('job.slots') && '최근 그림 칸  ' + latest.get('job.slots'),
    (inlay + asset + failed) && `기록 내 그림 저장  인레이 ${inlay}장 · 봇 에셋 ${asset}장 · 실패 ${failed}장`,
    latest.has('chat.bake') && '최근 채팅 박제  ' + latest.get('chat.bake'),
    latest.has('issue') && '최근 경고·오류 중 확인된 내용  ' + latest.get('issue'),
    `경고 ${warnings}건 · 오류 ${errors}건`,
  ].filter(Boolean).join('\n');
  return { summary, lines: lines.join('\n') || '아직 기록이 없어요.', count: lines.length, warnings, errors };
}
