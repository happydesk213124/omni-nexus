import type { Area } from './types';

/**
 * The home's twelve places, three to a row, one row per kind:
 * 만들기 / 그림에 쓰는 것 / 소리에 쓰는 것 / 그 밖에.
 *
 * `sections` are 2.0's own rows (see rows-*.ts for what each saves). `pages` are 1.x screens a place still shows
 * inside the 2.0 frame; each is replaced by the shell's own screen as it is built (docs/ui-2.0-shell.html, MOVES).
 */
export const HOME: readonly string[] = ['draw', 'sound', 'viewer', 'chars', 'styles', 'notes', 'voices', 'bgm', 'sfx', 'gallery', 'link', 'manage'];

export const AREAS: Record<string, Area> = {
  draw: { name: '그림', icon: 'draw', links: ['chars', 'styles', 'notes'], old: '대시보드 · 생성 옵션 · 만화 생성',
    pages: [{ label: '생성 옵션 (1.x)', tab: 'gen_options' }, { label: '대시보드 (1.x)', tab: 'dashboard' }, { label: '만화 (1.x)', tab: 'comic_gen' }] },
  sound: { name: '소리', icon: 'sound', links: ['voices', 'bgm', 'sfx'], old: 'TTS 설정(beta) · BGM·효과음',
    pages: [{ label: '목소리', tab: 'curation', sound: 'tts', panel: 'tts-settings' }, { label: '음악 · 효과음', tab: 'curation', sound: 'sound', panel: 'sound-settings' }] },
  viewer: { name: '옴니 뷰어', icon: 'viewer', old: '뷰어 및 감정 에셋',
    pages: [{ label: '옴니 뷰어', tab: 'curation', sound: 'asset', panel: 'emo-viewer' }] },
  chars: { name: '캐릭터', icon: 'chars', old: '캐릭터 · TTS 캐릭터',
    pages: [{ label: '외형', tab: 'characters' }, { label: '목소리', tab: 'curation', sound: 'people', panel: 'tts-characters' }] },
  styles: { name: '스타일', icon: 'styles', old: '스타일 프리셋', pages: [{ label: '스타일', tab: 'style_presets' }] },
  notes: { name: '프롬프트', icon: 'notes', old: '프롬프트 · 작가의 노트', pages: [{ label: '프롬프트', tab: 'prompts' }] },
  voices: { name: '목소리', icon: 'voices', old: 'TTS 설정 › 음성 목록', pages: [{ label: '목소리', tab: 'curation', sound: 'tts', panel: 'tts-voices' }] },
  bgm: { name: '음악', icon: 'bgm', old: 'BGM·효과음 › BGM 목록', pages: [{ label: '음악', tab: 'curation', sound: 'sound', panel: 'sound-bgm' }] },
  sfx: { name: '효과음', icon: 'sfx', old: 'BGM·효과음 › 효과음 목록 · 효과음 용어집',
    pages: [{ label: '효과음', tab: 'curation', sound: 'sound', panel: 'sound-sfx' }, { label: '낱말', tab: 'curation', sound: 'sound', panel: 'sound-glossary' }] },
  gallery: { name: '갤러리', icon: 'gallery', old: '이미지 탐색', pages: [{ label: '갤러리', tab: 'explorer' }] },
  link: { name: 'API 연결', icon: 'link', old: '모델 설정 · TTS·BGM·JEV 모델 설정',
    pages: [{ label: '그림 · 글', tab: 'models' }, { label: '소리', tab: 'curation', sound: 'models', panel: 'tts-models' }] },
  manage: { name: '관리', icon: 'manage', old: '대시보드 · 디버그 · 업데이트 내역',
    pages: [{ label: '백업 · 문제 해결', tab: 'debug' }, { label: '업데이트', tab: 'changelog' }] },
};
