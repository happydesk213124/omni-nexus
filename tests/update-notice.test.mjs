import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { installHost } from '../tools/parity/host.mjs';

async function load(version) {
  const built = await build({ entryPoints:['src/ui2/update-notice.ts'], bundle:true, write:false,
    platform:'node', format:'esm', logLevel:'silent', define:{__PLUGIN_VERSION__:JSON.stringify(version)} });
  return import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64') + '#' + Math.random());
}

test('2.2.1 notice waits for home and survives concurrent opens, restarts and later versions', async () => {
  installHost({promptsDir:'prompts'});
  let times = 0;
  const open = () => { times++; return true; };
  for (const version of ['2.2.0','2.2.3']) await (await load(version)).offerUpdateNotice(open);
  assert.equal(times,0);
  const {offerUpdateNotice} = await load('2.2.1');
  await offerUpdateNotice(() => false);
  await Promise.all([offerUpdateNotice(open),offerUpdateNotice(open)]);
  assert.equal(times,1);
  await offerUpdateNotice(open);
  await (await load('2.2.1')).offerUpdateNotice(open);
  await (await load('2.2.2')).offerUpdateNotice(open);
  assert.equal(times,1);
});

test('2.2.2 shows the missed notice once on reaching home', async () => {
  installHost({promptsDir:'prompts'});
  let times = 0;
  const open = () => { times++; return true; };
  await (await load('2.2.1')).offerUpdateNotice(() => false);
  const {offerUpdateNotice} = await load('2.2.2');
  await offerUpdateNotice(() => false);
  await Promise.all([offerUpdateNotice(open),offerUpdateNotice(open)]);
  assert.equal(times,1);
  await (await load('2.2.2')).offerUpdateNotice(open);
  assert.equal(times,1);
});
