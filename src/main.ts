/**
 * Entry point.
 *
 * Two constraints from the build, both enforced in `vite.config.ts`:
 *  - This code is wrapped in an IIFE and concatenated ahead of the frozen UI
 *    bundle, which declares its own top-level names. So nothing here may reach
 *    module top-level scope in the output.
 *  - No top-level `await`. Boot is lazy: publishing the bridge is synchronous
 *    and the UI drives the actual initialisation by calling `ready()`.
 */

import { VERSION } from './core/constants';
import { dbg } from './core/debug';
import { askDataPermission, askHostPermissions } from './core/host';
import { installNativeBridge, ready } from './bridge/native';
import { installUiContractGlobals } from './bridge/ui-globals';
import { installSettingsUx } from './settings-ux/mount';
import { installTtsHost } from './tts-ui/host-chat';
import { installInlineTags } from './services/inline-tagging';
import { installWaitTaps } from './image-ui/wait-taps';
import { installDeckCards } from './image-ui/deck-cards';
import { installNoteShortcut } from './image-ui/note-shortcut';
import { installDisplayCss } from './image-ui/display-css';
import { installPower } from './services/power';
import { installChatOutputHub } from './services/chat-output';
import { restorePendingShotAssets } from './storage/shot-character';
import { installOmniViewer } from './viewer/omni-viewer';
import { installQuickSetup } from './settings-ux/quick-setup';
import { refreshPickedExampleNote } from './services/author-note-presets';

// First of all: Risu's data permission, before any write could be the one its question fails (core/host.ts).
void askDataPermission().catch(() => {});
// Then the rest of them, one after another, so none is asked in the middle of a reply (core/host.ts HOST_PERMISSIONS).
void askHostPermissions().catch(() => {});
installUiContractGlobals();
// Before the frozen UI boots: its chat output listener goes through the same one as ours (chat-output.ts).
installChatOutputHub();
void ready().then(installPower).catch(error=>dbg('power.boot',{message:String(error)},'warn'));
installSettingsUx();
installNativeBridge();
void ready().then(()=>installTtsHost()).catch(error => dbg('tts.boot.failed', { message: String(error) }, 'warn'));
void installInlineTags({ ready }).catch(error => dbg('inline-tags.boot', { message: String(error) }, 'warn'));
installWaitTaps();
void installDisplayCss({ ready }).catch(error => dbg('display-css.boot', { message: String(error) }, 'warn'));
installDeckCards();
installNoteShortcut();
void installOmniViewer().catch(error => dbg('viewer.boot', { message: String(error) }, 'warn'));
void installQuickSetup({ ready }).catch(error => dbg('quick-setup.boot', { message: String(error) }, 'warn'));
// A note still in an older wording of the 퀄리티 향상 example it was picked from takes the wording of now (author-note-presets).
void ready().then(() => refreshPickedExampleNote()).then(done => { if (done) dbg('author-note.refreshed', { message: 'quality' }); }).catch(error => dbg('author-note.refresh', { message: String(error) }, 'warn'));
// Shots saved but not registered when the app last closed (shot-character).
void restorePendingShotAssets().catch(error => dbg('shot.pending.restore', { message: String(error) }, 'warn'));
dbg('boot.loaded', { message: VERSION });
