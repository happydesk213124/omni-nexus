import { Zip, ZipPassThrough } from 'fflate/browser';
import { clipInfo } from '../domain/tts/cache-info';
import { ownVoices, OWN_ENGINE_NAME, type TtsEngine } from '../domain/tts/engine-voice';
import { audioMime } from '../providers/tts/player';
import { omniTts } from '../services/tts-runtime';
import { loadTtsData } from '../storage/tts-store';
import { esc } from './lists';
import { confirm, type Ui } from './sheets';
import { read } from './store';

const engines = { fish:'Fish Audio', ...OWN_ENGINE_NAME };
const search = 'find:voiceCache', filter = 'clipEngine', sort = 'clipSort';
const pageSize = 40;
// When TTS is off, the runtime has not necessarily opened local storage yet.
let indexRequested = false;
export function loadVoiceUsage(redraw: () => void) {
  if (indexRequested) return;
  indexRequested = true;
  void omniTts.cache.loadIndex().then(redraw, () => { indexRequested = false; });
}
const size = (bytes: number) => bytes >= 1048576 ? (bytes/1048576).toFixed(1)+' MB' : Math.ceil(bytes/1024)+' KB';
const clock = new Intl.DateTimeFormat('ko-KR', { year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false });
const button = (act: string, label: string, tone = '', extra = '') =>
  `<button class="btn sm ${tone}" data-act="${act}" ${extra}>${label}</button>`;

async function clips() {
  const [index, data] = await Promise.all([omniTts.cache.list(), loadTtsData()]);
  const voices = new Map<string,string>();
  for (const engine of Object.keys(engines) as TtsEngine[]) {
    for (const voice of engine === 'fish' ? data.voices : ownVoices(data, engine)) {
      if (voice.fishId && voice.name) voices.set(engine + ':' + voice.fishId, voice.name);
    }
  }
  return index.map(row => {
    const info = clipInfo(row.signature);
    const engine = info?.engine;
    const label = engine ? engines[engine] : '알 수 없는 엔진';
    const voice = info && (voices.get(engine + ':' + info.voice) || info.voice);
    const speaker = typeof row.speaker === 'string' ? row.speaker : '';
    const title = [speaker, voice].filter(Boolean).join(' · ') || '목소리 정보 없음';
    const model = [label, info?.model].filter(Boolean).join(' · ');
    const text = info?.text || '대사 정보 없음';
    return { ...row, engine, title, text, model, words:[title,text,model,info?.voice].join(' ').toLowerCase() };
  });
}
type Clip = Awaited<ReturnType<typeof clips>>[number];

async function audio(row: Clip, playback = false) {
  const bytes = await omniTts.cache.get(row.signature, playback);
  if (!bytes) throw new Error('이 음성이 캐시에서 지워졌어요. 목록을 새로고침해 주세요.');
  return bytes;
}
function fileName(row: Clip, bytes: ArrayBuffer) {
  const title = Array.from(row.title + ' - ' + row.text).slice(0,55).join('').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_');
  return title + (audioMime(bytes) === 'audio/wav' ? '.wav' : '.mp3');
}
function download(blob: Blob, name: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob); link.download = name;
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
async function exportClips(rows: Clip[], active: () => boolean) {
  if (rows.length === 1) {
    const bytes = await audio(rows[0]!);
    if (active()) download(new Blob([bytes],{type:audioMime(bytes)}),fileName(rows[0]!,bytes));
    return;
  }
  // Keep just one decoded clip in JS at a time. The archive uses 32-bit ZIP offsets.
  if (rows.length >= 65535 || rows.reduce((n, row) => n + row.bytes + 1024, 0) >= 2**32)
    throw new Error('ZIP 한도를 넘어요. 나눠서 받아 주세요.');
  const parts: Blob[] = [];
  const zip = new Zip((error, chunk) => {
    if (error) throw error;
    parts.push(new Blob([chunk as Uint8Array<ArrayBuffer>]));
  });
  try {
    for (const [i,row] of rows.entries()) {
      if (!active()) return;
      const bytes = await audio(row);
      const entry = new ZipPassThrough(String(i+1).padStart(3,'0') + ' ' + fileName(row, bytes));
      zip.add(entry);
      entry.push(new Uint8Array(bytes), true);
    }
    zip.end();
    if (active()) download(new Blob(parts,{type:'application/zip'}),`omni-tts-${rows.length}.zip`);
  } finally { zip.terminate(); }
}

export class VoiceCachePanel {
  private rows: Clip[] = [];
  private matches: Clip[] = [];
  private selected = new Set<string>();
  private multi = false;
  private page = 0;
  private query = '';
  private error = '';
  private loading = false;
  private busy = false;
  private open = true;
  private preview = '';
  private unsubscribe?: () => void;
  constructor(private ui: Ui, private scrollTop: () => void) {
    Object.assign(ui.V, { [search]:'', [filter]:'', [sort]:'used' });
    void this.refresh();
  }
  private redraw() { if (this.open) this.ui.redraw(); }
  private async refresh() {
    if (this.loading) return;
    this.loading = true;
    try {
      this.rows = await clips();
      const ids = new Set(this.rows.map(row => row.id));
      for (const id of this.selected) if (!ids.has(id)) this.selected.delete(id);
      this.error = ''; this.query = '';
    } catch { this.error = '이 기기의 목소리 목록을 읽지 못했어요.'; }
    finally { this.loading = false; this.redraw(); }
  }
  private stop() {
    this.unsubscribe?.(); this.unsubscribe = undefined;
    if (this.preview && omniTts.player.key === this.preview) omniTts.stop();
    this.preview = '';
  }
  close() {
    this.open = false; this.stop();
    delete this.ui.V[search];
  }
  private async play(row: Clip) {
    if (read('card.power') === false) { this.ui.toast('옴니 전원을 먼저 켜 주세요.'); return; }
    const key = 'cache:' + row.id;
    const player = omniTts.player;
    if (this.preview === key && player.key === key) {
      if (player.status === 'paused') return player.resume();
      if (player.status === 'playing') return omniTts.pause();
    }
    this.stop(); this.preview = key;
    const bytes = await audio(row, true);
    if (!this.open || this.preview !== key) return;
    let state = '';
    this.unsubscribe = omniTts.subscribe(() => {
      const now = player.key === key ? player.status : '';
      if (now !== state) { state = now; this.redraw(); }
    });
    await omniTts.playBytes(key, bytes);
    if (!this.open || this.preview !== key) {
      if (player.key === key && this.preview !== key) omniTts.stop();
      return;
    }
    if (player.status === 'error' || player.status === 'blocked') this.ui.toast('목소리를 재생하지 못했어요.');
    row.used = Date.now();
    this.redraw();
  }
  body() {
    const v = this.ui.V;
    const words = String(v[search] ?? '').trim().toLowerCase();
    const query = JSON.stringify([words,v[filter],v[sort]]);
    if (this.query !== query) {
      if (this.query) { this.page = 0; this.scrollTop(); }
      this.query = query;
      this.matches = this.rows.filter(row => (!v[filter] || row.engine === v[filter]) && row.words.includes(words))
        .sort((a,b) => v[sort] === 'bytes' ? b.bytes - a.bytes : b.used - a.used);
    }
    const list = this.matches;
    const pages = Math.ceil(list.length/pageSize);
    this.page = Math.max(0,Math.min(this.page,pages-1));
    const options = (key:string, values:Record<string,string>) => Object.entries(values).map(([id,label]) =>
      `<option value="${id}" ${v[key] === id ? 'selected' : ''}>${label}</option>`).join('');
    const all = list.length && list.every(row => this.selected.has(row.id));
    const controls = `<div class="bar clips">
      <label class="find"><input type="search" placeholder="대사 · 이름 · 목소리 ID" aria-label="저장된 목소리 검색" data-in="${search}" value="${esc(v[search])}">${v[search] ? '<button class="wipe" aria-label="검색 지우기" data-act="wipe">×</button>' : ''}</label>
      ${button('multi',this.multi ? '선택 취소' : '선택 모드',this.multi?'pri':'')}
      <div class="clip-options"><select class="field" aria-label="엔진" data-in="${filter}">${options(filter,{'':'전체 엔진',...engines})}</select>
      <select class="field" aria-label="정렬" data-in="${sort}">${options(sort,{used:'최근 사용순',bytes:'용량순'})}</select>
      ${button('reload','↻','','aria-label="목록 새로고침"')}</div>
      <div class="clip-options"><small style="color:var(--mute);margin-right:auto">${list.length}개 · ${size(list.reduce((n,row)=>n+row.bytes,0))}</small>
      ${this.multi && list.length ? button('all',all ? '검색 결과 해제' : '검색 결과 전체 선택') : ''}
      ${pages>1 ? button('prev','‹','',this.page?'aria-label="이전"':'disabled') + `<small>${this.page+1}/${pages}</small>` + button('next','›','',this.page+1<pages?'aria-label="다음"':'disabled') : ''}</div></div>`;
    const rows = list.slice(this.page*pageSize,(this.page+1)*pageSize).map(row => {
      const chosen = this.selected.has(row.id);
      const state = omniTts.player.key === 'cache:' + row.id ? omniTts.player.status : '';
      const play = state === 'playing' ? 'Ⅱ' : state === 'loading' ? '…' : '▶';
      const attr = `data-id-clip="${row.id}"`;
      return `<div class="clip-line" aria-selected="${chosen}">
        ${button('play',play,state === 'playing'?'pri':'',attr+' aria-label="'+(state==='playing'?'일시정지':'재생')+'"')}
        <button class="clip-text" data-act="${this.multi?'pick':'play'}" ${attr}>
        <small style="color:var(--accent-text)">${esc(row.title)}</small>${esc(row.text)}
        <small>${esc(row.model)} · ${size(row.bytes)}</small><small>최근 사용 ${clock.format(row.used)}</small></button>
        ${this.multi ? button('pick',chosen?'●':'○',chosen?'pri':'',attr+' aria-label="선택"') :
          button('download','↓','',attr+' aria-label="다운로드" title="다운로드"') + button('delete','삭제','bad',attr)}
      </div>`;
    }).join('');
    const empty = this.error || (this.loading ? '목록을 읽고 있어요…' : this.rows.length ? '검색 결과가 없어요.' : '이 기기에 저장된 목소리가 없어요.');
    return controls + (rows ? `<div class="card">${rows}</div>` : `<div class="empty">${empty}</div>`);
  }
  foot(): [string,string?][] | undefined {
    return this.busy ? [['처리 중…']] : this.multi && this.selected.size ? [[`${this.selected.size}개 다운로드`,'pri'],['선택 삭제','bad']] : undefined;
  }
  act(name:string, el:Element) {
    if (this.busy) return;
    const id = el.getAttribute('data-id-clip');
    const one = id ? this.rows.find(row => row.id === id) : undefined;
    const fail = (e:unknown) => this.ui.toast(String((e as Error)?.message || e).slice(0,130));
    switch (name) {
      case 'play': if (one) void this.play(one).catch(fail); return;
      case 'wipe': this.ui.V[search] = ''; break;
      case 'reload': void this.refresh(); return;
      case 'prev': this.page--; this.scrollTop(); break;
      case 'next': this.page++; this.scrollTop(); break;
      case 'multi': this.multi = !this.multi; this.selected.clear(); break;
      case 'pick': if (id) this.selected.has(id) ? this.selected.delete(id) : this.selected.add(id); break;
      case 'all': {
        const all = this.matches.every(row => this.selected.has(row.id));
        for (const row of this.matches) all ? this.selected.delete(row.id) : this.selected.add(row.id);
        break;
      }
      default: {
        const rows = one ? [one] : this.rows.filter(row => this.selected.has(row.id));
        if (!rows.length) return;
        if (name === 'delete' || name === '선택 삭제') {
          confirm(`저장된 목소리 ${rows.length}개를 삭제할까요`, async () => {
            if (!this.open || this.busy) return;
            this.busy = true;
            if (rows.some(row => this.preview === 'cache:' + row.id)) this.stop();
            try { await omniTts.cache.removeMany(rows.map(row => row.signature)); this.ui.toast('삭제했어요'); }
            finally { this.busy = false; await this.refresh(); }
          }, this.ui);
        } else if (name === 'download' || name.endsWith('개 다운로드')) {
          this.busy = true;
          void exportClips(rows,()=>this.open).catch(fail).finally(()=>{this.busy=false;this.redraw();});
          this.redraw();
        }
        return;
      }
    }
    this.redraw();
  }
}
