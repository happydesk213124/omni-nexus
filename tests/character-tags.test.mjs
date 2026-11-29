import test from "node:test";
import assert from "node:assert/strict";
import * as characterTags from "../.test-build/character-tags.mjs";

import {
  characterHasAppearance,
  classifyGenderFromTags,
  composeCharacterCaptionTags,
  emphasizePersonTags,
  flagOn,
  jewelryFromAttire,
  normalizeGender,
  normalizePersonTagWeight,
  personCountTagsForShot,
  resolveCharacterGender,
  splitLookTags,
  stripPersonCountTags,
  syncGenderIntoAppearance,
  applyWearContinuityToShots,
  incomingLooksForIncomplete,
  appendNoHumansWhenNoCast,
  wrapWearCatalogTags,
} from "../.test-build/character-tags.mjs";

test("syncGenderIntoAppearance inserts girl unless girl/1girl exact token exists", () => {
  assert.equal(
    syncGenderIntoAppearance("happy, shirts, pretty girl", "girl"),
    "girl, happy, shirts, pretty girl",
  );
  assert.equal(
    syncGenderIntoAppearance("1girl, happy, shirts, pretty girl", "girl"),
    "1girl, happy, shirts, pretty girl",
  );
  assert.equal(
    syncGenderIntoAppearance("girl, long hair", "girl"),
    "girl, long hair",
  );
  assert.equal(syncGenderIntoAppearance("happy", ""), "happy");
  assert.equal(syncGenderIntoAppearance("", "girl"), "girl");
});

test("syncGenderIntoAppearance swaps markers when gender changes", () => {
  assert.equal(
    syncGenderIntoAppearance("girl, happy, shirts", "boy"),
    "boy, happy, shirts",
  );
  assert.equal(
    syncGenderIntoAppearance("1girl, long hair", "boy"),
    "boy, long hair",
  );
  assert.equal(
    syncGenderIntoAppearance("boy, short hair", "other"),
    "other, short hair",
  );
  assert.equal(
    syncGenderIntoAppearance("3::1girl, solo::, smile", "boy"),
    "boy, 3::solo::, smile",
  );
  assert.equal(
    syncGenderIntoAppearance("3::girl::, smile", "girl"),
    "3::girl::, smile",
  );
});

test("classifyGenderFromTags uses exact tokens only", () => {
  assert.equal(classifyGenderFromTags("black hair, girl, long hair"), "f");
  assert.equal(classifyGenderFromTags("black hair, boy"), "m");
  assert.equal(classifyGenderFromTags("girlyboy, long hair"), null);
  assert.equal(classifyGenderFromTags("1girl, long hair"), "f");
  assert.equal(classifyGenderFromTags("1boy, short hair"), "m");
  assert.equal(normalizeGender("female"), "girl");
  assert.equal(normalizeGender("girl"), "girl");
  assert.equal(normalizeGender("other"), "other");
  assert.equal(resolveCharacterGender({ gender: "boy", appearance: "girl" }), "m");
  assert.equal(resolveCharacterGender({ appearance: "woman, red hair" }), "f");
  assert.equal(resolveCharacterGender({ gender: "other", appearance: "girl" }), null);
  // shot.sex is act/caption tags, not an explicit gender override
  assert.equal(resolveCharacterGender({ sex: "girl" }), "f");
  assert.equal(resolveCharacterGender({ sex: "missionary", appearance: "boy, short hair" }), "m");
  assert.equal(resolveCharacterGender({ prompt: "1girl, long hair" }), "f");
});

test("personCountTagsForShot keeps both genders (not just 1boy)", () => {
  const tags = personCountTagsForShot(
    [
      { name: "A", appearance: "long hair, smile" }, // no girl token → unknown → girl
      { name: "B", appearance: "boy, short hair" },
    ],
    null,
    "gender",
  );
  assert.equal(tags, "1girl, 1boy");
  assert.equal(emphasizePersonTags(tags, 2), "2::1girl, 1boy::");
});

test("appendNoHumansWhenNoCast only when toggle on and cast empty", () => {
  assert.equal(appendNoHumansWhenNoCast("forest, night", 0, true), "forest, night, no humans");
  assert.equal(appendNoHumansWhenNoCast("forest, no humans", 0, true), "forest, no humans");
  assert.equal(appendNoHumansWhenNoCast("forest, night", 1, true), "forest, night");
  assert.equal(appendNoHumansWhenNoCast("forest, night", 0, false), "forest, night");
  assert.equal(appendNoHumansWhenNoCast("forest, night", 0, "off"), "forest, night");
});

test("personCountTagsForShot solo replaces 1girl/1boy when cast is one", () => {
  assert.equal(
    personCountTagsForShot([{ name: "A", appearance: "girl, long hair" }], null, "gender", null, true),
    "solo",
  );
  assert.equal(
    personCountTagsForShot([{ name: "A", appearance: "boy" }], null, "girls", null, true),
    "solo",
  );
  // mode=off still gets solo when toggle on
  assert.equal(
    personCountTagsForShot([{ name: "A", appearance: "girl" }], null, "off", null, true),
    "solo",
  );
  // mode=off + solo off → empty
  assert.equal(
    personCountTagsForShot([{ name: "A", appearance: "girl" }], null, "off", null, false),
    "",
  );
  // two chars: solo toggle does not apply
  assert.equal(
    personCountTagsForShot(
      [
        { name: "A", appearance: "girl" },
        { name: "B", appearance: "boy" },
      ],
      null,
      "gender",
      null,
      true,
    ),
    "1girl, 1boy",
  );
  assert.equal(emphasizePersonTags("solo", 3), "3::solo::");
});

test("emphasizePersonTags wraps by weight", () => {
  assert.equal(normalizePersonTagWeight(undefined), 3);
  assert.equal(normalizePersonTagWeight(-1), 0);
  assert.equal(normalizePersonTagWeight(9), 5);
  assert.equal(emphasizePersonTags("1girl, 1boy", 0), "1girl, 1boy");
  assert.equal(emphasizePersonTags("1girl, 1boy", 3), "3::1girl, 1boy::");
  assert.equal(emphasizePersonTags("1girl, 1boy", 5), "5::1girl, 1boy::");
  assert.equal(emphasizePersonTags("1boy", 5), "5::1boy::");
  assert.equal(emphasizePersonTags("", 3), "");
});

test("strip leaves only scene tags; main is one wrapped person block", () => {
  const wrapped = emphasizePersonTags("1girl, 1boy", 5);
  assert.equal(wrapped, "5::1girl, 1boy::");
  const body = stripPersonCountTags("1girl, 1boy, from side, indoors");
  assert.equal(body, "from side, indoors");
  const main = `${wrapped}, ${body}`;
  assert.equal(main, "5::1girl, 1boy::, from side, indoors");
});

test("stripPersonCountTags removes plain and weighted person blocks", () => {
  assert.equal(stripPersonCountTags("1girl, 1boy, from side"), "from side");
  assert.equal(stripPersonCountTags("3::1girl, 1boy::, indoors"), "indoors");
  assert.equal(stripPersonCountTags("3::1boy::, bedroom"), "bedroom");
  assert.equal(stripPersonCountTags("3::1girl, solo::, portrait"), "portrait");
  assert.equal(stripPersonCountTags("3::1girl, 1boy::"), "");
  assert.equal(stripPersonCountTags("3::1girl, 1boy::, office"), "office");
});

test("splitLookTags puts jewelry in attire and weapons in accessories", () => {
  const [id, attire, acc] = splitLookTags(
    "black hair, white shirt, earrings, sword, holding sword",
  );
  assert.match(id, /black hair/);
  assert.match(attire, /white shirt/);
  assert.match(attire, /earrings/);
  assert.match(acc, /sword/);
  assert.equal(attire.includes("sword"), false);
  assert.equal(acc.includes("earrings"), false);
});

test("splitLookTags keeps singular bare shoulder in attire", () => {
  const [id, attire] = splitLookTags("black hair, 2.1::single bare shoulder::, white shirt");
  assert.match(id, /black hair/);
  assert.match(attire, /bare shoulder/);
  assert.match(attire, /white shirt/);
  assert.equal(id.includes("bare shoulder"), false);
});

test("normalizeTaggedLookBuckets sorts tagger mistakes without losing weapons", () => {
  assert.equal(typeof characterTags.normalizeTaggedLookBuckets, "function");
  if (typeof characterTags.normalizeTaggedLookBuckets !== "function") return;
  const look = characterTags.normalizeTaggedLookBuckets({
    appearance: "girl, black hair, amber eyes, white shirt, mitre, holding staff",
    attire: "white shirt, earrings",
    accessories: "holding staff",
  });
  assert.equal(look.appearance, "girl, black hair, amber eyes");
  assert.equal(look.attire, "white shirt, mitre, earrings");
  assert.equal(look.accessories, "holding staff");
});

test("normalizeTaggedLookBuckets leaves ambiguous wings in the supplied bucket", () => {
  assert.equal(typeof characterTags.normalizeTaggedLookBuckets, "function");
  if (typeof characterTags.normalizeTaggedLookBuckets !== "function") return;
  const look = characterTags.normalizeTaggedLookBuckets({
    appearance: "girl, black hair, angel wings",
    attire: "",
    accessories: "",
  });
  assert.equal(look.appearance, "girl, black hair, angel wings");
  assert.equal(look.attire, "");
});

test("normalizeTaggedLookBuckets fills identity from shot only when primary look is incomplete", () => {
  const incomplete = characterTags.normalizeTaggedLookBuckets(
    { appearance: "white shirt", attire: "", accessories: "" },
    { appearance: "girl, black hair, amber eyes", attire: "school skirt", accessories: "" },
  );
  assert.equal(incomplete.appearance, "girl, black hair, amber eyes");
  assert.equal(incomplete.attire, "white shirt, school skirt");

  const filled = characterTags.normalizeTaggedLookBuckets(
    { appearance: "girl, silver hair", attire: "white dress", accessories: "" },
    { appearance: "girl, black hair", attire: "school uniform", accessories: "" },
  );
  assert.equal(filled.appearance, "girl, silver hair");
  assert.equal(filled.attire, "white dress");
});

test("characterHasAppearance rejects clothing-only rows", () => {
  assert.equal(characterHasAppearance({ appearance: "white shirt, mitre" }), false);
  assert.equal(characterHasAppearance({ appearance: "black hair, white shirt" }), true);
});

test("incomingLooksForIncomplete fills empty-appearance rows and skips filled ones", () => {
  assert.deepEqual(
    incomingLooksForIncomplete(
      { name: "민희", appearance: "" },
      { appearance: "long hair, blue eyes", attire: "hanbok", accessories: "norigae" },
    ),
    { appearance: "long hair, blue eyes", attire: "hanbok", bottoms: "", accessories: "norigae" },
  );
  assert.equal(
    incomingLooksForIncomplete(
      { name: "민희", appearance: "black hair, brown eyes" },
      { appearance: "should not apply", attire: "x", accessories: "y" },
    ),
    null,
  );
  assert.equal(
    incomingLooksForIncomplete(
      { name: "민희", appearance: "" },
      { appearance: "", attire: "", accessories: "" },
    ),
    null,
  );
  assert.deepEqual(
    incomingLooksForIncomplete(
      { name: "민희", appearance: "girl" },
      { appearance: "pink hair, blue eyes", attire: "", accessories: "" },
    ),
    { appearance: "pink hair, blue eyes", attire: "", bottoms: "", accessories: "" },
  );
});

test("flagOn accepts true/on/1", () => {
  assert.equal(flagOn(true), true);
  assert.equal(flagOn("on"), true);
  assert.equal(flagOn("ON"), true);
  assert.equal(flagOn("true"), true);
  assert.equal(flagOn(1), true);
  assert.equal(flagOn("1"), true);
  assert.equal(flagOn(false), false);
  assert.equal(flagOn("off"), false);
  assert.equal(flagOn(""), false);
  assert.equal(flagOn(undefined), false);
});

test("default caption is appearance + attire without weapons", () => {
  const stored = {
    name: "Han",
    appearance: "black hair, short hair, amber eyes, boy",
    attire: "white shirt, black trousers, watch",
    accessories: "sword",
  };
  const prompt = composeCharacterCaptionTags(stored, { action: "standing", expression: "smile" });
  assert.match(prompt, /white shirt/);
  assert.match(prompt, /watch/);
  assert.match(prompt, /black hair/);
  assert.match(prompt, /standing/);
  assert.equal(prompt.includes("sword"), false);
});

test("caption joins bottoms with attire", () => {
  const prompt = composeCharacterCaptionTags({
    name: "Han",
    appearance: "black hair, boy",
    attire: "white shirt",
    bottoms: "black skirt",
    accessories: "sword",
  }, { action: "standing" });
  assert.match(prompt, /white shirt/);
  assert.match(prompt, /black skirt/);
  assert.equal(prompt.includes("sword"), false);
});

test("attire_locked default ignores shot attire override", () => {
  const stored = {
    name: "Han",
    appearance: "black hair, boy",
    attire: "white shirt, earrings",
    accessories: "katana",
  };
  const prompt = composeCharacterCaptionTags(stored, {
    attire: "black nun habit, pink frill skirt",
    nude: "off",
    weapon: "off",
  });
  assert.match(prompt, /white shirt/);
  assert.equal(prompt.includes("nun habit"), false);
});

test("attire_locked false accepts shot attire for caption", () => {
  const stored = {
    name: "Han",
    appearance: "black hair, boy",
    attire: "white shirt, earrings",
    accessories: "katana",
    attire_locked: false,
  };
  const prompt = composeCharacterCaptionTags(stored, {
    attire: "black nun habit, pink frill skirt",
  });
  assert.match(prompt, /nun habit/);
  assert.equal(prompt.includes("white shirt"), false);
});

test("weapon=on appends accessories", () => {
  const stored = {
    name: "Han",
    appearance: "black hair, boy",
    attire: "white shirt, earrings",
    accessories: "katana",
  };
  const prompt = composeCharacterCaptionTags(stored, { weapon: "on" });
  assert.match(prompt, /white shirt/);
  assert.match(prompt, /earrings/);
  assert.match(prompt, /katana/);
});

test("accessories_locked ignores shot accessories when weapon on", () => {
  const stored = {
    name: "Han",
    appearance: "black hair, boy",
    attire: "white shirt",
    accessories: "katana",
  };
  const prompt = composeCharacterCaptionTags(stored, {
    weapon: "on",
    accessories: "rifle",
  });
  assert.match(prompt, /katana/);
  assert.equal(prompt.includes("rifle"), false);
});

test("accessories_locked false accepts shot accessories when weapon on", () => {
  const stored = {
    name: "Han",
    appearance: "black hair, boy",
    attire: "white shirt",
    accessories: "katana",
    accessories_locked: false,
  };
  const prompt = composeCharacterCaptionTags(stored, {
    weapon: "on",
    accessories: "rifle",
  });
  assert.match(prompt, /rifle/);
  assert.equal(prompt.includes("katana"), false);
});

test("wrapWearCatalogTags leaves clothes unweighted except completely", () => {
  const tags = "crossdressing, dress, short sleeves, skirt";
  assert.equal(wrapWearCatalogTags(tags, "clothed"), tags);
  assert.equal(wrapWearCatalogTags(tags, "torn"), tags);
  assert.equal(wrapWearCatalogTags(tags, "topless"), tags);
  assert.equal(wrapWearCatalogTags(tags, "bottomless"), tags);
  assert.equal(wrapWearCatalogTags(tags, "nude"), tags);
  assert.equal(wrapWearCatalogTags(tags, "completely"), "");
  assert.equal(wrapWearCatalogTags("", "torn"), "");
  assert.equal(wrapWearCatalogTags("", "nude"), "");
});

test("nude levels keep attire and append gendered anatomy tags", () => {
  const male = {
    name: "Han",
    appearance: "black hair, boy",
    attire: "white shirt, black trousers, earrings, necklace",
    accessories: "sword",
  };
  const tornM = composeCharacterCaptionTags(male, { nude: "torn" });
  assert.match(tornM, /white shirt, black trousers, earrings, necklace/);
  assert.equal(tornM.includes("0.8::"), false);
  assert.match(tornM, /2::torn clothes::/);
  assert.equal(tornM.includes("penis"), false);
  assert.equal(tornM.includes("nipples"), false);

  const nudeM = composeCharacterCaptionTags(male, { nude: 2 });
  assert.match(nudeM, /white shirt, black trousers, earrings, necklace/);
  assert.equal(nudeM.includes("0.5::"), false);
  assert.match(nudeM, /2::nsfw::/);
  assert.match(nudeM, /penis/);

  const fullM = composeCharacterCaptionTags(male, { nude: "on" });
  assert.equal(fullM.includes("white shirt"), false);
  assert.equal(fullM.includes("earrings"), false);
  assert.match(fullM, /2\.5::completely nude::/);
  assert.match(fullM, /penis/);
  assert.equal(fullM.includes("sword"), false);

  const female = {
    name: "Aya",
    appearance: "blonde hair, girl",
    attire: "dress, earrings",
    accessories: "bag",
  };
  const tornF = composeCharacterCaptionTags(female, { nude: "torn" });
  assert.match(tornF, /dress, earrings/);
  assert.equal(tornF.includes("0.8::"), false);
  assert.match(tornF, /2::torn clothes::/);
  // A woman's torn clothes show nipples and pussy as plain tags, never nude's 2:: emphasis.
  const tornTags = tornF.split(/,\s*/);
  assert.ok(tornTags.includes("nipples") && tornTags.includes("pussy"), tornF);
  assert.equal(tornF.includes("penis"), false);

  const nudeF = composeCharacterCaptionTags(female, { nude: 2 });
  assert.match(nudeF, /dress, earrings/);
  assert.equal(nudeF.includes("0.5::"), false);
  assert.match(nudeF, /2::nsfw::/);
  assert.match(nudeF, /2::nipples::/);
  assert.match(nudeF, /2::pussy::/);
  assert.match(nudeF, /2::breasts out::/);

  const fullF = composeCharacterCaptionTags(female, { nude: "completely" });
  assert.equal(fullF.includes("dress"), false);
  assert.match(fullF, /2::completely nude::/);
  assert.match(fullF, /nipples/);
  assert.match(fullF, /pussy/);

  const unknown = {
    name: "X",
    appearance: "silver hair",
    attire: "cloak",
    gender: "other",
  };
  const unk = composeCharacterCaptionTags(unknown, { nude: 2 });
  assert.match(unk, /cloak/);
  assert.equal(unk.includes("0.5::"), false);
  assert.match(unk, /2::nsfw::/);
  assert.equal(unk.includes("penis"), false);
  assert.equal(unk.includes("nipples"), false);
});

test("completely nude drops clothes and weapons", () => {
  const stored = {
    name: "Han",
    appearance: "black hair, boy",
    attire: "coat, earrings",
    accessories: "rifle",
  };
  const prompt = composeCharacterCaptionTags(stored, { nude: "completely", weapon: 1 });
  assert.match(prompt, /2\.5::completely nude::/);
  assert.match(prompt, /penis/);
  assert.equal(prompt.includes("coat"), false);
  assert.equal(prompt.includes("earrings"), false);
  assert.equal(prompt.includes("rifle"), false);
});

test("nude+weapon keeps clothes and weapons unweighted with nsfw", () => {
  const stored = {
    name: "Han",
    appearance: "black hair, boy",
    attire: "coat, earrings",
    accessories: "rifle",
  };
  const prompt = composeCharacterCaptionTags(stored, { wear_state: "nude", weapon: 1 });
  assert.match(prompt, /coat, earrings/);
  assert.match(prompt, /rifle/);
  assert.equal(prompt.includes("0.5::"), false);
  assert.match(prompt, /2::nsfw::/);
});

test("nude pulls penis/nipples/pussy accessory tags even when weapon off", () => {
  const male = {
    name: "Han",
    appearance: "black hair, boy",
    attire: "coat",
    accessories: "katana, Huge PENIS, sheath",
  };
  const off = composeCharacterCaptionTags(male, { nude: "on", weapon: "off" });
  assert.match(off, /Huge PENIS/);
  assert.match(off, /penis/);
  assert.equal(off.includes("katana"), false);
  assert.equal(off.includes("sheath"), false);

  const clothed = composeCharacterCaptionTags(male, { nude: "off", weapon: "off" });
  assert.equal(clothed.includes("Huge PENIS"), false);
  assert.equal(clothed.includes("katana"), false);

  const female = {
    name: "Aya",
    appearance: "blonde hair, girl",
    attire: "dress",
    accessories: "bag, puffy Nipples, wet pussy, 1.2::dark pussy::",
  };
  const fOff = composeCharacterCaptionTags(female, { nude: 2, weapon: 0 });
  assert.match(fOff, /puffy Nipples/);
  assert.match(fOff, /wet pussy/);
  assert.match(fOff, /1\.2::dark pussy::/);
  assert.equal(fOff.includes("bag"), false);
});

test("shot attire overrides base for caption only when unlocked", () => {
  const stored = {
    name: "Han",
    appearance: "black hair, short hair, amber eyes, boy",
    attire: "white shirt, black trousers, watch",
    accessories: "bag",
    attire_locked: false,
    accessories_locked: false,
  };
  const prompt = composeCharacterCaptionTags(stored, {
    attire: "school uniform, necktie, earrings",
    weapon: "on",
    accessories: "bag",
    action: "walking",
  });
  assert.match(prompt, /school uniform/);
  assert.match(prompt, /bag/);
  assert.equal(prompt.includes("white shirt"), false);
  assert.match(prompt, /black hair/);
  // Roster base must stay unchanged — unlock is caption-only.
  assert.equal(stored.attire, "white shirt, black trousers, watch");
  assert.equal(stored.accessories, "bag");
});

test("wear_state inherits roster when shot omits it", () => {
  const stored = {
    name: "Han",
    appearance: "black hair, boy",
    attire: "white shirt, trousers",
    wear_state: "topless",
  };
  const prompt = composeCharacterCaptionTags(stored, { action: "standing" });
  // The bared half sends none of its own clothes (a shirt on and off at once); the trousers stay.
  assert.match(prompt, /trousers/);
  assert.doesNotMatch(prompt, /white shirt/);
  assert.equal(prompt.includes("0.6::"), false);
  assert.match(prompt, /2::topless::/);
  assert.match(prompt, /nipples/);
  assert.equal(prompt.includes("penis"), false);
});

test("topless vs bottomless anatomy", () => {
  const male = { name: "Han", appearance: "boy", attire: "shirt, pants" };
  const female = { name: "Aya", appearance: "girl", attire: "dress" };
  const topM = composeCharacterCaptionTags(male, { wear_state: "topless" });
  assert.match(topM, /2::topless::/);
  assert.match(topM, /nipples/);
  assert.equal(topM.includes("penis"), false);
  const botM = composeCharacterCaptionTags(male, { wear_state: "bottomless" });
  assert.match(botM, /2::bottomless::/);
  assert.match(botM, /penis/);
  assert.equal(botM.includes("nipples"), false);
  const botF = composeCharacterCaptionTags(female, { wear_state: "bottomless" });
  assert.match(botF, /2::bottomless::/);
  assert.match(botF, /pussy/);
  assert.equal(botF.includes("nipples"), false);
});

test("wear continuity fills omitted shots from previous", () => {
  const shots = [
    { characters: [{ name: "Han", wear_state: "torn" }] },
    { characters: [{ name: "Han" }] },
    { characters: [{ name: "Han", wear_state: "topless" }] },
  ];
  applyWearContinuityToShots(shots, () => "clothed");
  assert.equal(shots[0].characters[0].wear_state, "torn");
  assert.equal(shots[1].characters[0].wear_state, "torn");
  assert.equal(shots[2].characters[0].wear_state, "topless");
  const later = [{ characters: [{ name: "Han" }] }];
  applyWearContinuityToShots(later, () => "topless");
  assert.equal(later[0].characters[0].wear_state, "topless");
  const reset = [{ characters: [{ name: "Han", wear_state: "clothed" }] }];
  applyWearContinuityToShots(reset, () => "topless");
  assert.equal(reset[0].characters[0].wear_state, "clothed");
});

test("clothed shot puts catalog clothes back over a topless roster", () => {
  const stored = {
    name: "Han",
    appearance: "black hair, boy",
    attire: "white shirt, trousers",
    wear_state: "topless",
  };
  const prompt = composeCharacterCaptionTags(stored, { wear_state: "clothed" });
  assert.match(prompt, /white shirt/);
  assert.equal(prompt.includes("topless"), false);
  assert.equal(prompt.includes("0.6::"), false);
});

test("shot override [base] expands token-wise over catalog wear", () => {
  const stored = {
    name: "Han",
    appearance: "black hair, boy",
    attire: "white shirt, trousers",
    attire_locked: false,
  };
  const prompt = composeCharacterCaptionTags(stored, { attire: "[base], ribbon" });
  assert.match(prompt, /white shirt/);
  assert.match(prompt, /ribbon/);
  assert.equal(prompt.includes("[base]"), false);
});


test('misfiled penis appearance follows exposure without losing unrelated weighted tags', () => {
  const stored={name:'Aria',appearance:'boy, 1.2::blue eyes, large penis::, erect penis',gender:'boy',attire:'shirt'};
  const original=structuredClone(stored);
  for(const wear_state of ['clothed','torn','topless']) {
    const caption=composeCharacterCaptionTags(stored,{name:'Aria',wear_state});
    assert.doesNotMatch(caption,/penis/i);
    assert.match(caption,/1.2::blue eyes::/);
  }
  for(const wear_state of ['bottomless','nude','completely'])assert.match(composeCharacterCaptionTags(stored,{name:'Aria',wear_state}),/large penis/);
  assert.deepEqual(stored,original,'generation must not rewrite the saved appearance');
});

test('POV: the viewpoint person is sent only what the shot says shows, cut by what they wear', () => {
  const stored={name:'Min',gender:'boy',original:'min (series)',appearance:'boy, petite, slender, long eyelashes',hair_color:'black hair',hair_style:'short hair',eye_color:'blue eyes',height:'170',age:24,attire:'white shirt',bottoms:'black pants',accessories:'wristwatch',penis_size:'huge penis'};
  const tags=shot=>composeCharacterCaptionTags(stored,{name:'Min',action:'pov hands, petite',expression:'smile',...shot}).split(', ');
  const all='attire, bottoms, accessories, penis';
  assert.deepEqual(tags({pov:'none'}),['boy','pov hands','petite'],'no look, no original, no face; the action stays and boy keeps the count honest');
  assert.deepEqual(tags({pov:'attire'}),['boy','white shirt','pov hands','petite']);
  assert.deepEqual(tags({pov:all}),['boy','white shirt','black pants','wristwatch','huge penis','pov hands','petite'],'the penis follows the tagger alone: clothed here');
  assert.deepEqual(tags({pov:['bottoms'],wear_state:'bottomless'}),['boy','pov hands','petite'],'trousers they have off are cut');
  assert.deepEqual(tags({pov:all,wear_state:'topless'}),['boy','black pants','wristwatch','huge penis','pov hands','petite']);
  assert.deepEqual(tags({pov:'attire, penis',wear_state:'bottomless'}),['boy','white shirt','huge penis','pov hands','petite'],'trousers off and the penis shows: the tagger picks the top and the penis');
  assert.deepEqual(tags({pov:'attire, bottoms',wear_state:'nude'}),['boy','white shirt','black pants','pov hands','petite'],'nude keeps what they wear, as for anyone');
  assert.deepEqual(tags({pov:'attire, bottoms, accessories',wear_state:'completely'}),['boy','nude','pov hands','petite'],'completely: one plain nude, no weight');
  assert.deepEqual(tags({pov:'none',wear_state:'completely'}),['boy','nude','pov hands','petite']);
  assert.deepEqual(tags({pov:'penis',wear_state:'completely'}),['boy','nude','huge penis','pov hands','petite']);
  for(const wear_state of ['torn','topless','bottomless','nude']){
    assert.deepEqual(tags({pov:'none',wear_state}),['boy','pov hands','petite'],wear_state+': only what the tagger picked');
    assert.doesNotMatch(tags({pov:all,wear_state}).join(', '),/torn|topless|bottomless|nsfw|nude|nipples|pussy/,wear_state+': no state tag and no anatomy of its own, whatever is picked');
  }
  assert.doesNotMatch(tags({pov:all,wear_state:'completely'}).join(', '),/completely|nsfw|::|nipples|pussy/,'and completely brings nothing else');
  for(const pov of [undefined,'',null,false])assert.match(tags({pov}).join(', '),/black hair.*blue eyes/,'no pov: their looks as ever');
});

test("a locked costume takes additions from a shot, never a replacement", () => {
  const stored = { name: "Han", appearance: "black hair, boy", attire: "white shirt", bottoms: "trousers", accessories: "sword" };
  const added = composeCharacterCaptionTags(stored, { attire: "[base], ribbon", weapon: "on" });
  assert.match(added, /white shirt, ribbon/);
  assert.match(added, /trousers/, "the fields it left alone stay");
  assert.equal(added.includes("[base]"), false);
  const replaced = composeCharacterCaptionTags(stored, { attire: "bikini", bottoms: "shorts", accessories: "gun", weapon: "on" });
  assert.doesNotMatch(replaced, /bikini|shorts|gun/);
  assert.match(replaced, /white shirt.*trousers.*sword/);
  assert.match(composeCharacterCaptionTags({ ...stored, attire_locked: false }, { attire: "bikini" }), /bikini/, "unlocked, it may replace");
});
