import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { installHost } from '../tools/parity/host.mjs';

test('채팅 노트 and character tiles follow the worn costume through every portrait fallback', async () => {
  const mocks = {
    'char-ref-module': 'export const getCharRefAssetBytes = async hash => globalThis.tileAsset(hash)',
    'current-bot': 'export const openBotSeen = async () => ({id:"bot",index:0})',
    'chars-voice': 'export const faceCardFor = who => who',
    'shot-inlay': 'export const readPicture = async path => new TextEncoder().encode(path)',
    'emotion-assets': `export const subscribeSprites = () => {}, currentEmotionBot = async () => null, findSprite = async () => null;
      export const findSpriteKnown = async (who,face,bot,index) => {
        if (face === 'happy' && Number(who.id) <= (index ? 2 : 5)) return {path:index?'worn face':'base face'};
        return null;
      };`,
  };
  const bundle = await build({ stdin: {contents:`
    export {CHAR_LIST,loadCharacters} from './src/ui2/lists-chars';
    export {noteOutfitsBody,loadNoteOutfits,notePeopleFrom} from './src/ui2/note-outfits';`,resolveDir:process.cwd()},
    bundle:true,write:false,platform:'node',format:'iife',globalName:'tiles',loader:{'.txt':'text'},
    plugins:[{name:'pictures',setup(b){
      b.onResolve({filter:/.*/},args=>{
        const name=args.path.split('/').pop();
        if (mocks[name] && (args.importer.endsWith('sprite-pictures.ts') ||
          (name==='char-ref-module' && /(lists-chars|note-outfits)\.ts$/.test(args.importer)))) return {path:name,namespace:'picture'};
      });
      b.onLoad({filter:/.*/,namespace:'picture'},args=>({contents:mocks[args.path]}));
    }}]});
  installHost({promptsDir:'prompts'});
  const api = new Function(bundle.outputFiles[0].text+';return tiles;')();
  const portraits = {a:'worn',b:'reference',c:'base',d:'example'};
  const reads=[];
  globalThis.tileAsset = hash => { reads.push(hash[0]); return portraits[hash[0]] ? new TextEncoder().encode(portraits[hash[0]]).buffer : null; };
  const hash = digit => digit.repeat(64);
  const characters = Array.from({length:7}, (_,i)=>({
    id:String(i+1), name:'유나'+i, active_costume:0,
    costumes:[{name:'default',image_hash:i<4?hash('c'):''},{name:'coat',image_hash:i===0?hash('a'):i===1?hash('e'):''}],
    ref_hash:i<3?hash('b'):'',example_hash:i<6?hash('d'):'',
  }));
  const note = {costumes:Object.fromEntries(characters.map(c=>[c.id,{costume:'coat'}]))};
  globalThis.__OMNI_SETTINGS_ACTIONS__ = {characterTarget:()=>({session_id:'s',character_id:'bot'}),
    request:async path=>path.startsWith('/v1/characters?')?{characters}:note};
  const before=structuredClone({characters,note});
  api.notePeopleFrom(async()=>[]);
  await Promise.all([api.loadCharacters(true),api.loadNoteOutfits(()=>{})]);
  const expected=['worn','worn face','reference','base','base face','example',''];
  const actual = async url => url ? (await fetch(url)).text() : '';
  let items, html;
  for(let i=0;i<10;i++){
    items=api.CHAR_LIST.items({scope:0,find:'유나'});
    html=api.noteOutfitsBody({});
    if (items.filter(row=>row[4]).length===6 && (html.match(/background-image/g)||[]).length===6) break;
    await new Promise(resolve=>setTimeout(resolve,0));
  }
  assert.deepEqual(await Promise.all(items.map(row=>actual(row[4]))),expected);
  const tiles=[...html.matchAll(/<span class="pic"([^>]*)>(.*?)<\/span>/g)];
  assert.deepEqual(await Promise.all(tiles.map(m=>actual(/blob:[^']+/.exec(m[1])?.[0]))),expected);
  assert.equal(tiles[6][2],'유');
  assert.ok(reads.includes('e'),'a missing stored picture falls through to the emotion artwork');
  assert.deepEqual({characters,note},before);
});
