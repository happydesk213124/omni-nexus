# UI CONTRACT

Everything the frozen UI (`vendor/inlay-nexus-ui.js`) requires from the backend.
The asserted comic-options patch adds `nx-comic-natural-supplement`, bound to
`card.comic_natural_supplement` (boolean, default false). When enabled, every
comic cut's `natural` description follows its base tags in the generated layout.
The UI cannot be rebuilt, so this contract is **fixed**. `npm run parity` enforces it.

Since 2.0.0 the settings window is the 2.0 shell (`docs/ui-2.0-shell.html`, run by `src/ui2/`). New visible
controls belong there: a row in the shell and its key in the shell's `BIND` table. The frozen settings form still
runs under it (it saves the settings and hosts the chat deck) with its own tab markup, parked on `changelog`.
The 1.x settings surface described below (`docs/settings-ux-preview.html` and its extracted panes) was removed in
2.0.0; the sections about it are history.
The final build pass `tools/vendor-patches/settings-state-markup.mjs` removes the
old settings shell/navigation and redundant form layout after the existing
asserted vendor patches. It preserves state-bearing elements, select options,
dynamic lists, delegated actions and help associations for `tabHtml()`; IDs and
expressions are checked during the build. Shared dynamic renderers, overlays,
release notes and their CSS remain functional dependencies, not dead HTML.

The asserted inspect patch uses `GET /v1/shots/asset?name=...` to read file
base64 plus `{ids, names}`. `ids` preserves filename cast order; `names` maps
cast ids to current roster names. Character assets take precedence over the
legacy gallery module. Missing names/files and unreadable files throw explicit
`asset_name_required` (400), `asset_not_found` (404), or `asset_read_failed`
(422) errors. A roster read failure returns pixels with `warning` so it cannot
erase an otherwise readable image. A 404 with `asset_not_found` therefore does
not mean the route is missing or the installed plugin is old.

`GET /v1/shots/cast?card_id=...` supplies the asset name when SafeDOM cannot
read it off the chat wrapper. Inspect opens the frozen loading sheet before
awaiting even that lookup. `GET /v1/shots/asset?cast=0&name=...` skips roster
reads; `POST /v1/shots/resolve-cast` resolves names independently; `{ids, details:true}` returns `{characters:[{cast_id,id,scope,name}]}` so global cast chips retain their editor scope. Each updates
the open sheet as it arrives. File base64 takes precedence over card thumbnails.
The existing sheet/actions are reused, and up to five recent files (8 MiB of base64
text each) can paint immediately on reopen while names refresh. Same-file reads in
flight are joined. Close invalidates pending updates so they cannot reopen it.

---

## 1. `globalThis.__INLAY_NATIVE__`

The UI's fetch wrapper is `K(path, init, timeoutMs)`; it throws
`"Inlay Nexus backend unavailable"` if `.fetch` is missing.

| Member | Signature | Notes |
|---|---|---|
| `writeMetrics` | `() => Record<string,{calls,failures,totalMs}>` | Memory-only write counters, no payloads |
| `hydrateSettingsPreviews` | `(tab: string) => Promise<boolean>` | Lazy generation/style preview hydration; never required by ready |
| `ready` | `() => Promise<boolean>` | Awaited before every request |
| `flushSettings` | `() => Promise<void>` | Drains the latest settings snapshot to storage and verifies it. Settings close runs this in the background; failure must remain visible and retryable. |
| `fetch` | `(path, {method, body}, timeoutMs) => Promise<any>` | `body` is a **plain object**, not a JSON string. Resolves with the parsed response; throws on error with `.status`/`.data` |
| `resolveImageUrl` | `(cardOrId) => string` | Synchronous cache hit, else `""` |
| `ensureImageUrl` | `(id) => Promise<string>` | Loads and caches |
| `subscribeImageUrl` | `(ids: string[], cb: (id, url) => void) => () => void` | Fires per id as it becomes displayable; replays ids already cached. Caller **must** run the returned unsubscribe |
| `warmImages` | `(ids: string[]) => Promise<string[]>` | Prefetch. Queues onto the one shared encoder rather than encoding in parallel itself, so `prioritizeWarmFocus` / `pinImageUrls` genuinely decide who goes first. Resolves once every id has a URL **or has been given up on** — a missing image and an id evicted by `retainImageUrls` both settle. `ensureImageUrl` for an id already encoding joins that encode rather than starting a second one |
| `pinImageUrls` | `(ids: string[]) => void` | Pin sticky-window ids against data-URL LRU eviction; prioritizes their warm queue. Only the first `BLOB_URL_PIN_CAP` (24) ids are protected — callers pass focus-first, and `nearbyMessageImageIds` never returns more than that |
| `warmProgress` | `() => { pending, active, done, total, pct, busy }` | Full background warm wave (viewer status) |
| `warmFocusProgress` | `() => { pending, active, done, total, pct, busy }` | Selection-focus warm only — mint progress toast |
| `prioritizeWarmFocus` | `(ids: string[]) => void` | Move these ids to the front of the encode queue and scope `warmFocusProgress` to them. Priority only — nothing else is parked |
| `clearWarmFocus` | `() => void` | End the selection-scoped progress readout |
| `refPreviewUrl` | `() => string` | Reference-image preview `src` |
| `vibePreviewUrl` | `() => string` | Vibe-image preview `src` |
| `VERSION` | `string` | Not read by the UI; kept for diagnostics |
| `debug` / `clearDebug` | `() => any` | Not read by the UI |
| `openTagStudio` | `(card) => Promise<void>` | Shot-tag 도화지. Overlay only — `openCardTagEdit` owns `showContainer` / `hideContainer` like the old modal |
| `closeTagStudio` | `() => void` | Dismiss the overlay. `closeCardTagEdit` calls this so the container pair still closes |
| `openCharacterCommandEdit` | `(opts) => void` | Additive. Character-form LLM 명령수정 overlay |
| `openImagePeek` | `(src) => void` | Additive. Centered image overlay; does not close parent modals |

> **Host HTML image URLs must be `data:image/...`.** SafeDOM sanitizes `img.src`.
> The fullscreen inspector instead clones the existing host `img` through
> `SafeElement.cloneNode(false)`, preserving Risu's resolved source without
> reading image files, encoding base64, or creating Blob URLs. Both the image
> and controls live in the host document; settings' iframe is never opened.
> Close removes/releases only the clone. A missing host image shows an error.
> Cast names resolve separately into a reserved two-row, 72px chip area.
> Cast lookup reads only the current Risu character's roster and the shared
> global roster, never the all-character directory or another bot's roster.
> The floating viewer mounts without loading the gallery or rehashing chat
> messages. Its position index stays lazy; initial placement and large scroll
> jumps use binary position lookup, then only the adjacent three bubbles are
> considered for images. A local miss preserves the selected image without
> changing its DOM; it never triggers a wider image search. Switching chats
> still clears the previous chat's image.
> Neighboring bubble snapshots refresh only when their content or layout size changes.
> Inspect 태그/재생성 and the message/floating ⚛️/🔃 buttons share
> `omniMessageAction`. Inspect resolves the image's owning message from saved
> shot tokens or verified metadata, then passes its full text and message ID.
> It never falls back to the last selected message or a DOM position.
> The image-file route remains available to other callers.
>
> **Listing rows carry no `image_url`.** `/v1/gallery`, `/v1/gallery/explore`
> and job-result cards omit the key (2.5.33). The UI resolves a display URL from
> the sync cache (`resolveImageUrl`) at paint time and warms only its visible
> window; the cache is the single owner of every data URL. Copying one onto a
> row (`card.image_url = …`) is a build-time error because `t.gallery` rows live
> for the session, so the copy outlived its eviction and the 64MB budget bounded
> nothing. Single-card responses (`/v1/cards/:id`, reroll, studio-commit) still
> carry `image_url` for the modal that asked.
>
> Explorer thumbs: the grid paints from `resolveImageUrl` and fills in via
> `warmImages` / `onWarmProgress`. While the explorer panel is open, warm progress must still
> reapply `src` on `.explorer-card img` (build patch); otherwise freshly generated
> cards stay on the broken-image icon until a full panel remount.
>
> Every surface shares one encode budget, so an explorer folder full of cold
> thumbs and the selected bubble's shots compete for the same slots. That is why
> the inline paint calls `prioritizeWarmFocus` — it is the only thing that decides
> which of them the user sees first.
>
> Style presets may carry optional `cfg_scale` / `cfg_rescale` (empty → NAI
> model defaults). Per-preset vibe is a device-local upload like NAI vibe
> (`POST /v1/nai/vibe` with `preset_id`) stores the PNG only — no encode on
> upload. `encode-vibe` runs at generate time when that preset is used on a
> V4/V3 model, with `api_keys_v4` (then legacy `api_key`). JSON export does
> not embed vibe bytes. Per-preset **look** shots (`look_hash`) are picker
> previews in the char-ref module; they are never sent as vibe/director.

## 2. Other globals the UI reads

Supplied by `src/bridge/ui-globals.ts`. The UI degrades gracefully if a method is
missing, which historically hid bugs — so we publish the full surface.

| Global | Purpose |
|---|---|
| `__INLAY_VIEWER_CORE__` | overlay/pin geometry, gallery ordering, DOM↔API message matching; sticky always-image size via `resolveStickyThumbPct` / `stickyThumbBoxFromPct` (hide = 0% — 상시 off, tap-접기, or settings/shot/char editor; close restores from 접기 flag) + `fitBoxInside` against NAI w×h; overlay toggle OFF keeps sync alive and parks via 0% thumb + off-screen pin (avoids hideStickyMarker thrash); with 말풍선 삽화 ON, `stickySegmentForInlineChat` picks the shot nearest the pointer for sticky activation; sticky thumb HTML/shell use transparent backgrounds (no opaque letterbox bars); `claimStickyMarkerByCardId` reuses a still-mounted pin on partial card-set swaps so sticky pins do not duplicate |
| `__INLAY_LLM__` | provider list, endpoint defaults, model placeholders |
| `__INLAY_LORE_EXTRA__` | `lb-xnai.lb.extra` lorebook trimming |
| `__INLAY_LORE_FILTER__` | character-lore whitelist helpers (`filterLoreEntriesBySelected`, catalog) |
| `__INLAY_STYLE_PRESETS__` | style-preset parse/export: card.json `character_book` + Risu `lorebook_export` (`type: risu`) |
| `__INLAY_EXPLORER__` | explorer multi-select state machine |

The UI also sets `globalThis.INLAY_NEXUS_RUNTIME` to its own state object, and
requires the host `globalThis.risuai`.

## 3. Routes

`GET` unless noted. Auth: `Authorization: Bearer <token>` or `X-Inlay-Nexus-Token`,
skipped for health/debug.

### Health
| Route | Response |
|---|---|
| `/v1/health`, `/healthz`, `/readyz` | `{ health: { version, storage, … } }` |

### Settings
| Route | Body → Response |
|---|---|
| `/v1/settings` | `{ settings }` |
| `PUT /v1/settings` | partial `{card?, llm?, llm_roles?, nai?}` → `{ settings }` |
| `POST /v1/settings/update` | alias of the above |
| `/v1/settings/export` | `{ json }` — removes API keys (including NAI key lists and role keys), the entire `service_account_json`, private keys and authentication tokens recursively. Embeds the sanitized prompts pack as top-level `prompts: { [key]: text }` (same shape as `GET /v1/prompts/export`). Import preserves credentials already registered on the receiving device. |
| `GET /v1/backup/full-export` / `POST /v1/backup/full-import {json}` | 디버그 → 백업. `{type:"omni-nexus-full-backup", version, plugin, exported_at, warning, settings, prompts, settings_presets, command_presets, tts, sound}` **with every API key** — the only export that is not sanitized (the file says not to share it). Import restores each part the file has, keys included, and keeps a `settings_backup`; a file of another type is refused (`bad_file`). Lists and images (gallery, characters, voices, BGM/effects, glossary) are not in it. |
| `POST /v1/settings/import` | `{ json }` — a top-level `prompts` map is restored first (known pack keys only), then the settings merge runs without it, so prompt text never enters the live config |
| `POST /v1/settings/reset` | `{}` → `{ settings }`; applies the recommended pack; **keeps API keys, window pin, card presets**; then `POST /v1/prompts/reset-defaults` `{ keep_author_note: true }` |
| `/v1/settings-presets` | `{ items, appliedId }`; dashboard user presets and 12 editable examples |
| `POST /v1/settings-presets/save` | `{ id?, copy_from?, name, description?, capture?, prompts?, comic_author_note? }`; capture current general settings, or edit an existing snapshot with `capture:false`; `copy_from` creates a separate copy of the saved snapshot |
| `POST /v1/settings-presets/import` | `{ json, name? }`; accepts a preset or full settings export; saves without applying, excludes styles/connections and non-note prompts |
| `/v1/settings-presets/export?id=…` | `{ json, name }`; portable general settings + three prompt notes and `card.comic_author_note` |
| `POST /v1/settings-presets/apply` | `{ id }`; applies general settings and four notes, resets other system prompts, preserves current style presets/selection/tags and connection credentials |
| `POST /v1/settings-presets/delete` | `{ id }`; removes saved preset or hides an example; does not alter live settings |

The dashboard exposes one preset selector with `적용`, followed by five visible buttons in order: `새로 만들기`, `이름 내용 편집`, `JSON 내보내기`, `JSON 가져오기`, `프리셋 삭제`. Creating opens a name dialog; only its Save captures current general settings and all four notes after flushing pending edits. Editing changes the selected snapshot's name, description and notes. There is no separate overwrite control or hidden management menu; applying remains a separate action.

The UI guards writes with a `settingsWriteGen` counter and merges pending patches,
so out-of-order responses are discarded client-side. The backend just answers.

### Prompts
The editor list excludes retired `char_looks`, `autotag` and `asset_tags_inject`. Existing stored values remain available through per-key reads and full-pack export; they are not injected into generation requests.

`/v1/prompts` → `{ prompts: [{key, text}] }` · `/v1/prompts/:key` ·
`PUT /v1/prompts/:key` `{text}` · `POST /v1/prompts/:key/reset` ·
`GET /v1/prompts/export` → `{ version, prompts: { [key]: text } }` ·
`POST /v1/prompts/import` `{ json | prompts }` ·
`POST /v1/prompts/reset-defaults` `{ keep_author_note?: true }` (default keeps
`author_note`, `asset_author_note`, `global_author_note`; resets every other pack key).

The frozen UI prompts tab has pack-level toolbar buttons (reset defaults except
author note, export/import all JSON) and per-prompt JSON export/import beside
save/reset — asserted build patches in `vite.config.ts`. Reset (single and pack)
asks `globalThis.confirm` first.

`card.natural_base` is a string mode: `off` | `short` | `detailed` | `supplement`
(legacy booleans migrate in `schema.ts`). The dashboard control is a `<select>`
patched in at build time (was a checkbox). Beside it: `card.v5_natural_lang`
(`en` | `ja`) for V5 shots only, and `card.nai_use_coords` (default on).
Coords apply only with 2+ complete 0–1 pairs; if any two characters share a
spot, `use_coords` stays off for that shot.
Card settings → 생성 옵션 puts eight toggles in one grid: coords,
`card.nai5_first` (LLM한테 NAI V4, V5 선택권주기; simple→V4, dynamic→V5),
`card.nai5_only` (무조건 NAI V5한테만 요청하기; wins over first + model tab),
`card.nai5_speech` (NAI5 대사삽입), `card.auto_aspect` (자동 비율 조절),
solo, costume, no humans. Off `nai5_first` uses the model-tab model for
every shot. Dashboard save keeps the stored flags when those checkboxes
are absent.
Tag studio (샷 태그 수정) reads model / size / sampler from the image NAI
metadata (`GET /v1/cards/:id/nai-prompt`). Dropping a PNG/WebP onto the
canvas uses `POST /v1/cards/nai-from-image` `{ image_data_url }` (same
payload, no card write). Unmatched char names stay C1/C2/C3. V4.5 / V5 and 가로·세로·정사각
override that scene on generate. Metadata with a non-0.5 character center
uses manual coordinates, while `card.studio_coords_visible` (default on) restores
the last 좌표보기 visibility across opens and image imports. Hiding it preserves
the generation centers. `card.studio_coord_mode` defaults to `image` (follow
metadata until a user choice); selecting AI 좌표 or 좌표보기 saves `ai` or
`manual`, which takes precedence on subsequent opens and image imports.
AI 좌표 sends `use_coords: false`. `card.studio_seed_lock`
(default off) keeps the 고정 켬 toggle across studio opens.
`card.studio_folds` is `{ [sectionId]: true }` for collapsed tag-studio
sections (`preset`, `post`, `gset`, `llm`, `llmPeek`, `ap`, `po`, `costume`,
`xy`, `gs`). Missing keys stay open.

Settings nav tab `comic_gen` (만화 생성, next to 생성 옵션) is
`card.comic_gen` `off` | `on` (default `off`). Off leaves first-tagger + NAI
identical to today. On lets the tagger emit `kind: comic` with `line` (start /
pin, same as illustration) and `comic_line_end` (inclusive prose end). Slots
are people/text boxes, not panels. Comic generation ignores
`card.character_max` and keeps up to 6 slots (NAI caption ceiling).
`card.comic_llm_batch` is `once` | `per_shot` | `with_main`
(default `once`). All three apply slot `wear_state` the same way as
illustration (`clothed`/`torn`/`topless`/`bottomless`/`nude`/`completely`;
omit inherits). `with_main` asks the first tagger for nested `comic_page`
(same layout JSON: koma/location/coords/layout/slots). Missing pages still call the
comic LLM. `once` / `per_shot` keep a separate comic LLM and do not ask the
main tagger for panel layout. `card.comic_schedule` is `overlap` | `wait_taggers` (default
`overlap`). `card.comic_gen_ratio` is 0–100 (default `50`): share of this
message's shots that may be `kind: comic`. Extra comic shots become
illustration. `card.comic_max_pages` is kept for old saves (0 pages →
ratio 0). `card.comic_coords` is `ai_choice` | `llm` | `position` (default
`llm`). `card.comic_aspect` is `llm` | `landscape` | `portrait` | `square`
(default `llm`): comic shots use the tagger canvas, or lock 1216×832 /
832×1216 / 1024×1024. Spinner and NAI size follow that lock even when
`auto_aspect` is off. Illustration shots still use the gen-option auto-aspect
toggle: off means NAI tab W×H for both the spinner (`pending_inline` width/height)
and the canvas; on means the tagger aspect trio. Empty comic NAI overrides (`comic_steps`, `comic_sampler`,
`comic_cfg_scale`, `comic_cfg_rescale`) fall back to the existing NAI tab +
style preset. `card.comic_prompt_prefix` / `comic_prompt_suffix` wrap the
comic main like the gen-option fixed prompts. Legacy `comic_prompt` copies
into prefix when prefix is absent; `comic_uc` is no longer shown.
Comic main uses plain `Nkoma`. Upperbody cut bases use bare `upperbody`, and
parsing unwraps legacy `2::upperbody::` (also `upper_body` / `upper body`).
Other cut-kind emphasis is unchanged.
Generation options expose `nx-location-tag-weight` (“장소태그 강조 조절”) for
`card.location_tag_weight` (default 1, range 0–5, decimals accepted). One leaves
location tags unchanged; other values wrap the complete location in one flat
`N::tags::` group in illustration and comic main prompts. Empty locations stay
empty, and shot/session location metadata remains unweighted.
`card.comic_author_note` is tone/world for the comic LLM, not an artist
stack. Comic pages always use V5. Dashboard/tab save keeps stored comic
fields when those controls are absent (`Ct()` + `assertOnce`).

`card.persist_chat_images` (boolean, default `true`) is the dashboard
toggle **생성완료 시 채팅에 박제**. Omni Nexus finishes a job by baking
shots into the chat. `card.inline_chat_images` (default `true`) is only
the mid-job spinner/photo stack, not a stay-on-select overlay. `card.persist_chat_images_folded`
(boolean, default `false`) is **박제이미지 접혀있는게 기본** — the display
module checkbox starts `checked` (top peek, animated clip — the image is not hidden). When persist is on, finished shots stay inline during the job and are written
into the saved Risu message **once the job is done**, at the same `line` / `inline_chat_text_side`
as inline inject, using `[[@inray::<cardId>::<inxshot_name>]]` (gallery
bytes, not a second asset). The `inlay-inray-display` module (`editdisplay`)
turns the token into a centered `<img src="{{raw::<inxshot_name>}}">`
(Risu official path CBS) plus a hover fullscreen chip that
opens the same inspect sheet as triple-tap / hold. After writing tokens
the plugin bounces the gallery module on `enabledModules` (or a host
refresh helper) so CBS sees the new name without a manual asset-list
reload — bounce and `setChatToIndex` share one scroll-hold session that pins
`scrollTop` every frame across the remount, reserves bake-box aspect from the
card size, and waits for image layout. Tag (`force`)
strips those tokens first. The refresh chip no-ops when the bubble already has a bake wrap or
`[[@inray]]` token. Otherwise it drops plugin inline frames only. A persist reroll rewrites
`[[@inray::prev::inxshot_…]]` to the new card id / asset name and does not
overlay an inline photo on the bake wrap. Ready inline photos are skipped only after that
card's bake token (or display wrapper) is already on the bubble; pending
spinners still are. Message `content_hash` (`ye`) hashes `proseForHash`
(tokens stripped). Bake remount no longer holds chat scroll
(`__INLAY_SCROLL_HOLD__` is a pass-through).

Dashboard also has `card.toast_anchor` (`tl` | `bl` | `tr` | `br` | `tc`,
default `tc`) for progress / selection / host / attach toasts, and
`card.image_done_sound` (default `false`) plays a short sound once per completed
image-generation job. Enabling it primes Web Audio against browser autoplay
rules. `card.inline_chat_text_side` (`before` | `after`, default `before`) puts the
inline spinner/photo before the matched line text or after it. Already-mounted
frames stay put; the next inject or refresh uses the new side.
`card.inline_chat_dom_radius` is unused for neighbour stamping. Selecting a
message paints chips/fans only — it does not stamp a spinner or overlay
photo. The spinner/photo stack is injected when a tag/generate job has
`pending_inline` for that bubble (or an explicit restamp). After the job
completes, persist bakes `[[@inray]]` tokens and the overlay is not
re-attached on later clicks. Message-body chips are off; tag/regen sit on
the baked image overlay.
`card.scroll_hold` may still exist in saved settings but is not read.
`card.stream_scroll_hold` (default `false`, dashboard toggle under 스크롤 붙잡기):
while a reply streams, the reader's place is marked when their scrolling stops
(the bottom, or the paragraph/picture at the top), never per chunk; when the reply
ends and Risu draws it whole, the view goes back there for up to two seconds,
until the reader moves. A reply output only once (not streamed) is left alone.
Newest-at-bottom leaves Risu autoscroll alone.
Scroll-end sticky activate is one scheduler (`nxScheduleStickyScrollSnap`);
sticky thumb innerHTML is `data:image` only (`composeStickyV2ThumbHtml` — blob
becomes a transparent placeholder, not `src=""`).
Canonical inline frames are append-only for the lifetime of a Risu message DOM:
the spinner keeps the layout height. A photo swap decodes into a hidden A/B
cell, then drops the unused sibling. SafeDOM cannot mutate an image `src`, so a
hidden cell receives its child through `setInnerHTML`. Runtime metadata is
mirrored onto readable `x-inlay-inline-*` attributes. Re-clicking an intact
selected message is a no-op. Leaving the photo window removes that bubble's
A/B cell nodes; leaving the spinner window keeps the frame. Kept bubbles
are not restored or reloaded. Reroll / tag-studio save drops that shot's
unused A/B cell and swaps only that wrap.
A tag action alone
removes that bubble's spinner frames and photo cells, then restamps after the
tagger finishes; reroll/regeneration retargets the stable shot slot in place. Frame keys include the API message index as well as
session and content hash, so two identical message texts do not share clears or
image subscriptions. Injection locks use session + API message index without
the mutable content hash, while owner generations serialize both metadata and
photo writes so an older subscription cannot repaint a rerolled frame. Placement
keeps one card per stable shot slot (line is only the fallback when no shot index
exists), so distinct shots may share a paragraph without collapsing. If a legacy
or raced DOM already contains repeated wrappers for one slot, the runtime keeps
the desired card's wrapper and removes only the proven duplicates.
`card.image_press_inspect` (`off` | `hold` | `two` | `three` | `both`, default `hold`)
for enlarge on inline/sticky shots. `two` is a fast double-tap on the same
shot (saved `two` / `double-tap` normalize here). `three` is a fast triple-tap
(`triple` / `triple-tap`). `hold` is a long press. `both` is hold plus double-tap. On plugin boot and the first enter of a chat session,
an attach toast reads `인레이 넥서스 조각 불러오는중..` until chips and shots
land, or 10 seconds, whichever is first. Later message clicks do not raise it.
Dashboard also has `card.nai4_fallback`
and `card.inline_msg_actions` as a 3-way select: `off` (사용안함),
`legacy` (편의성, 오류율 있음 — DIV hosts),
`compat` (호환성 — body tags `p`/`li`/`h*`/`blockquote` as hosts).
Both modes put the top bar before the first child of the content parent
and the bottom bar after the last child (`msgActionBarPlace`), when that
parent is inside the bubble. Neither mode removes mounted inline frames. Saved checkbox `true`
migrates to `compat`. Same neighbor rule as `inline_chat_images`.
Chips still use SafeDOM `H()` (not `insertAdjacentHTML`, not
bubble-root `prepend`). They mount only when the bubble role normalizes
to `char` and the LBDATA-stripped body is at least 20 non-whitespace
characters (`shouldMountMsgActions`). The top bar needs 600
(`msgActionWantedEnds`); the bottom bar still uses 20 and only when the
bubble has two hosts. User / unresolved / short bodies
drop existing bars. Chip rows and shot wraps are skipped when
collecting hosts (`isInlayPaintHost`). Each bubble keeps at most one
top bar and one bottom bar (`x-inlay-msg-end`); overlapping paints
drop extras. If a header vanishes after `legacy`, use
`POST /v1/chat/restore-chrome`. The route stays, but 2.5 dropped its dashboard
button in favour of 2.4 데이터 이전 (see Storage migration).
Chip labels are `태그`, `재생성`, `🟥`, `👨‍👩‍👧‍👦`, `📚`, `🔃`. Kinds stay
`tag` / `regen` / `stop` / `char` / `preset` / `refresh`.
`card.inline_msg_fan` (checkbox, default off) is independent of that
select. When on, a boxed row `⚛️` `🔃` `🟥` `👨‍👩‍👧‍👦` `📚`
(`tag` / `regen` / `stop` / `char` / `preset`, no refresh, no opener)
is appended to `.chattext` on character bubbles that pass
`shouldMountMsgActions`, including unselected ones already in the DOM.
The chip rows stay as they are.
`card.inline_msg_fan_folded` (대시보드 「바로가기툴 접어두기」, default off) folds
that row to `🟪`: the display regex puts a label with a hidden checkbox first,
and CSS `:has()` shows the seven only while it is checked, so the browser opens
it with no plugin round trip; Risu drawing the message again folds it again.
Folded, the row keeps its box, so it is one height in every state. Its buttons
are 34 px, so `🟪`, the seven and `🔢`'s panel share one line in a phone's chat.
`card.floating_tag_bar` (대시보드 「플로팅 태그」, default off) puts the same seven
on a fixed `🟪` at the chat screen's right edge (src/image-ui/tag-float.ts (2.0.0에서 지움)).
They slide out from behind it to the left, and back in, as 옴니 뷰어 태그's row
slides from its edge. They run through `__OMNI_MESSAGE_ACTION__` on the newest
reply at the chat's bottom,
else the reply in the middle of the screen. Its `🔢`, and 옴니 뷰어 태그's, open
`− + 1~3 − +` and step the counts through `__OMNI_IMAGE_COUNTS__` (the chat's own
serialized write) instead of opening 생성 옵션.
The three floating windows sit between 옴니 뷰어 (z-index 45) and Omni's own windows.
They are the floating viewer (940), `🟪` (950) and the TTS·BGM window (970, toast 980).
Omni's settings is Risu's plugin frame (1000), and the windows that open in it stand
there too. 크게보기 is 100001. These cover the floating windows, so nothing hides or
restores them when settings opens or closes, and nothing polls for that. Under such a
window they stay drawn and take no press, scan or tick (`__OMNI_TTS_HOST_BLOCKED__`).
They hide only where there is no chat to float over: when the page is going, or when
Risu has drawn its own settings in place of the chat screen (`__OMNI_HOST_GONE__`).
The sixth chip is `refresh` (`🔃`). It abandons inline frames on that DOM
bubble and restamps from linked cards / pending spinners. It does not unlink
hashes and does not start a tagger job.
The character chip POSTs the selected DOM message to
`/v1/characters/triggered` with the same session / unified / source ids as
`/v1/jobs/create`. That route uses the tagger roster (`rosterForSession` +
alias absorb) then `matchCharactersInText`, so the picker lists exactly the
rows the main tagger would inject as "Characters in this message". Duplicate
names carry a 글로벌/채팅 suffix. The chosen row opens the existing character
editor.
On listener rebind, stale action bars from the previous plugin instance are
removed before new listeners attach. The preset chip opens the settings shell
(`At()`) on `style_presets`. `At()` paints cached controls while `showContainer`
and host-overlay cleanup run; if `#nx-shell`
never lands after retries, it `hideContainer`s unless another modal owns the iframe.
The close watchdog (`armSettingsCloseWatch`, 4×500ms without `#nx-shell`) is
armed only once the shell has painted — armed earlier it raced the host
roundtrips before `P()` and closed a settings shell that had not opened yet. The
character catalog (`ia()` → `getDatabase`) loads in the background even on first
open. Its late result updates only scope choices, with guards for closed or
changed UI; it does not repaint editable settings. Session author notes mount a
cancellable loading dialog before reading chat scope or saved note fields.
Closing that dialog prevents a late response from reopening it or saving empty fields.
New chat / first open / reply waits 1s then selects the bubble nearest the
current pointer (`provisional`, no auto-gen). A real click in that window
cancels the timer. Listener binding also requests an immediate repaint on an
independent timer, leaving the boot timer intact; if required messages/settings
are not ready, it schedules one delayed bind retry.
`card.preset_from_image_filter` (boolean, default `true`) keeps artist/quality tags when loading a style preset from an image; off dumps the meta main but still strips 1girl/1boy/solo so the person-tag injector stays in charge.
Style presets may set `steps`, `sampler`, `scheduler`, `model_family` (`v4`|`v5`).
Empty `sampler` uses the Models-tab sampler for that family. The preset
sampler list matches Models (Euler Ancestral … DPM++ SDE).
`card.secondary_preset_id` is the green 2nd-priority preset.
`card.command_presets` is `{id, name, cmd, cmd_post?}[]` for the shot-studio LLM command bar (default `[]`).
`GET /v1/nai/quota` returns `{ keys: [{ family, suffix, ok, fixed, purchased, total, opus,
v5_usage?, extra?, error? }] }`. Same token on V5 and V4 is one row with
`family` `v5/v4`. `v5_usage.pct` is NovelAI `usage.percent` when present
(can exceed 100); otherwise remaining/max. `usage.percent` is not also in
`extra`. `v5_usage` / `extra` are omitted when empty.
Anlas comes from `GET https://image.novelai.net/user/subscription`
(`trainingStepsLeft`). Optional `GET …/user/data` (or `…/user/priority` if data
fails) fills V5 usage from `maxPriorityActions`. The old `api.novelai.net`
user host returns HTTP 400 for third-party callers (July 2026 move).
`nai.api_keys_v5` / `nai.api_keys_v4` are extra tokens (legacy `api_key` still works).
`nai.sampler_v5` / `nai.sampler_v4` and `nai.steps_v5` / `nai.steps_v4` are
per-family sampler + steps (Models NAI5/NAI4 panes). Legacy `sampler` /
`steps` stay as the active-tab mirror and migrate into both families when
the per-family keys are missing. Sampler UI is labeled 샘플러 and only
offers Euler Ancestral, Euler, DPM++ 2S Ancestral, DPM++ 2M SDE, DPM++ 2M,
DPM++ SDE. Style-preset `steps` / `sampler` / `scheduler` override when set.
`nai.model_v5` / `nai.model_v4` preserve each family's model selection when
switching tabs or returning from ComfyUI. `nai.effort_v5` defaults to `high`;
`medium` applies only to V5 Full and requests the distilled Medium model with
fixed 14 steps and Euler Ancestral. Its request omits custom undesired content
and CFG rescale. ComfyUI-only saves must leave all NAI fields untouched.
Dashboard `#nx-userinfo-persona-only` (`card.user_info_persona_only`, default off) keeps
only the global character answering to the selected Risu persona's name in every
tagging roster (name, then name share, then alias); its tile shows `.nx-persona`.
생성 옵션 `#nx-gen-effort-v5` is a second control for the same `nai.effort_v5`,
saved on change, shown only with V5 Full on the NAI backend.
Shot Tag Studio reads Medium from the image model id or the official V5 Source
hashes `70AB5786` / `93F4BD30`; 14 steps alone never imply Medium. The compact
Effort selector sits beside the seed for V5 Full, including image-value mode,
and is hidden for V4 or an original Curated model in image-value mode. Medium
locks displayed Steps/sampler/rescale while preserving the editable High values
for switching back. Redundant preset/person-count/character status badges are
removed. The canvas readout only shows zoom and coordinates in a small translucent
box. The coordinate toolbar and its buttons use the same 8px corner radius.

`card.asset_nai_tags` is a string mode: `off` | `inline` | `prepass`
(legacy `true` / `prepass_vision` → `prepass`, `false` → `off`). Card
settings places a `<select>` under the solo/costume row (asserted vendor
patch); dashboard checkbox was removed. `prepass` uses a slim looks LLM
when the asset has NovelAI meta. No meta → autotag LLM + lore as
reference (pixels win).
`card.person_tag_weight` is `0`–`5` (default `3`): NAI emphasis on Inlay
person-count tags (`0` = plain `1girl, 1boy`; `N` = `N::1girl, 1boy::`). Card
settings packs Include Max, person_tag_weight, person_tag_mode, lore_extra, and
natural_base in one auto-fit row (asserted vendor patch).

`card.person_tag_solo` (boolean, default `false`): when the shot has exactly one
character, put `solo` instead of `1girl`/`1boy` (still emphasized by weight).
Also applies when `person_tag_mode` is `off`. UI replaces the unused Preprocessing
checkbox (asserted vendor patch). `card.preprocessing` is controlled in the dashboard as 전처리(저능력 모델용). It runs one extra main-model request for factual L-numbered scene notes before final tagging; numeric image limits are resolved before CBS cleanup, including legacy saved templates. The original message is retained and the draft is subordinate to tagging rules and author notes.

`card.costume` (boolean, default `false`): when on, the main tagger receives each
character's `costumes[]` catalog (name[index], note, short attire). A character
+ wardrobe pair (`new_costumes`, `new_characters[].costumes`, or a shot
`costume` object / name+attire) is registered and worn on shots that omit a
pick; an explicit `characters[].costume` still wins. When off, generation still
resolves missing picks to the roster current costume.
Asset `char_looks` always may populate `costumes[]` regardless of this toggle.
Card-settings checkbox sits in a `checks-grid` of `toggle-row`s with
person_tag_solo (same UX as dashboard toggles). Character tab and chip edit
popup use a costume name+arrow combobox (no field labels; placeholder only).

`card.focus_character` is `off` | `female` | `male` | `auto` (default `off`).
Card settings shows a row under 에셋 NAI 태그 (asserted vendor patch):
`focus_character` select, `card.focus_weight` (`0`–`5`, one decimal, default `2`), and
`card.focus_prompt` (`default` | `strong` | `always` | `manual`, default
`default`). When not `off`, the tagger may set optional shot `focus` (one or
more of `1`…`character_max` / `charN`, e.g. `[1,2]`) unless prompt mode is
`manual`. Generation appends out of frame to non-focus captions: weight `2`–`5`
→ `N::out of frame::`, weight `0`–`1` → bare `out of frame`. Prompt modes:
`default` optional, `strong` prefer often, `always` required every shot,
`manual` skips LLM focus and applies out of frame by gender when mode is
female/male (non-matching cast). Empty/invalid focus → no effect (LLM modes).
Shot `focus` is stored on card meta so nai reroll / regen re-applies out of
frame the same way as other shot fields.

`card.char_ref_mode` is `off` | `vibe` | `image` (default `off`); with
`char_ref_strength` in `0.01`–`5` and `char_ref_fidelity` in `0.01`–`1` (defaults `0.6` / `1`).
When mode is `image`, `char_ref_image_type` is `character` | `style` |
`character&style` (default `character&style`), and three more that only V5 knows:
`character_mainoutfit` and `character&style_anyoutfit` ("Prefer same outfit" on / off) and
`costume` (Outfit: the clothes alone). `src/domain/nai/reference.ts` says what each model is sent:
V4.5 its three plain types, Strength to 1 and Fidelity, padded onto one of three canvases; V5 all six,
Strength to 5, no Fidelity, cut to about a megapixel. `image` works on V4.5 and V5; `vibe` on V4.5 alone
(V5 has no vibe transfer).
Both type settings (`card.char_ref_image_type`, `nai.image_reference_type`) may also hold `style+costume`:
the clothes and the art style without the person, sent as the same picture twice (Style and Outfit; on V4.5
Style alone). The 2.0 window shows the type as three toggles (인물 · 옷 · 그림체, never none); the mapping is
`referenceParts` / `referenceTypeOf` in `src/domain/nai/reference.ts`. The 1.x select does not list that value.

Per character and per costume (2.0 window, 캐릭터 시트): a character may carry `ref_use: 'off'` (never drawn
after a reference) and `ref_strength` (`0.01`–`5`, their own Strength; a vibe stops at 1). A costume may carry
`image_hash` (its own picture, 대표 그림, stored like a reference picture but up to 832 wide) and `ref_use`:
`''` the character's reference picture, `own` this costume's picture (the character's when it has none), `off`
none. `charRefChoice` (`src/services/nai-assets.ts`) resolves them per shot from the costume the shot names.
A save that does not send these keys keeps them (costumes are matched by name); sent empty they clear.
`POST /v1/characters/costume-image` (`character_id`, `scope`, `costume` index or name) takes `image_b64`,
`generate` or `clear`; `POST /v1/characters/ref` takes `generate` too. A generated one is a full-body shot
(`framing: 'reference'` of `/v1/characters/preview-shot`: 832×1216, standing, plain background) in that costume.
`off` is labeled `안함` and is a hard off: no per-character reference is sent.
Dashboard controls sit beside 이미지 모서리 (asserted vendor patch). Per-character
bytes live in a Risu module (`inlay.char_ref`, asset names `inxref_<hash>.webp`)
via `POST /v1/characters/ref`. Uploads are resized (max width 400, aspect kept)
and stored as webp quality 0.8 when the host can encode it; otherwise PNG or the
original bytes. The roster row keeps only `ref_hash`; the Risu module asset tuple
keeps the exact path returned by `saveAsset`. A same-hash upload reuses a
readable tuple, but replaces a stale tuple after the new path passes readback.
`POST /v1/characters/ref/hydrate` reads the requested bot/global roster (all
rosters only when no scope/session is supplied). It refreshes the image-module
index on a path miss, seeds any empty
ref slot from a name-triggered Risu asset (WebP into the module, roster
`ref_hash` only), and fills `ref_preview_url` when the character tab, edit
popup, or 새로고침 runs — not at boot. Lorebook import-fill, asset looks
prepass, and tagged roster merges call the same seed. Generation reseeds the
shot cast when mode is `vibe` or `image`. Existing hashes are never overwritten. `POST /v1/characters/ref/reset` clears every hash, leftover IDB
`char_ref_*` rows, and module `inxref_*` assets.
`POST /v1/chat/restore-chrome` remounts PocketRisu chat cards so the
header name and avatar HTML are painted again. It does not delete or
replace stored image files.
Character list rows may include `ref_hash` / `ref_configured` / `ref_preview_url`.
For V4.5 shots, only explicit `vibe` or `image` attach a stored ref. `off`
and unknown values send none.
Every available shot-character ref is collected; there is no fixed count cap.
V5 and other models skip per-character ref/vibe preparation. Generation loads
each shot character's ref by that row's scope+id (session and global tabs do not
share hashes). Empty slots seed from a name/alias-triggered Risu asset first;
an existing hash is never overwritten.
The tagger skips `inxref_` assets so stored refs are not reused as look files.

`card.fixed_prompt_prefix` / `card.fixed_prompt_suffix` (strings, default `""`,
max 8000 chars each): always wrapped around the assembled positive after
person-count tags and before NAI quality tags. Card settings → 생성 옵션 shows a
2-column pair of textareas, a dedicated save button, plus JSON export/import
(`{ fixed_prompt_prefix, fixed_prompt_suffix }`).

`card.llm_reverse_bar` (`"off"` | `"memo"` | `"authority"` — shipped packs
default `"authority"`, a missing key migrates to `"off"`; legacy `true`
migrates to `"authority"`) and `card.llm_tag_cal` (boolean,
default `false`) sit next to JSON retry. Reverse-bar is an option bar mirroring
the 4.5.1 jb toggle: `memo` applies the Freya set (`memo_jailbreak` /
`memo_prefill` / `memo_prefill_user` — the method used through 4.4.0);
`authority` applies the fake supervisor-approval set (`jailbreak` / `prefill` /
`prefill_user`, no prefill_user turns — reintroduced from illustration 3).
Legacy `client_direction` and `client_focus` values are ignored. Tag-cal appends a mid-tag
`%%` instruction and strips `%` then restores `wfsn`→`nsfw` on the reply.

`card.stream_keywords_enabled` (boolean, default `false`) is the dashboard
toggle for mid-stream keyword gen. `card.stream_keywords` is still the needle
box (empty = off). Missing toggle on old saves becomes `true` when the box
already has a usable needle (≥3 chars). Independent of `card.execute` and
`card.auto_gen_on_reply`. `card.execute === "manual"` still blocks gen when
the user clicks a bubble; reply auto-gen and stream-keyword gen do not.

The dashboard places `글자수 제한 [500] 자 이하` and the right-aligned
`nx-auto-gen-char-limit-on` toggle on one row below 응답 후 자동 생성. The numeric
input is `nx-auto-gen-char-limit`. They persist as
`card.auto_gen_char_limit_enabled` (default `false`, including old saves) and
`card.auto_gen_char_limit` (nonnegative integer, default `500`). When enabled,
committed-reply auto-generation skips body lengths **at or below** the limit;
500 skips 500 and allows 501. Counting excludes whitespace and LBDATA blocks,
and the existing 30-character floor still applies. The latest limit is checked
again after host and busy-message awaits. Manual and stream-keyword generation
retain their existing behavior. The asserted settings-save patch collects both
fields; `tabHtml` restores their saved values because the frozen UI lacks them.

### LLM role profiles (`settings.llm` + `settings.llm_roles`)

`settings.llm` remains the **메인 태깅** profile (key name unchanged — no
migration). Secondary roles live under `settings.llm_roles`:

| Role id | Used for | Default |
|---|---|---|
| `autotag` | vision autotag (character chips / models) | `follow_main: true` |
| `asset_char` | asset NAI looks prepass (`char_looks`) | `follow_main: true` |

`resolveLlmRole(settings, role)` (`src/domain/llm/roles.ts`): `main` →
`settings.llm`; otherwise `follow_main` (or missing role) → `settings.llm`;
own profile → role fields only (no merge with main). Command rewrite /
preprocess / unscoped model test stay on main. A stored legacy `curator` blob
is dropped by normalization and resolves to main.

GET settings blanks each role's `api_key` / `service_account_json` and sets
`api_key_configured` / `service_account_configured` like the main LLM.
Export still redacts `api_key` recursively (including under `llm_roles`).

Vertex uses `https://aiplatform.googleapis.com` for region `global`; regional
hosts keep the `<region>-aiplatform.googleapis.com` form. Its OpenAI-compatible
request prefixes bare `gemini-*` model IDs with `google/` (already qualified IDs
are unchanged). SA writes and removals await storage and verify the saved SA
values before reporting success. `clearServiceAccount: true` works without a
`service_account_json` field, on main and each role independently; an empty JSON
field without the clear flag preserves the credential. The models UI shows an
SA status and an immediate `SA 제거` button instead of a removal toggle.

Models tab UI (asserted vendor patches): LLM subtabs
(메인 태깅 / 오토태그 / 에셋캐릭 / 만화생성) plus a FISHTTS display slot that
reuses the vendor `curator` tab id as a placeholder; NovelAI/Comfy stays **one shared**
block below. Secondary source selects include 「태깅 LLM 따라가기」
(`follow_main`). Save PUT sends `{ llm, llm_roles, nai }`; LLM connection test uses
the active tab's resolved profile in `POST /v1/models/test`.
NAI 「연결 테스트」 saves `{ nai }` (including `api_keys_v5` / `api_keys_v4`) then
`POST /v1/nai/test` with the same draft so a just-typed key is stored before Anlas.
Comfy and a non-official `request_url` persist and return `ok` without `/system_stats`
or Anlas (공식 `image.novelai.net/ai/generate-image` only probes Anlas).

### Retired curation pipeline

The curation pipeline (two_stage / embed_snap, catalog, embeddings, the
`/v1/curation/*` routes, the `curation_refine` / `curation_embed_hint`
prompts, the `curator` LLM role, and legacy `card.composition_curation`) was
removed. `migrateSettings` deletes a stored `settings.curation` block and pins
`card.composition_curation` to `false`. Orphan device-store rows (catalog /
embeddings) and shot-level `curation_*` fields are left inert: the tagger and
job pipeline never read them, and generation only passes through a shot's own
`curation_fixed_positive` text if present. Shot-tag popup prefers the **stored**
`characters[].prompt` (generation / image metadata); live roster rebuild is only
a fallback when that prompt is empty.

Keys: `author_note` (메인 태거 작가의 노트; main tagger), `asset_author_note` (에셋 태거 작가의 노트; separate asset looks requests only), `global_author_note` (main + asset looks + comic LLM),
`tagger, format, prefill, prefill_user, jailbreak, preprocess, preset_1, lore_inject,
char_inject, appearance_inject, asset_tags_inject, autotag`.

### Jobs
| Route | Notes |
|---|---|
| `POST /v1/jobs/create` | → `{ job_id }` (**202**) or `{ busy: true }` / `{ error: { code: "busy" } }` |
| `POST /v1/jobs/retarget-hash` | While a job runs: if same char/chat/msg/role and text Dice≥60% vs job-start preview, set **save** `content_hash` (lock key unchanged) + rebind published siblings |
| `POST /v1/jobs/busy-message` | `{session_id, character_id, chat_id, message_index, role}` → `{ busy, job_id? }` — active job for that turn (hash ignored); UI skips Ka |
| `POST /v1/jobs/stop` | `{session_id?}` → `{ stopped, job_ids, reroll_stop }` — soft-stop active jobs **and** message reroll batches (keep published / finished shots; do not abort in-flight LLM/NAI; remaining shots/rerolls skip). UI may clear busy immediately. A job that reaches `error` (tagger JSON after the optional one retry, or any other fail) keeps that state; the poll shows `JSON 오류 · 생성실패` (or `progress.message`) then drops `jobProgress` and the in-flight lock after 1s without calling this route. The second tagger JSON miss after `llm_json_retry` throws `JSON 오류 · 생성실패`. |
| `/v1/jobs/:id` | `{ ok, state, error?, progress? }`, state ∈ `queued\|tagging\|generating\|done\|cancelled\|error` |

Auto-gen (`Ka`): after soft rebind/retarget, skip `Be` when (1) `busy-message` is true, or (2) gallery already has cards for the same char/chat/msg/role (hash may differ). Generate only when neither applies.

Create body: `session_id, character_id, character_name, chat_id, chat_name,
unified_session_id, source_session_ids[], char_index, chat_index, assistant_text,
message_index, message_role, content_hash, recent_messages[], lorebook[],
lore_trigger_keys[], character_description, persona_description, force`.

### Gallery / cards
| Route | Notes |
|---|---|
| `/v1/gallery?session_id=&limit=&hashes=` | `{ items: Card[], total, window_oldest_at }` — `items` is the newest `limit` cards **plus** every card whose `content_hash` is named in `hashes` (comma-separated or repeated), so a shot on an old message still ships. `total` is the session card count and `window_oldest_at` the oldest timestamp the window reached (`null` when it covered the session); a caller merging a window into a cache prunes against that edge |
| `/v1/gallery/explore?limit=` | `{ folders[], items[] }` — folder rows use `key`, item rows use `folder_key` |
| `/v1/gallery/favorites` · `POST` `{ids}` | explorer favourites |
| `POST /v1/gallery/unlink` | `{session_id, content_hash, message_index, host_message_id?}` — force retag clears hash, index, and host id so shots cannot reattach |
| `POST /v1/gallery/rebind-hash` | `{session_id, card_ids[], to_hash, assistant_preview}` |
| `POST /v1/gallery/delete` | `{card_ids[]}` **or** `{folder_key}` |
| `POST /v1/gallery/export` | `{all\|folder_key\|card_ids}` → `{ok, zip_base64, filename, count}`. ZIP paths are `{chat}/000001_{old download name}.webp` for one character (or 이캐릭터 전체보기), and `{character}/{chat}/000001_…` for 전체 ZIP. Newest-first **per chat**. (`.png`/`.jpg` only when the stored bytes are not WebP). Entry names are UTF-8 (bit 11 only — no Info-ZIP Unicode Path extra; Explorer calls that extra a damaged ZIP). Import still accepts legacy `images/{id}.png` and names without the 6-digit prefix. |
| `POST /v1/gallery/import` | `{zip_base64, prefer_new_ids}` → `{ok, imported, report}` — looks up bytes by manifest path, then legacy `images/{id}.png`, then basename with `NNNNNN_` stripped |
| `GET /v1/cards/:id/nai-prompt` | image NovelAI tags for the shot-tag form: `{ok, main_prompt, negative_prompt, characters[], model, width, height, steps, cfg_scale, cfg_rescale, sampler, scheduler}` — pixels of that one card |
| `POST /v1/cards/nai-from-image` | `{image_data_url, file_name?}` → same shape as nai-prompt. No card write. Missing bytes → `{ok:false, error:{code:bad_request}}`. A shot file name's cast segment (`.c<id-id>.`) names the people, as the card's asset name does; otherwise the file's embedded identity (id, then name) is used. |
| `POST /v1/cards/:id/history-delete` | Deletes one history revision (`deleteCard`). The revision a chat message shows is refused with `{ok:false, error:{code:in_chat}}`; unknown ids → `not_found`. Used by the 샷 태그 수정 history tile ✕. |
| `POST /v1/cards/:id/tags` | `{main_prompt, negative_prompt, characters[]}` — persist slim cast only; main/neg stay on the file |
| `POST /v1/cards/:id/upscale` | NAI standalone 2× upscale of existing pixels, then WebP using `card.image_webp_quality` (1–100, default 90). Replaces the displayed revision after success; original remains in history. Studio passes `history_only:true` and optionally `source_id` from the same image family, then selects it on Save. No paid request retry. |
| `POST /v1/cards/:id/studio-generate` | assembled prompts → NAI replay bytes and retained studio revision (`{ok, image_data_url, card, seed}`). Does not change message tokens |
| `POST /v1/cards/:id/studio-commit` | center-canvas bytes + tags → NEW revision at the same place (location / content_hash retained, current tabs' roster IDs converted into filename cast IDs, old rows retained, `{ok, replaced, card}`). A `revision_id` selects an existing revision without rewriting its filename cast. Tags-only commits (no canvas bytes) keep the old same-id path. Tag studio then calls `__INLAY_REPLACE_INLINE_PHOTO__` with the selected id |
| `POST /v1/cards/:id/reroll` | `{mode:"nai", overrides?}` → `{ok, card, replaced?}` — replay file sampler/size/base + new seed; keep file char captions; roster rebuild only when a slot prompt is empty. Comic never resolves names |
| `POST /v1/messages/reroll` | `{session_id, content_hash, message_index}` |
| `/v1/images/:id`, `/v1/images/:id.json` | raw bytes / placement sidecar |

Card fields the UI reads: `id, content_hash, host_message_id, session_id, message_index, paragraph,
shot_index, y_percent, anchor_percent, read_percent, created_at,
main_prompt, negative_prompt, assistant_preview, text, characters[],
character_name, chat_name, folder_key`. Display URLs come from
`resolveImageUrl(card)`, never from a field on the row (see the image-URL note
above).
`host_message_id` is Risu's per-message id when the host exposes one. Link
prefers that over `content_hash`; hash and the Dice≥60% rebind remain fallbacks.
`chatId` is the chat, not a turn, and is never stored here.

### Characters
| Route | Notes |
|---|---|
| `/v1/characters?session_id=&character_id=` | `{ characters[], global[], appearance, disabled_globals[] }` |
| `POST /v1/characters` | 6 body shapes: bulk save, single `character`, unified patch (`root_session_ids`), move-to-global, delete (`root_delete[]`), create |
| `POST /v1/characters/global-toggles` | `{character_id, disabled_globals[]}` |
| `POST /v1/characters/unify` | `{target_session_id, source_session_ids[], include_target}` |
| `POST /v1/characters/triggered` | `{message, session_id, character_id, unified_session_id?, source_session_ids[]}` → `{ characters[] }` — same roster + alias match as the main tagger's "Characters in this message". Picker thumb = 예제샷, else 참고이미지 |
| `GET /v1/characters/ref?character_id=&scope=` | `{ configured, preview_url, scope }` — `scope` is `global`/`__global__` or the chat session id (`session` + `session_id` also works) |
| `GET /v1/characters/import-picker?kind=persona|session&character_id=` | `{ items[{kind,id,name,preview,keys[],text,badge,has_image}], lore_empty }`. Lore `badge` = activation keys; CharInfo `badge` = `charinfo`. Picker filters live on name/keys/text; select-all applies to visible rows only. Checkboxes start unchecked. |
| `POST /v1/characters/analyze-asset` | `{image_b64, asset_name, name, aliases, session_id, character_id}` → normalized look slots plus `source: metadata|vision`. NovelAI/WebP metadata uses the `asset_char` looks prepass; vision autotag is used only when no usable metadata exists. This route does not save the roster. |
| `POST /v1/characters/import-fill` | `{scope, session_id, character_id, parallel, xnai, picks[{kind,id}]}` → `{filled, failed[], vision_to_text}` timeout 160s. Lore and persona/CharInfo meta looks are chunked 8 per LLM call; `parallel` fires up to 10 chunks at once. Lore: asset meta + `char_looks`; if matching assets have no meta, one best-ranked file (default/normal/profile/smil*) via autotag; else lore body + `char_looks`. Persona/CharInfo with NAI meta: same looks messages + `mergeRosterFromTagged`. No meta + image → autotag then roster merge; else description + `char_looks`. `xnai` (popup toggle, default off) adds `lb-xnai.lb.extra` as an author's-note system turn on the lore-text path only — never on asset-meta or autotag. A name-matched asset file (meta or not) is also stored as that character's reference image when the slot is empty. |
| `POST /v1/characters/lorefilter` | `{character_id, selected[]}` save, or `{character_id, rescan:true, lorebook?}` seed via `asset_char` |
| `POST /v1/characters/create-from-description` | `{instruction, scope, session_id, character_id}` → `{ok, added, names[], characters[], message}`. Settings character-tab `LLM한테 시키기` accepts multiple descriptions in one call, uses the shared character prompt and `asset_char` model, references the selected bot's trigger-matched lorebook and current roster, validates the entire `new_characters` batch before merging into the selected scope. Popup `?` contains writing tips and examples. |
| `POST /v1/characters/ref` | `{character_id, scope, session_id?, image_b64}` or `{character_id, scope, copy_from, copy_from_scope?}` or `{character_id, scope, clear:true}` — bytes as-is |
| `POST /v1/characters/ref/clear` | `{character_id, scope, session_id?}` |
| `/v1/appearance/:sessionId` · `POST` | legacy alias |
| `GET/PUT /v1/session-author-note` | `{session_id, prefix, suffix, preset_id, location, wear?, costumes?, text}` — per-chat note (`text` is prefix+suffix; a legacy string body becomes `prefix`). `location` is the current session place tags (omit on PUT to keep). `wear` is the remembered outfit map (`{id: {name, wear}}`, id-keyed, written from successfully saved shots in narrative order; omit on PUT to keep; omitted from responses when empty). `costumes` stores `{id:{name,scope,costume}}` in `omni.nexus.note`; responses return an entry array and omit it when empty. Current costumes belong to the actual chat, without changing roster defaults. Manual changes made during generation win over a late job result. The note also keeps `recent_cast` (character ids, most recently named first) for the streaming-tag roster; it is written after a reply is done and never returned or accepted here. After `global_author_note` and the lane note (`author_note` / `asset_author_note` / comic tab). Session wins. |
| `GET/PUT /v1/session-author-note-presets` | `{items[{id,name,prefix,suffix}]}` |
| `GET/POST /v1/author-note-presets` | `{items[{id,name,text,builtin?}], custom, selected}`; saved first, then read-only `example-*` rows (`example-default` = the shipped `author_note`). `custom` is 직접 입력, the user's own note: no pick or preset save changes it. POST updates only the fields it names (`items` drops example rows). An older save is upgraded once: the hand-written note (else its `kept-*` row) becomes `custom`. The header EXPORT carries it as `author_note_presets`; IMPORT restores it, and a file without it (older versions, or the prompts tab import) puts its `author_note` into `custom` |
| `GET/PUT /v1/character-command-presets` | `{items[{id,name,cmd,cmd_post?}]}` — live list is `card.command_presets`; `onx_char_command_presets` still merges |
| `POST /v1/characters/preview-shot` | style preset + form tags → `{preview_url,image_b64}` (no auto vibe/ref; no `1girl, smile,` look-plate tail) |
| `GET/POST /v1/characters/example-shot` | shared 예제샷 (`example_hash`, not `ref_hash`). POST `{image_b64}` stores, `{generate:true}` builds then stores, `{clear:true}` or `POST .../clear` removes. `예제샷참고이미지로` copies that shot to `POST /v1/characters/ref` (not studio `/v1/nai/vibe`) |
| `POST /v1/characters/:id/command-rewrite` | `{instruction, character}` → `{character}` form deltas only |

Record: `id, name, original, aliases[], surname, given_name, surname_variants[],
given_name_variants[], appearance, attire, accessories, costumes[], active_costume,
attire_locked, accessories_locked, priority, gender (`girl`|`boy`|`other`|``),
hair_color, hair_style, eye_color, height, age, penis_size,
`face?`, `breast_size?`, `upper_body?`, `lower_body?`, `hands?`, `shoes?`, `nude_upper?`, `nude_lower?`
(부위별 칸, `src/domain/character/body-fields.ts`: present only when filled in; a costume may override each;
the sheet inputs are `data-char-face`, `data-char-breast-size` (a select of the six size tags), `data-char-upper-body`,
`data-char-lower-body`, `data-char-hands`, `data-char-shoes`, `data-char-nude-upper`, `data-char-nude-lower`),
`ref_configured?`, `ref_preview_url?`, `example_hash?`, `example_configured?`, `example_preview_url?`.
`attire` = clothes + permanent jewelry; `accessories` = weapons/props only.
`costumes[]` = named wardrobe sets (`name`, `note?`, `attire`, `accessories`);
index **0** is the generation default when a shot has no `costume` pick.
`active_costume` is the UI select index (editing mirror into `attire`/`accessories`).
`attire_locked` / `accessories_locked` default **ON** (`!== false`). When locked, freeform shot
`attire`/`accessories` are ignored for generation, except `[base], tag`, which adds to the
worn costume; a shot `costume` name/index still selects from the roster catalog. When
unlocked, any shot wear applies. Either way it is **that shot's caption only** — it is never
written back to a saved costume; only a costume name the character lacks is registered from
a shot. A repeated `new_costumes` name changes only the fields it wrote. Roster wear
changes via character edit/create; or when appearance is still empty, a
`new_characters` re-collect **overwrites** appearance+attire+accessories (and may
fill `costumes[]`). Viewer character save may send `stamp_card_id` so that card's
cast keeps `costume` across rerolls without changing `costumes[0]`.
UI: dashboard `card.costume` toggle injects the catalog into the main tagger;
character tab / edit popup costume bar: name · when-to-use note · delete · slot
save · make-default · select (top option = add). At least one costume is kept.
Autotag returns the same look fields plus `gender`. Missing roster `gender` is
filled once from exact look tokens (`girl`/`woman`/`female` vs `boy`/`man`/`male`)
then persisted.

### NovelAI / models / autotag
`POST /v1/models/test` `{llm?}` · `POST /v1/nai/test` · `POST /v1/nai/probe` ·
`POST /v1/nai/reference` `{image_b64}` · `POST /v1/nai/reference/clear` ·
`POST /v1/nai/vibe` `{image_b64, information_extracted, strength}` ·
`POST /v1/nai/vibe/clear` · `/v1/nai/reference` · `/v1/nai/vibe` ·
`POST /v1/autotag` `{image_b64, threshold}` → `{ok, appearance, attire, accessories, tags, text}`
`POST /v1/presets/from-image` `{image_b64, filter_tags?}` → `{ok, positive, negative, cfg_scale, cfg_rescale, name, model_family}`. `filter_tags` defaults true.
`POST /v1/presets/look` `{preset_id, image_b64}` · `POST /v1/presets/look/clear` `{preset_id}` ·
`POST /v1/presets/look/generate` `{preset_id, positive?, negative?, model_family?}` →
`{ok, look_hash, preview_url}` (appends `1girl, smile,`; stores module webp like char-ref).
Text-chunk Description can fill positive without `uc`; extractor then keeps
looking in stealth so file-open and paste both get the negative when it is
still in the pixels.

### Storage migration (2.4 → 2.5)
One-time move of pre-2.5 gallery pixels into the Risu gallery module, plus the
retention passes boot used to run on every start. Dashboard button
`nx-migrate-legacy` (2.4 데이터 이전) starts it and polls status.

| Route | Notes |
|---|---|
| `GET /v1/storage/migrate/status` | `{ok, migrated_version, pending_images, status}` |
| `POST /v1/storage/migrate` | starts and returns immediately: `{ok, started, total, status}` |
| `POST /v1/storage/migrate/cancel` | `{ok, cancelling}` — stops after the current batch |

`status` is `{running, phase, done, total, failed, freed_bytes, error,
finished_at, migrated_version}`; `phase` is one of `idle · images · cleanup ·
purge · done · cancelled · error`. Polling every ~400 ms is enough — the engine
commits one Risu DB write per 25 images.

Deleting the originals is irreversible. It happens per image and only after the
bytes have been read back out of the module, so `failed > 0` means those images
kept their legacy rows. The completion stamp is written only when
`failed === 0` and the run was not cancelled; until then boot keeps scanning and
the button stays useful. Pressing it again resumes (a row that already has an
asset path is not rescanned). `pending_images` is what the button badge shows.

Legacy save-file keys (`nxstore_*`, `native_settings`, `nxref_image`,
`nximg_*`) are only removed when the device store is IndexedDB — see
`src/storage/device-store.ts`. On a host where `pluginStorage` *is* the device
store those keys are the live data.

### Debug
`/v1/debug`, `POST /v1/debug/clear` → `{ events[], by_stage{}, env{} }`
`POST /v1/debug/asset-tags` → probe report; applies lorefilter when `character_id` set (same as job head)

### Errors
404 unknown path · 405 unsupported method · 500 handler failure. Errors carry
`.status` and `.data.error.message`; the UI surfaces the latter.

---

## 4. Plugin arguments

Declared in the header; read by the UI via `risuai.getArgument`.

| Arg | Default | Used for |
|---|---|---|
| `inlay_enabled` | `true` | master toggle |
| `inlay_capture_delay_ms` | `1400` | quiet time before capture |
| `inlay_debug` | `false` | console verbosity |

`inlay_backend_url` and `inlay_backend_token` are still *read* by the UI but are
dead — the patched fetch path ignores them. `inlay_request_timeout_ms` is read but
undeclared, so it is always blank → 120000 ms.

---

## 5. Client-side only (no backend involvement)

Risu host integration and message DOM scanning, overlay/floating-viewer mounting,
viewer geometry (`risuai.pluginStorage` keys `viewerGeo`, `viewerIconGeo`,
`viewerCastOpen`, `viewerMinimized`), settings-panel tab routing and autosave
debounce, preset/character JSON file download, explorer marquee + lightbox, the
in-chat debug log ring buffer, and the 2200 ms gallery cache.

The floating viewer is a single-shot alpha window without blur or shadow (no gallery strip, no
`galleryUi` object): hovering a chat shot shows that card's pixels via the shared
blob cache (miss keeps the previous image while warming in the background), and
its buttons dispatch the existing inline-shot actions for the hovered card
through a pinned footer target. Collapse mode `viewer_minimize_mode` is
`buttons` (default) or `bubble` (52 px circle, tap to expand); legacy values
`icon`→`bubble`, `toolbar`/`actions`→`buttons` are normalized on settings write.
Marker clicks and the open-gallery action feed the viewer instead of mounting
the old viewer window (`await lt()` no longer occurs in the bundle).
Mouse movement uses fixed-frame and count-popup bounds cached after layout
changes. Dragging sends transforms directly from pointer callbacks without
hidden-frame timers or waiting for each bridge response. Outstanding writes
are bounded at 16; a stalled bridge coalesces overflow into the latest position,
and release drains the writes before committing/saving geometry once;
unrelated image-hover work is suspended during the drag. Unchanged chrome does
not rewrite styles/text, and concurrent render requests coalesce. Collapse is
painted before its serialized background save. Fullscreen is the rightmost
header control, immediately preceded by collapse; chat controls use reroll,
pin, collapse, fullscreen, with spacing before collapse.
On touch-only screens, chat controls/arrows/counts start hidden and an image
tap reveals them for two seconds. The reveal tap cannot execute a hidden action;
later taps execute normally and restart the timer. Sticky native hover/focus
does not override touch visibility. Floating viewer touch release clears hover,
arms the same two-second idle timer, and safely reveals hidden controls before
executing them. Fullscreen counts follow image taps and expire independently;
its footer actions and 닫기 remain available.
Fullscreen owns the next pointer press even if chat gesture handling is paused:
clicking/tapping outside the image and action sheet closes it immediately,
while image taps keep it open and the original opening gesture stays excluded.


## Omni settings migration (2026-09-13)

The settings surface is extracted from `docs/settings-ux-preview.html` at build time.
`src/settings-ux/` retains the preview pane wrappers, checkbox structure and mobile
layout. Vendor values are serialized into native form attributes; behavioral data
attributes are retained, but vendor layout classes and button labels are not copied.
Nonvisual compatibility controls preserve legacy readers and delegated actions.
Model, card and dashboard changes use the existing queued settings writer;
character and prompt edits use their existing API routes without repainting the form.

Session storage now reads exact chat records from `localLore`, in the inactive
entry named `omni.nexus.data`. Its keys are empty and `alwaysActive` is false, so
Risu does not inject its JSON into model prompts. Existing `onx_*` identifiers and
plugin name remain unchanged. Legacy values remain recovery backups, and writes
are read back before reporting success. Explicit empty records mask the backup.
Logical unified gallery packs are physically partitioned by image location's
character/chat ids; global and character-wide roster records stay in pluginStorage.
Records lacking an unambiguous durable chat identity retain their legacy storage
instead of being attached to whichever chat happens to be open.

`npm test` includes `test:settings-ux` (Playwright; Windows uses installed Edge,
other systems require Playwright Chromium). It mounts the actual bundle with a
mock host, checks responsive layouts and form round trips, and compares the
spinner/baked image dimensions at portrait, landscape and square ratios.
Live-host scroll behavior and permission prompts still require Risu verification.


## Omni bot-owned roster and durable loading slots

- The visible roster is stored in each Risu character's `globalLore` entry named
  `omni.nexus.data.global` (empty key, `alwaysActive: false`, normal mode).
  `characters` remains the wire field for the single roster; `global` is an empty
  compatibility field. Root-session fanout and shared-global toggles no longer write.
  No legacy roster migration or read fallback is performed.
- Stored loading slots identify job, shot and intrinsic dimensions:
  `[[@inrayspinner::JOB_SHOT::WIDTH::HEIGHT]]`. Display regex renders the slot;
  completion replaces that exact token with the asset token. Failure/cancellation
  removes only remaining slots for the job. New plugin startup removes abandoned
  loading slots without touching completed bake tokens.
- Model-tab warning accepts either registered NAI credentials or Comfy configuration.
  Generation still validates the selected backend. Message actions retain their
  display toggle and bind to their containing message without user selection.


### Omni roster and note destinations

The bot-owned roster remains in character lore `omni.nexus.data.global`.
The shared `__global__` roster lives in the Omni display module lore
`omni.nexus.data.globalcharacter`. Both entries have empty keys and are not
always active. The move action verifies the destination before deleting the source.
Session author notes now read/write only chat lore `omni.nexus.note`; the legacy
plugin keys remain untouched. The note API requires a real, stable Risu chat ID.
Toolbar order is `🔢 ⚛️ 🔃 👨‍👩‍👧‍👦 🟥 📚 ✒️`.
Each completed image directly replaces its durable spinner after asset storage;
no base64 overlay is requested for this transition. Scroll anchoring re-resolves
live paragraphs/scrollers after host remounts and yields to user scrolling.


### Character editor and asset explorer (0.0.3 follow-up)

- `현재 캐릭터 챗` navigates to the actual current bot; only the bot tile carries
  selection. It resolves the host's current selection on click and skips a
  reload when already on that bot. The shared roster stays a separate destination.
- Character deletion removes local tiles/selection immediately, flushes prior edits
  and serializes the roster mutation. Failure restores only the deleted rows;
  pending reads cannot resurrect them. The sheet heading carries name/status.
- Settings scope selection reads only the requested roster. A shared request
  sequence covers bot and global selection; cached edits paint immediately, while
  late reads are discarded. Pending saves retain their original scope across remounts.
- Reference/example completion publishes a scope + character ID change to the
  runtime cache, hidden compatibility form, tile and open sheet. Reference wins
  over example fallback. Stale reads cannot overwrite a newer image operation.
- Initial character-tab previews queue every roster image without waiting for
  scrolling; bounded workers continue loading while characters are edited.
  Editing merges form fields into the existing row, preserving image hashes.
  Display-only Blob URLs belong to the mounted form and are released
  on removal; cached bytes survive redraws. The tab binds example controls without
  issuing a GET for every hidden card. API preview responses remain base64 URLs.
- Command rewrite keeps results in the dialog until Save; Cancel does not autosave.
  All costume appearance fields, bottoms, empty strings and `[base]` round-trip.
  Same-name `new_costumes` update existing sets. Identical duplicate names merge;
  distinct looks/notes retain their data under unique names. Default promotion is
  idempotent and includes the entire resolved appearance.
- Character example shots append `4::solo, portrait, white background::` to the
  preset plus resolved selected costume, without forced `1girl`. Style reference
  shots append `4::1girl, solo::`. Both preserve the user's positive/negative text.
- `/v1/gallery/explore` inventories character `additionalAssets` names prefixed
  `inxshot_`. Listing/count/search/sort never reads chat lore, message bodies or
  image metadata. Unknown filename sessions appear under `채팅 미확인`.
- `character_order` and `asset_order` describe current-bot-first directory order
  and reverse append order, not creation timestamps. Optional legacy recipe and
  placement fields are empty until an explicit image action reads the file.
- Folder deletion and ZIP inventory use the same asset identity/classification.


### Character tagging controls (0.1.4)

- Session author-note search starts with comma-separated names returned by `/v1/characters/triggered` for the clicked message. Comma-separated terms match any name, case-insensitively; an empty search shows all rows and does not modify saved outfits.
- Dashboard completion sound retains `card.image_done_sound` as its on/off flag and adds `card.image_done_sound_type` (`ding` default, `soft`, `bell`, `loud`). The select includes `off`; existing enabled settings keep the ding sound. Playback remains once per completed job.
- `card.asset_nai_tags`: existing `off` / `prepass` / `inline`. The generation pane exposes enable and include-in-main toggles over this same value.
- `card.image_analysis_separate`: boolean, default false. Image-bearing character analysis uses the autotag role when enabled; metadata-only inputs remain text. Inline generation receives textual image analysis in this mode.
  During generation (inline or prepass), a failed separate image analysis supplies an explicit unavailable-result note and keeps existing text/metadata and other successful references. Raw provider errors are not sent to the tagger. Manual image autotag still reports failures; cancellation still stops generation.
- `character_common` is the editable shared appearance prompt. Legacy `char_looks`, `autotag`, and `asset_tags_inject` records remain exportable but are no longer injected.
- Shipped defaults preserve existing prompt edits. Per-key applied revisions live in internal `prompt:__applied__:*` meta rows; reading does not acknowledge updates.
- Character asset selection follows the settings picker. Module selection lists active global/selected-character modules separately. New rows append without replacing the editor or roster DOM, and their writes share the live-edit queue.

- Given-name save consolidation preserves the existing survivor's name, triggers, default looks, images and selected costume. Incoming looks and costume sets append as independent costumes; donor `[base]` fields resolve against the donor's own default first. Repeated identical owner/descriptions/looks do not append duplicates.
- Code adds the original full name to descriptions of created/imported costumes, including `default`. Empty legacy descriptions receive that label on read; authored descriptions remain intact. The main tagger uses the description to select a costume while returning the existing roster name.
- Name, surname, given-name, spelling and trigger fields remain drafts during typing and IME composition. Their live save runs on completed `change` (normally blur), so a partial matching given name cannot consolidate the roster. A successful consolidation refreshes the visible roster after checking the edit revision.
- The character duplicate button appends the next available `_복제N` to the display name and every Korean/English given-name spelling before saving. It checks display/save identities in the same roster, including unsaved cards. Copying a copy replaces its suffix rather than nesting it. Triggers, surnames, looks and costumes retain their original values; ordinary name consolidation remains unchanged.

### Streaming image generation

- Generation options place `역바태칼 프리셋` directly above the existing reverse-bar and tag-cal controls. `card.llm_guardrail_preset` is `none` (사용 안 함, default), `auto`, `gemini`, `deepseek` or `glm`; it participates in immediate feedback, coalesced saving and export. Missing/invalid values select `none`; explicit saved presets are preserved. `none` leaves both manual controls editable and applies their saved values without model lookup or request hooks.
- Gemini uses memo and retains tag-cal; DeepSeek uses off and disables tag-cal; GLM uses authority and disables tag-cal. Explicit picks update the visible controls. Auto resolves each call separately and preserves saved manual values; unrecognized models retain them.
- For delegated Risu calls, one `registerBodyIntercepter` hook identifies only marked Omni requests and resolves the outgoing `model` or native Gemini request type. Concurrent calls keep separate decisions and response decoding. Other chat requests are untouched; missing/denied hooks retain the settings determined before dispatch.
- The reply-only character limit input has enough content width for four digits, including at 320px.

- `tools/vendor-patches/stream-keyword-runtime.js` consumes cumulative `output` script callbacks. Callbacks only store the latest text/activity time and schedule one scan per changed 1-second window. `src/domain/prompt/stream-signal.ts` scans appended text with delimiter/keyword carry and thought depth; candidate signals are confirmed with the existing full projection. Replaced prefixes or changed keywords reset detection. The first signal sends only preceding body; live reasoning and baked image tokens cannot supply signals. Idle cleanup checks the activity deadline instead of replacing its timer per chunk.
- Message controls use `getChatRole` and the message index when rendering, without reading or hashing the body. Clicking resolves the current character/chat/message and captures its ID and body token for asynchronous action checks. Legacy mounted footers with a body token still validate it before binding. Display regex scripts are unchanged.
- `[[imgstart]]` works independently of the manual keyword toggle. `card.omni_helper_prompt` defaults off and controls the `⚛️ omni 보조 프롬` module, whose display regex hides the marker. Module writes share `src/storage/module-write.ts` with existing display and image modules.
- Deferred jobs generate before response completion. `/v1/jobs/commit-output` validates the stream ID and exact character/chat/message identity before allowing spinners, images, or speech. Aborted or changed messages keep paid assets without attaching them. The committed-output listener starts ordinary auto-generation only when no streaming job owns the reply.
- Line ranges are reserved only after capturing the streaming message target. A missing or failed capture leaves the ranges available and retries on the next host output callback, including an unchanged snapshot; no background chat polling is added. Completion binds its exact message directly if capture is still pending, and a late capture cannot replace that target or start duplicate jobs.
- Optional line streaming (`stream_lines_enabled`, default false; `stream_lines_count`, default 30, range 2–100) has its own generation-options toggle and help, labelled `줄 단위 선행생성(beta)`. Fresh/missing/reset settings default to OFF, 30 lines and 0–2 images; saved explicit values are preserved. Completed nonempty prose lines reserve L1–L10, L11–L20, etc.; each tagger receives the cumulative prefix but selects only its new range. A backend guard rejects earlier lines before NAI generation. Same-key sibling image requests queue while taggers overlap. Paid L ranges remain reserved when the same reply body is rewritten; final placement uses the committed body's L numbers without restarting earlier taggers. Placement waits only for committed output, rechecks the current host identity/body, then binds all jobs. The first body write inserts ready tag plans with already generated images and pending spinners immediately. Once all remaining taggers finish, one more body write adds their slots and ready images together. Later images update cached base64 previews without message writes until one final body save after every sibling settles: at most three message modifications per reply. Empty or already-complete stages skip redundant writes. With image completion sound enabled, the shared poll plays the selected sound once per reply only after all jobs finish asset registration and final saving; empty or failed groups stay silent. Error slots are removed while paid images and paired history anchors survive. Closed sibling IDs survive terminal-row pruning without retaining their finished bodies. One shared job poll exposes `progress.line_group` counts and a reply-wide toast for streaming, remaining tags, insertion, generation, and final saving. Gallery refresh occurs at insertion and completion, without polling the chat body during streaming.
- If both streaming toggles are on, line mode takes precedence; keyword/marker signals cut off status text without starting duplicate generation. At committed output, a remaining range is generated once only if it has at least `ceil(stream_lines_count * 4 / 5)` nonempty prose lines. This applies with or without earlier full batches: 10-line setting accepts 8, skips 7 (18 total → 10 + 8; 25 → 10 + 10); 30 accepts 24, skips 23 (84 total → 30 + 30 + 24). Partial last lines count only at completion; thought/status lines do not count. When no line tagging request was reserved, a skipped whole reply yields to the normal committed-reply listener: its ON/OFF toggle, character limit, general image budget and duplicate guard still apply. Do not add such replies to the stream-handled set. Once a line tagging request exists (including a valid zero-image result), ordinary reply auto-generation stays suppressed. Each batch uses its separate `stream_lines_image_min`/`stream_lines_image_max` budget (default 0–2, integers 0–20, max raised to min if needed), displayed next to the line count. This budget applies to short final batches too; general `image_min`/`image_max` remain independent. Tagging/preprocessing prompts use the batch budget and generation clamps to its maximum. Valid empty `scenes: []` or empty scene shot arrays are a successful skip when minimum is zero: no NAI request, no spinner/chat write, no JSON retry. Such jobs wait for the committed output and release normally, including mixed groups with images. Malformed/missing scenes and empty results with a positive minimum still fail. Each batch incurs a separate tagging request; cumulative context increases token cost. Turning line mode off cancels pending attachment.
- Streaming tag generation (`stream_inline_tags`, default false; label `Risu 메인 모델 메시지 스트리밍 중에 태그 생성`) has its own generation-options toggle, help and a sub-toggle `이미지 바로 생성` (`stream_inline_autogen`, default true, disabled while the parent is off). While on it takes precedence over line batches and keywords (both grey out, their saved values stay). The chat model writes `[[inxN]]{one shot JSON}[[/inxN]]` where an image belongs; each closed block becomes one line-batch job with `inline_block`/`inline_tagged` and no tagger call, and its slot replaces the block itself. A broken block keeps its slot and asks the tagger for that one shot; a reply with no block follows `auto_gen_on_reply`. Rules reach the chat model through `beforeRequest` (after the first message, fixed text for caching; this chat's registered people before the last user turn), never as a lorebook entry (Risu's 800-token lorebook budget would drop it). The ⚛️ omni 스트리밍태그 module only draws blocks as slots, hides one still being written and strips leftovers from requests.
- Streaming tags have two more switches in the same block: `nx-stream-fill-looks` (`card.stream_fill_looks`, default true, label "외형 없는 인물은 보조 모델로 채우고 생성": a block that draws someone with no looks anywhere waits for the character LLM to make them, the reply's other blocks do not) and `nx-stream-roster-all` (`card.stream_roster_all`, default false, label "저장된 캐릭터 목록 전부 보내기": the story model is told of everyone with saved looks, not only this chat's people; its row says the cost, that a listed person is written into the story). Both are read by src/settings-ux/tab-html.ts (2.0.0에서 지움) and saved by the card payload patches in `vite.config.ts`.
- With `stream_inline_autogen` off nothing is generated while a reply streams; at completion `/v1/inline-tags/park` turns every block into a waiting slot `[[@inraywait::<id>::<w>::<h>]]` (the shot itself is kept in `omniinline.waits`, never in the chat). The display module draws it as the spinner frame exactly, static, with a pink center. A tap on it calls `/v1/inline-tags/generate`, which places this job's spinner in that slot only; the image replaces it there, and a job that ends without an image gives the slot back as a waiting one. A slot whose saved shot is missing is drawn by the tagger from its own line.
- Image, spinner and wait markers never reach the model: the display module carries a 「리퀘스트 데이터 수정」 (`editprocess`) rule instead of the retired do-not-imitate lorebook entry.
- The tagger uses `L1`, `L2` body lines; insertion maps these to original source offsets even when reasoning occupies earlier rows. `y_percent` no longer controls generation or placement. Legacy fields remain readable for saved-data compatibility.
- `inline_chat_images` and `persist_chat_images` are required, checked and disabled in the menu. Retired prompt editors and the individual `character_common` reset button are absent; prompt update notices and the shared reset remain.
- Help asks users to disable **Stream Gemini Thoughts** so reasoning remains tagged, and avoid PocketRisu's **strong** streaming optimization when early generation is wanted. The plugin does not change those host settings.

- Generation options `card.character_height` and `card.character_age` default on and independently control automatic caption injection, preserving roster values. Preview controls are `nx-character-height` and `nx-character-age`, with help entries.
- Generation option `card.genitals_when_visible` (`nx-genitals-when-visible`, default off) stops the wear state and saved looks adding `pussy`/`penis`: the tagger writes them in a character's `action` only when it judges them seen, and a plain `penis` becomes that character's saved size.
- What of a person a picture shows is decided once (`src/domain/character/frame.ts` `resolveView`): their `frame` (`full` · `cowboy` · `upper` · `chest` · `face` · `lower` · `feet` · `hands`, or a spot for a tighter close-up: `eyes` · `mouth` · `hair` · `armpits` · `belly` · `crotch` · `anus` · `ass` · `thighs`; joined with commas, plus `back` and `pov`; a part named only by its spots sends only the looks on them, clothes follow the part, and nobody under 18 gets a body spot), a comic cut of the kind `upperbody`, the framing tags among their own tags, then the shot's `camera` when they are alone in it. This is always on. Only what is in view is sent: the saved looks and clothes, what an undress state bares, and the tagger's own tags (`act-tags.ts`: an expression needs the face, a posture a body, an act between the legs the hips). Generation option `card.frame_tags` (`nx-frame-tags`, default off) only asks the tagger to write `frame`.
- The viewpoint person of a pov shot or comic cut (a `frame` ending in `pov`, or the older `pov` list; needs `card.pov_mode`; `card.pov_ratio`, 100 by default, is the share of replies given POV, decided before the tagger writes and never after: `src/domain/character/pov-share.ts`) is never a character: no caption, no place in the person count; their hands, what is worn on them, their hand actions and a `penis` the shot shows go into the main prompt or that cut's line (`src/domain/character/pov-hands.ts`). `card.pov_hands_only` is no longer read.
- `wear_state` is two halves, each on, half off or off (`src/domain/character/wear-state.ts`): `clothed`, `torn`, `top_half`, `bottom_half`, `half`, `topless`, `bottomless`, `completely`, or two together (`topless, bottom_half`). There is no `nude`: a saved or written one reads as `half`.
- A character whose age (or look tags) says under 18 is captioned clothed, with exposure tags removed from their caption and from the shot's base prompt, whatever the settings. Comic pages (their base and zoomed cuts), character previews and 감정 에셋 faces go through the same guard. Every number in an age field counts (`15~16`, `100 (looks 15)`). See `src/domain/character/underage.ts`. **Never remove or weaken this (AGENTS.md rule 8).**
- There is no setting for that guard: 생성 옵션 › 나이 제한 (`card.underage_strict`, `card.underage_age`, `card.underage_tags`) was removed in 1.4.13. The age (18) and the words are fixed in `underage.ts`; an old save's values are dropped on load and never stored again. Never add a setting that loosens the guard.
- 감정 에셋 `nude` (기본 nude, `emo-nude`, default off, needs streaming tags) gives everyone a nude costume (`NUDE_COSTUME` = 100, assets `omni_nude_이름_감정`): the default costume's looks without attire, bottoms and accessories, plus `2::completely nude::` (a man's at 2.5), added after 「이 태그가 들어가면 빼기」. The writer is asked to cue `이름_nude` while naked; the chat hides `_nude` like a costume number. `nudeAll` (천박모드, `emo-nude-all`, default off) shows every face as the nude one and draws no other costume's. Neither ever draws or shows someone the guard counts as under 18 in any costume, nor a TTS character with no illustration character (`nudeForbidden`): they stay in what they would wear.
- Generation options `card.speech_bubble_weight` (0–5, default 1 = plain) and `card.speech_huge_text` (default off) style the NAI5 대사삽입 bubble: `speech bubble, korean text:…`, or with weight 2 and huge text `2::speech bubble:: 2::huge text::, korean text:…`. Comic thought bubbles and narration boxes take the same style. Preview controls are `nx-speech-bubble-weight` and `nx-speech-huge-text`, under `nx-nai5-speech`. Images made before keep `speechbubble`, which every reader still accepts.
- ComfyUI moves negative NovelAI weights to the negative input with their absolute weight. Characters referenced by the active preset's `@chN@` join the end of `[[pos]]`; unreferenced `[[charN]]` slots retain their original indices. Generation, reroll and studio replay share this boundary.
- Rerolls retain the source hash as `<root>_rN`; studio generations persist as `<root>_sN`. Asset names append the revision after existing session/cast segments, before the extension. `GET /v1/cards/:id/history` lists the retained family without reading pixels. `POST /v1/cards/:id/pin` validates a durable message target and selects the requested image with an `_pin` token suffix.
- Adjacent tokens of the same image family render once, selecting the final token. A successful reroll automatically pins its new revision; manual pin selects the displayed revision, and the next successful reroll takes over. Studio history restores all revisions when reopened. Generating in the studio leaves message tokens alone; saving pins the chosen result in the existing slot.
- Studio character overrides carry each surviving tab's roster `id` and `scope`. New studio images publish that cast in the existing filename `.c` segment; an empty list clears the cast, while legacy requests without a character list inherit the source cast. Free captions and missing roster IDs do not mint filename identities. Reopening a gallery image resolves filename cast in slot order, including current and global rosters; embedded identity does not override it or revive a missing character. Comic filenames list repeated characters once; when slot counts differ, embedded slot hints can align only the already resolved filename cast. Studio matches the globally unique `cast_id` independently of bot/chat scope aliases. Fullscreen uses the shared filename parser, including `_sN` and `_rN` revision suffixes.
- Studio character picking, replacement and `+` insertion fill appearance together with saved hair color/style, eye color, age and height from the selected costume's resolved look. Colors already present in weighted appearance are not repeated; missing slots remain empty, and clothing stays in the upper/lower costume fields. Loading an existing image still preserves its actual caption rather than injecting new roster tags.
- Comic generation adds the default-off `card.comic_closeup_character_half` checkbox (`nx-comic-character-half`, “close-up 캐릭터 태그 약화”) and a one-line numeric textarea (`nx-comic-character-weight`, `card.comic_closeup_character_weight`, default 0.5, range 0–1). A closeup caption always carries the appearance and costume/clothing state of what the cut closes in on (a close-up is a view like any other); when enabled, only that appearance has existing emphasis removed and is wrapped in `<weight>::…::`, including `0::…::`; costume, clothing-state, action and speech retain their weights. Cross-section keeps its existing exclusion. Omitted costume/state inherit the latest slot/cast; the separate and combined tagger prompts carry the same continuity instruction.
- Studio appearance headers add a one-line numeric textarea and “약화” toggle; costume headers keep the costume picker and add an “옷 상태” selector for clothed/torn/topless/bottomless/nude/completely. Gallery opening reads filename identity plus the actual image caption/costume/state; dropped files use available embedded identity. A leading weight group from 0–1 enables weakening, restores its numeric value ahead of the current comic setting, and restores roster appearance weights for the leading field. Unwrapped images and new slots use the comic weight as the input's initial value without enabling weakening. Only the leading field is weakened on assembly; clothing, post and negative tags retain their weights. Studio edits affect that character's next image and its reopened caption; they do not overwrite the general comic setting. No original-tag snapshot or saved weakening flag is added. Selecting a costume retains the current clothing state; only explicitly selecting a new state rebuilds clothing-state tags. Generation and reroll images preserve costume/state for reopening.
- Chat keeps left/right gradient arrows; chat and fullscreen share dot pagination, a reroll count and cached revision metadata. Counts appear on desktop image hover, 8px below the image top; the chat count uses the left corner to avoid the top-right actions. HTML uses data markers and CSS attribute selectors so Risu class-prefixing and sanitizing preserve the controls. Chat fold/fullscreen/reroll/pin controls share one bar inside the top-right image corner; toolbar hits take precedence over history arrows. Fullscreen has no arrow or pin buttons; bottom actions are ⚛️, 🔃, 🎲, 🔮, 닫기, with the same hover background color as chat controls. Fullscreen geometry and indicators have inline styles for hosts without a standalone stylesheet; hover uses the existing pointermove listener, coalesces events and keeps the last position. Coordinate hit testing remains valid after `:active` ends; only the selected revision loads pixels.
- Dashboard chat scale updates mounted image/spinner geometry and remains unchanged when saving another tab. Mobile width is the dashboard percentage directly (100% fills the message), without a 78% multiplier. Desktop starts from the intrinsic size bounded by 640px width and 780px height at 100%, then applies dashboard scale; all frames remain bounded by the message width and retain their aspect ratio. Floating viewer surfaces use alpha without background blur or shadows; dragging sends coordinates without timer/bridge-response pacing, bounds outstanding writes, and skips hover geometry reads.

## 캐릭터 탭 layout and folders (1.7)

- The rail column is gone: `#nx-char-risu-open` (「다른 봇 ▾」) sits beside `#nx-char-search` and still opens `#nx-risu-pick`.
- The name row keeps what starts something (`#nx-char-select`, `#nx-char-add-*`, `#nx-char-new-folder`, `#nx-char-more`). What is done to the chosen character lives in `#nx-char-more-menu` (수정, 복제, 폴더로 이동…, 전역 로스터로/현재 챗으로, 참고컷 등록·생성·vibe, 삭제) under the same ids as before; the menu also opens on a tile's `contextmenu`. `#nx-char-look-gen` (the dock copy of 참고컷 생성) no longer exists.
- The dock holds `#nx-char-bring` (menu `#nx-char-bring-menu`: 로어북에서 · 페르소나에서 · JSON 불러오기 · JSON 내보내기, same ids), `#nx-char-create-llm` and `#nx-char-edit-btn`.
- Menus are `.nx-menu[hidden]` siblings of the page inside `#characters`; their items are the vendor-bound buttons themselves, only shown and hidden (src/settings-ux/menu.ts (2.0.0에서 지움)).
- Folders: `[data-ux-folder]` tiles are prepended to `#nx-char-{session,global}-list` and `#nx-preset-chips`; they never carry `data-char-scope` or `.char-card` (the vendor's `oe()` reads those as records). A filed tile is hidden with `.nx-folder-out`, never with `hidden` (the search owns that). The path bar is `#nx-char-folder-path` / `#nx-preset-folder-path` and stays hidden until a folder exists.
- TTS: the engine select has `elevenlabs`; its voices tab replaces 음성 목록 as Gemini's does. `#thought-echo` (안 씀 · 약하게 · 중간 · 강하게) is in TTS 설정.
- 스타일 프리셋 tab, the same shape: the name row is `#nx-preset-pick`, `#nx-preset-new`, `#nx-preset-new-folder`, `#nx-preset-more`; `#nx-preset-more-menu` holds `#nx-preset-second`, `#nx-preset-dup`, `#nx-preset-to-folder`, `#nx-preset-look-act`, `#nx-preset-look-gen`, `#nx-preset-del`; the dock is `#nx-preset-bring` (menu `#nx-preset-bring-menu`: `#nx-preset-from-asset`, `#nx-preset-from-module`, `#nx-preset-json`) and `#nx-preset-edit-btn`. Ids and vendor handlers are unchanged; only where the buttons sit changed.
- A folder tile has its own menu (`.nx-folder-menu`: 열기 · 폴더 수정 · 폴더 삭제) on `contextmenu` and on a 450 ms held finger (iOS sends no contextmenu). The folder sheet is `#nx-folder-pop` (`.nx-sheet-head` / `.nx-sheet-body` / `.nx-sheet-foot`; a bottom sheet at ≤640px, where `.nx-menu` is one too).
- Dragging (src/settings-ux/tile-drag.ts (2.0.0에서 지움)): the dragged tile is a clone stripped of every `id`, `data-*` and `aria-*` (`.nx-drag-ghost`), so no list query finds it; `html.nx-tile-drag` is set for the length of a drag (drop places light up), `.nx-drop` marks the place under the pointer, the list scrolls near its edges. A held finger (360 ms) lifts a tile; a character tile's own `contextmenu` menu is skipped while `nx-tile-drag` is set. Both tabs drag this way, mouse and finger: a `dragstart` on a tile is cancelled in the capture phase and preset tiles are set `draggable=false`, so the browser's own drag (the vendor's preset reorder, and the long-press drag a wide touch screen such as an unfolded Fold starts, which cancelled the touch and the hold with it) never begins.
- Order: a tile dropped between two others (`.nx-insert-before` / `.nx-insert-after` on the neighbour) is set down there; the bar on that side is the neighbour's `::before`, drawn over the tile's picture (`::after` is the tile's badge). 캐릭터 tiles are ordered by CSS `order` from `onx_folders.order[botId | "__global__"]` (ids; cards are never moved in the DOM, the vendor still collects them as it did); folder tiles take `order` −100000+i and reorder among themselves (the folder array's own order); preset tiles reorder, by mouse or finger, through one settings write of `card.presets` (the vendor's own drag reorder is no longer reached).
- A held finger that does not carry the tile anywhere (still within 12px when the ring on the lifted tile is full, 1170 ms after the lift; released sooner, nothing happens) gets the tile's menu instead of a move: the ⋯ menu for a character, 열기 · 수정 · 삭제 for a folder, and in 선택 mode a `.nx-button-menu` mirroring the 선택 bar for everyone picked (the held tile joins them). In 선택 mode the picked tiles are dragged together; a picked tile that leaves view (filed away, another folder opened) is unpicked.
- 폴더 메모 (`memo`, character folders only; `[data-folder-field="memo"]` in the sheet, `[data-folder-memo]` on the tile): who belongs in the folder. It is the only thing the LLM is shown of a folder besides its name, and the switch for it: the character LLM (create-from-description), the main tagger and the streaming state list only the folders with a memo, and with none of those the requests are word for word as before. A folder without a memo is filled by hand and still gives its shared looks.
- A preset tile's held / right-click menu, for a preset that is not the applied one, does what the ⋯ menu does without applying it: 이 프리셋 적용, 2순위로 사용하기/해제, 복제, 폴더로 이동…, 참고컷 생성, 참고컷 제거 (when it has one), 삭제. 참고컷 등록 from a file stays with the applied preset's ⋯ menu.
- 참고컷 크게보기: in that menu when the preset has a reference cut, and as `#nx-preset-look-view` (hidden without one) in the applied preset's ⋯ menu. It opens the picture the tile shows in `openImagePeek(…, { closeBelow: true })`: 닫기 is a wide button at the foot of the screen, and the picture ends above it. Nothing is applied.
- 전역 로스터 as a folder (`[data-ux-global-folder]`, `order:-200000`): the last child of `#nx-char-session-list`, drawn first in the grid before the folders, hidden inside a folder and among search results. A tap is the scope switch (`#nx-char-scope-bar` itself is never on screen; 다른 봇's list presses it as before), and a chat's tile dropped on it moves to 전역 로스터 (`FolderViewOptions.dropInto`). 전역 로스터's own bar (`.nx-global-bar`, in its `[data-folder-scope="global"]` wrap) has `[data-global-back]` (↩ 현재 챗 캐릭터) and `[data-global-pin]`, which puts the folder away or back (`onx_folders.hideGlobalFolder`, absent when shown).
- 캐릭터 목록 저장 위치 (`#nx-roster-store` in 대시보드 › 데이터, ours alone; the frozen UI collects nothing from it): `#nx-roster-store-mode` (`lorebook` | `plugin`, kept as `onx_folders.rosterStore`) asks, then copies every bot's roster to the new place once and says how it went in `#nx-roster-store-status`; nothing in the old place is deleted. `#nx-roster-orphans` (고아 메모리 정리) opens `#nx-orphan-pop`: one `[data-orphan]` checkbox a thing kept for nobody (a deleted bot's people or folders, ticked; a conversion's left-over copies, unticked), `[data-orphan-go]` deletes the ticked. A bot's folder sheet (`#nx-folder-pop`) has `[data-folder-store]` (이 폴더의 캐릭터는 플러그인 저장소에 저장): the folder's own choice while the 대시보드 says 로어북, ticked and disabled while it says 플러그인 저장소; 전역 로스터's folders and preset folders have none.
- Shift · Ctrl+click on a character or preset tile (src/settings-ux/range-pick.ts (2.0.0에서 지움)), as in a file window: Shift+click picks every shown tile from the anchor to the clicked one and lets the others go (with Ctrl/⌘ as well, the run is added); Ctrl/⌘+click picks or unpicks one. Either turns 선택 on when it is off, and neither chooses, applies or opens anything. The anchor is the tile last tapped or Ctrl-clicked while picking, else the tab's chosen tile (the open character, the applied preset).
- 생성 옵션 › 「텍스트 대사도 같이 강조하기」 (`#nx-speech-text-weight`, `card.speech_text_weight`, off by default; collected by the `runtime-rebuild` patch beside `speech_huge_text`): with 말풍선 강조 other than 1 the line goes inside the bubble's weight group, `2::speech bubble, korean text:대사::` (`2::speech bubble, huge text, korean text:대사::` with 글씨 크게). A `::` in the line is written `:`. Weight 1, or the switch off, changes nothing.
