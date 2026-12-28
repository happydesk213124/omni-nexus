import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  INRAY_DISPLAY_IN,
  INRAY_DISPLAY_MODULE_ID,
  INRAY_DISPLAY_MODULE_NAME,
  INRAY_DISPLAY_OUT,
  inrayDisplayOut,
  inrayDisplayRegexScript,
} from '../.test-build/inray-display.mjs';

test('display regex rewrites Inray tokens to centered gallery assets', () => {
  const token = '[[@inray::card-1::inxshot_card-1.sroom.webp]]';
  const re = new RegExp(INRAY_DISPLAY_IN, 'g');
  const out = token.replace(re, INRAY_DISPLAY_OUT);
  assert.match(out, /data-inlay-inline-shot="card-1"/);
  assert.match(out, /data-inray-bake="1"/);
  assert.match(out, /data-inray-fs="card-1"/);
  assert.match(out, /data-inray-refresh="card-1"/);
  // ⭐ (이미지 탐색's favourite) first in the bar, ✕ (out of the chat) in the bottom left, both naming the picture.
  assert.doesNotMatch(out,/data-inray-fav=/);
  assert.match(token.replace(re,inrayDisplayOut(false,100,true)), /data-inray-toolbar="1"><button type="button" class="inray-fav" data-inray-fav="card-1" x-inray-fav="card-1"[^>]*>⭐<\/button><button[^>]*data-inray-refresh/);
  assert.match(out, /<button type="button" class="inray-del" data-inray-del="card-1" x-inray-del="card-1"[^>]*><\/button>/, '✕ is CSS: no text in the line to read aloud');
  assert.match(out, /\.inray-del\{position:absolute;left:8px;bottom:8px;[^}]*opacity:0/, 'hidden until the picture is hovered or tapped');
  assert.match(out, /\.inray-del\[x-inray-del-armed="1"\]::before\{content:"✕ 한 번 더 누르면 채팅에서 빠져요"\}/, 'the first press says what a second does');
  assert.equal(/data-inray-tag/.test(out), false);
  assert.equal(/data-inray-regen/.test(out), false);
  assert.equal(/>태그</.test(out), false);
  assert.equal(/>재생성</.test(out), false);
  assert.match(out, /src="\{\{raw::inxshot_card-1\.sroom\.webp\}\}"/);
  assert.match(out, /width:100%/);
  assert.match(out, /max-height:none/);
  assert.equal(/aspect-ratio:2\/3/.test(out), false);
  assert.match(out, /inray-fold-card-1/);
  assert.match(out, /content:"▼"/);
  assert.match(out, /content:"▲"/);
  assert.match(out, /inray-clip/);
  assert.match(out, /max-height:4\.5em/);
  assert.equal(/checked~img\{display:none/.test(out), false);
  assert.match(out, /margin:10px auto/);
  assert.equal(inrayDisplayRegexScript().type, 'editdisplay');
  assert.equal(INRAY_DISPLAY_MODULE_ID, 'inlay-inray-display');
  assert.equal(INRAY_DISPLAY_MODULE_NAME, '⚛️Omni Nexus 디스플레이');
  assert.equal(/ checked/.test(INRAY_DISPLAY_OUT), false);
  assert.match(inrayDisplayOut(true), /id="inray-fold-\$1" checked/);
});

test('a waiting slot is the spinner frame with a thick pink ring, so it reads as a button', async () => {
  const { spinnerDisplayRegexScript, waitDisplayRegexScript, inlineShotDisplayScripts } = await import('../.test-build/inray-display.mjs');
  const loading = spinnerDisplayRegexScript().out, wait = waitDisplayRegexScript().out;
  assert.match(loading, /stroke="#7132f5" stroke-width="10"/);
  assert.match(wait, /stroke="#ec4899" stroke-width="22"/);
  assert.doesNotMatch(wait, /#7132f5/);
  for (const frame of [loading, wait]) {
    assert.deepEqual([...frame.matchAll(/<button[^>]*data-inray-make="(one|all)"/g)].map(m=>m[1]), ['one','all']);
  }
  // A streaming block is the pink slot from the start, with 「이미지 바로 생성」 on or off:
  // tappable as block N (data-inray-wait="bN"), and still the preview's slot (data-inx-slot).
  for (const pending of [true, false]) {
    const slots = inlineShotDisplayScripts(100, pending).filter(rule => /-(?:portrait|landscape|square)$/.test(rule.comment));
    assert.equal(slots.length, 3);
    for (const rule of slots) {
      assert.match(rule.out, /stroke="#ec4899" stroke-width="22"/, 'pink ring');
      const out = '[[inx2]]{"characters":[]}[[/inx2]]'.replace(new RegExp(rule.in, rule.flag.replace(/<[^>]*>/g, '')), rule.out);
      if (out.startsWith('[[inx2]]')) continue;
      assert.match(out, /data-inray-wait="b2" data-inx-slot="2"/, 'block 2: generation target and preview slot');
    }
  }
});

test('on desktop the pink slot is capped like the purple spinner, at every chat scale', async () => {
  const { spinnerDisplayRegexScript, waitDisplayRegexScript, inlineShotDisplayScripts, chatImageResponsiveCss } = await import('../.test-build/inray-display.mjs');
  const capped = chatImageResponsiveCss().match(/{([^{}]+){--inray-desktop-width/)[1].split(',').map(s => s.trim().slice(1, -1));
  for (const scale of [50, 100, 150]) {
    const slot = inlineShotDisplayScripts(scale).find(rule => rule.comment.endsWith('-portrait')).out;
    for (const [name, out] of [['purple', spinnerDisplayRegexScript(scale).out], ['wait', waitDisplayRegexScript(scale).out], ['pink', slot]]) {
      // The element that sets --inray-native-width must match a selector of the desktop rule.
      const frame = out.match(/<div class="omni-spinner"([^>]*)>/)[1];
      assert.match(frame, /--inray-native-width:/, name + ' frame sets its native width');
      const attrs = [...frame.matchAll(/ ([a-z-]+)=/g)].map(m => m[1]);
      assert.ok(capped.some(sel => attrs.includes(sel)), name + ' @' + scale + '%: no desktop cap selector among ' + attrs.join(' '));
    }
  }
});

test('spinner exposes a stable preview slot independent of Risu class prefixes', async () => {
  const { spinnerDisplayRegexScript } = await import('../.test-build/inray-display.mjs');
  const script = spinnerDisplayRegexScript();
  const out = '[[@inrayspinner::job_0::1024::1024]]'.replace(new RegExp(script.in, script.flag), script.out);
  assert.match(out, /data-inray-spinner="job_0"/);
  assert.match(out, /data-inray-preview-slot="job_0"/);
});

 test('baked size follows dashboard scale including clamping', () => {
  for (const [scale, width] of [[25,25],[50,50],[100,100],[200,100],[999,100]]) {
    const out = inrayDisplayOut(false, scale);
    assert.ok(out.includes(`width:min(${width}%,var(--inray-desktop-width,100%));height:auto;max-width:100%;max-height:none`));
  }
});

// Fullscreen is the frozen sticky inspect: the fs chip is a plain button,
// the shot div carries the asset name so the tap handler can read the `.c`
// cast segment, resolve chips via /v1/shots/resolve-cast, and show the
// hovered chat file URL instead of a base64 re-decode.
test('fullscreen is a button and exposes the asset name for cast chips', () => {
  const token = '[[@inray::card-1::inxshot_card-1.sroom.ca51b-e456.webp]]';
  const re = new RegExp(INRAY_DISPLAY_IN, 'g');
  const out = token.replace(re, INRAY_DISPLAY_OUT);
  assert.match(out, /x-inray-asset="inxshot_card-1\.sroom\.ca51b-e456\.webp"/);
  assert.match(out, /<button[^>]*data-inray-fs="card-1"/);
  assert.equal(/inray-ov-card-1/.test(out), false);
  assert.equal(/inray-chips/.test(out), false);
});
