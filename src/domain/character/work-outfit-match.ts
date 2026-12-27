import type { CharacterCostume } from '../../core/types';
import { costumeKey, outfitKey } from './costume-links';
import { variantLabel } from './work-costumes';
import { storedLooks } from './work-fields';
import { tagsOf, type Person } from './works';

const dressFields=['attire','bottoms','shoes','hands','accessories','underwear_top','underwear_bottom'] as const;
type Dress = Partial<Record<typeof dressFields[number],string>>;

function details(fields:Dress){
  return new Set(dressFields.flatMap(key=>tagsOf(fields[key]||''))
    .map(t=>t.toLowerCase().replace(/^[\d.]+::|::$/g,'').trim())
    .filter(t=>t&&!t.includes('[')));
}

// A label is sufficient even when an official outfit has no extracted tags.
// For unnamed matches require several concrete garments and a clear winner.
export function matchWorkOutfit(row:CharacterCostume,variants:Person[],uw:boolean):Person|undefined {
  const name=costumeKey(row.name);
  if(!name||/^(default|base|기본|기본의상|\d+)$/.test(name))return;
  const exact=variants.filter(p=>costumeKey(variantLabel(p))===name||costumeKey(p[0].replace(/[()]/g,''))===name);
  if(exact.length)return exact.length===1?exact[0]:undefined;
  const keys=[outfitKey(row.name),outfitKey(row.note)].filter(Boolean);
  const named=variants.filter(p=>keys.includes(outfitKey(variantLabel(p))));
  if(named.length)return named.length===1?named[0]:undefined;
  const given=details(row);
  if(given.size<3)return;
  let best:Person|undefined,score=0,runner=0;
  for(const p of variants){
    const fields=storedLooks(p,uw);
    if(!fields.attire&&!fields.bottoms&&!fields.shoes)continue;
    const known=details(fields);
    const shared=[...given].filter(t=>known.has(t));
    if(shared.length<3||!shared.some(t=>t.includes(' ')))continue;
    const similarity=2*shared.length/(given.size+known.size);
    if(similarity>score){runner=score;score=similarity;best=p;}
    else runner=Math.max(runner,similarity);
  }
  return score>=0.75&&score-runner>=0.15?best:undefined;
}

export function linkWorkOutfit(row:CharacterCostume,p:Person,uw:boolean):CharacterCostume {
  const fields=storedLooks(p,uw);
  const result={...row,work_tag:p[0]};
  // Only clothes come from the outfit. Keep the owner's identity and any slots absent in the DB.
  for(const key of dressFields)if(fields[key])result[key]=fields[key];
  return result;
}
