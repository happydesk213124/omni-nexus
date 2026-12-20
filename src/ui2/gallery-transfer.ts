import { galleryVolumes, restoreGallery, type BackupShot } from '../services/gallery-backup';
import type { ListTools } from './lists';

type Destination = { getFileHandle(name: string, options: { create: true }): Promise<FileSystemFileHandle> };
type FolderWindow = Window & { showDirectoryPicker?: (options: {mode: 'readwrite'}) => Promise<Destination> };
let running = false;
export function galleryBusy(): boolean { return running; }

/** Each download starts with a user gesture, including in hosts blocking automatic multi-downloads. */
export async function galleryTransfer(tools: ListTools, rows?: BackupShot[]): Promise<void> {
  if (running) return;
  running = true;
  const layer = document.createElement('div');
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-modal', 'true');
  layer.style.cssText = 'position:fixed;inset:0;z-index:2147483646;display:grid;place-items:center;background:#000a';
  layer.innerHTML = `<div style="width:min(360px,92vw);padding:20px;border-radius:18px;background:#201e23;color:#fff">
    <strong>${rows ? '그림 ' + rows.length + '장 백업' : '갤러리 ZIP 불러오기'}</strong>
    <p style="font-size:13px;line-height:1.6;color:#ccc">${rows
      ? '큰 백업은 약 48MB 또는 500장씩 나눠요. 각 ZIP을 따로 열 수 있어요. 지우기 전에 모두 저장됐는지 확인해 주세요.'
      : '선택한 ZIP의 그림을 현재 채팅 갤러리에 새로 복사해요. 이전 대사에 다시 연결되지는 않아요. 같은 파일을 다시 불러오면 중복돼요.'}</p>
    <p aria-live="polite"></p><div style="display:flex;gap:8px;justify-content:end">
    <button class="btn">취소</button><button class="btn pri"></button><button class="btn" style="display:none">폴더에 모두 저장</button></div></div>`;
  const [stop, next, folder] = layer.querySelectorAll('button');
  const status = layer.querySelector('[aria-live]')!;
  let cancel = false, done = 0, downloaded = 0;
  const progress = (count: number, total: number) => {
    if (cancel) throw new Error('작업을 중단했어요');
    done = count;
    status.textContent = `${count} / ${total}장`;
  };
  function ask(label: string, click?: () => void) {
    return new Promise<void>((resolve, reject) => {
      const clear = () => { next!.style.display = 'none'; next!.onclick = null; stop!.onclick = () => { cancel = true; }; };
      stop!.onclick = () => { clear(); reject(new Error('작업을 중단했어요')); };
      next!.style.display = '';
      next!.textContent = label;
      next!.onclick = () => {
        clear();
        try { click?.(); resolve(); } catch (err) { reject(err); }
      };
      next!.focus();
    });
  }
  for (const button of [stop!, next!]) button.style.cssText = 'cursor:pointer;padding:9px 14px;border-radius:10px;border:0;color:white;background:#494450';
  next!.style.background = '#a78bfa';
  next!.style.color = '#16131e';
  folder!.style.cssText = stop!.style.cssText;
  folder!.style.display = 'none';
  folder!.parentElement!.style.flexWrap = 'wrap';
  document.body.append(layer);
  let destination: Destination | undefined;
  try {
    if (rows) {
      next!.style.display = 'none';
      stop!.onclick = () => { cancel = true; };
      const stamp = Date.now();
      let part = 0;
      for await (const { blob, count } of galleryVolumes(rows, progress)) {
        if (cancel) throw new Error('백업을 중단했어요');
        const filename = `inlay-gallery-${stamp}-${String(++part).padStart(3, '0')}.zip`;
        status.textContent = `${part}번 ZIP · ${count}장 · ${(blob.size / 1048576).toFixed(1)} MB`;
        const pick = (window as FolderWindow).showDirectoryPicker;
        if (!destination && part === 1 && count < rows.length && pick && window.isSecureContext) {
          folder!.style.display = '';
          folder!.onclick = async () => {
            try {
              destination = await pick.call(window, { mode: 'readwrite' });
              next!.click();
            } catch (err) {
              if ((err as Error).name !== 'AbortError') status.textContent = '폴더 저장을 지원하지 않아 ZIP별로 저장해 주세요.';
            }
          };
        }
        if (!destination) await ask('ZIP 저장', () => {
          folder!.style.display = 'none';
          if (destination) return;
          const link = document.createElement('a');
          const url = URL.createObjectURL(blob);
          link.href = url; link.download = filename; document.body.append(link);
          try { link.click(); } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500); }
        });
        if (destination) {
          const handle = await destination.getFileHandle(filename, { create: true });
          const writer = await handle.createWritable();
          try { await writer.write(blob); await writer.close(); }
          catch (err) { await writer.abort().catch(() => {}); throw err; }
        }
        downloaded += count;
      }
      tools.toast(destination ? `그림 ${downloaded}장 · ZIP ${part}개를 저장했어요` : `그림 ${downloaded}장 · ZIP ${part}개 다운로드를 요청했어요`);
    } else {
      const input = document.createElement('input');
      input.type = 'file'; input.accept = '.zip'; input.multiple = true; input.hidden = true;
      layer.append(input);
      await ask('ZIP 선택', () => input.click());
      const files = await new Promise<File[]>((resolve) => {
        const finish = () => resolve(Array.from(input.files || []));
        input.onchange = input.oncancel = finish;
        stop!.onclick = () => resolve([]);
      });
      if (!files.length) return;
      status.textContent = `선택한 ZIP ${files.length}개`;
      await ask('현재 채팅에 복사');
      const count = await restoreGallery(files, progress);
      tools.toast(`그림 ${count}장을 가져왔어요`);
    }
  } catch (err) {
    tools.toast(`${(err as Error).message} · ${rows ? downloaded + '장 다운로드 요청' : done + '장 복사 완료'}`);
  } finally {
    layer.remove(); running = false;
  }
}
