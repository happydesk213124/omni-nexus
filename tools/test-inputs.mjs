// Development only. The release runner does not select tests or reuse passes.
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { MODULES } from './test-entries.mjs';

function sourceFile(ref) {
  return [ref, ref+'.ts', ref+'.js', ref+'/index.ts',ref+'/index.js'].find(path =>
    /\.(?:[mc]?[tj]s|json|txt|html)$/.test(path) && existsSync(path));
}

export function testInputs(file) {
  const text=readFileSync(file,'utf8');
  const bundles=new Set(), direct=new Set(), roots=new Set();
  let unknown=false;
  for(const hit of text.matchAll(/\.test-build\/([\w-]+)\.mjs/g)){
    const name=hit[1];
    if(!Object.hasOwn(MODULES,name)){unknown=true;continue;}
    bundles.add(name);
    for(const path of [MODULES[name]].flat())roots.add(path);
  }
  for(const hit of text.matchAll(/\bsrc\/[\w./-]+/g)){
    const path=sourceFile(hit[0]);
    if(path){direct.add(path);roots.add(path);}
    else unknown=true;
  }
  // Dynamic builds, helper modules and file-walking tests may consume inputs
  // that don't occur as literal paths in the test file. Keep the broad key.
  const dynamicBundle=text.includes('.test-build/') &&
    text.replace(/\.test-build\/[\w-]+\.mjs/g,'').includes('.test-build/');
  const broad=unknown||dynamicBundle||!roots.size||
    /(?:src\/[^\s'"]*\$\{|readdir|globSync|child_process|import\s*\(\s*[^'"\x60\s]|(?:from\s*|import\s*)['"]\.(?!\.?\/(?:src|\.test-build)\/))/.test(text);
  return {text,roots,direct,bundles,broad,dynamicBundle};
}

// Use the bundler's actual resolution (barrels, re-exports and lazy imports).
// One combined metadata request, not a separate compilation per test.
export function dependencyMap(inputs){
  const roots=new Set();
  for(const input of inputs.values())if(!input.broad)for(const path of input.roots)roots.add(path);
  const result=new Map();
  if(!roots.size)return result;
  try {
    const {buildSync}=createRequire(import.meta.url)('esbuild');
    const {metafile}=buildSync({
      stdin:{contents:[...roots].map(path=>'import '+JSON.stringify('./'+path)).join('\n'),resolveDir:process.cwd()},
      bundle:true,platform:'node',packages:'external',write:false,metafile:true,logLevel:'silent',
      loader:{'.txt':'text','.html':'text'},
    });
    for(const [file,input] of inputs){
      if(input.broad)continue;
      const deps=new Set(input.roots);
      let complete=true;
      for(const path of deps){
        const mod=metafile.inputs[path];
        if(!mod){complete=false;break;}
        for(const entry of mod.imports)if(!entry.external)deps.add(entry.path);
      }
      if(complete)result.set(file,deps);
    }
  } catch {
    // Missing or unsupported inputs must never turn a cache miss into a hit.
    console.warn('[test-dev] dependency scan unavailable, using full project inputs');
  }
  return result;
}
