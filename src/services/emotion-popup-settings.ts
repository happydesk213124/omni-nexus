import { emotionData, emotionReady } from '../storage/emotion-store';
import { peekFolderData } from '../storage/folder-data';
import { inlayStoreAvailable } from '../storage/shot-inlay';

export function popupStorageHint(data = peekFolderData(), available = inlayStoreAvailable()): string {
  if (!available) return '이 Risu에서는 인레이 저장소를 사용할 수 없어요.';
  const plugin = [data?.rosterStore !== 'plugin' && '캐릭터·목소리', data?.noteStore !== 'plugin' && '노트'].filter(Boolean);
  const inlay = [data?.pictureStore !== 'inlay' && '채팅 그림', data?.spriteStore !== 'inlay' && '감정·배경 그림'].filter(Boolean);
  const missing = [plugin.length && plugin.join(', ') + ' → 플러그인 저장소', inlay.length && inlay.join(', ') + ' → 인레이 저장소'].filter(Boolean);
  return missing.length ? '관리 › 저장하는 곳에서 바꿔 주세요. ' + missing.join(' / ') : '';
}

export function popupEnabled(): boolean {
  if (!emotionReady()) return false;
  const settings = emotionData().settings;
  return settings.enabled && settings.popup && !popupStorageHint();
}
