import { risuHost, writeHostDatabase } from '../core/host';
import { moduleCurrent, moduleMark, noteModuleMark, serializeModuleWrite } from './module-write';
import { asShotAssetRows } from '../domain/gallery/shot-assets';
import { type SlotLayout, isTokenGuardComment, moduleRule, positionScripts, quietFlag, tokenGuardScripts, TOKEN_GUARD_ORDER } from '../domain/inray-display';

export const OMNI_HELPER_ID = 'omni-nexus-helper';
const promptComment = 'omni-imgstart-prompt';
const regexComment = 'omni-imgstart-display';
type Row = Record<string, unknown>;
const rows = (value: unknown): Row[] => asShotAssetRows(value).filter((v): v is Row => !!v && typeof v === 'object');

export function ensureOmniHelperModule(enabled: boolean, scale?: unknown, layout: SlotLayout = {}): Promise<boolean> {
  return serializeModuleWrite(async () => {
    const host = risuHost();
    if (!host?.getDatabase || !host.setDatabase) return false;
    // Already as it would be written, and switched as wanted: no read of every module (module-write).
    const positions = positionScripts(scale,layout).map(moduleRule);
    const mark = moduleMark([positions, promptComment, regexComment, TOKEN_GUARD_ORDER, tokenGuardScripts(), quietFlag('g')]);
    if (await moduleCurrent(OMNI_HELPER_ID, mark, enabled)) return true;
    if (host.requestPluginPermission) await host.requestPluginPermission('db');
    const db = await host.getDatabase(['modules', 'enabledModules']);
    if (!db) return false;
    const modules = rows(db.modules);
    const index = modules.findIndex(m => m.id === OMNI_HELPER_ID || m.namespace === OMNI_HELPER_ID);
    const previous = index < 0 ? {} : modules[index]!;
    const lorebook = rows(previous.lorebook).filter(row=>row.comment !== promptComment);
    // Right after the token guard gives the marker its brackets back.
    const script = {comment:regexComment,in:'\\[\\[imgstart\\]\\]',out:'',type:'editdisplay',ableFlag:true,flag:quietFlag(`gi<order ${TOKEN_GUARD_ORDER.unguard - 1}>`)};
    // A fixed order (a user's rules, then ours), so an unchanged module is never rewritten.
    const regex = [...rows(previous.regex).filter(row => !String(row.comment).startsWith("omni-position-") && row.comment !== regexComment && !isTokenGuardComment(row.comment)), script, ...positions, ...tokenGuardScripts()];
    const module = {...previous,id:OMNI_HELPER_ID,namespace:OMNI_HELPER_ID,name:'⚛️ omni 보조 프롬',hideIcon:false,lorebook,regex};
    if (index < 0) modules.push(module); else modules[index] = module;
    const current = asShotAssetRows(db.enabledModules);
    const next = current.filter(id => id !== OMNI_HELPER_ID);
    if (enabled) next.push(OMNI_HELPER_ID);
    if (JSON.stringify(db.modules) !== JSON.stringify(modules) || JSON.stringify(current) !== JSON.stringify(next)) {
      await writeHostDatabase({modules:modules as never,enabledModules:next as string[]});
    }
    await noteModuleMark(OMNI_HELPER_ID, mark);
    return true;
  });
}
