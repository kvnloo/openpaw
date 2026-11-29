// node --test app/test/
// Guards the trainer's safety boundary: every lesson and card is sourced, answers are valid,
// and the copy avoids emotion-as-fact and diagnosis wording.
// SPDX-License-Identifier: GPL-3.0-only
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { LESSONS, CARDS, SOURCE_NAMES, SRC } from '../learn-content.js';

test('8 to 12 lessons, each with at least two named https sources', () => {
  assert.ok(LESSONS.length >= 8 && LESSONS.length <= 12);
  for (const l of LESSONS) {
    assert.ok(l.sources.length >= 2, l.id);
    for (const u of l.sources) {
      assert.match(u, /^https:\/\//, `${l.id} ${u}`);
      assert.ok(SOURCE_NAMES[u], `${l.id}: unnamed source ${u}`);
    }
    assert.ok(l.figs.length >= 1, l.id);
  }
});

test('every practice card has one valid answer, sources and an existing lesson', () => {
  const ids = new Set(LESSONS.map((l) => l.id));
  for (const c of CARDS) {
    assert.ok(c.choices.length >= 3 && c.choices.length <= 4, c.id);
    assert.ok(Number.isInteger(c.answer) && c.answer >= 0 && c.answer < c.choices.length, c.id);
    assert.ok(ids.has(c.lesson), c.id);
    assert.ok(c.sources.length >= 1 && c.sources.every((u) => SOURCE_NAMES[u]), c.id);
  }
  assert.equal(new Set(CARDS.map((c) => c.id)).size, CARDS.length);
});

test('evidence links resolve to docs/evidence cards, and the collar-recovery card is evidence-backed', () => {
  const dir = new URL('../../docs/evidence/cards/', import.meta.url);
  const linked = [...LESSONS, ...CARDS].filter((x) => x.evidence);
  for (const x of linked) {
    assert.ok(Array.isArray(x.evidence) && x.evidence.length >= 1, x.id);
    for (const slug of x.evidence) assert.ok(existsSync(new URL(`${slug}.md`, dir)), `${x.id}: missing evidence card ${slug}`);
  }
  // The collar measures movement only; the card that interprets a settled movement line must
  // send the reader back to observable recovery signs and cite the evidence base.
  const settle = CARDS.find((c) => c.id === 'c-collar-settle');
  assert.ok(settle, 'c-collar-settle card exists');
  assert.equal(settle.lesson, 'recovery');
  assert.ok(settle.evidence.length >= 2);
  assert.match(settle.choices[settle.answer], /movement/i);
  assert.doesNotMatch(settle.choices[settle.answer], /recovered|calm|relaxed/i);
});

test('held-still card: stillness close to a trigger is not read as relaxed, with timestamped public video examples', () => {
  const c = CARDS.find((x) => x.id === 'c-held-still');
  assert.ok(c, 'c-held-still card exists');
  assert.ok(c.evidence && c.evidence.length >= 2, 'cites docs/evidence cards');
  const right = c.choices[c.answer];
  assert.match(right, /distance|way out/i);
  assert.doesNotMatch(right, /\b(relaxed|calm) now\b|has settled/i);
  // Examples are links (no media copied) to public footage at a timestamp; at least one
  // shows the risky pattern and at least one shows the distance-first contrast.
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2, 'video examples');
  for (const e of c.examples) {
    assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}&t=\d+s$/, e.url);
    assert.ok(e.label && e.label.length >= 10, e.url);
  }
});

test('food card: unedited footage where food and name stop working before the reaction', () => {
  const c = CARDS.find((x) => x.id === 'c-food');
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2, 'video examples');
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=MiMU7y93x4Y&t=\d+s$/, e.url);
  assert.ok(c.examples.some((e) => /name|food|treat/i.test(e.label)), 'an example shows food/name stopping');
  assert.ok(c.examples.some((e) => /distance|away/i.test(e.label)), 'an example shows the distance response');
});

test('growl card: cites the evidence base, places the growl on the ladder and checks for pain', () => {
  const c = CARDS.find((x) => x.id === 'c-growl');
  assert.deepEqual(c.evidence, ['avsab2021-position-statement-on-humane-dog-training', 'vieiradecastro2020-does-training-method-matter-evidence-for-the-negative', 'amat2024-the-relationship-between-aggression-and-physical-disease-in']);
  for (const s of [SRC.avsabHumane, SRC.bsavaLadder, SRC.coopCarePPG, SRC.vieiradecastro2020, SRC.amat2024]) assert.ok(c.sources.includes(s), s);
  // BSAVA ladder handout (Shepherd 2009): growling sits just below snapping and biting;
  // "Pain frequently converts a 'flight' response to 'fight'".
  assert.match(c.explain, /ladder/i);
  assert.match(c.explain, /snap/i);
  assert.match(c.explain, /pain/i);
  // AVSAB 2021: aversive methods linked with later aggression in surveys, which "cannot differentiate
  // between causation and correlation". Say the limit; do not state "teaches her to skip warnings" as fact.
  assert.match(c.explain, /AVSAB/);
  assert.match(c.explain, /survey/i);
  assert.match(c.explain, /cause/i);
  assert.doesNotMatch(c.explain, /can teach a dog to skip warnings\./);
  // Vieira de Castro 2020: 92 dogs, aversive schools, more stress behaviours + cortisol; not randomised.
  assert.match(c.explain, /92 dogs/);
  assert.match(c.explain, /not (randomi[sz]ed|a trial)/i);
  assert.match(c.explain, /vet/i);
  assert.match(c.explain, /new/i, 'a new growl at the paws is the vet trigger');
  assert.match(c.explain, /cooperative care/i);
  assert.doesNotMatch(c.explain, /proven|always|guarantee|cure|stress score|dominan|is (scared|afraid|anxious|in pain)/i);
});

test('growl card: footage of the step below a growl in paw handling, and letting go', () => {
  const c = CARDS.find((x) => x.id === 'c-growl');
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2, 'video examples');
  // Kira Moyer, "4 feeding strategies for counter conditioning to paw handling" (2018): 5:14 he pulls the paw away,
  // she lets go and the food goes away with it; 5:31-5:50 she says holding on could lead to air snapping, growling or biting.
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=l_Bwn17dMZc&t=\d+s$/, e.url);
  assert.ok(c.examples.some((e) => /pulls? (his|the) paw (away|back)/i.test(e.label) && /lets go/i.test(e.label)), 'withdrawal, then letting go');
  assert.ok(c.examples.some((e) => /growl/i.test(e.label) && /snap/i.test(e.label)), 'the trainer names the next rungs');
  assert.ok(c.examples.every((e) => /\d:\d\d/.test(e.label)), 'each label carries its timestamp');
});

test('turn card: cites the stranger-approach study and the calming-signals pilot, with their limits', () => {
  const c = CARDS.find((x) => x.id === 'c-turn');
  assert.deepEqual(c.evidence, ['pedretti2023-appeasement-function-of-displacement-behaviours-dogs-behavioural-displays', 'mariti2017-analysis-of-the-intraspecific-visual-communication-in-the-domestic']);
  for (const s of [SRC.pedretti2023, SRC.mariti2017, SRC.aspca]) assert.ok(c.sources.includes(s), s);
  // Pedretti 2023 (PMID 36662320): 53 dogs on lead, two unfamiliar people approached once each, one bent
  // forward and staring, one upright with a soft look then gaze averted; 26/53 barked and lunged at the
  // first, 11/53 at the second; head turning went with NOT barking/lunging in the threatening approach.
  assert.match(c.explain, /53 dogs/);
  assert.match(c.explain, /bent forward|lean(ing|ed)? (forward|over)/i);
  assert.match(c.explain, /26 of 53/);
  assert.match(c.explain, /11 of 53/);
  assert.match(c.explain, /head turn/i);
  assert.match(c.explain, /once|one (day|visit)/i, 'each dog met each approach once');
  // Mariti 2017: 24 dogs, dog-dog, off lead; 58 of 73 de-escalated after a signal; a pilot.
  assert.match(c.explain, /24 dogs/);
  assert.match(c.explain, /58 of 73/);
  assert.match(c.explain, /pilot/i);
  assert.match(c.explain, /other dogs|dog.to.dog|between dogs/i, 'the pilot was dog-dog, not dog-person');
  assert.match(c.explain, /stand up|straighten|upright/i, 'what to ask the stranger, from the neutral approach');
  assert.doesNotMatch(c.explain, /proven|always|guarantee|cure|stress score|dominan|is (scared|afraid|anxious|in pain)|calming signal proves/i);
});

test('turn card: footage of a new person standing side-on and not looking while a fearful dog sniffs nearby', () => {
  const c = CARDS.find((x) => x.id === 'c-turn');
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 1, 'video example');
  // Upstate Canine Academy, "How to introduce fearful dog to new people?": 5:17-5:23 the trainer holds the lead,
  // stands side-on, does not look at the muzzled dog, who sniffs the floor a step from his feet; burned-in caption
  // "avoid eye contact, and give the dog space". Edited footage (several camera angles).
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=TIKgs2WbF8A&t=\d+s$/, e.url);
  assert.ok(c.examples.some((e) => /side-on|sideways/i.test(e.label) && /not look|no eye contact|looks? away/i.test(e.label)), 'the stranger posture the card asks for');
  assert.ok(c.examples.every((e) => /\d:\d\d/.test(e.label) && /edited/i.test(e.label)), 'timestamp and edited-footage note');
});

test('consent card: cites the petting study (28 dogs, 9 kinds of touch) with its limits and a pet-pause-check action', () => {
  const c = CARDS.find((x) => x.id === 'c-consent');
  assert.deepEqual(c.evidence, ['kuhne2014-behavioral-and-cardiac-responses-by-dogs-to-physical']);
  assert.ok(c.sources.includes(SRC.kuhne2014));
  // Kuhne 2014 (J Vet Behav 9:93-97): 28 owned dogs, an unfamiliar person, 9 kinds of contact in random order
  // (e.g. petting the back, holding a forepaw, a hand over the muzzle); appeasement gestures (tongue flick,
  // paw lift, looking or moving away, lip licking) mainly in the paw and muzzle sequences, and went with a
  // higher heart rate and lower vagal tone.
  assert.match(c.explain, /28 dogs/);
  assert.match(c.explain, /unfamiliar|stranger/i);
  assert.match(c.explain, /paw/i);
  assert.match(c.explain, /muzzle/i);
  assert.match(c.explain, /heart rate/i);
  assert.match(c.explain, /(not|n\u2019t) (what|how) (they|the dogs) felt|not a measure of (feeling|how)/i, 'measured, not felt');
  assert.match(c.explain, /owner|familiar person|her own person/i, 'limit: a stranger, not the owner');
  assert.match(c.explain, /pet.{0,20}pause.{0,40}(check|see)/i, 'the pet, pause, check action');
  assert.doesNotMatch(c.explain, /proven|always|guarantee|cure|stress score|dominan|is (stressed|scared|afraid|anxious|in pain)/i);
});

test('consent card: footage of a dog lifting his chin off the hand and the handling stopping', () => {
  const c = CARDS.find((x) => x.id === 'c-consent');
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2, 'video examples');
  // Animal Behaviour Matters, "Ferren dog low stress vet practice": chin rest on a flat palm; at 0:29.5 and 1:13
  // the head comes up off the palm and both hands come off him.
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=aZqC5Oi9nAw&t=\d+s$/, e.url);
  assert.ok(c.examples.every((e) => /\d:\d\d/.test(e.label)), 'timestamps');
  assert.ok(c.examples.some((e) => /chin/i.test(e.label) && /hands? (come|comes|came) off|stops?/i.test(e.label)), 'his stop ends the handling');
});

test('pain card: cites the referral-caseload review (six clinics, 23% to 82% suspected pain) with its limits and a write-it-down action', () => {
  const c = CARDS.find((x) => x.id === 'c-pain');
  assert.deepEqual(c.evidence, ['mills2020-pain-and-problem-behavior-in-cats-and-dogs']);
  assert.ok(c.sources.includes(SRC.mills2020));
  // Mills et al. 2020 (Animals 10:318, PMC7071134), Table 1: behaviour referral caseloads at six clinics
  // (Bristol, Lincoln, two in Pennsylvania, Missouri/Illinois, Barcelona); a painful condition was suspected
  // in 23% to 82% of behaviour cases, the hip most often; the abstract calls about a third conservative.
  // Reviewed military working dogs with lower-back (lumbosacral) narrowing: reluctance to jump up.
  assert.match(c.explain, /six/i);
  assert.match(c.explain, /23%/);
  assert.match(c.explain, /82%/);
  assert.match(c.explain, /hip/i);
  assert.match(c.explain, /jump/i);
  assert.match(c.explain, /suspected/i, 'limit: suspected, not all confirmed');
  assert.match(c.explain, /referr|specialist/i, 'limit: referral caseloads, not all dogs');
  assert.match(c.explain, /cannot diagnose|can\u2019t diagnose/i);
  assert.match(c.explain, /write down|note/i, 'the write-it-down action');
  assert.doesNotMatch(c.explain, /proven|always|guarantee|cure|stress score|dominan|is (stressed|scared|afraid|anxious|in pain)|analges|medicat|dose/i);
});

test('tail card: cites the dog-communication review (position, stiffness and wag together, not the wag alone) with its limits', () => {
  const c = CARDS.find((x) => x.id === 'c-flag');
  const id = 'siniscalchi2018-communication-in-dogs';
  assert.deepEqual(c.evidence, [id]);
  assert.ok(existsSync(new URL(`../../docs/evidence/cards/${id}.md`, import.meta.url)), 'evidence card exists');
  assert.ok(c.sources.includes(SRC.siniscalchi2018));
  // Siniscalchi, d'Ingeo, Minunno & Quaranta 2018, Communication in Dogs (Animals 8:131, PMC6116041),
  // section on visual communication: a tail held high goes with arousal or confidence (greeting, play),
  // held stiff with threat; a loose side-to-side wag with friendliness; what a fast wag conveys depends on
  // where the tail is held; wag direction (more to the right toward the owner, more to the left toward an
  // unfamiliar dog behaving agonistically) is cited from Quaranta 2007 / Siniscalchi 2013.
  assert.match(c.explain, /review/i);
  assert.match(c.explain, /stiff/i);
  assert.match(c.explain, /loose/i);
  assert.match(c.explain, /where (the|his) tail is held|tail position|how high/i, 'fast wag read with position');
  assert.match(c.explain, /breed|his (own )?normal/i, 'limit: tail carriage differs by breed');
  assert.match(c.explain, /not (a )?measure|not what (he|they|dogs) feel|cannot tell you what/i, 'limit: descriptions, not a measure of feeling');
  assert.match(c.explain, /distance/i, 'the action');
  assert.doesNotMatch(c.explain, /proven|always means|guarantee|stress score|dominan|is (stressed|scared|afraid|anxious|happy|angry)/i);
});

test('yawn card: cites the lab, hospital and training studies that coded yawning, with their limits', () => {
  const c = CARDS.find((x) => x.id === 'c-yawn');
  assert.deepEqual(c.evidence, ['beerda1998-behavioural-saliva-cortisol-and-heart-rate-responses-to', 'clark2020-therapy-dogs-and-handlers-behavior-and-salivary-cortisol', 'cooper2014-the-welfare-consequences-and-efficacy-of-training-pet']);
  for (const s of [SRC.beerda1997, SRC.clark2020, SRC.cooper2014]) assert.ok(s && c.sources.includes(s), s);
  // Beerda 1998: 10 dogs, lab; yawning rose a little with unpleasant stimuli the dogs could see coming;
  // no single behaviour tracked cortisol or heart rate.
  assert.match(c.explain, /10 dogs/);
  assert.match(c.explain, /no (link|single)|not (linked|tied)/i, 'one behaviour did not track the body measures');
  // Clark 2020 (PMID 33282927): nine therapy dogs, first three hospital visits; panting, lip licking and
  // yawning most reported; saliva cortisol did not differ pre- vs post-visit.
  assert.match(c.explain, /nine therapy dogs/i);
  assert.match(c.explain, /hospital/i);
  assert.match(c.explain, /cortisol did not/i);
  // Cooper 2014 (PMID 25184218): 63 dogs, three groups of 21; e-collar group yawned more often and spent more
  // time tense than the reward-based group.
  assert.match(c.explain, /63 dogs/);
  assert.match(c.explain, /e-collar|electronic collar/i);
  assert.match(c.explain, /reward/i);
  assert.match(c.explain, /tired/i, 'the ordinary reason is named');
  assert.match(c.explain, /car|quiet(er)? (corner|room|spot)/i, 'a concrete waiting-room option');
  assert.doesNotMatch(c.explain, /proven|always|guarantee|cure|stress score|dominan|is (stressed|scared|afraid|anxious|in pain)/i);
});

test('food card: cites the evidence base, names where the food-refusal sign comes from and its limits', () => {
  const c = CARDS.find((x) => x.id === 'c-food');
  assert.deepEqual(c.evidence, ['shnookal2025-exploring-trainer-insights-and-understanding-of-on-lead', 'avsab2021-position-statement-on-humane-dog-training']);
  assert.ok(c.sources.includes(SRC.latEastBay) && c.sources.includes(SRC.shnookal2025) && c.sources.includes(SRC.avsabHumane));
  // East Bay SPCA LAT handout (2024, p1): threshold signs include "hyper fixation, and no longer taking favorite foods";
  // distance "is often the easiest variable to change". A shelter handout, not a measured finding.
  assert.match(c.explain, /East Bay SPCA/);
  assert.match(c.explain, /favou?rite food/i);
  assert.match(c.explain, /fixat/i);
  assert.match(c.explain, /easiest/i);
  assert.match(c.explain, /handout, not a (study|trial|measured)/i);
  // Shnookal 2025: ten trainers, controlled exposure described most often, application varied; practice, not results.
  assert.match(c.explain, /ten trainers/i);
  assert.match(c.explain, /not a trial|not measured results/i);
  assert.match(c.explain, /eats|takes food/i, 'the way back is the distance where he eats again');
  assert.match(c.explain, /write (it|that distance) down/i);
  assert.match(c.explain, /vet/i, 'food refusal away from triggers too is a vet question');
  assert.match(c.explain, /AVSAB/);
  assert.match(c.explain, /reward-based/i);
  assert.match(c.explain, /consultant/i);
  assert.doesNotMatch(c.explain, /proven|always|guarantee|cure|stress score|stubborn|is (scared|afraid|anxious)/i);
});

test('stacking card: session footage of triggers adding up, then distance and recovery, citing evidence', () => {
  const c = CARDS.find((x) => x.id === 'c-stack');
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2, 'video examples');
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=(Sp3B0KmBVFQ|z85LFeypIMM)&t=\d+s$/, e.url);
  assert.ok(c.examples.some((e) => /car/i.test(e.label) && /dog/i.test(e.label)), 'an example names the stacked triggers');
  // Stacking can be seen before any reaction: the trainer's own caption at 24:30, then extra distance.
  const near = c.examples.find((e) => e.url === 'https://www.youtube.com/watch?v=z85LFeypIMM&t=1470s');
  assert.ok(near, 'an unedited example of stacking with no reaction (V17 24:30)');
  assert.match(near.label, /voices/i);
  assert.match(near.label, /kid/i);
  assert.match(near.label, /no reaction|not reacting|wasn\u2019t reacting/i);
  assert.match(near.label, /distance/i);
  assert.ok(c.examples.some((e) => /distance|away|leav/i.test(e.label) && /sniff|nose/i.test(e.label)), 'an example shows distance then a recovery cue');
  assert.ok(c.evidence && c.evidence.includes('beerda1998-behavioural-saliva-cortisol-and-heart-rate-responses-to'), 'cites docs/evidence');
  assert.match(c.explain, /minutes/);
});

test('sniff card: a first sniff after a reaction is the start of recovery, not the end, with timestamped footage', () => {
  const c = CARDS.find((x) => x.id === 'c-sniff');
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2, 'video examples');
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}&t=\d+s$/, e.url);
  assert.ok(c.examples.some((e) => /nose|sniff/i.test(e.label) && /seconds/i.test(e.label)), 'an example shows sniffing returning within seconds');
  assert.ok(c.examples.some((e) => /tail/i.test(e.label) && /(again|back up)/i.test(e.label)), 'an example shows arousal signs coming back after the first sniff');
  assert.match(c.explain, /start of recovery, not the end/i);
  assert.ok(c.evidence && c.evidence.includes('beerda1998-behavioural-saliva-cortisol-and-heart-rate-responses-to'), 'cites docs/evidence');
});

test('route card: a dog refusing a route after a loud event gets a different route and a vet check, citing noise evidence', () => {
  const c = CARDS.find((x) => x.id === 'c-route');
  assert.ok(c, 'c-route card exists');
  assert.equal(c.lesson, 'pain');
  const right = c.choices[c.answer];
  assert.match(right, /different route|another route/i);
  assert.match(right, /vet/i);
  // Wrong answers include making the dog walk the feared route; the right one must not.
  assert.doesNotMatch(right, /same route|make him|keep walking (him )?there/i);
  assert.ok(c.choices.some((x, i) => i !== c.answer && /same route|back there/i.test(x)), 'a distractor offers the forced route');
  for (const slug of ['lopesfagundes2018-noise-sensitivities-in-dogs-an-exploration-of-signs', 'riemer2023-therapy-and-prevention-of-noise-fears-in-dogs']) {
    assert.ok(c.evidence && c.evidence.includes(slug), `cites ${slug}`);
  }
  assert.match(c.explain, /8 of 10/);
  assert.match(c.explain, /2 of 10/);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2, 'video examples');
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}&t=\d+s$/, e.url);
  assert.ok(c.examples.some((e) => /pain|vet/i.test(e.label) && /fear|noise/i.test(e.label)), 'an example where a trainer rules out pain and fear first');
});

test('c-sound card: stops eating during sound practice = step too big; go quieter, never louder', () => {
  const c = CARDS.find((x) => x.id === 'c-sound');
  assert.ok(c, 'c-sound card exists');
  assert.equal(c.lesson, 'threshold');
  const right = c.choices[c.answer];
  assert.match(right, /quieter|lower|turn it down/i);
  assert.match(right, /stop|end/i);
  assert.doesNotMatch(right, /louder|turn it up|more volume/i);
  assert.ok(c.choices.some((x, i) => i !== c.answer && /louder|turn it up/i.test(x)), 'a distractor pushes the volume up');
  assert.ok(c.evidence && c.evidence.includes('riemer2023-therapy-and-prevention-of-noise-fears-in-dogs'), 'cites riemer2023');
  assert.match(c.explain, /refus\w* food|stops? eating/i);
  assert.match(c.explain, /tucked tail/i);
  assert.match(c.explain, /owner/i, 'success rates are labelled as owner reports');
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2, 'video examples');
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}&t=\d+s$/, e.url);
});

test('c-hackles-play card: play bows restart play after a pause; cites byosiere2016 and shows a mutual pause', () => {
  const c = CARDS.find((x) => x.id === 'c-hackles-play');
  assert.ok(c, 'c-hackles-play card exists');
  assert.ok(c.evidence && c.evidence.includes('byosiere2016-investigating-the-function-of-play-bows-in-adult-pet-dogs'), 'cites byosiere2016');
  assert.match(c.explain, /pause/i);
  assert.match(c.explain, /restart|start .*again/i);
  // Hackles stay framed as arousal, never as a mood read off one signal.
  assert.match(c.explain, /arousal/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2, 'video examples');
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}&t=\d+s$/, e.url);
  assert.ok(c.examples.some((e) => /both .*(stop|still|pause)/i.test(e.label)), 'an example shows both dogs pausing together');
  assert.ok(c.examples.some((e) => /sound|growl|noise/i.test(e.label)), 'an example warns that play noise can sound like a fight');
  // The "step in" advice needs a picture of play that is not mutual.
  const oneSided = c.examples.find((e) => /emKIZgprH48/.test(e.url));
  assert.ok(oneSided, 'a one-sided play example (one dog keeps pursuing, the other turns away)');
  assert.match(oneSided.label, /one-sided/i);
  assert.match(oneSided.label, /turn/i);
});

test('c-play-sound card: noise misleads both ways; cites farago2017 with its numbers and links both directions', () => {
  const c = CARDS.find((x) => x.id === 'c-play-sound');
  assert.ok(c, 'c-play-sound card exists');
  assert.ok(c.evidence && c.evidence.includes('farago2017-dog-growls-express-various-contextual-and-affective-content-for'), 'cites farago2017');
  assert.ok(c.sources.includes(SRC.farago2017), 'links the paper');
  // The study's own numbers, not a paraphrase that overstates it.
  assert.match(c.explain, /40 adults/);
  assert.match(c.explain, /63%/);
  assert.match(c.explain, /33%/);
  assert.match(c.explain, /bod(y|ies)/i);
  // Never a verdict from sound alone.
  assert.doesNotMatch(c.explain, /always|never/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2, 'video examples');
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}&t=\d+s$/, e.url);
  assert.ok(c.examples.some((e) => /ZrG3SIYDILc/.test(e.url) && /play/i.test(e.label)), 'rough-sounding play example');
  assert.ok(c.examples.some((e) => /Q9BsLd6KQqM/.test(e.url) && /wag/i.test(e.label)), 'wagging-but-reacting example');
});

test('c-visitor-touch card: a visitor lets a nervous dog approach and does not reach; cites pedretti2023 with its numbers', () => {
  const c = CARDS.find((x) => x.id === 'c-visitor-touch');
  assert.ok(c, 'c-visitor-touch card exists');
  assert.equal(c.lesson, 'consent');
  const right = c.choices[c.answer];
  assert.match(right, /no reach|not reach|without reaching|keep(s)? (her|their) hands? (to|in)/i);
  assert.match(right, /toss|throw/i);
  assert.doesNotMatch(right, /pet him now|hold (him|out)|stare/i);
  assert.ok(c.choices.some((x, i) => i !== c.answer && /reach|pet/i.test(x)), 'a distractor reaches to pet');
  assert.ok(c.evidence && c.evidence.includes('pedretti2023-appeasement-function-of-displacement-behaviours-dogs-behavioural-displays'), 'cites pedretti2023');
  assert.ok(c.evidence.includes('avsab2021-position-statement-on-humane-dog-training'), 'cites AVSAB');
  // The study's own numbers: threatening (slow, staring, bent-over) vs ordinary approach.
  assert.match(c.explain, /26 of 53/);
  assert.match(c.explain, /11 of 53/);
  assert.match(c.explain, /star(e|ing)/i);
  // The study measured responses, not a training method: no "proven" claim for the technique.
  assert.doesNotMatch(c.explain, /proven|guarantee/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2, 'video examples');
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=_0WoUtmkoBI&t=\d+s$/, e.url);
  assert.ok(c.examples.some((e) => /hand/i.test(e.label) && /(ask|trigger)/i.test(e.label)), 'an example treats the reaching hand as its own trigger');
  assert.ok(c.examples.some((e) => /sideways|crouch/i.test(e.label)), 'an example shows the small, still, side-on stance');
});

test('c-door-knock card: getting up after a knock means step back down; rule of thumb, not a finding', () => {
  const c = CARDS.find((x) => x.id === 'c-door-knock');
  assert.ok(c, 'c-door-knock card exists');
  assert.equal(c.lesson, 'threshold');
  const right = c.choices[c.answer];
  assert.match(right, /softer|quieter|fewer/i);
  assert.doesNotMatch(right, /louder|harder|tell her|make her/i);
  assert.ok(c.choices.some((x, i) => i !== c.answer && /louder|harder/i.test(x)), 'a distractor pushes the knock harder');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /(tell|make) her (to )?(lie|sit|stay)/i.test(x)), 'a distractor commands her back down');
  assert.ok(c.evidence && c.evidence.includes('riemer2023-therapy-and-prevention-of-noise-fears-in-dogs'), 'cites riemer2023');
  assert.ok(c.evidence.includes('butler2011-the-efficacy-of-systematic-desensitization-for-treating-the'), 'cites butler2011');
  assert.ok(c.evidence.includes('avsab2021-position-statement-on-humane-dog-training'), 'cites AVSAB');
  // Getting up as an early sign is a trainer's rule of thumb: the copy must say so.
  assert.match(c.explain, /rule of thumb/i);
  assert.match(c.explain, /not (a )?measured|no study/i);
  // butler2011 is small and about separation, not door reactivity: say both.
  assert.match(c.explain, /8 dogs/);
  assert.match(c.explain, /separation/i);
  assert.doesNotMatch(c.explain, /proven|guarantee|for good|cure/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 3, 'video examples');
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=G_HJC6G4lcc&t=\d+s$/, e.url);
  assert.ok(c.examples.some((e) => /stand|gets? up/i.test(e.label)), 'an example shows her getting up after a harder knock');
  assert.ok(c.examples.some((e) => /chew|eat/i.test(e.label)), 'an example shows eating pause / continue');
});

test('c-quiet-aroused card: no barking after punishment is not calm; add distance; cites vieiradecastro2020 with its numbers', () => {
  const c = CARDS.find((x) => x.id === 'c-quiet-aroused');
  assert.ok(c, 'c-quiet-aroused card exists');
  assert.equal(c.lesson, 'threshold');
  const right = c.choices[c.answer];
  assert.match(right, /distance|further away/i);
  assert.match(right, /not the same as (calm|relaxed)/i);
  assert.doesNotMatch(right, /firmer|correct|punish|closer/i);
  assert.ok(c.choices.some((x, i) => i !== c.answer && /fixed|cured/i.test(x)), 'a distractor says no bark = fixed');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /firmer|correct/i.test(x)), 'a distractor enforces the cue harder');
  assert.ok(c.evidence && c.evidence.includes('vieiradecastro2020-does-training-method-matter-evidence-for-the-negative'), 'cites vieiradecastro2020');
  assert.ok(c.evidence.includes('avsab2021-position-statement-on-humane-dog-training'), 'cites AVSAB');
  // The study's own design and limits: 92 dogs, 7 schools, not randomised.
  assert.match(c.explain, /92 dogs/);
  assert.match(c.explain, /not (randomi[sz]ed|assigned at random)|chose the school/i);
  assert.doesNotMatch(c.explain, /proven|guarantee|stress score/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2, 'video examples');
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=(jdWysYtU7HY|EBfq1Wz8jHw)&t=\d+s$/, e.url);
  // Second source (force-free, no punishment): quiet over threshold at a door (eileenanddogs V14).
  const door = c.examples.filter((e) => /EBfq1Wz8jHw/.test(e.url));
  assert.ok(door.length >= 1, 'a force-free example of quiet over threshold (V14)');
  assert.ok(door.some((e) => /door/i.test(e.label) && /sit/i.test(e.label) && /(no|not) (answer|respon)/i.test(e.label)), 'V14 example: known sit cue at the door gets no answer');
  assert.ok(door.some((e) => /food|treat/i.test(e.label) && /(not|doesn.t|won.t|does not) (take|eat)/i.test(e.label)), 'V14 example: food offered, not taken');
  for (const e of door) assert.doesNotMatch(e.label, /stress/i, 'visible signs only, not the author\'s feeling word');
  assert.match(c.explain, /without (any )?punish/i, 'explain: quiet over threshold also happens without punishment');
  // This dog's tail is high and curled with no dogs around (1:30), so the examples must not read it as a sign.
  assert.ok(c.examples.every((e) => !/tail/i.test(e.label)), 'no example reads this dog\'s natural tail carriage as a signal');
  assert.match(c.context, /higher|stiffer|than (on )?(his )?(usual|normal)/i, 'scenario compares the tail with his own normal carriage');
  assert.ok(c.examples.some((e) => /lead|leash/i.test(e.label) && /taut|pulled up/i.test(e.label)), 'an example shows the sit held by upward lead tension');
  assert.ok(c.examples.some((e) => /not recommended|aversive/i.test(e.label)), 'an example flags the technique');
});

test('c-one-step card: a scary thing is added one change at a time by a person the dog knows; graded-steps evidence with its limits', () => {
  const c = CARDS.find((x) => x.id === 'c-one-step');
  assert.ok(c, 'c-one-step card exists');
  assert.equal(c.lesson, 'threshold');
  const right = c.choices[c.answer];
  assert.match(right, /one (change|step) at a time/i);
  assert.match(right, /ground|floor/i, 'the object starts off the person');
  assert.match(right, /stops? eating|won.t eat|doesn.t eat/i, 'food stopping means go back a step');
  assert.doesNotMatch(right, /stranger|walk (straight )?up|correct|punish/i);
  assert.ok(c.choices.some((x, i) => i !== c.answer && /stranger/i.test(x) && /walk (straight )?up/i.test(x)), 'a distractor floods him with a stranger walking up');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /correct|punish/i.test(x)), 'a distractor corrects the bark');
  for (const slug of ['riemer2023-therapy-and-prevention-of-noise-fears-in-dogs', 'butler2011-the-efficacy-of-systematic-desensitization-for-treating-the', 'avsab2021-position-statement-on-humane-dog-training']) {
    assert.ok(c.evidence && c.evidence.includes(slug), `cites ${slug}`);
  }
  // Limits stated: butler2011 is 8 dogs, separation problems, no comparison group; hats were not studied.
  assert.match(c.explain, /8 dogs/);
  assert.match(c.explain, /separation/i);
  assert.match(c.explain, /hats? (were|was) not studied|no study (of|on) hats/i);
  assert.match(c.explain, /out of reach|cannot reach|can.t reach/i, 'the video\'s own bite-safety warning');
  assert.doesNotMatch(c.explain, /proven|guarantee|for good|cure/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 3, 'video examples');
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=LXCELHDT2fs&t=\d+s$/, e.url);
  assert.ok(c.examples.some((e) => /hat/i.test(e.label) && /ground|grass/i.test(e.label)), 'an example: the hat starts on the ground');
  assert.ok(c.examples.some((e) => /coat/i.test(e.label)), 'an example: the next step adds a coat');
  assert.ok(c.examples.some((e) => /door/i.test(e.label)), 'an example: the same steps at a doorway');
  // The video does not show a fearful dog: no example may say it does.
  for (const e of c.examples) assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|calm/i, 'visible facts only');
});

test('c-greet-away card: a dog turning away mid-greeting is let go and rewarded, whatever the other owner says; cites mariti2017 with its numbers', async () => {
  const c = CARDS.find((x) => x.id === 'c-greet-away');
  assert.ok(c, 'c-greet-away card exists');
  assert.equal(c.lesson, 'turn-paw');
  // The scenario carries a spoken label ("they're fine") that the dog's body disagrees with.
  assert.match(c.context, /turns? (her|his) head away/i);
  assert.match(c.context, /fine/i);
  const { askFor } = await import('../learn-content.js');
  assert.match(askFor(c), /\bdo\b.*\?$/i, 'an action question');
  const right = c.choices[c.answer];
  assert.match(right, /let (her|him) (move|walk) away/i);
  assert.match(right, /space|distance/i);
  assert.doesNotMatch(right, /finish|hold|tell (her|him) off|nose to nose/i);
  assert.ok(c.choices.some((x, i) => i !== c.answer && /finish the greeting|back so they can/i.test(x)), 'a distractor brings her back to finish the greeting');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /rude|tell (her|him) off/i.test(x)), 'a distractor calls it rude');
  const slug = 'mariti2017-analysis-of-the-intraspecific-visual-communication-in-the-domestic';
  assert.ok(c.evidence && c.evidence.includes(slug), 'cites mariti2017');
  assert.ok(c.evidence.includes('avsab2021-position-statement-on-humane-dog-training'), 'cites AVSAB');
  assert.ok(c.sources.includes(SRC.mariti2017), 'links the paper');
  // The study's own numbers and limits: 24 dogs, pilot; 73 of 109; 58 of 73.
  assert.match(c.explain, /24 dogs/);
  assert.match(c.explain, /73 of 109/);
  assert.match(c.explain, /58 of (those )?73/);
  assert.match(c.explain, /pilot/i);
  assert.match(c.explain, /not (tell you )?what .* feels|does not tell you what/i, 'no feeling read off one signal');
  assert.doesNotMatch(c.explain, /proven|guarantee|always|rude/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 3, 'video examples');
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=SbR0YXaMyvM&t=\d+s$/, e.url);
  assert.ok(c.examples.some((e) => /between/i.test(e.label) && /handler/i.test(e.label)), 'an example: she puts her handler between herself and the puppy');
  assert.ok(c.examples.some((e) => /break/i.test(e.label) && /eye contact/i.test(e.label)), 'an example: eye contact, then she walks off for a break');
  assert.ok(c.examples.some((e) => /switch(es)? sides/i.test(e.label) && /(go|step) back a step/i.test(e.label)), 'an example: on a walk she switches sides; the trainer goes back a step');
  for (const e of c.examples) assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|uncomfortable/i, 'visible facts only');
  // The evidence card itself carries the study's design.
  const { readFileSync } = await import('node:fs');
  const card = readFileSync(new URL(`../../docs/evidence/cards/${slug}.md`, import.meta.url), 'utf8');
  assert.match(card, /doi: "10\.1016\/j\.jveb\.2016\.12\.009"/);
  assert.match(card, /n_dogs: 24/);
});

test('c-noise-find card: after a sudden noise, food straight away (a find it) is the next step, not withholding it; cites the noise-fear evidence', async () => {
  const c = CARDS.find((x) => x.id === 'c-noise-find');
  assert.ok(c, 'c-noise-find card exists');
  assert.equal(c.lesson, 'threshold');
  assert.match(c.context, /sudden (noise|clatter|bang)/i);
  assert.match(c.context, /head (comes )?up/i);
  assert.match(c.context, /still/i);
  const { askFor } = await import('../learn-content.js');
  assert.match(askFor(c), /\bdo\b.*\?$/i, 'an action question');
  const right = c.choices[c.answer];
  assert.match(right, /find it/i);
  assert.match(right, /scatter|toss/i);
  assert.match(right, /(will not|won.t|does not) (take|eat)/i, 'the right answer says what to do if he will not eat');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /reward (his|her) fear/i.test(x)), 'a distractor withholds food so as not to reward fear');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /sit and stay/i.test(x)), 'a distractor holds him in a sit');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /toward|over to/i.test(x)), 'a distractor walks him to the noise');
  assert.deepEqual(c.evidence, ['riemer2023-therapy-and-prevention-of-noise-fears-in-dogs', 'riemer2020-effectiveness-of-treatments-for-firework-fears-in-dogs', 'avsab2021-position-statement-on-humane-dog-training']);
  assert.ok(c.sources.includes(SRC.riemer2023) && c.sources.includes(SRC.avsabHumane));
  // What the review and the survey actually say, with their limits.
  assert.match(c.explain, /food or play during noise/i);
  assert.match(c.explain, /sudden noises/i);
  assert.match(c.explain, /owner reports?, not a trial/i);
  assert.match(c.explain, /not what he feels|does not tell you what/i, 'no feeling read off a head-up pause');
  assert.doesNotMatch(c.explain, /serotonin|dopamine|cortisol|heart rate|proven|always|guarantee/i, 'no physiology claims the sources do not make');
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2);
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=GH7nSv1Pt08&t=\d+s$/, e.url);
  assert.ok(c.examples.some((e) => /still/i.test(e.label) && /nose (down|to the floor)/i.test(e.label)), 'an example: still and head up, then nose down for the scatter');
  assert.ok(c.examples.some((e) => /recall|comes when called/i.test(e.label)), 'an example: he answers a cue afterwards');
  for (const e of c.examples) assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|nervous|anxious/i, 'visible facts only');
});

test('c-wait-look card: after a real lunge, wait quietly and reward the first look back, then add distance; cites shnookal2025 with its limit', async () => {
  const c = CARDS.find((x) => x.id === 'c-wait-look');
  assert.ok(c, 'c-wait-look card exists');
  assert.equal(c.lesson, 'threshold');
  assert.match(c.context, /lunge/i);
  assert.match(c.context, /tight lead/i);
  assert.match(c.context, /does not (turn|look)/i, 'she is not hearing her name yet');
  const { askFor } = await import('../learn-content.js');
  assert.match(askFor(c), /\bdo\b.*\?$/i, 'an action question');
  const right = c.choices[c.answer];
  assert.match(right, /wait/i);
  assert.match(right, /looks? (back|round) at you|turns? (her head )?(back|round) to you/i);
  assert.match(right, /yes/i, 'marks the look');
  assert.match(right, /distance|further|away from the road/i);
  assert.doesNotMatch(right, /repeat|pull|tell (her|him) off|sit/i);
  assert.ok(c.choices.some((x, i) => i !== c.answer && /repeat/i.test(x)), 'a distractor keeps repeating cues');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /pull/i.test(x)), 'a distractor pulls her round');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /tell (her|him) off/i.test(x)), 'a distractor tells her off');
  assert.deepEqual(c.evidence, ['shnookal2025-exploring-trainer-insights-and-understanding-of-on-lead', 'avsab2021-position-statement-on-humane-dog-training']);
  assert.ok(c.sources.includes(SRC.shnookal2025) && c.sources.includes(SRC.avsabHumane) && c.sources.includes(SRC.latEastBay));
  assert.ok(SOURCE_NAMES[SRC.shnookal2025], 'shnookal2025 has a readable source name');
  // What the interview study actually says, with its limit.
  assert.match(c.explain, /ten (professional )?trainers|10 trainers/i);
  assert.match(c.explain, /counterconditioning/i);
  assert.match(c.explain, /(remains |is )?unclear|not (a trial|measured)/i, 'states the study did not test what works');
  assert.doesNotMatch(c.explain, /proven|always|guarantee|cure|stress score|happy|fearful|afraid/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2);
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=I5HEz-lfQ7I&t=\d+s$/, e.url);
  assert.ok(c.examples.some((e) => /lung|jump/i.test(e.label) && /looks? (round|back)|turns/i.test(e.label)), 'an example: the lunge, then the first look back');
  assert.ok(c.examples.some((e) => /wag/i.test(e.label) && /cat/i.test(e.label)), 'an example: a wagging tail at a cat, and a quicker look back');
  assert.ok(c.examples.every((e) => /approximate|edited/i.test(e.label) || !/\bs\b|seconds/.test(e.label)), 'times from an edited clip are flagged approximate');
  for (const e of c.examples) assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|nervous|anxious|happy/i, 'visible facts only');
});

test('c-step-back card: when he stops taking treats closer to a person, go back to the last distance that worked; cites the trainer study with its scope', async () => {
  const c = CARDS.find((x) => x.id === 'c-step-back');
  assert.ok(c, 'c-step-back card exists');
  assert.equal(c.lesson, 'threshold');
  assert.equal(c.art.prop, 'person', 'stranger-directed: the trigger is a person');
  assert.match(c.context, /helper|friend/i, 'a set-up the owner controls');
  assert.match(c.context, /\b\d+ (steps|metres|m)\b.*\b\d+ (steps|metres|m)\b/i, 'two distances: the one that worked and the closer one');
  assert.match(c.context, /(stops|won.t|will not) (taking|take) (the )?(treats|food)/i);
  const { askFor } = await import('../learn-content.js');
  assert.match(askFor(c), /\bdo\b.*\?$/i, 'an action question');
  const right = c.choices[c.answer];
  assert.match(right, /back to/i);
  assert.match(right, /(took|taking|takes) (the )?(treats|food)/i, 'the last distance where he still ate');
  assert.match(right, /small(er)? steps|another day|next time/i);
  assert.doesNotMatch(right, /hold|sit|closer now|greet/i);
  assert.ok(c.choices.some((x, i) => i !== c.answer && /stay/i.test(x) && /used to/i.test(x)), 'a distractor waits it out at the closer distance');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /sit/i.test(x)), 'a distractor holds him in a sit');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /closer|sniff|say hello/i.test(x)), 'a distractor moves him in to meet her');
  assert.deepEqual(c.evidence, ['shnookal2025-exploring-trainer-insights-and-understanding-of-on-lead', 'butler2011-the-efficacy-of-systematic-desensitization-for-treating-the', 'avsab2021-position-statement-on-humane-dog-training']);
  assert.ok(c.sources.includes(SRC.shnookal2025) && c.sources.includes(SRC.butler2011) && c.sources.includes(SRC.avsabHumane));
  // Each study is stated with its real scope and limit.
  assert.match(c.explain, /other dogs/i, 'the trainer study was about dogs reacting to dogs');
  assert.match(c.explain, /varied|differ/i, 'trainers applied controlled exposure differently');
  assert.match(c.explain, /unclear/i);
  assert.match(c.explain, /8 dogs|eight dogs/i);
  assert.match(c.explain, /separation|left alone/i, 'butler2011 is a different problem');
  assert.match(c.explain, /consultant/i);
  assert.doesNotMatch(c.explain, /proven|always|guarantee|cure|stress score|happy|fearful|afraid/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2);
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=mY-pXoYOUjs&t=\d+s$/, e.url);
  assert.ok(c.examples.some((e) => /20/.test(e.label) && /17/.test(e.label)), 'an example: back from 17 to 20 feet');
  assert.ok(c.examples.some((e) => /treat/i.test(e.label) && /take/i.test(e.label)), 'an example: not taking the treat as the signal');
  for (const e of c.examples) assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|nervous|anxious|happy/i, 'visible facts only');
});

test('c-bite-first card: after a bite on a person, keep people away, vet check, reward-based professional; a "dominance" label is not a plan', async () => {
  const c = CARDS.find((x) => x.id === 'c-bite-first');
  assert.ok(c, 'c-bite-first card exists');
  assert.equal(c.lesson, 'pain', 'the "see your vet first" lesson');
  assert.equal(c.art.prop, 'person', 'stranger-directed: the trigger is a person');
  assert.match(c.context, /bit(ten)?\b/i, 'a bite has happened');
  assert.match(c.context, /dominant|boss/i, 'someone offers the dominance reading');
  const { askFor } = await import('../learn-content.js');
  assert.match(askFor(c), /\bdo\b.*\?$/i, 'an action question');
  const right = c.choices[c.answer];
  assert.match(right, /vet/i);
  assert.match(right, /reward-based/i);
  assert.match(right, /away from|distance/i, 'keep people safe while you get help');
  assert.doesNotMatch(right, /correct|hold|boss|used to/i);
  assert.ok(c.choices.some((x, i) => i !== c.answer && /correct/i.test(x)), 'a distractor: lead corrections');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /hold|pin/i.test(x) && /still|quiet/i.test(x)), 'a distractor: hold him down until he goes still');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /used to/i.test(x)), 'a distractor: bring people close so he gets used to them');
  assert.deepEqual(c.evidence, ['amat2024-the-relationship-between-aggression-and-physical-disease-in', 'mikkola2021-aggressive-behaviour-is-affected-by-demographic-environmental-and', 'vieiradecastro2020-does-training-method-matter-evidence-for-the-negative', 'avsab2021-position-statement-on-humane-dog-training']);
  for (const k of ['amat2024', 'mikkola2021', 'vieiradecastro2020', 'avsabHumane']) assert.ok(SRC[k] && c.sources.includes(SRC[k]), k);
  // Each study with its real scope and limit.
  assert.match(c.explain, /review/i, 'amat2024 is a clinical review');
  assert.match(c.explain, /pain/i);
  assert.match(c.explain, /9,?270 dogs/, 'mikkola2021 size');
  assert.match(c.explain, /owner/i);
  assert.match(c.explain, /(cannot|does not|can.t) show (what )?caus/i, 'mikkola2021 is cross-sectional owner report');
  assert.match(c.explain, /92 dogs/);
  assert.match(c.explain, /not randomi[sz]ed/i);
  assert.match(c.explain, /write down/i, 'record what you see instead of a label');
  // AVSAB 2021 FAQ names these techniques and the dominance framing explicitly.
  assert.match(c.explain, /choke chain/i);
  assert.match(c.explain, /dominance/i);
  assert.match(c.explain, /management/i);
  assert.doesNotMatch(c.explain, /proven|always|guarantee|cure|stress score|is dominant/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2);
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=7s7C4yKRphk&t=\d+s$/, e.url);
  assert.ok(c.examples.some((e) => /not recommended|aversive/i.test(e.label)), 'an example flags the technique');
  for (const e of c.examples) assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|nervous|anxious|happy|submissive/i, 'visible facts only');
});

test('c-make-space card: people coming on a narrow path means make distance early, not hold him in a sit; cites the trainer study with its scope', async () => {
  const c = CARDS.find((x) => x.id === 'c-make-space');
  assert.ok(c, 'c-make-space card exists');
  assert.equal(c.lesson, 'threshold');
  assert.equal(c.art.prop, 'person', 'stranger-directed: the trigger is people');
  assert.match(c.context, /people/i);
  assert.match(c.context, /narrow path/i);
  assert.match(c.context, /cyclists?/i);
  const { askFor } = await import('../learn-content.js');
  assert.match(askFor(c), /\bdo\b.*\?$/i, 'an action question');
  const right = c.choices[c.answer];
  assert.match(right, /early/i, 'before he reacts');
  assert.match(right, /turn and walk|walk the other way/i);
  assert.match(right, /off the path/i);
  assert.match(right, /further|distance/i);
  assert.match(right, /sniff/i, 'recovery once they have gone');
  assert.doesNotMatch(right, /hold|sit|\bno\b|pick/i);
  assert.ok(c.choices.some((x, i) => i !== c.answer && /sit/i.test(x) && /\bno\b/i.test(x)), 'a distractor: hold him in a sit and say no');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /straight/i.test(x)), 'a distractor: walk straight at them');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /pick him up/i.test(x)), 'a distractor: pick him up facing them');
  assert.deepEqual(c.evidence, ['shnookal2025-exploring-trainer-insights-and-understanding-of-on-lead', 'avsab2021-position-statement-on-humane-dog-training']);
  assert.ok(c.sources.includes(SRC.shnookal2025) && c.sources.includes(SRC.avsabHumane));
  // shnookal2025 abstract: ten trainers; all discussed management, enrichment or relationship building;
  // restraint by the lead among the causes named; controlled exposure applied differently; effectiveness unclear.
  assert.match(c.explain, /ten trainers/i);
  assert.match(c.explain, /management/i);
  assert.match(c.explain, /restraint by the lead/i);
  assert.match(c.explain, /other dogs/i, 'the study was about dogs reacting to dogs');
  assert.match(c.explain, /not people/i, 'states the scope gap for a person-directed case');
  assert.match(c.explain, /unclear/i);
  assert.match(c.explain, /reward-based/i);
  assert.match(c.explain, /consultant/i);
  assert.doesNotMatch(c.explain, /proven|always|guarantee|cure|stress score|happy|fearful|afraid|is dominant/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2);
  for (const e of c.examples) assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=SVfr7vUSIZc&t=\d+s$/, e.url);
  assert.ok(c.examples.some((e) => /off the path|grass bank|verge/i.test(e.label)), 'an example: leaving the path');
  assert.ok(c.examples.some((e) => /cyclists?/i.test(e.label) && /tight lead/i.test(e.label) && /sit/i.test(e.label)), 'an example: held in a sit, then up at the end of a tight lead');
  assert.ok(c.examples.some((e) => /estimate|not readable/i.test(e.label)), 'distances from frames are flagged as estimates');
  for (const e of c.examples) assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|nervous|anxious|happy/i, 'visible facts only');
});

test('every card example is a timestamped https link with a label', () => {
  for (const c of CARDS.filter((x) => x.examples)) {
    for (const e of c.examples) {
      assert.match(e.url, /^https:\/\//, `${c.id} ${e.url}`);
      assert.ok(typeof e.label === 'string' && e.label.length > 0, c.id);
    }
  }
});

test('each card asks a question that fits its answer: action cards ask what to do, not what the dog is telling you', async () => {
  const { askFor, DEFAULT_ASK } = await import('../learn-content.js');
  assert.match(DEFAULT_ASK, /telling you\?$/);
  // These cards' right answers are a next step for the owner, not a reading of a signal.
  const action = ['c-sound', 'c-door-knock', 'c-one-step', 'c-visitor-touch', 'c-sniff', 'c-route', 'c-make-space', 'c-see-first'];
  for (const id of action) {
    const c = CARDS.find((x) => x.id === id);
    assert.ok(c, id);
    const q = askFor(c);
    assert.doesNotMatch(q, /telling you/i, `${id}: "${q}" does not fit an action answer`);
    assert.match(q, /\?$/, `${id}: ask is a question`);
    assert.match(q, /\b(do|next|help)\b/i, `${id}: asks for an action`);
  }
  // Reading cards keep the default question.
  for (const id of ['c-loose', 'c-whale', 'c-yawn']) assert.equal(askFor(CARDS.find((x) => x.id === id)), DEFAULT_ASK, id);
  // No card asks two questions: the scenario is a statement, the ask is the only question.
  for (const c of CARDS) assert.doesNotMatch(c.context.trim(), /\?$/, `${c.id}: context ends in a question; move it to ask`);
  // The quiz renders the per-card ask, not a hard-coded line.
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../learn.js', import.meta.url), 'utf8');
  assert.match(src, /askFor\(c\)/);
  assert.doesNotMatch(src, /<p class="k">What is this dog most likely telling you\?<\/p>/);
});

test('c-stretch-reach card: a long stretch to take food from a stranger, back feet planted, reads as wanting the food but not the closeness', async () => {
  const c = CARDS.find((x) => x.id === 'c-stretch-reach');
  assert.ok(c, 'c-stretch-reach card exists');
  assert.equal(c.lesson, 'consent');
  assert.equal(c.art.prop, 'person', 'stranger-directed: the trigger is a person');
  assert.match(c.context, /stretch/i);
  assert.match(c.context, /back (feet|legs)/i, 'weight stays back');
  assert.match(c.context, /bend/i, 'the person bends over him');
  assert.match(c.context, /pet/i, 'the person wants to pet next');
  const { askFor, DEFAULT_ASK } = await import('../learn-content.js');
  assert.equal(askFor(c), DEFAULT_ASK, 'a reading card');
  const right = c.choices[c.answer];
  assert.match(right, /food/i);
  assert.match(right, /not (yet )?sure|unsure|not ready/i);
  assert.match(right, /close/i);
  assert.ok(c.choices.some((x, i) => i !== c.answer && /relaxed|likes him|fine/i.test(x)), 'a distractor: he is fine with him now');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /steal|sneak/i.test(x)), 'a distractor: he is being sneaky');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /play/i.test(x)), 'a distractor: an invitation to play');
  assert.deepEqual(c.evidence, ['pedretti2023-appeasement-function-of-displacement-behaviours-dogs-behavioural-displays', 'avsab2021-position-statement-on-humane-dog-training']);
  assert.ok(c.sources.includes(SRC.pedretti2023) && c.sources.includes(SRC.avsabHumane));
  // pedretti2023 full text (PMC10066101): 26/53 "reactive" to a slow, bent-over, staring approach vs 11/53 to a friendly one.
  assert.match(c.explain, /26 of 53/);
  assert.match(c.explain, /11 of 53/);
  assert.match(c.explain, /bent/i);
  assert.match(c.explain, /trainer/i, 'the stretch reading is a trainer reading, stated as such');
  assert.match(c.explain, /not a (measured|tested)/i);
  assert.match(c.explain, /straighten|stand up/i, 'what the person can change');
  assert.match(c.explain, /toss/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2);
  for (const e of c.examples) {
    assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=NVJE2NpUVaQ&t=\d+s$/);
    assert.match(e.label, /\(\d+:\d\d( to \d+:\d\d)?/);
  }
});

test('c-see-first card: start the treats once he has seen the person, not before; the order rule is stated as a trainer rule, not a tested finding', async () => {
  const c = CARDS.find((x) => x.id === 'c-see-first');
  assert.ok(c, 'c-see-first card exists');
  assert.equal(c.lesson, 'threshold');
  assert.equal(c.art.prop, 'person', 'stranger-directed: the trigger is a person');
  assert.match(c.context, /not (yet )?seen/i, 'he has not noticed the person yet');
  const { askFor, DEFAULT_ASK } = await import('../learn-content.js');
  assert.notEqual(askFor(c), DEFAULT_ASK, 'an action card');
  assert.match(askFor(c), /\b(do|next|when)\b.*\?$/i);
  const right = c.choices[c.answer];
  assert.match(right, /(has )?seen/i);
  assert.match(right, /then/i, 'food comes after the look');
  assert.match(right, /further|distance/i, 'if he cannot eat, add distance');
  assert.doesNotMatch(right, /before he sees|quiet the whole/i);
  assert.ok(c.choices.some((x, i) => i !== c.answer && /before he (sees|has seen)/i.test(x)), 'a distractor: feed before he sees the person');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /quiet/i.test(x)), 'a distractor: food only if he stays quiet');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /nose/i.test(x) && /cannot see|can\u2019t see|can't see/i.test(x)), 'a distractor: block his view with a treat');
  assert.deepEqual(c.evidence, ['shnookal2025-exploring-trainer-insights-and-understanding-of-on-lead', 'riemer2023-therapy-and-prevention-of-noise-fears-in-dogs', 'avsab2021-position-statement-on-humane-dog-training']);
  for (const s of [SRC.shnookal2025, SRC.riemer2023, SRC.latEastBay, SRC.avsabHumane]) assert.ok(c.sources.includes(s), s);
  assert.match(c.explain, /order/i);
  assert.match(c.explain, /trainer/i);
  assert.match(c.explain, /no study|not (been )?tested/i, 'the order rule is not a trial result');
  assert.match(c.explain, /ten trainers/i);
  assert.match(c.explain, /unclear/i);
  assert.match(c.explain, /some support/i, 'riemer2023: some support for counterconditioning, noise fears');
  assert.match(c.explain, /nois/i, 'states the review was about noise fears');
  assert.match(c.explain, /reward-based/i);
  assert.match(c.explain, /consultant/i);
  assert.doesNotMatch(c.explain, /proven|always|guarantee|cure|stress score|happy|fearful|afraid|is dominant/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2);
  for (const e of c.examples) {
    assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=V3rAm-qoV7A&t=\d+s$/, e.url);
    assert.match(e.label, /\(\d+:\d\d( to \d+:\d\d)?/);
    assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|nervous|anxious|happy/i, 'visible facts only');
  }
  assert.ok(c.examples.some((e) => /person|jogger/i.test(e.label)), 'an example with a person passing');
  assert.ok(c.examples.some((e) => /estimate|not readable/i.test(e.label)), 'distances from frames are flagged as estimates');
});

test('c-muzzle card: a muzzle is taught with food in small steps the dog chooses, not buckled on for the first walk; cites the owner survey with its numbers and its limits', async () => {
  const c = CARDS.find((x) => x.id === 'c-muzzle');
  assert.ok(c, 'c-muzzle card exists');
  assert.equal(c.lesson, 'consent', 'the dog puts his own nose in: a consent skill');
  assert.match(c.context, /muzzle/i);
  assert.match(c.context, /people|stranger/i, 'stranger-directed reactivity is the reason for the muzzle');
  const { askFor, DEFAULT_ASK } = await import('../learn-content.js');
  assert.notEqual(askFor(c), DEFAULT_ASK, 'an action card');
  assert.match(askFor(c), /\b(do|start|next)\b.*\?$/i);
  const right = c.choices[c.answer];
  assert.match(right, /food|treat/i);
  assert.match(right, /own nose|nose in/i, 'he puts his own nose in');
  assert.match(right, /days|weeks/i, 'over days or weeks');
  assert.match(right, /back a step|step back/i, 'pawing at it means go back a step');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /buckle|strap/i.test(x) && /walk/i.test(x) && !/food|treat/i.test(x)), 'a distractor: buckle it on for a walk without training');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /bark/i.test(x)), 'a distractor: muzzle as a consequence for barking');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /closer|close/i.test(x)), 'a distractor: the muzzle lets you go closer');
  const slug = 'arhant2020-owner-reports-on-the-use-of-muzzles-and-their-effects';
  assert.deepEqual(c.evidence, [slug, 'avsab2021-position-statement-on-humane-dog-training']);
  assert.ok(c.sources.includes(SRC.arhant2020) && c.sources.includes(SRC.avsabHumane));
  assert.equal(SRC.arhant2020, 'https://doi.org/10.1016/j.jveb.2020.07.006');
  // Arhant 2020 full text: 1,862 dogs; 65.3% pawed at the muzzle the first time; habituation
  // without food went with more pawing, weeks of training with treats with less; 12.9% physical damage.
  assert.match(c.explain, /1,862/);
  assert.match(c.explain, /65%/);
  assert.match(c.explain, /12\.9%|13%/);
  assert.match(c.explain, /survey|owners reported/i);
  assert.match(c.explain, /cannot show cause|not a trial/i, 'states the survey limit');
  assert.match(c.explain, /pant|drink/i, 'fit: room to pant and drink');
  assert.match(c.explain, /distance/i, 'a muzzle does not replace distance');
  assert.match(c.explain, /reward-based/i);
  assert.match(c.explain, /consultant/i);
  assert.doesNotMatch(c.explain, /proven|always works|guarantee|cure|stress score|is happy|is dominant/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2);
  for (const e of c.examples) {
    assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=WSOaL5rfBp8&t=\d+s$/, e.url);
    assert.match(e.label, /\(\d+:\d\d( to \d+:\d\d)?/);
    assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|nervous|anxious|happy/i, 'visible facts only');
  }
  assert.ok(c.examples.some((e) => /hungry|meal|withh/i.test(e.label) && /not (recommended|part)/i.test(e.label)), 'the clip\u2019s meal-withholding step is flagged, not taught');
  const { readFileSync } = await import('node:fs');
  const card = readFileSync(new URL(`../../docs/evidence/cards/${slug}.md`, import.meta.url), 'utf8');
  assert.match(card, /^doi: "10\.1016\/j\.jveb\.2020\.07\.006"$/m);
  assert.match(card, /^n_dogs: 1862$/m);
  assert.match(card, /^design: "cross-sectional"$/m);
});

test('c-toss-away card: a dog who will not come close to eat gets the food tossed and the person steps back; cites the ASPCA fearful-dog programme with its numbers and its limits', async () => {
  const c = CARDS.find((x) => x.id === 'c-toss-away');
  assert.ok(c, 'c-toss-away card exists');
  assert.equal(c.lesson, 'consent', 'he chooses how close to come: a consent skill');
  assert.equal(c.art.prop, 'person', 'stranger-directed: the trigger is a person');
  assert.match(c.context, /visitor|person|stranger/i);
  assert.match(c.context, /(will not|won\u2019t|won't) come/i, 'he keeps his distance');
  assert.match(c.context, /leave|gone|walk(s)? away/i, 'he eats once the person has gone');
  const { askFor, DEFAULT_ASK } = await import('../learn-content.js');
  assert.notEqual(askFor(c), DEFAULT_ASK, 'an action card');
  assert.match(askFor(c), /\b(do|help|next)\b.*\?$/i);
  const right = c.choices[c.answer];
  assert.match(right, /toss/i);
  assert.match(right, /steps? back|moves? away|walks? away/i, 'the person makes the distance, not the dog');
  assert.match(right, /short/i, 'short sessions');
  assert.match(right, /choose|chooses/i, 'he chooses to come closer');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /hold/i.test(x) && /come to you|until he comes/i.test(x)), 'a distractor: hold it out until he comes to you');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /pick him up|carry|lift/i.test(x)), 'a distractor: carry him over to the person');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /hungr|skip|meal/i.test(x)), 'a distractor: withhold food so he comes in');
  const slug = 'collins2022-behavioral-rehabilitation-of-extremely-fearful-dogs-report-on';
  assert.deepEqual(c.evidence, [slug, 'pedretti2023-appeasement-function-of-displacement-behaviours-dogs-behavioural-displays', 'avsab2021-position-statement-on-humane-dog-training']);
  for (const s of [SRC.collins2022, SRC.pedretti2023, SRC.avsabHumane]) assert.ok(c.sources.includes(s), s);
  assert.equal(SRC.collins2022, 'https://doi.org/10.1016/j.applanim.2022.105689');
  // Collins et al. 2022 full text: 441 dogs; 86% (380/441) graduated; mean 78 sessions over 96 days;
  // 15-minute sessions 5 days a week; immediate-onset dogs had improved more by evaluation 2 than delayed-onset
  // dogs; no untreated control; vet-behaviourist medication was part of the programme.
  assert.match(c.explain, /441/);
  assert.match(c.explain, /86%/);
  assert.match(c.explain, /78/);
  assert.match(c.explain, /15[- ]minute/i);
  assert.match(c.explain, /no (untreated )?control|not a trial/i, 'states the design limit');
  assert.match(c.explain, /medication/i, 'states the medication confound');
  assert.match(c.explain, /vet/i);
  assert.match(c.explain, /trainer/i, 'treat and retreat is a trainer method, stated as such');
  assert.match(c.explain, /reward-based/i);
  assert.match(c.explain, /consultant/i);
  assert.doesNotMatch(c.explain, /proven|always works|guarantee|cure|stress score|is happy|is dominant/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2);
  for (const e of c.examples) {
    assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=(35rjr6UOGFM|ongtr6fLkX8)&t=\d+s$/, e.url);
    assert.match(e.label, /\(\d+:\d\d( to \d+:\d\d)?/);
    assert.doesNotMatch(e.label, /scared|afraid|fearful|\bfear\b|stress|nervous|anxious|happy|braver/i, 'visible facts only');
  }
  assert.ok(c.examples.some((e) => /not readable|uploader|caption/i.test(e.label)), 'claims from the description, not the frames, are flagged');
  // V38 (ongtr6fLkX8, Jennie Murphy, 2019): a man stands still by a car as the helper; the trainer says he tosses
  // the treats just past the dog so she can move away a little to eat, and she sets the new distance (0:31-0:42).
  // A live person in view, unlike the shelter clip where the dog is out of view while the person is inside.
  const live = c.examples.find((e) => /v=ongtr6fLkX8&/.test(e.url));
  assert.ok(live, 'an example with a live person tossing food just past the dog (V38)');
  assert.match(live.label, /trainer says/i, 'the toss rule is the trainer\u2019s words, attributed');
  assert.match(live.label, /just past her/i, 'the food lands just past her, not in front of her');
  assert.match(live.label, /move away/i, 'so she can move away to eat');
  assert.match(live.label, /Jennie Murphy/, 'credits the channel');
  const { readFileSync } = await import('node:fs');
  const card = readFileSync(new URL(`../../docs/evidence/cards/${slug}.md`, import.meta.url), 'utf8');
  assert.match(card, /^doi: "10\.1016\/j\.applanim\.2022\.105689"$/m);
  assert.match(card, /^n_dogs: 441$/m, 'n filled in from the full text');
});

test('c-gear card: a dog who pulls and lunges at people gets a front-clip harness plus distance, not a prong collar; cites the 23-dog equipment study with its numbers, its downside and its limits', async () => {
  const c = CARDS.find((x) => x.id === 'c-gear');
  assert.ok(c, 'c-gear card exists');
  assert.equal(c.lesson, 'threshold', 'a walk-time reactivity card');
  assert.equal(c.art.prop, 'person', 'stranger-directed: the trigger is a person');
  assert.match(c.context, /people|person/i);
  assert.match(c.context, /pull/i);
  assert.match(c.context, /prong/i, 'the common advice the card answers');
  const { askFor, DEFAULT_ASK } = await import('../learn-content.js');
  assert.notEqual(askFor(c), DEFAULT_ASK, 'an action card');
  assert.match(askFor(c), /\b(do|try|first)\b.*\?$/i);
  const right = c.choices[c.answer];
  assert.match(right, /front[- ]clip harness/i);
  assert.match(right, /distance/i, 'gear does not replace distance');
  assert.match(right, /food|treat/i, 'the under-threshold check: he can still eat');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /prong/i.test(x)), 'a distractor: the prong collar');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /jerk|sharp|yank/i.test(x)), 'a distractor: lead corrections');
  const slug = 'johnson2024-comparing-efficacy-in-reducing-pulling-and-welfare-impacts';
  assert.deepEqual(c.evidence, [slug, 'avsab2021-position-statement-on-humane-dog-training']);
  assert.ok(c.sources.includes(SRC.johnson2024) && c.sources.includes(SRC.avsabHumane));
  assert.equal(SRC.johnson2024, 'https://doi.org/10.7717/peerj.18131');
  // Johnson & Wynne 2024 (PeerJ) full text: 23 shelter dogs, 13-42 kg, 5-min walks on martingale,
  // front-connection harness, Starmark and prong; impulse higher on the martingale than all three others,
  // no other differences; lip licking higher on the harness than the martingale; fixed order for every
  // dog; a novel walker who added no lead tension; only 3 of 15 coded behaviours common enough to test.
  assert.match(c.explain, /\b23\b/);
  assert.match(c.explain, /13 to 42 kg/);
  assert.match(c.explain, /5[- ]minute/i);
  assert.match(c.explain, /martingale/i);
  assert.match(c.explain, /no different|did not differ/i, 'harness vs prong: no difference in pulling');
  assert.match(c.explain, /lick/i, 'states the harness downside it found');
  assert.match(c.explain, /same order/i, 'states the order confound');
  assert.match(c.explain, /stranger|new person|not the owner/i, 'states who walked them');
  assert.match(c.explain, /distance/i);
  assert.match(c.explain, /AVSAB/);
  assert.match(c.explain, /reward-based/i);
  assert.match(c.explain, /consultant/i);
  assert.doesNotMatch(c.explain, /proven|always works|guarantee|cure|stress score|is happy|is dominant/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2);
  for (const e of c.examples) {
    assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}&t=\d+s$/, e.url);
    assert.match(e.label, /\(\d+:\d\d( to \d+:\d\d)?/);
    assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|nervous|anxious|happy/i, 'visible facts only');
  }
  assert.ok(c.examples.some((e) => /harness/i.test(e.label)), 'an example with a harness');
  assert.ok(c.examples.some((e) => /not recommended/i.test(e.label) && /AVSAB/.test(e.label)), 'aversive gear on camera is flagged, not taught');
  const { readFileSync } = await import('node:fs');
  const card = readFileSync(new URL(`../../docs/evidence/cards/${slug}.md`, import.meta.url), 'utf8');
  assert.match(card, /^doi: "10\.7717\/peerj\.18131"$/m);
  assert.match(card, /^n_dogs: 23$/m);
  assert.match(card, /^main_finding: .*lip licking/m, 'the card records the harness downside');
  assert.match(card, /^limitations: .*same order/m, 'the card records the order confound');
});

test('c-moving card: a dog calm near a still helper barks when she walks; her moving becomes its own small step; cites the 53-dog approach study with its numbers and limits', async () => {
  const c = CARDS.find((x) => x.id === 'c-moving');
  assert.ok(c, 'c-moving card exists');
  assert.equal(c.lesson, 'threshold');
  assert.equal(c.art.prop, 'person', 'the trigger is a person');
  assert.match(c.context, /still/i, 'calm while she stands still');
  assert.match(c.context, /walk/i, 'the reaction starts when she moves');
  assert.match(c.context, /bark/i);
  const { askFor, DEFAULT_ASK } = await import('../learn-content.js');
  assert.notEqual(askFor(c), DEFAULT_ASK, 'an action card');
  assert.match(askFor(c), /\?$/);
  const right = c.choices[c.answer];
  assert.match(right, /own (small )?step/i, 'movement is its own step');
  assert.match(right, /feet|one step/i, 'the smallest movement first');
  assert.match(right, /eat|food|treat/i, 'the under-threshold check: he can still eat');
  assert.match(right, /distance/i, 'add distance when he stops eating');
  assert.match(right, /side-on|away from him/i, 'how she moves, not only when');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /until he gets used/i.test(x)), 'a distractor: flooding');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /walk up|hand him/i.test(x)), 'a distractor: she approaches with food');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /\bno\b/i.test(x)), 'a distractor: a verbal correction');
  const ped = 'pedretti2023-appeasement-function-of-displacement-behaviours-dogs-behavioural-displays';
  assert.deepEqual(c.evidence, [ped, 'collins2022-behavioral-rehabilitation-of-extremely-fearful-dogs-report-on', 'avsab2021-position-statement-on-humane-dog-training']);
  assert.ok(c.sources.includes(SRC.pedretti2023) && c.sources.includes(SRC.collins2022) && c.sources.includes(SRC.avsabHumane));
  // Pedretti et al. 2023 (Anim Cogn, PMC10066101) full text: 53 medium to large pet dogs on lead held by
  // the owner, open field areas; an unfamiliar experimenter walked for 10 s, then stood still 3 m away for
  // 20 s; threatening (slow, bent, staring, angry face) 26/53 barked and lunged, neutral (normal speed,
  // upright, relaxed, smiling, soft look then gaze averted) 11/53; order counterbalanced; 9 in both.
  assert.match(c.explain, /\b53\b/);
  assert.match(c.explain, /26 of (the )?53/);
  assert.match(c.explain, /11 of 53/);
  assert.match(c.explain, /3 m/);
  assert.match(c.explain, /once/i, 'one approach of each kind per dog');
  assert.match(c.explain, /trainer method/i, 'movement-as-a-step is labelled a trainer method');
  assert.match(c.explain, /no trial/i);
  assert.match(c.explain, /441/);
  assert.match(c.explain, /no untreated control/i);
  assert.match(c.explain, /flooding/i);
  assert.match(c.explain, /safe at all times/i, 'AVSAB words on systematic desensitization');
  assert.match(c.explain, /AVSAB/);
  assert.match(c.explain, /reward-based/i);
  assert.match(c.explain, /consultant/i);
  assert.doesNotMatch(c.explain, /proven|always works|guarantee|cure|stress score|is happy|is dominant/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2);
  for (const e of c.examples) {
    assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}&t=\d+s$/, e.url);
    assert.match(e.label, /\(\d+:\d\d( to \d+:\d\d)?/);
    assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|nervous|anxious|happy/i, 'visible facts only');
  }
  assert.ok(c.examples.some((e) => /not part of this card/i.test(e.label)), 'leaving the dog alone on camera is flagged, not taught');
  const { readFileSync } = await import('node:fs');
  const card = readFileSync(new URL(`../../docs/evidence/cards/${ped}.md`, import.meta.url), 'utf8');
  assert.match(card, /^population: .*on lead/m, 'the card records who was tested');
  assert.match(card, /^main_finding: .*26 of 53.*11 of 53/m, 'the card records the barking and lunging counts');
  assert.match(card, /^limitations: .*once/m, 'the card records one approach of each kind');
});

test('c-look-back card: a calm look at a far dog and a quick turn back means this distance works; reward the turn back; long staring means add distance; cites the LAT handout and trainer interviews with their limits', async () => {
  const c = CARDS.find((x) => x.id === 'c-look-back');
  assert.ok(c, 'c-look-back card exists');
  assert.equal(c.lesson, 'threshold');
  assert.equal(c.art.prop, 'dog', 'the trigger is a dog');
  assert.match(c.context, /far|across/i, 'the trigger is far away');
  assert.match(c.context, /loose/i, 'a loose lead');
  assert.match(c.context, /turns? (her head )?back/i, 'she turns back by herself');
  const { askFor, DEFAULT_ASK } = await import('../learn-content.js');
  assert.notEqual(askFor(c), DEFAULT_ASK, 'an action card');
  assert.match(askFor(c), /\?$/);
  const right = c.choices[c.answer];
  assert.match(right, /yes|mark/i, 'mark the turn back');
  assert.match(right, /treat|food/i);
  assert.match(right, /stare|staring/i, 'what to watch for next');
  assert.match(right, /distance/i, 'add distance when looks get longer');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /closer/i.test(x)), 'a distractor: go closer because she is calm');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /ignore|leave it/i.test(x)), 'a distractor: make her ignore the dog');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /jerk|pop|correct/i.test(x)), 'a distractor: a lead correction');
  assert.deepEqual(c.evidence, ['shnookal2025-exploring-trainer-insights-and-understanding-of-on-lead', 'avsab2021-position-statement-on-humane-dog-training']);
  assert.ok(c.sources.includes(SRC.latEastBay) && c.sources.includes(SRC.shnookal2025) && c.sources.includes(SRC.avsabHumane));
  // East Bay SPCA LAT handout (2024, CC BY-NC 4.0, PDF read): threshold is controlled by distance, duration
  // ("How long has your dog been able to stare at the trigger? Tension can build up to a blowout.") and
  // intensity; "If your dog does not turn back to you quickly, they're probably too close"; deliver the treat
  // so the dog is no longer looking at the trigger; sessions of 5-10 treats then a 1-2 minute break.
  assert.match(c.explain, /how long/i, 'duration of staring is a threshold factor');
  assert.match(c.explain, /turn back .*quickly|quickly .*turn back/i, 'the handout rule');
  assert.match(c.explain, /too close/i);
  assert.match(c.explain, /ten (professional )?trainers/i);
  assert.match(c.explain, /not a trial|no trial/i);
  assert.match(c.explain, /AVSAB/);
  assert.match(c.explain, /reward-based/i);
  assert.match(c.explain, /consultant/i);
  assert.doesNotMatch(c.explain, /proven|always works|guarantee|cure|stress score|is happy|is dominant/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 2);
  for (const e of c.examples) {
    assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}&t=\d+s$/, e.url);
    assert.match(e.label, /\(\d+:\d\d( to \d+:\d\d)?/);
    assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|nervous|anxious|happy/i, 'visible facts only');
  }
  assert.ok(c.examples.some((e) => /out of shot/i.test(e.label)), 'says when the trigger is not on camera');
  // V37 (jTYGsQrFcu4, paula shimko, 2014): a long line and stuffed decoy dogs; the caption says the dog looks
  // at the decoy, is clicked and comes back. The label must say the trigger is a stuffed decoy, not a live dog.
  const decoy = c.examples.find((e) => /v=jTYGsQrFcu4&/.test(e.url));
  assert.ok(decoy, 'an example with a stuffed decoy dog on a long line (V37)');
  assert.match(decoy.label, /stuffed/i, 'says the decoy is stuffed, not a live dog');
  assert.doesNotMatch(decoy.label, /easier|harder/i, 'no unsourced claim about how hard a decoy is');
  assert.match(decoy.label, /long line|30 ft/i, 'says he is on a long line');
  assert.match(decoy.label, /caption/i, 'the look and click are from the caption, not seen at this size');
});

test('c-small-signs card: several small signs close together on a hard walk, no bark; read them together and make the walk easier; one sign alone is a clue, not proof; cites the 10-dog lab study and the 9-dog therapy pilot with their limits', async () => {
  const c = CARDS.find((x) => x.id === 'c-small-signs');
  assert.ok(c, 'c-small-signs card exists');
  assert.equal(c.lesson, 'whole-dog');
  assert.equal(c.art.mouth, 'lick');
  assert.match(c.context, /lick/i);
  assert.match(c.context, /yawn/i);
  assert.match(c.context, /still/i, 'a short freeze');
  assert.match(c.context, /pant/i);
  assert.match(c.context, /sniff/i);
  assert.match(c.context, /cool/i, 'panting is not explained by heat');
  assert.match(c.context, /(not|no|hasn\u2019t|has not) bark/i, 'no big reaction');
  const { askFor, DEFAULT_ASK } = await import('../learn-content.js');
  assert.notEqual(askFor(c), DEFAULT_ASK, 'an action card');
  const right = c.choices[c.answer];
  assert.match(right, /together/i, 'read the cluster');
  assert.match(right, /quieter|space/i, 'make it easier now');
  assert.match(right, /short/i);
  assert.match(right, /write|note/i, 'record it for the consultant');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /not barking|fine/i.test(x)), 'a distractor: no bark means fine');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /used to it/i.test(x)), 'a distractor: push on');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /tell him off|pull him/i.test(x)), 'a distractor: punish the stop');
  const beerda = 'beerda1998-behavioural-saliva-cortisol-and-heart-rate-responses-to';
  const clark = 'clark2020-therapy-dogs-and-handlers-behavior-and-salivary-cortisol';
  assert.deepEqual(c.evidence, [beerda, clark, 'avsab2021-position-statement-on-humane-dog-training']);
  assert.ok(c.sources.includes(SRC.beerda1997) && c.sources.includes(SRC.clark2020) && c.sources.includes(SRC.avsabHumane));
  // Beerda et al. 1998 (PDF read): 10 dogs, six stimuli; restraint and an opening umbrella, given visibly by a person,
  // brought restlessness, a moderate lowering of the posture, oral behaviours (tongue out, snout licking) and, to a
  // lesser extent, yawning, with no cortisol rise; sudden sounds brought a very low posture in some dogs with cortisol
  // rises; no behaviour correlated with cortisol or heart rate; large individual variation.
  assert.match(c.explain, /10 dogs/);
  assert.match(c.explain, /lick/i);
  assert.match(c.explain, /yawn/i);
  assert.match(c.explain, /no (clear )?link|did not (match|line up)/i, 'no single sign tracked the body measures');
  // Clark et al. 2020 (PubMed abstract read): nine therapy dog teams, three hospital visits; panting, lip licking and
  // yawning were the three most reported behaviours; cortisol did not differ pre vs post visit; handler-perceived
  // stress correlated with the dog's cortisol (P = 0.02).
  assert.match(c.explain, /nine therapy dogs/i);
  assert.match(c.explain, /clue/i, 'one sign is a clue, not proof');
  assert.match(c.explain, /AVSAB/);
  assert.match(c.explain, /reward-based/i);
  assert.match(c.explain, /consultant/i);
  assert.doesNotMatch(c.explain, /proven|always works|guarantee|cure|stress score|is happy|is dominant/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 3);
  for (const e of c.examples) {
    assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=6o5pZ0hXq_E&t=\d+s$/, e.url);
    assert.match(e.label, /\(\d+:\d\d( to \d+:\d\d)?/);
    assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|nervous|anxious|happy/i, 'visible facts only');
  }
  assert.ok(c.examples.some((e) => /out of shot|no person or dog in view/i.test(e.label)), 'says when no trigger is on camera');
  const { readFileSync } = await import('node:fs');
  const card = readFileSync(new URL(`../../docs/evidence/cards/${clark}.md`, import.meta.url), 'utf8');
  assert.match(card, /^main_finding: .*[Pp]anting, lip licking and yawning/m);
});

test('c-walk-off card: a dog who takes a treat from a visitor\u2019s hand and then walks off is choosing; let him go, no holding, following or calling back; cites the AAI review on letting dogs move away, the 53-dog approach study and the ASPCA programme with their limits', async () => {
  const c = CARDS.find((x) => x.id === 'c-walk-off');
  assert.ok(c, 'c-walk-off card exists');
  assert.equal(c.lesson, 'consent');
  assert.equal(c.art.prop, 'hand');
  assert.ok(['loose', 'closed', 'tense', 'lick', 'yawn', 'snarl'].includes(c.art.mouth), `mouth '${c.art.mouth}' is one the illustration draws`);
  assert.match(c.context, /visitor|friend/i);
  assert.match(c.context, /hand/i, 'takes food from a hand');
  assert.match(c.context, /walks? (off|away)/i, 'then walks off by himself');
  assert.match(c.context, /comes? back/i, 'and comes back');
  assert.match(c.context, /collar|hold/i, 'the visitor tries to keep him there');
  const { askFor, DEFAULT_ASK } = await import('../learn-content.js');
  assert.notEqual(askFor(c), DEFAULT_ASK, 'an action card');
  const right = c.choices[c.answer];
  assert.match(right, /let him (go|walk)/i, 'the walk-off is allowed');
  assert.match(right, /still|seated|sit/i, 'the visitor stays put');
  assert.match(right, /short/i);
  assert.match(right, /distance/i, 'what to do if he stops coming back');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /collar|hold/i.test(x)), 'a distractor: hold him there');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /follow/i.test(x)), 'a distractor: follow him');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /call/i.test(x)), 'a distractor: call him back each time');
  const townsend = 'townsend2021-recognizing-and-mitigating-canine-stress-during-animal-assisted';
  assert.deepEqual(c.evidence, [townsend, 'pedretti2023-appeasement-function-of-displacement-behaviours-dogs-behavioural-displays', 'collins2022-behavioral-rehabilitation-of-extremely-fearful-dogs-report-on', 'avsab2021-position-statement-on-humane-dog-training']);
  assert.ok(c.sources.includes(SRC.townsend2021) && c.sources.includes(SRC.pedretti2023) && c.sources.includes(SRC.collins2022) && c.sources.includes(SRC.avsabHumane));
  assert.match(SOURCE_NAMES[SRC.townsend2021], /Townsend/);
  // Townsend, Gee, Johnson & Ng 2021 (full text read, PMC8623698): "Allowing dogs to provide consent and honoring
  // their desire to dissent and move away from an interaction strengthens the handler-dog bond"; case example of a
  // gentle hold that does not let a small dog move away, with whale eye and frequent yawning. A narrative review.
  assert.match(c.explain, /review/i);
  assert.match(c.explain, /move away/i);
  assert.match(c.explain, /26 of 53/);
  assert.match(c.explain, /441/);
  assert.match(c.explain, /no (untreated )?control group/i);
  assert.match(c.explain, /AVSAB/);
  assert.match(c.explain, /reward-based/i);
  assert.match(c.explain, /consultant/i);
  assert.doesNotMatch(c.explain, /proven|always works|guarantee|cure|stress score|is happy|is dominant/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 3);
  for (const e of c.examples) {
    assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=uVuA4UyVsjM&t=\d+s$/, e.url);
    assert.match(e.label, /\(\d+:\d\d( to \d+:\d\d)?/);
    assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|nervous|anxious|happy/i, 'visible facts only');
  }
  assert.ok(c.examples.some((e) => /uploader/i.test(e.label)), 'the before/after claim is the uploader\u2019s, not ours');
});

test('c-slow-stop card: a dog who surges straight at a person on a long line is slowed to a stop, not snapped or tugged, the line is slackened and he is followed when he turns away; cites the BAT leash handout, the lead-pulling review and the trainer interviews with their limits', async () => {
  const c = CARDS.find((x) => x.id === 'c-slow-stop');
  assert.ok(c, 'c-slow-stop card exists');
  assert.equal(c.lesson, 'threshold');
  assert.equal(c.art.prop, 'person');
  assert.ok(['loose', 'closed', 'tense', 'lick', 'yawn', 'snarl'].includes(c.art.mouth), `mouth '${c.art.mouth}' is one the illustration draws`);
  assert.match(c.context, /long line/i);
  assert.match(c.context, /harness/i);
  assert.match(c.context, /straight (at|towards?)/i, 'he heads straight at the person');
  const { askFor, DEFAULT_ASK } = await import('../learn-content.js');
  assert.notEqual(askFor(c), DEFAULT_ASK, 'an action card');
  const right = c.choices[c.answer];
  assert.match(right, /slide/i, 'line slides through the fingers');
  assert.match(right, /slow/i);
  assert.match(right, /slack|smile/i, 'line relaxed after the stop');
  assert.match(right, /follow/i, 'follow him when he turns away');
  assert.match(right, /farther|more distance/i, 'what to do if he stays fixed');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /snap|tight/i.test(x)), 'a distractor: snap the line tight');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /meet/i.test(x)), 'a distractor: let him walk up to her');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /tug/i.test(x)), 'a distractor: tug each look');
  const townsend22 = 'townsend2022-lead-pulling-as-a-welfare-concern-in-pet';
  const shnookal = 'shnookal2025-exploring-trainer-insights-and-understanding-of-on-lead';
  assert.deepEqual(c.evidence, [townsend22, shnookal, 'avsab2021-position-statement-on-humane-dog-training']);
  assert.ok(c.sources.includes(SRC.batLeash) && c.sources.includes(SRC.townsend2022) && c.sources.includes(SRC.shnookal2025) && c.sources.includes(SRC.avsabHumane));
  assert.match(SOURCE_NAMES[SRC.batLeash], /Stewart/);
  assert.match(SOURCE_NAMES[SRC.townsend2022], /Townsend, Dixon & Buckley 2022/);
  // Stewart, Leash Skills for BAT (2013 handout, PDF read): "The leash is a force field, not a correction tool";
  // "should not be used for leash pops"; Slow Stop: "Let the leash slide through your fingers for about one foot
  // (30 cm)", "Your dog is less likely to bark when you come to a stop more slowly"; Rebalance: put a "smile" in the
  // leash. A practitioner handout, not a trial.
  assert.match(c.explain, /30 cm/);
  assert.match(c.explain, /force field/i);
  assert.match(c.explain, /handout/i);
  assert.match(c.explain, /not a trial/i);
  // Townsend, Dixon & Buckley 2022 (Vet Rec, abstract read via Europe PMC): excluding bites, being pulled over on a
  // lead is the leading cause of non-fatal dog-related injuries in the UK; aversive equipment can cause pain, distress
  // and injury. A narrative review.
  assert.match(c.explain, /pulled over/i);
  assert.match(c.explain, /narrative review/i);
  assert.match(c.explain, /ten trainers/i);
  assert.match(c.explain, /too close/i);
  assert.match(c.explain, /AVSAB/);
  assert.match(c.explain, /reward-based/i);
  assert.match(c.explain, /consultant/i);
  assert.doesNotMatch(c.explain, /proven|always works|guarantee|cure|stress score|is happy|is dominant/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 3);
  for (const e of c.examples) {
    assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=hazeJSOr7Y4&t=\d+s$/, e.url);
    assert.match(e.label, /\(\d+:\d\d( to \d+:\d\d)?/);
    assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|nervous|anxious|happy|calm/i, 'visible facts only');
  }
  assert.ok(c.examples.some((e) => /not on camera/i.test(e.label)), 'says the helper is off camera');
  assert.ok(c.examples.some((e) => /uploader/i.test(e.label)), 'the rush-forward report is the uploader\u2019s');
  const { readFileSync } = await import('node:fs');
  const card = readFileSync(new URL(`../../docs/evidence/cards/${townsend22}.md`, import.meta.url), 'utf8');
  assert.match(card, /^design: "review"/m);
});

test('c-stand-up card: a dog who barks when a seated visitor gets up is taught that standing comes first and the treat after, in small steps (half-rise, stand, a step), back a step if he barks; the warm-up with a treat at his lips is named as a trainer\u2019s practice; cites the noise-fear review, the 8-dog desensitisation study and AVSAB with their limits', async () => {
  const c = CARDS.find((x) => x.id === 'c-stand-up');
  assert.ok(c, 'c-stand-up card exists');
  assert.equal(c.lesson, 'threshold');
  assert.equal(c.art.prop, 'person');
  assert.ok(['loose', 'closed', 'tense', 'lick', 'yawn', 'snarl'].includes(c.art.mouth), `mouth '${c.art.mouth}' is one the illustration draws`);
  assert.match(c.context, /(gets|stands) up/i, 'the trigger is a seated visitor getting up');
  assert.match(c.context, /bark/i);
  assert.match(c.context, /lead|gate/i, 'practice is set up safely');
  const { askFor, DEFAULT_ASK } = await import('../learn-content.js');
  assert.notEqual(askFor(c), DEFAULT_ASK, 'an action card');
  const right = c.choices[c.answer];
  assert.match(right, /then|only once|after/i, 'stand first, treat after');
  assert.match(right, /half/i, 'starts with a smaller movement');
  assert.match(right, /step/i, 'adds a step later');
  assert.match(right, /back|smaller/i, 'what to do if he barks');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /for good|every time.*nose|nose.*every time/i.test(x)), 'a distractor: a treat held at his nose for good, so standing never predicts food');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /\bno\b|tell him off|firmly/i.test(x)), 'a distractor: a correction');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /quickly|over and over|again and again/i.test(x)), 'a distractor: flooding');
  assert.deepEqual(c.evidence, ['riemer2023-therapy-and-prevention-of-noise-fears-in-dogs', 'butler2011-the-efficacy-of-systematic-desensitization-for-treating-the', 'avsab2021-position-statement-on-humane-dog-training']);
  assert.ok(c.sources.includes(SRC.riemer2023) && c.sources.includes(SRC.butler2011) && c.sources.includes(SRC.avsabHumane));
  // Riemer 2023 (Animals review, full text read via Europe PMC PMC10705068): "Counterconditioning is most effective if
  // the trigger is reliably followed by a reward each time and when combined with desensitisation"; "refusing food is an
  // indicator of high stress". About noise fears, not people.
  assert.match(c.explain, /followed by a reward/i);
  assert.match(c.explain, /noise/i, 'says the review is about noise fear');
  assert.match(c.explain, /refus/i);
  assert.match(c.explain, /8 dogs/);
  assert.match(c.explain, /warm-up/i);
  assert.match(c.explain, /no study/i, 'the warm-up is a trainer\u2019s practice, not measured');
  assert.match(c.explain, /AVSAB/);
  assert.match(c.explain, /reward-based/i);
  assert.match(c.explain, /consultant/i);
  assert.doesNotMatch(c.explain, /proven|always works|guarantee|cure|stress score|is happy|is dominant|authori[sz]e/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 3);
  for (const e of c.examples) {
    assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=8SSYYrJo8FQ&t=\d+s$/, e.url);
    assert.match(e.label, /\(\d+:\d\d( to \d+:\d\d)?/);
    assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|nervous|anxious|happy|calm|relaxed/i, 'visible facts only');
  }
  assert.ok(c.examples.some((e) => /no bark/i.test(e.label)), 'says no bark is identifiable on camera');
  assert.ok(c.examples.some((e) => /trainer (says|describes)/i.test(e.label)), 'the barking and the next stage are the trainer\u2019s words');
});

test('c-missed-treat card: when a helper\u2019s tossed treat lands where the dog can\u2019t find it, she stays put and tosses another (you pick the lost one up later), with every few tosses landing behind him; reaching in, holding him and luring him closer are the distractors; cites the 53-dog approach study, the ASPCA programme and AVSAB with their limits', async () => {
  const c = CARDS.find((x) => x.id === 'c-missed-treat');
  assert.ok(c, 'c-missed-treat card exists');
  assert.equal(c.lesson, 'consent');
  assert.equal(c.art.prop, 'hand', 'the trigger is a reaching hand');
  assert.ok(['loose', 'closed', 'tense', 'lick', 'yawn', 'snarl'].includes(c.art.mouth), `mouth '${c.art.mouth}' is one the illustration draws`);
  assert.match(c.context, /toss/i, 'a helper is tossing treats');
  assert.match(c.context, /can\u2019t find|cannot find/i, 'one treat is lost near him');
  assert.match(c.context, /bend|reach/i, 'the helper moves in to get it');
  const { askFor, DEFAULT_ASK } = await import('../learn-content.js');
  assert.notEqual(askFor(c), DEFAULT_ASK, 'an action card');
  const right = c.choices[c.answer];
  assert.match(right, /stay where she is|stays where she is/i, 'the helper does not come in');
  assert.match(right, /another/i, 'toss another treat instead');
  assert.match(right, /you pick/i, 'the handler collects the lost treat later');
  assert.match(right, /behind him/i, 'some tosses land behind him so he can move away');
  assert.match(right, /minute/i, 'short sessions');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /pick it up|reach/i.test(x)), 'a distractor: the helper reaches in');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /collar|hold him/i.test(x)), 'a distractor: restraint');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /closer|her feet/i.test(x)), 'a distractor: luring him in');
  assert.deepEqual(c.evidence, ['pedretti2023-appeasement-function-of-displacement-behaviours-dogs-behavioural-displays', 'collins2022-behavioral-rehabilitation-of-extremely-fearful-dogs-report-on', 'avsab2021-position-statement-on-humane-dog-training']);
  assert.ok(c.sources.includes(SRC.pedretti2023) && c.sources.includes(SRC.collins2022) && c.sources.includes(SRC.avsabHumane));
  // Pedretti 2023 card: 26 of 53 dogs barked and lunged at a slow, bent-forward, staring approach, 11 of 53 at a neutral one.
  assert.match(c.explain, /26 of 53/);
  assert.match(c.explain, /bent/i);
  assert.match(c.explain, /441/);
  assert.match(c.explain, /no untreated control/i);
  assert.match(c.explain, /no study|no trial/i, 'the toss-another and toss-behind steps are a trainer\u2019s practice');
  assert.match(c.explain, /bite/i, 'names the trainer\u2019s bite warning');
  assert.match(c.explain, /AVSAB/);
  assert.match(c.explain, /reward-based/i);
  assert.match(c.explain, /consultant/i);
  assert.doesNotMatch(c.explain, /proven|always works|guarantee|cure|stress score|is happy|is dominant|insecure|luxurious/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 3);
  for (const e of c.examples) {
    assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=XYdq4SmZdtg&t=\d+s$/, e.url);
    assert.match(e.label, /\(\d+:\d\d( to \d+:\d\d)?/);
    assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|nervous|anxious|happy|calm|relaxed|insecure/i, 'visible facts only');
  }
  assert.ok(c.examples.some((e) => /trainer (says|asks)/i.test(e.label)), 'the bite warning and the toss-behind step are the trainer\u2019s words');
  assert.ok(c.examples.some((e) => /our estimate/i.test(e.label)), 'distances are marked as estimates');
});

test('c-sound-chain card: when a chain of sounds comes before the visitor (van, buzzer, phones, you getting up), practise each part on its own while he eats, join them in the real order once each is easy, and add you getting up last; the full chain at full volume, skipping the sounds and telling him off are the distractors; cites the noise-fear review, the 8-dog desensitisation study and AVSAB with their limits', async () => {
  const c = CARDS.find((x) => x.id === 'c-sound-chain');
  assert.ok(c, 'c-sound-chain card exists');
  assert.equal(c.lesson, 'threshold');
  assert.ok(['loose', 'closed', 'tense', 'lick', 'yawn', 'snarl'].includes(c.art.mouth), `mouth '${c.art.mouth}' is one the illustration draws`);
  assert.match(c.context, /van|truck/i, 'a vehicle pulling up is the first sound');
  assert.match(c.context, /buzz/i);
  assert.match(c.context, /phone/i);
  assert.match(c.context, /get up/i, 'the owner getting up is the last cue');
  assert.match(c.context, /record/i, 'the owner has recordings');
  const { askFor, DEFAULT_ASK } = await import('../learn-content.js');
  assert.notEqual(askFor(c), DEFAULT_ASK, 'an action card');
  const right = c.choices[c.answer];
  assert.match(right, /on its own|one at a time|separately/i, 'each part alone first');
  assert.match(right, /eat/i, 'while he eats');
  assert.match(right, /keeps eating|stops eating/i, 'eating is the volume check');
  assert.match(right, /real order/i, 'joined in the order they really happen');
  assert.match(right, /getting up last|get up last/i, 'the owner leaving is the last part');
  assert.match(right, /someone else/i, 'another person feeds while the owner gets up');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /full volume|as loud/i.test(x)), 'a distractor: the whole chain at full volume');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /skip the sounds|only with the courier/i.test(x)), 'a distractor: skip the predictors');
  assert.ok(c.choices.some((x, i) => i !== c.answer && /quiet|no\b/i.test(x)), 'a distractor: tell him off');
  assert.deepEqual(c.evidence, ['riemer2023-therapy-and-prevention-of-noise-fears-in-dogs', 'butler2011-the-efficacy-of-systematic-desensitization-for-treating-the', 'avsab2021-position-statement-on-humane-dog-training']);
  assert.ok(c.sources.includes(SRC.riemer2023) && c.sources.includes(SRC.butler2011) && c.sources.includes(SRC.avsabHumane));
  // Riemer 2023 (PMC10705068): desensitisation starts at a level that does not elicit anxiety; recordings lack the other sensory parts of the real event.
  assert.match(c.explain, /does not (cause|elicit)|causes no/i);
  assert.match(c.explain, /recording/i);
  assert.match(c.explain, /real (event|thing|delivery)/i, 'recordings miss parts of the real event, so finish with it');
  // Butler 2011: 8 dogs, one group, food during pre-departure activity, back to the last easy step when the problem showed.
  assert.match(c.explain, /8 dogs/);
  assert.match(c.explain, /one group|no comparison/i);
  assert.match(c.explain, /before (leaving|they left)/i, 'food was paired with the cues that come before leaving');
  assert.match(c.explain, /no study|no trial/i, 'splitting and joining the chain is a trainer\u2019s practice');
  assert.match(c.explain, /AVSAB/);
  assert.match(c.explain, /reward-based/i);
  assert.match(c.explain, /consultant/i);
  assert.doesNotMatch(c.explain, /proven|always works|guarantee|cure|stress score|is happy|is dominant|on edge|defend/i);
  assert.ok(Array.isArray(c.examples) && c.examples.length >= 3);
  for (const e of c.examples) {
    assert.match(e.url, /^https:\/\/www\.youtube\.com\/watch\?v=7npayGKZhqc&t=\d+s$/, e.url);
    assert.match(e.label, /\(\d+:\d\d( to \d+:\d\d)?/);
    assert.doesNotMatch(e.label, /scared|afraid|fearful|stress|nervous|anxious|happy|calm|relaxed|on edge|worked up|invader/i, 'visible facts only');
  }
  assert.ok(c.examples.some((e) => /trainer (says|describes)/i.test(e.label)), 'the plan is the trainer\u2019s words');
});

test('all registered sources are used and named', () => {
  const used = new Set([...LESSONS.flatMap((l) => l.sources), ...CARDS.flatMap((c) => c.sources)]);
  for (const u of Object.values(SRC)) assert.ok(used.has(u), `unused source ${u}`);
});

test('copy hedges interpretations and never diagnoses', () => {
  const text = JSON.stringify({ LESSONS, CARDS });
  for (const bad of [/\bis (happy|angry|guilty|jealous|dominant)\b/i, /\bdiagnos(is|ed|e) (of|with)\b/i, /\balpha\b/i, /\bcorrection collar\b/i]) {
    assert.doesNotMatch(text, bad);
  }
  assert.ok(LESSONS.filter((l) => l.contested).length >= 4, 'contested topics are marked');
});
