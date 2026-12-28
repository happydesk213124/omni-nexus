import { safeList } from '../core/util/safe-list';
import { releaseHost } from './host-utils';

// Mark the changed node, then let the host's selector find its message. Walking parents
// through the bridge costs a separate round trip per nested element per record.
export function chatChanges() {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
  let batch = 0;
  const pending = new Set<number>();
  const seen = 'x-omnitts-row', dirty = 'x-omnitts-change';
  const row = '.risu-chat';
  const touch = async (node: SafeElement) => {
    // A scan can take a batch while this write is crossing the bridge.
    let sent: number;
    do {
      sent = batch;
      await node.setAttribute(dirty, id + '-' + sent);
    } while (sent !== batch);
  };
  return {
    touch,
    include(index: number) { if (index >= 0) pending.add(index); },
    async mark(records: SafeClassArray<SafeMutationRecord>): Promise<boolean> {
      const list = await safeList(records);
      if (!list.length) return false;
      let valid = true;
      for (let i = 0; i < list.length; i += 32) await Promise.all(list.slice(i, i + 32).map(async record => {
        let node: SafeElement | undefined;
        try {
          node = await record.getTarget();
          await touch(node);
        } catch { valid = false; }
        finally { await releaseHost(node); await releaseHost(record); }
      }));
      return valid;
    },
    async stamp(chat: SafeElement) { await chat.setAttribute(seen, id); },
    // Risu's mutation records omit removed nodes. A count per block catches rows
    // unloaded by virtual scrolling without reading every surviving message.
    async removed(doc: SafeDocument, indices: Set<number>): Promise<number[]> {
      const keys = [...indices].filter(i => i >= 0);
      const lost: number[] = [];
      const selector = (i: number) => row + '[data-chat-index="' + i + '"]';
      for (let i = 0; i < keys.length; i += 48) {
        const block = keys.slice(i, i + 48);
        const rows = await doc.querySelectorAll(block.map(selector).join(','));
        const count = Array.isArray(rows) ? rows.length : await rows.length();
        await releaseHost(rows);
        if (count >= block.length) continue;
        if (!count) { lost.push(...block); continue; }
        await Promise.all(block.map(async index => {
          const node = await doc.querySelector(selector(index));
          if (!node) lost.push(index);
          await releaseHost(node);
        }));
      }
      return lost;
    },
    take(all: boolean, targeted=false): string {
      const mark = '[' + dirty + '="' + id + '-' + batch++ + '"]';
      const extra = [...pending].map(i => row + '[data-chat-index="' + i + '"]');
      pending.clear();
      return all ? row : [...(targeted?[]:[row + ':not([' + seen + '="' + id + '"])']),row + mark,row + ':has(' + mark + ')', ...extra].join(',');
    },
  };
}
