# REPOMAP — Inlay Nexus 2.0

> **Read this first.** It is the structural map of the repo, written for whoever
> (human or LLM) has to change something. Every section answers "where do I go to
> change X?" rather than restating what the code says.

---

## 1. What this plugin is

A RisuAI plugin that watches chat messages, asks an LLM to turn prose into
Danbooru-style image prompts, generates images (NovelAI or ComfyUI), and overlays
them on the chat.

It ships as **one JavaScript file** that Risu loads as an ES module.

---

## 2. The one thing you must understand: the frozen UI

The plugin has two halves, and **only one of them is source code in this repo.**

| Half | Source | Size | Can we change it? |
|---|---|---|---|
| **Backend** (this repo's `src/`) | TypeScript | ~12.7k lines, 51 files | Yes — this is our code |
| **UI** (`vendor/inlay-nexus-ui.js`) | *none — upstream Vite build* | 503 KB | **No.** Treat as a binary |

(1.x was 9.2k hand-written lines, 7.1k of them in a single `native-backend.js`
IIFE. 2.0 is slightly longer because types and intent comments are now written
down; the win is that no file exceeds ~950 lines and each has one job.)

The UI was built by a separate upstream project whose source we do not have. It is
pre-patched to talk to us through `globalThis.__INLAY_NATIVE__` instead of HTTP.

**Consequence:** the backend's job is to satisfy a fixed contract. We may rewrite
*how* we answer, never *what* we answer. That contract is
[`docs/UI-CONTRACT.md`](docs/UI-CONTRACT.md) and it is enforced by `npm run parity`.

### Two hard constraints the build enforces

1. **Our code must declare zero top-level names.** Both halves share one module
   scope, and the UI already declares `style, Zt, on, ta, Kt, Jt, sn, gn`. We build
   as an IIFE so collision is structurally impossible.
2. **The final file must stay an ES module.** The UI ends in a top-level `await`.

---

## 3. Directory map

```
inlaynex2.0/
├── REPOMAP.md            ← you are here
├── AGENTS.md             ← rules for making changes
├── vite.config.ts        ← the whole build (~190 lines; replaced a 1,145-line script)
├── vendor/
│   └── inlay-nexus-ui.js ← FROZEN. Never edit
├── prompts/*.txt         ← LLM prompt pack, embedded by vite.config.ts (see §9)
├── reference/            ← the 1.x sources, kept read-only for diffing. Not built
├── docs/
│   ├── UI-CONTRACT.md       ← every route + bridge method the UI depends on
│   ├── SERVICE-CONTRACTS.md ← exported signature of each service module
│   └── OPTIMIZATIONS.md     ← what got faster and how it was measured
├── tools/
│   ├── audit.mjs         ← structural invariants of the built file
│   ├── smoke.mjs         ← boots the built file and drives real requests
│   ├── bench-gallery.mjs ← a cold gallery must list without decoding images
│   ├── check-docs.mjs    ← fails if these docs name a path that has moved
│   ├── build-tests.mjs   ← compiles pure modules to .test-build/ for the unit tests
│   └── parity/           ← old-vs-new behavioural diff (the safety net)
├── tests/*.test.mjs      ← unit tests for pure modules
└── src/                  ← see below
```

`.test-build/` and `.parity/` are generated scratch directories; both are
gitignored. `dist/omninexus.js` *is* committed — it is the file users load.

---

## 4. `src/` layout — layered, no cycles

Dependencies point **downward only**. If you find yourself needing an upward
import, the logic is in the wrong layer.

```
main.ts                     entry: builds the bridge, publishes globals
  │
  ├─ bridge/                globalThis.__INLAY_NATIVE__ + the UI-contract globals
  │
  ├─ api/                   HTTP emulation: declarative route table + auth
  │
  ├─ services/              use cases, one file per noun (settings, jobs, gallery…)
  │
  ├─ domain/                pure business rules (characters, lore, prompts)
  │
  ├─ providers/             outbound I/O (llm, nai, comfy)
  │
  ├─ storage/               persistence (device store, stores, images)
  │
  ├─ config/                defaults, migration, presets
  │
  └─ core/                  types, utils, debug — depends on nothing
```

### Where do I go to change…?

| I want to change… | Go to |
|---|---|
| A default setting value | `src/config/defaults.ts` (regenerated — see the file header) |
| How old settings upgrade | `src/config/schema.ts` |
| Add/rename an API route | `src/api/router.ts` (one table entry) |
| Auth / query-string parsing | `src/api/http.ts` |
| What the tagger LLM is told | `prompts/tagger.txt`, assembled in `src/services/tagger.ts` |
| How a shot becomes an NAI prompt | `src/services/generation.ts` |
| Comic kind / line range / V5 page build | `src/domain/comic/`, `src/services/comic.ts`, `buildComicGenerationForShot` |
| V5/V4 shot routing, keys, coords, speech | `src/domain/nai/` |
| Character name/alias matching | `src/domain/character/identity.ts` |
| Session + global roster merging | `src/domain/character/roster.ts` |
| Which lorebook entries get injected | `src/domain/lore/assemble.ts` |
| NovelAI request payload | `src/providers/nai/payload.ts` |
| NovelAI HTTP / ZIP response handling | `src/providers/nai/http.ts` |
| Add an LLM provider | `src/providers/llm/providers.ts` |
| Request/response reshaping per provider | `src/providers/llm/transform.ts` |
| How rows are saved | `src/storage/stores.ts` |
| Image caching / data URLs | `src/storage/image-urls.ts` |
| The job pipeline order | `src/services/jobs.ts` |
| How many old jobs to keep | `src/domain/jobs/retention.ts` (`JOB_RETENTION_LIMIT`) |
| Manual roster fill (페소에서 / 가져오기) | `src/services/char-import.ts` — lore uses `collectAssetNaiTags` + `buildCharacterLooksMessages`; no-meta → `collectBestLookAssets` + autotag then lore text; save via `mergeRosterFromTagged` |
| Whether a message is already busy | `src/services/job-locks.ts` — shared by `jobs` and `cards`; do not re-derive it |
| Gallery / explorer queries | `src/services/gallery.ts` |
| Anything the UI reads off `globalThis` | `src/bridge/ui-globals.ts` |
| 플로팅 뷰어 로딩 / 읽기 위치 / 접힘 / 투명도 / ‹ › 점·더블탭 | `tools/vendor-patches/float-viewer.js`, `float-viewer-input.js`, `float-viewer-position.js`, `float-viewer-render.js`, `float-viewer-style.js`, `float-viewer-drag.js`, `float-viewer-nav.js` — `runtime-rebuild.mjs`에서 검증 후 UI 클로저에 삽입 |
| 호스트 왕복·리스너·세션 판정 (최종 번들에 마지막으로 적용) | `tools/vendor-patches/host-traffic.mjs` — 검사는 빌드 뒤 `tools/check-host-traffic.mjs` (배포 코드를 그대로 잘라 실행) |
| 무엇이 보이는가 → 무엇을 보내는가 (구도 · 벗은 상태 · POV; 생성 옵션 「구도에 맞는 태그만」 `card.frame_tags`) | 한 사람의 캡션은 한 줄기로 정해짐 (`src/domain/character/tags.ts` `composeCaption`): ① 시점 인물이면 캐릭터가 아님 — 캡션·인원 수 없이 손만 메인 프롬프트(만화는 그 컷의 줄)로 `pov-hands.ts` (`services/generation.ts`) ② 어디가 보이는지 한 번 결정 `frame.ts` `resolveView`: `frame` 칸 → 만화 `upperbody` 컷 → 그 사람 action의 구도 태그(`frameFromTags`) → 혼자일 때 샷의 `camera`. 항상 켜져 있고, 스위치는 모델에게 `frame`을 적게 할지만 정함(`frame-rules.ts`) ③ 보이는 부위의 것만: 저장 외형·부위별 칸·옷(`lookInFrame` · `wornInFrame`), 벗은 상태가 드러내는 것(`wear-state.ts` `wearTagsForWearState`의 `shows`) ④ 모델이 쓴 태그도 같은 기준 `act-tags.ts` (표정은 얼굴, 자세는 몸통, 하체 행위는 하체) ⑤ 맨 끝에 미성년 노출 방지. 벗은 상태는 상·하체 각각 입음/반라/벗음(`wearOf`; `nude`는 없고 저장된 `nude`는 `half`로 읽음). 만화 컷도 같은 길: `domain/comic/caption.ts`, 구도를 말하지 않는 `closeup` 컷은 컷의 base(없으면 action)가 가리키는 부위를 구도로 읽음(`frame.ts` `closeupView`, 아무 부위도 없으면 얼굴), 저장된 외형을 안 보내는 것은 `cross_section` 컷뿐. 세부 부위(`frame.ts` `FrameSpot`: eyes · mouth · armpits · belly · genitals · anus · ass · thighs)는 부위보다 좁은 확대: 그 자리의 외형 태그만(`lookSpot`), 옷은 부위 단위, 벗은 상태 태그는 그 자리 것만(`wearTagsForWearState`의 `shows`), 미성년은 몸의 세부 부위를 부위로 넓힘(`withoutBodySpots`). 컷 인물의 `frame`과 컷의 base는 `comicSlotToCharacter`가 `shot.characters`로 실어 줌. 프롬프트의 예전 줄은 코드가 바꿈(`upgradeWearRule` · `upgradeComicPrompt`) |
| 미성년 가드 (미성년으로 그려지는 사람의 노출 그림을 만들지 않음) | 판정(나이 18 · 단어)과 지우는 태그 목록은 `src/domain/character/underage.ts` 한 곳. 자리별 가드(캡션 `tags.ts`, 만화 `comic/caption.ts`, 메인 줄 `services/generation.ts`, 시점 인물 `pov-hands.ts`, 미리보기, 감정 에셋 nude)는 그대로 있고, 그 위에 **최종 관문** `guardPicture`: 그림이 나가는 두 함수 `providers/nai/client.ts` `generateT2i` · `providers/comfy/client.ts` `generateViaComfy`가 필수 인자 `{ minor }`로 지남(빠뜨리면 빌드가 안 됨, 값이 없으면 막는 쪽). 그림에 미성년이 있으면 모든 줄에서 노출 태그를 빼고, 줄에 그렇게 적혀 있어도(loli, 15 years old) 막음. 계획은 `GenerationPlan.minor`, 다시 그리기는 `cast-ids.ts` `castHasMinor`. **새로 그림을 보내는 길은 이 두 함수로만.** 테스트: 누가 미성년인가 `tests/genitals-when-visible.test.mjs`, 어느 길로도 안 나가는가 `tests/underage-guard.test.mjs` |
| 부위별 칸 (캐릭터 수정 창의 얼굴 특징 · 가슴 · 상체 몸 · 하체 몸 · 손 · 신발 · 상체/하체 벗었을 때만) | 목록과 정리 `src/domain/character/body-fields.ts` (`BODY_LOOK_FIELDS` · `bodyFieldsOf` · `normalizeBreastSize`; 채운 칸만 저장), 코스튬별 덮어쓰기는 `costume.ts` `COSTUME_LOOK_FIELDS`에 들어 있어 저절로, 저장 허용 목록 `src/storage/character-roster.ts` `fields`, 합치기 `roster.ts` `foldCharacterUpsert` · `save-record.ts`, 읽기 `services/characters.ts`, 캡션 `tags.ts` `composeCaption`의 `bodyLooks`. 벗었을 때 붙는 태그는 성별이 아니라 칸을 따름: `wear-state.ts` `wearBody` (가슴 칸이 있으면 누구든 가슴, 자지 칸이 있으면 누구든 penis, 여캐면 futanari). 편집 화면: 시트 `docs/settings-ux-preview.html`의 `.char-body-row` + 숨은 카드 `vite.config.ts` (`VENDOR_CHAR_TAB_LOOKS_HTML_PATCH` · `…GENDER_READ_PATCH` · `…GENDER_MERGE_PATCH` · `…WEAR_HTML_PATCH` · `…CLEAR_LOOKS_EVT_PATCH`) |
| 캐릭터 목록 저장 위치 (대시보드 › 데이터, 폴더 수정 › 저장 위치, 고아 메모리 정리) | 저장 `src/storage/roster-store.ts` (플러그인 저장소의 봇별 목록), 읽기·쓰기 경로 `src/storage/character-roster.ts` (`storeHome` · `rosterRows` · `mutateCharacterRoster`: 읽기는 `whole`이면 저장소만, 아니면 저장소 줄 우선 + 로어북 줄; 쓰기만 설정을 따름), 변환·정리 `src/services/roster-store.ts` (`setRosterStoreMode` · `orphanReport` · `cleanOrphans`), 화면 `src/ui2/lists-chars.ts` (캐릭터 ⋯ › 저장하는 곳) · `src/ui2/orphans.ts`. 전역 로스터(모듈 로어북)는 대상이 아님 |
| 폴더 (캐릭터 · 스타일 프리셋 탭, 끌어다 놓기, 폴더 공통 태그) | 순수 로직 `src/domain/character/folders.ts` (정규화·이동·`withFolderLooks`), 저장·샷 연결 `src/services/folders.ts` (`rosterWithFolderLooks` → jobs · inline-tagging · cards 리롤 · 감정 에셋, `folderListForLlm`/`fileNewCharacter` → 새 캐릭터 LLM · 메인 태거 · 스트리밍 상태: 폴더 메모가 적힌 폴더만, 이름과 메모로), 화면 2.0 목록 (껍데기의 폴더 타일 · 끌어서 옮기기 → `HOOKS.drop`, app.ts). 점검 `tests/character-folders.test.mjs` |
| TTS 엔진 ElevenLabs · 생각 에코 | 엔진 `src/providers/tts/eleven.ts`, 목소리 목록 `src/services/eleven-voices.ts` · 화면 `src/ui2/lists-voice.ts` (Gemini와 같은 "자기 목소리" 엔진: `elevenVoices`, 카드의 `elevenKey`); 생각 에코는 `TtsPlayer.echo` (`src/providers/tts/player.ts`, 재생 때 입히는 send·delay), 생각 표시는 `segment.ts`의 `thought` |
| BGM·효과음 (메뉴 "BGM·효과음", 모듈 ⚛️ omni bgm / ⚛️ omni 효과음) | 순수 로직 `src/domain/sound/` (태그·매칭·오디오 판별·모듈), 데이터 `src/storage/sound-store.ts` (`omnisound.data`), 모듈·에셋 `src/storage/sound-module.ts`, 재생 `src/providers/sound/player.ts`, ElevenLabs 효과음·BGM 생성 `src/providers/sound/elevenlabs.ts`, JEV·LLM 효과음 고르기 `src/providers/sound/choose.ts`, 실행 `src/services/sound-runtime.ts`, 화면 `src/sound-ui/` (TTS 루트를 공유, 메뉴 페이지는 `page.ts`). 채팅 ♪/▶ 버튼과 TTS 목록·이어 읽기의 BGM·효과음 줄은 `src/tts-ui/host-chat.ts` + `TtsSoundCuePlayer`(`src/services/tts-runtime.ts`, 소리 런타임이 등록) |
| 스트리밍 태그 생성 (생성 옵션 → "Risu 메인 모델 메시지 스트리밍 중에 태그 생성", 모듈 ⚛️ omni 스트리밍태그) | 블록 해석 `src/domain/prompt/inline-shots.ts` (패턴은 `inline-shot-pattern.ts`: 태그 괄호 다섯 쌍 `INLINE_BRACKETS` — `[[ ]]`·`⟦ ⟧`·`%%`·`$$`·`@@` — 을 읽기는 항상 전부 받고, 「블록 괄호」 `card.stream_tag_bracket`은 모델에게 알려 주는 괄호와 답변 마지막 저장 때 남은 칸을 다시 쓰는 괄호(`rebracketInlineBlocks`)만 정함. 다른 모듈의 Lua가 `[[inx8]]` 안의 `[inx8]`을 자기 표시로 읽어 메시지를 잘라 먹는 채팅용, L줄 계산은 `message-body.ts`가 블록을 가림), 규칙·채팅 상태·`beforeRequest` `src/services/inline-tagging.ts` (규칙 본문은 `tagger.ts` `taggerRules`), 모듈 `src/storage/inline-tag-module.ts` + 표시 정규식 `src/domain/inray-display.ts` (칸 크기는 그림과 같은 목록으로 읽음: `nai-meta/aspect.ts` `ASPECT_ALIASES`; 「자동 비율 조절」 off면 `slotRestSize`로 이미지 설정 크기), 스트리밍 감지 `tools/vendor-patches/stream-inline-runtime.js`, 작업은 줄 단위 묶음 경로(`jobs.ts` `inline_tagged`), 박제는 같은 두 번(응답 완료 / 전부 끝난 뒤)이지만 본문 비교 없이 메시지 id로 찾아 한 장씩 `src/services/inline-bake.ts` (`chat-bake.ts` `rewriteMessageById`: 저장이 겹치면 다시 읽음), 우리 태거 요청 식별 `src/providers/llm/own-requests.ts`. 「이미지 바로 생성」 off: 대기 칸 박제·탭 생성 `src/services/inline-waits.ts` (`/v1/inline-tags/park`, `/v1/inline-tags/generate`), 탭 감시 `src/image-ui/wait-taps.ts`, 분홍 칸 표시 `waitDisplayRegexScript`. 한 답변 안 블록끼리 옷 상태·코스튬·장소 이어받기(메모리, 답변 끝에 세션 노트 한 번) `src/services/stream-continuity.ts`. 메인 모델에 알려 주는 인물 목록은 이 채팅에 나온 사람만(`withoutAbsentCast`: 목록에 보이는 이름은 이야기에 끼어듦); 「저장된 캐릭터 목록 전부 보내기」 `card.stream_roster_all`을 켜면 외형 저장된 전원. 등록도 안 됐고 외형도 안 적힌 인물이 블록에 나오면 「외형 없는 인물은 보조 모델로 채우고 생성」 `card.stream_fill_looks`(기본 ON): 그 블록의 작업만 캐릭터 LLM을 기다림 `src/services/shot-looks.ts` (`peopleWithoutLooks` · `makeMissingLooks`, 요청은 `character-create.ts` `describeCharacters`, 저장은 그 작업의 버퍼된 쓰기), 지시문 `domain/character/speaker-looks.ts` `shotLooksInstruction` |
| The bridge object itself (`fetch`, `ready`) | `src/bridge/native.ts` |
| Shot-tag 도화지 (갤러리 「샷 태그 수정」) | `src/tag-studio/` — peel/assemble in `peel.ts`/`model.ts`, overlay in `mount.ts` |
| 설정창과 굳은 UI 사이 | `src/settings-ux/mount.ts` — `__INLAY_SETTINGS_UX__`: 굳은 UI가 그리는 탭 마크업을 그대로 두고(설정 저장 · 덱 때문에 아래에서 돈다), 숨은 탭 줄과 ✕를 넣어 2.0 창이 그 UI를 양식 없는 탭(`changelog`)에 세워 둘 수 있게 한다 (`src/ui2/embed.ts`). 1.x 설정 화면(미리보기 판 · 그 CSS · 연결 코드 · 1.x 소리/TTS/감정 화면)은 2.0.0에서 지웠다. |
| 2.0 설정창 (홈 12칸 · 장소 · 시트) | 유일한 설정창. 화면은 `docs/ui-2.0-shell.html` 그 자체다: 그 파일의 CSS·마크업·스크립트를 `tools/extract-shell-ui.mjs`가 `src/ui2/shell.generated.ts`로 옮기고(빌드 때마다, 손으로 고치지 않는다) `src/ui2/app.ts`가 섀도 트리에서 돌린다. 줄과 설정 이름의 짝은 껍데기 안 `BIND` 표, 값 변환은 `src/ui2/binds.ts`, 읽기·쓰기는 `src/ui2/store.ts` (`card.x` 플러그인 설정 · `tts:` · `snd:` · `view:` · `emo:`), 시트의 키·연결 확인은 `src/ui2/sheets.ts`, 홈의 숫자는 `src/ui2/home.ts`. 밖에서 창을 어느 곳(사람의 시트)에 여는 길은 `__OMNI_UI2_OPEN__` (app.ts). `tests/ui2-keys.test.mjs`가 BIND의 이름이 실제 설정인지 지킨다. |
| 설정 묶음 (관리 › 설정 묶음) | `src/services/settings-presets.ts`, `src/domain/settings-preset.ts`, 화면 `src/ui2/backup.ts` — 일반 설정 + 노트 4종, 기존 스타일/연결 유지 |
| 설정 찾기 (2.0 창 위의 찾기) | 껍데기 엔진의 `searchHtml` (줄 이름 · 예전 이름으로 찾기). LLM한테 묻기의 프롬프트 · 해석 `src/domain/settings-ask.ts`, 호출 `src/services/settings-ask.ts` (`/v1/settings/ask`) |
| 박제 후 읽기 | `src/services/tts.ts` (`card.tts_*`) |
| TTS 채팅 재생 버튼 (OmniTTS 모듈) | `src/domain/tts/module.ts` — display regexes only, all ordered after every other module; never edit the reply before other modules see it. Controls are zero-width so wrapping never changes |
| 플로팅 태그 (🟪, 대시보드) · 말풍선 바로가기툴 접어두기 | 덱의 카드 `src/image-ui/deck-cards.ts` (🟪 막대는 2.0.0에서 지웠다; 어느 답장인지 `src/domain/viewer/reply-at.ts`, 채팅 화면 읽기 `src/viewer/chat-screen.ts`, 아래 채팅으로 안 넘기기 `src/services/viewer-presence.ts`), 접기 `src/domain/message-controls.ts` (`messageControlsOf`), 🔢 줄 `tools/vendor-patches/message-runtime.js` (`__OMNI_IMAGE_COUNTS__`), 설정창의 장수는 2.0 창 그림 › 한 답장에 (`card.image_min` / `image_max`) |
| Risu 채팅 화면이 떠 있나 (화면 교체·탐색·크기 변경 시 한 번 확인) | `src/services/chat-screen-watch.ts` — TTS 창·플로팅 태그·플로팅 뷰어가 화면과 상위 요소의 변경 감지를 공유한다. 벤더는 `__OMNI_CHAT_SCREEN__`로 듣는다. |
| TTS 버튼 ↔ 원문 줄 연결 | `src/domain/tts/anchors.ts` (rendered line text → parsed segment), `src/tts-ui/host-chat.ts` (bind, dead/narration/playing attributes) |
| TTS 캐릭터 음성 고르기 (LLM·JEV·임베딩) | `src/providers/tts/selection.ts` — 같은 봇의 다른 캐릭터가 쓰는 음성은 뒤로, 비슷하면 덜 쓰인 음성(`VoicePickOptions`, `voicePickOptions()` in `src/services/tts-characters.ts`). 태그는 `src/domain/tts/voice-words.ts`의 고정 사전으로 영어로 보내고 한국어로 받는다; 기본 음성의 영어 이름·세분화 태그는 `src/config/tts-presets.json`의 `en`·`fine` (`tag`는 처음 태그 그대로 — 안 고친 저장본을 알아보는 데 쓴다). 첫 대사 이모지 표는 `src/domain/tts/cue-emoji.ts` |
| BGM 큐의 곡 고르기 (태그로 추리고 장면으로) | 후보·뽑기 `bgmPool`/`drawBgmByScene`/`drawBgmFromPool` in `src/domain/sound/match.ts` (분위기 태그 `BGM_MOOD_TAGS`, 장면 길이 `BGM_CUE_SCENE_MAX` in `tags.ts`), 큐 뒤 장면은 `src/domain/tts/segment.ts`의 `scene` (BGM 큐의 `context`), 실행 `bgmForTags` in `src/services/sound-runtime.ts` (큐마다 고른 곡을 기억). 예제 곡의 상황은 `src/config/sound-samples/bgm.json`의 `note`, 옛 저장본 채우기는 `upgradeSampleBgm` (`omnisound.data` version 4) |
| 효과음 고르기 (임베딩만·앞뒤 문단·상황) | `src/services/sound-runtime.ts` `resolveSfx`/`shortlist`, 점수 `embedPickSfx` in `src/providers/sound/embed.ts`, 앞뒤 문단은 `src/domain/tts/segment.ts`의 `story`. 예제의 의성어·상황·영어는 `src/config/sound-samples/sfx.json` (`en`은 저장하지 않음), 옛 저장본 채우기는 `upgradeSampleSfx` (`omnisound.data` version 3). ElevenLabs 묶음 목록 `src/config/sound-eleven-pack.ts` |
| 캐릭터 LLM 명령수정 / 헤더 참고 | `src/char-command/` — `mount.ts`, `src/domain/character/command-edit.ts` |
| 이 세션 작가 노트 | `src/services/session-author-note.ts`, tagger inject in `src/services/tagger.ts` |
| 캐릭터 작가의 노트 (봇 노트, 세션 노트 앞에 붙음) | `src/services/character-note.ts`, `src/domain/tagging/character-note.ts`, 화면은 2.0 창의 이 채팅 노트 (`src/ui2/chatnote.ts`: 이 채팅 · 이 캐릭터 · 노트 프리셋, `src/ui2/note-outfits.ts`: 인물 탭) |
| 이 채팅의 옷 · 옷 상태 (세션 노트의 `costumes` · `wear`) | 읽기 · 쓰기 `src/image-ui/chat-outfits.ts` (덱의 인물 카드와 이 채팅 노트 › 인물이 같이 쓴다, 지켜야 할 사람은 입음 · 찢어짐만), 상태 계산 `src/domain/character/wear-state.ts` (`wearOf` · `wearFrom`). 노트는 ✒️ · 덱의 노트 · Risu 왼쪽 메뉴 「🏵️ 이 채팅 노트」(`src/image-ui/note-shortcut.ts`)에서 연다 |
| 봇·세션 이미지 프리셋 (세션 → 봇 → Omni) | `src/services/preset-bindings.ts`, `src/domain/style-presets/binding.ts`; jobs/tagger read `effectivePresetIdFor` once per request |
| Reaching the Risu host API | `src/core/host.ts` — the only place that touches `globalThis.risuai` |
| 채팅 위 토스트 (그림 진행 · 분홍 칸 · 대사 목소리 · 알림) | 한 줄 `src/services/host-toasts.ts` (`showToast` / `hideToast`, 프로즌 UI는 `__OMNI_TOASTS__`), 무엇을 어떤 순서 · 모양으로 `src/domain/toast-lane.ts`, 목소리 오류 문구 `src/domain/tts/notice-words.ts`. 진행 카드의 때 맞추기는 `tools/vendor-patches/progress-toast-runtime.js`, 문구는 `src/ui-contract/progress-toast.ts`. 자리는 관리 › 알림 › 진행 알림 › 자리 (`card.toast_anchor`) |

---

## 5. Request lifecycle (the path every UI action takes)

```
UI calls K("/v1/gallery?session_id=…")        vendor/inlay-nexus-ui.js
  → globalThis.__INLAY_NATIVE__.fetch(...)    src/bridge/native.ts
  → await ready()                             src/bridge/native.ts   (once, memoised)
  → route lookup                              src/api/router.ts      (table, not if-chain)
  → auth check                                src/api/http.ts
  → handler                                   src/services/*.ts
  → data                                      src/storage/stores.ts
  → JSON back to the UI
```

The router is a **table**, so adding a route is one entry and never touches
dispatch logic. The 1.x version was a 286-line `if/else` chain.

---

## 6. Storage model

Risu gives us one async key/value store (`getLocalPluginStorage()`, IndexedDB).
On top of it we keep five logical row stores plus per-image blobs.

| Key | Holds |
|---|---|
| `onx_native_settings` | the settings object |
| `onx_nxstore_meta` | prompts, toggles, favourites, reference/vibe metadata |
| `onx_nxcrefd_vibe_<hash>` | character reference encoded-feature cache (existing key retained); new writes leave small index rows in `onx_nxstore_meta`. Old inline caches remain readable without boot-time migration or cleanup. |
| `onx_nxstore_cards` | generated image cards |
| `onx_nxstore_characters` | roster rows, keyed `"<scope>\t<id>"` |
| `onx_nxstore_jobs` | job rows (newest 3 + any still running; see `src/domain/jobs/retention.ts`) |
| `onx_nxstore_images` | image metadata (**not** bytes); may include `location.asset_path`. No `assistant_preview` — newest 20 card metas keep that for stream rematch (`src/domain/gallery/preview-retention.ts`) |
| `onx_nximg_<id>` | leftover 1.x / old-fallback bytes, base64 (read-only; new shots never write this) |
| `onx_session_author_note_<sessionId>` | per-chat author's note (`{prefix,suffix,preset_id}`; not the global `author_note` prompt) |
| `onx_session_author_note_presets` | reusable session-note phrases |
| `onx_preset_bindings` | image preset per bot and per session (`{characters:{[chaId]:presetId},sessions:{[noteSessionId]:'omni'|presetId}}`); unset follows the bot, then Omni |
| `onx_folders` | 폴더 of the 캐릭터 and 스타일 프리셋 tabs (`{version:1,characters:{[botId \| "__global__"]:[{id,name,members[],…shared looks}]},presets:[{id,name,members[]}]}`, `src/services/folders.ts`). `order:{[botId | "__global__"]:[id…]}` is the 캐릭터 tab's tiles as arranged by hand (absent until someone does). Members are ids; a character or preset record never holds its folder, so with no folder made nothing reads or saves differently. A character folder's shared looks (폴더 공통 태그) join a member only on the roster copy a shot is built from (`rosterWithFolderLooks`). `rosterStore:'plugin'` (대시보드 › 캐릭터 목록 저장 위치) and a bot folder's `store:'plugin'` say whose people are written to plugin storage instead of into the bot; `hideGlobalFolder:true` puts 전역 로스터's folder tile away. All three are absent by default. Read and written through `src/storage/folder-data.ts`. |
| `onx_roster_store` · `onx_roster_store_<botId>` | A bot's people kept in plugin storage (`src/storage/roster-store.ts`): the first lists the bots that have a key (`{version:1,bots:[id…]}`), the second is one bot's `{version:1,rows:[…],gone:[id…],old?:[…],whole?:true}`. Neither exists until 캐릭터 목록 저장 위치 or a folder's 저장 위치 is used. `whole` (set by every write while 캐릭터 목록 저장 위치 says 플러그인 저장소): `rows` are the bot's whole roster and its `omni.nexus.data.global` entry is not opened to read it, nor the bot fetched for it. Without it `rows` win over rows of the same id in that entry, which fills in everyone else; `gone` are ids deleted here whose old copy that entry still holds; `old` is what was kept aside when rows were written back into the bot (never read). A read never asks what is chosen, only what is kept (`rosterRows` in `src/storage/character-roster.ts`): a write decides where a row goes. |
| `onx_tts_roster` · `onx_tts_roster_<botId>` | A bot's TTS characters (목소리 배정) kept in plugin storage while 저장하는 곳 › 캐릭터 정보 is 플러그인 저장소 (`src/storage/tts-roster.ts`, through `src/storage/bot-store.ts`): the first lists the bots that have a key (`{version:1,bots:[id…]}`), the second is one bot's `{version:1,value:{characters:[…]}}`. What is kept there is the bot's whole list and wins over its lorebook entry (`omni.nexus.tts`); back to 봇 로어북 it is written into the bot and deleted here. |
| `onx_inlay_shots` · `onx_inlay_shots_<botId>` | The chat pictures kept in Risu's inlay storage while 저장하는 곳 › 채팅 그림 is 인레이 저장소 (`src/storage/shot-inlay.ts`): the list a bot's `additionalAssets` would have been, `{version:1,value:[[asset name, inlay id]…]}`, so a picture saved writes this key and never the bot. The inlay id also rides in the asset name (`inxshot_<id>.s<room>.i<inlay id>.webp`), so a chat's token still draws and 크게보기 still reads a picture whose list was lost. 표정 · 배경 kept as inlays need no key of their own: their record in `omniemotion.data` holds `inlay:<id>` as the path. Which place is chosen lives in `onx_folders` (`pictureStore`, `spriteStore`). |
| `onx_author_note_presets` | saved texts for the main tagger author's note (`{items[{id,name,text}]}`); shipped examples are not stored |
| `onx_pending_shot_assets` | shots saved while an image job ran but not yet registered in the character (`[{target:{id,index},rows:[{name,path}]}]`); registered with the bake, or at the next start |
| `onx_char_command_presets` | LLM 명령수정 phrase presets (legacy device row; live list is `card.command_presets`) |
| `onx_settings_presets` | Dashboard settings presets, hidden examples and last applied id; no style collections or credentials. |
| `onx_ui2` | What the 2.0 settings window remembers on the device, not a setting: `{tipDone}` once the hint above a place was closed (`src/ui2/app.ts`). |
| `onx_quick_setup` | ⚡ 빠른 설정 opened or applied (`{at}`): a first install (no settings saved before) opens it by itself only until then (`src/settings-ux/quick-setup.ts`). |
| `onx_session_slice_census` | Which chats hold session rows in their own lorebook (`{v:1,has:[sessionId…]}`): a start reads those chats and no other (`src/storage/chat-session-store.ts`). Missing, the first start looks through the chats once and writes it. |
| `onx_module_marks` | A content mark per module of ours as last written (`{[moduleId]:mark}`): a start whose marks match, with the module still switched on, reads no module list (`src/storage/module-write.ts`). |
| `omnitts.data` | TTS settings, voice library, folders and **global** TTS characters (`src/storage/tts-store.ts`). |
| `omnisound.data` | BGM·효과음 settings, lists, glossary (`src/storage/sound-store.ts`). |
| `omnisound.bots` | A bot's own sound (이 채팅 노트 › 소리): `{version:1,bots:{[botId]:{bgmOnly,folders[],tracks[],jevNote}}}` (`src/storage/bot-sound.ts`). Read once and held, so a music or voice pick never opens the bot or its lorebook. `bgmOnly` with folders or tracks narrows the music picked to them (`bgmForBot`); `jevNote` follows 소리's 「JEV에게 전할 말」 when a voice is picked for that bot's people. A bot with nothing chosen has no row. |
| `omniinline.waits` | Streaming-tag waiting slots: older slots only (new ones are `[[inxwN]]` blocks in the message itself): the shot each pink `[[@inraywait::id…]]` will draw, newest 300 (`src/storage/inline-wait-store.ts`). |
| `omniviewer.marks` | **Device-local** (`getLocalPluginStorage`): where the reader left each chat in 옴니 뷰어, the newest 60 chats. It changes with every line read, so it stays out of the save file (Risu answers each save-file write by rewriting its whole plugin index); a save-file copy an older version left is read once, as the start (`src/storage/viewer-marks.ts`). |
| `omniviewer.places` | Where each reply opens in 옴니 뷰어 (its cast block's place, else its first picture's), the newest 300 (`src/storage/viewer-places.ts`). |
| `omnisound.bgm.index`, `omnisound.bgm.<hash>` | **Device-local** (`getLocalPluginStorage`, never in the save file): BGM link tracks kept for the next play, base64, least recently played dropped past `bgmCacheMb`. Read through the index only, never by listing the store (`src/storage/bgm-cache.ts`). |
| bot lorebook entry `omni.nexus.tts` | A bot's own TTS characters (`src/storage/tts-roster.ts`): disabled, empty key, never injected; same write queue as `omni.nexus.data.global`. 1.2.0 per-chat rows migrate here when the bot is opened. |
| bot lorebook entry `omni.nexus.note.character` | 캐릭터 작가의 노트 (`{version:1,prefix,suffix}`; hand-typed text reads as 선행): disabled, empty key, never injected by Risu; Omni prepends it to the session note for the tagger. Removed when emptied. |

**Keys are frozen.** Renaming one silently orphans every existing user's data.
The same is true of `//@name omni-nexus` in `vite.config.ts` — Risu
namespaces plugin storage by it.

See `docs/OPTIMIZATIONS.md` for how writes were reduced.

---

## 7. How to verify a change

Run in this order; each is fast.

```bash
npm run typecheck   # tsc --noEmit
npm run unit        # 100 unit tests over the pure modules
npm run build       # produces dist/omninexus.js
npm run audit       # structural invariants of the built file + doc link check
npm run smoke       # boots the built file and drives real requests through it
npm run bench       # a 40-image gallery must list without decoding any image
npm run parity      # old vs new behavioural diff  ← the important one
npm run reads       # host reads at a start and per image job must not grow (tools/check-host-reads.mjs)
```

Use the smallest check covering the change (AGENTS.md, Workflow). For text or
button appearance, use `npm run build`. For a feature, use exact test names or paths,
for example `npm run test:feature -- frame comic`. Tests that read the shipped
bundle need a current build. For multiple features, `npm run test:related` checks
types and follows imports and test bundles. Pass changed paths after `--` to exclude
unrelated work. When a dynamic dependency is outside the import graph, name the
affected feature tests explicitly.

During editing, `npm run test:focus -- src/ui2/work-picker.ts` runs tests referring
directly to the change and reports how many indirect files are deferred. When it
finds no direct tests it falls back to the related set. It skips type checking.
Use `test:related` before committing changes across multiple features. Its local
type check is incremental. Use `--fresh` to bypass both caches.

`npm run test:fast` and `npm run test:slow` partition the test files. Browser
files, SafeDOM files and files with a committed time of at least 10 seconds
in `tools/test-times.json` go in slow. Use `-- --list` to preview either selection.
The development commands reuse successful test results for up to one hour in
`.test-passes.json`. Each key includes the test file, project inputs, local prompts,
dependency manifests and runtime. For tests with traceable inputs, esbuild's
import graph determines which source edits expire a pass. Tests with uncertain
dependencies keep the project-wide key. Changes to shared inputs invalidate the
cache conservatively. Use `--fresh` after browser or machine changes.

`npm test` runs all checks uncached for major structural changes and releases.
The runner starts slow files first and runs SafeDOM timing checks in a separate
stage. Compatible Playwright files share one browser per stage with isolated
contexts. `node tools/run-tests.mjs --own-browsers tests/example.test.mjs` restores
independent launches for diagnosis.

Full and development runs start with one file. Every three seconds they sample
CPU and memory while work is queued. Two samples below 50% CPU allow one more
file (up to four overall, two browser files). At 70% CPU the limit drops, and
at 85% new work waits. At 85% memory use or during a League of Legends match
on Windows the limit is one. Running files finish normally. Set
`OMNI_TEST_JOBS=1` to keep the limit at one even on an idle machine.
Builds and checks run separately from the files, at most two at once.

The three bundle-level checks cover different failure modes, which is why all
three exist: `audit` reads the built file as **text**, `smoke` **executes** it,
and `parity` exercises the backend **logic** without the bundle at all. The
missing prompt pack (REPOMAP §8) was invisible to `parity` and to the old
`audit`, which is what prompted `smoke`.

`npm run bench` guards the one property parity structurally cannot see. Parity
diffs **responses**, so work done to produce a response is free as far as it is
concerned — a listing that base64-decodes all 500 images in a gallery passes it
with identical bytes. It is easy to reintroduce, too: a card's placement metadata
and its pixels live in the same row, so any metadata read routed through
`idbGet('images', …)` hydrates the image. `tools/bench-gallery.mjs` seeds 40
images and asserts a cold listing returns no `image_url` at all (proving nothing
encoded synchronously) while every `png_bytes` is still correct (proving the
index path works). Use `imageLocation()` / `imageMeta()`, never `idbGet`, when you
only want metadata.

The unit tests are plain `.mjs`, so `npm run unit` first runs
`tools/build-tests.mjs` to compile the modules under test into `.test-build/`.
They are the 1.x test suite, unmodified apart from import paths — passing them
against the TypeScript rewrite is the evidence that each port is faithful.

**`npm run parity` is the safety net.** It boots the 1.x backend and the 2.0
backend against one deterministic mock Risu host, replays a 118-step scenario over
the entire API surface, and diffs the normalised results. A clean run means no
observable behaviour changed. If you add a feature, add a step to
`tools/parity/scenario.mjs` — that file *is* the feature checklist.

---

## 8. The prompt pack — a trap worth knowing about

The LLM prompts live in `prompts/*.txt` and are **not** imported by any module.
`vite.config.ts` reads them at build time and emits

```js
globalThis.__INLAY_NATIVE_PROMPTS__ = { tagger: "…", format: "…", … };
```

ahead of our IIFE. At runtime `src/config/prompts.ts` looks up each prompt in
three places, in order: that global, a per-request override, then the compiled-in
value in `src/config/prompt-fallbacks.json`.

**Those fallbacks are one-line stubs**, not the real prompts. So a build that
forgets to embed the pack still loads, still generates, and produces garbage —
the tagger prompt silently shrinks from 9,504 characters to 92. Nothing about it
looks broken.

Two guards exist because of this:

- **Adding a prompt file is not enough.** It must also be listed in
  `PROMPT_KEYS` in `vite.config.ts`; `tests/build-layout.test.mjs` fails if you
  forget.
- `tools/audit.mjs` verifies every embedded prompt matches both the file on disk
  and 1.x, **byte for byte** — line endings included, since four of the files
  carry CRLF. That is about keeping the built artifact diffable against 1.x, not
  about the request payload: `cleanText` normalises CRLF before a prompt is ever
  used. `.gitattributes` pins the endings so a fresh clone still matches.
- `tools/smoke.mjs` boots the built bundle with no externally supplied prompts
  and asks it for the tagger over the real route, so a stub cannot pass.

The parity harness cannot catch any of this — it drives the backend module
directly, never loads the built bundle, and installs a prompt pack of its own.

---

## 9. Glossary

| Term | Meaning |
|---|---|
| **card** | one generated image plus its prompt/placement metadata |
| **shot** | one planned image inside a scene, as returned by the tagger LLM |
| **roster** | the characters known for a chat (session rows + globals merged) |
| **scope** | `"__global__"` or a session id — which bucket a character row lives in |
| **session id** | Risu chat identity; `unified_session_id` spans linked chats |
| **content hash** | fingerprint of a message, used to re-attach cards after edits |
| **folder** | explorer grouping, keyed `"<character_id>\|<chat_id>"` |
| **vibe transfer** | NovelAI style-reference encoding |
| **anlas** | NovelAI credit balance |
