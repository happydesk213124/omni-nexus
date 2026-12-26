import type { RisuNamedAsset } from '../domain/nai-meta/risu-asset-list';
import type { AssetGroup } from '../domain/nai-meta/asset-groups';
import { BlobUrlCache } from '../storage/blob-url-cache';
import { thumbnail } from './bot-avatars';

type Row = { top: number; height: number; items?: RisuNamedAsset[]; group?: AssetGroup; person?: string; label?: string };
type View = {
  groups: AssetGroup[];
  folded: Set<string>;
  tile: (asset: RisuNamedAsset, group: AssetGroup) => string;
  fold: (person: string) => void;
};

// Only the visible rows and a small buffer own DOM nodes. The scroll area has
// its full height even before any Risu image reads finish.
export class AssetGrid {
  private port?: HTMLElement;
  private observer?: ResizeObserver;
  private frame = 0;
  private rows: Row[] = [];
  private top = 0;
  private width = 0;
  private live = new Map<Row, HTMLElement>();
  private wanted = new Map<string, HTMLElement[]>();
  private urls = new BlobUrlCache(8 * 1024 * 1024);
  private pending = new Set<string>();
  private failed = new Set<string>();
  private generation = 0;
  constructor(private read: (asset: RisuNamedAsset) => Promise<Blob | null>) {}

  detach(): void {
    this.observer?.disconnect();
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    if (this.port) this.port.onscroll = null;
    this.port = undefined;
    this.live.clear();
    this.wanted.clear();
    this.rows = [];
  }
  clear(): void {
    this.detach();
    this.generation++;
    this.urls.clear();
    this.failed.clear();
    this.top = 0;
  }
  reset(): void { this.top = 0; }

  mount(port: HTMLElement, view: View): void {
    this.detach();
    this.port = port;
    const content = port.firstElementChild as HTMLElement;
    const resize = () => {
      if (this.port !== port || !port.clientWidth) return;
      const width = this.width = port.clientWidth;
      const cols = Math.max(1, Math.floor((width + 8) / 100));
      const step = (width + 8) / cols;
      content.style.setProperty('--columns', String(cols));
      const rows: Row[] = [];
      let top = 0, previous = '';
      for (const group of view.groups) {
        if (group.person && group.person !== previous) {
          previous = group.person;
          rows.push({ top, height: 36, person: previous });
          top += 36;
        }
        if (view.folded.has(group.person)) continue;
        if (group.person) {
          rows.push({ top, height: 26, label: (group.outfit || '기본') + ' · ' + group.items.length });
          top += 26;
        }
        for (let at = 0; at < group.items.length; at += cols) {
          rows.push({ top, height: step, group, items: group.items.slice(at, at + cols) });
          top += step;
        }
      }
      this.rows = rows;
      this.live.clear();
      content.replaceChildren();
      content.style.height = top + 'px';
      port.scrollTop = this.top;
    };
    const draw = () => {
      this.frame = 0;
      if (!port.isConnected || this.port !== port) return;
      if (this.width !== port.clientWidth || !this.rows.length) resize();
      this.top = port.scrollTop;
      const from = this.top - 140, to = this.top + port.clientHeight + 140;
      let low = 0, high = this.rows.length;
      while (low < high) {
        const mid = (low + high) >>> 1, row = this.rows[mid]!;
        if (row.top + row.height < from) low = mid + 1;
        else high = mid;
      }
      let changed = false;
      for (const [row, node] of this.live) if (row.top > to || row.top + row.height < from) {
        node.remove(); this.live.delete(row); changed = true;
      }
      let before: HTMLElement | null = null;
      let end = low;
      while (end < this.rows.length && this.rows[end]!.top <= to) end++;
      for (let i = end - 1; i >= low; i--) {
        const row = this.rows[i]!;
        let el = this.live.get(row);
        if (!el) {
          el = document.createElement(row.person ? 'button' : 'div');
          el.style.top = row.top + 'px';
          el.className = row.items ? 'grid picks' : row.person ? 'asset-person' : 'asset-outfit';
          if (row.items) el.innerHTML = row.items.map(asset => view.tile(asset, row.group!)).join('');
          else if (row.person) {
            const name = row.person, folded = view.folded.has(name);
            el.textContent = (folded ? '▸ ' : '▾ ') + name;
            el.setAttribute('aria-expanded', String(!folded));
            el.onclick = () => view.fold(name);
          } else el.textContent = row.label!;
          this.live.set(row, el);
          content.insertBefore(el, before);
          changed = true;
        }
        before = el;
      }
      if (!changed) return;
      this.wanted.clear();
      for (const item of content.querySelectorAll<HTMLElement>('[data-asset]')) {
        const key = item.dataset.asset!;
        if (!this.wanted.has(key)) this.wanted.set(key, []);
        this.wanted.get(key)!.push(item);
      }
      this.urls.pin(this.wanted.keys());
      for (const [key, tiles] of this.wanted) {
        const url = this.urls.get(key);
        if (url) this.show(tiles, url);
      }
      this.pump();
    };
    const schedule = () => { if (!this.frame) this.frame = requestAnimationFrame(draw); };
    port.onscroll = () => { this.top = port.scrollTop; schedule(); };
    this.observer = new ResizeObserver(schedule);
    this.observer.observe(port);
    schedule();
  }

  private show(tiles: HTMLElement[], url: string): void {
    for (const tile of tiles) tile.querySelector<HTMLElement>('.pic')!.style.backgroundImage = 'url("' + url + '")';
  }
  private pump(): void {
    for (const [key, tiles] of this.wanted) {
      if (this.pending.size >= 3 || !this.port?.isConnected) break;
      if (this.urls.get(key) || this.pending.has(key) || this.failed.has(key)) continue;
      const mine = this.generation;
      this.pending.add(key);
      void this.read({ key, name: tiles[0]!.title }).then(async blob => {
        if (!blob || mine !== this.generation || !this.wanted.has(key)) return;
        const small = await thumbnail(blob).catch(() => blob);
        if (mine !== this.generation || !this.wanted.has(key)) return;
        const url = URL.createObjectURL(small);
        this.urls.set(key, url, Math.max(65536, small.size));
        this.show(this.wanted.get(key)!, url);
      }).catch(() => { /* keep the tile selectable even on a failed preview */ }).finally(() => {
        if (mine === this.generation && this.wanted.has(key) && !this.urls.get(key)) this.failed.add(key);
        this.pending.delete(key);
        this.pump();
      });
    }
  }
}
