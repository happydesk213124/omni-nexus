import type { RisuNamedAsset } from './risu-asset-list';

export interface AssetGroup {
  person: string;
  outfit: string;
  items: RisuNamedAsset[];
}
const extension = /\.(?:png|jpe?g|gif|webp|avif|bmp)$/i;
const delimiters = /[\s_.\-/\\|]+/;
function tokens(name: string, separator: string): string[] {
  return name.replace(extension, '').split(separator || delimiters).map(s => s.trim()).filter(Boolean);
}
export function assetCaption(name: string, group: AssetGroup, separator: string): string {
  if (!group.person) return name;
  const skip = tokens(group.person, separator).length + tokens(group.outfit, separator).length;
  return tokens(name, separator).slice(skip).join(' ') || name;
}
const basic = /^(?:base|basic|standing|normal|default|profile|idle|neutral|기본|평상|평소)$/i;
const emotion = /^(?:smil(?:e|ing)|happy|angry|mad|cry(?:ing)?|sad|surprised|shy|joy|blush|shock|laugh|fear|love|wink|grin|serious|기쁨|행복|미소|놀람|화남|분노|슬픔|부끄러움|웃음|울음)$/i;
const outfit = /^(?:school(?:_uniform)?|uniform|casual|dress|coat|winter|summer|swimsuit|bikini|pajamas|maid|suit|nude|underwear|naked|clothed|topless|bottomless|교복|사복|정장|수영복|잠옷|속옷|알몸|나체|체육복|평상복|외출복)$/i;
const compare = new Intl.Collator('ko', { numeric: true, sensitivity: 'base' }).compare;

/** Infer only display groups. An unrecognised part of a name stays intact unless
 * other filenames give us evidence for a shorter name or an outfit suffix. */
export function groupAssets(assets: readonly RisuNamedAsset[], separator = ''): AssetGroup[] {
  const names = new Set<string>(), variants = new Map<string, Set<string>>(), owners = new Map<string, Set<string>>();
  const parsed = assets.map(asset => {
    const parts = tokens(asset.name, separator);
    if (!parts.length) parts.push(asset.name);
    if (parts.length > 2 && /^\d+$/.test(parts.at(-1)!)) parts.pop();
    const last = parts.at(-1)!;
    if (parts.length > 1 && (basic.test(last) || emotion.test(last))) parts.pop();
    const key = parts.join('_').toLowerCase();
    names.add(key);
    if (parts.length > 1 && last !== parts.at(-1)) {
      const tail = parts.at(-1)!.toLowerCase();
      if (!variants.has(tail)) variants.set(tail, new Set());
      variants.get(tail)!.add(last.toLowerCase());
      if (!owners.has(tail)) owners.set(tail, new Set());
      owners.get(tail)!.add(parts.slice(0,-1).join('_').toLowerCase());
    }
    return { asset, parts };
  });
  const grouped = new Map<string, AssetGroup>();
  for (const { asset, parts } of parsed) {
    let split = parts.length;
    for (let i = Math.max(1, parts.length - 3); i < parts.length; i++) {
      const tail = parts.slice(i).join('_');
      if (outfit.test(tail) || names.has(parts.slice(0,i).join('_').toLowerCase())
          || ((owners.get(tail.toLowerCase())?.size ?? 0) > 1 && (variants.get(tail.toLowerCase())?.size ?? 0) >= 3)) { split = i; break; }
    }
    const person = parts.slice(0,split).join(separator || '_'), clothing = parts.slice(split).join(separator || '_');
    const key = JSON.stringify([person, clothing]).toLowerCase();
    if (!grouped.has(key)) grouped.set(key, { person, outfit: clothing, items: [] });
    grouped.get(key)!.items.push(asset);
  }
  for (const group of grouped.values()) {
    const rank = (a: RisuNamedAsset) => basic.test(tokens(a.name, separator).at(-1) ?? '') ? 0 : 1;
    group.items.sort((a,b) => rank(a) - rank(b) || compare(a.name,b.name));
  }
  return [...grouped.values()].sort((a,b) => compare(a.person,b.person) || compare(a.outfit,b.outfit));
}
