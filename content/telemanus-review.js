/* Criteria Catcher - page side: Telemanus, the Review stage.

   The Reviewer tab of the Telemanus project. The page is the submitter's
   page over again - the video, the assets, the five questions as they were
   written, their model checks and Difficulty results - with one more group
   at the foot, Review Decision, which is the reviewer's own:

   - "Do you accept or reject the submission?" - Accept, Reject or Needs
     Revision, stored as yes / no / needs_revision;
   - a notes box that follows the verdict - Accept Notes on an Accept, and
     the Reject and Revision notes in its place on the other two - so there
     is one box on the page at a time, and which one depends on the verdict;
   - "Record your time spent on this review", in minutes.

   A catch reads the submission as telemanus.js does and adds the decision;
   a fill writes the decision alone, verdict first, since the notes box it
   brings in is the one the notes go into. Submit is never pressed.

   Needs core.js and telemanus.js. */

/* ---------- the page ---------- */

const TMR_DECISION = '[data-testid="review-decision-group"]';

const TMR_VERDICTS = {
  yes: { name: 'Accept', notes: /accept/i, key: 'accept_notes' },
  no: { name: 'Reject', notes: /reject/i, key: 'reject_notes' },
  needs_revision: { name: 'Needs Revision', notes: /revis/i, key: 'revision_notes' }
};

// The group headed "Review Decision", found by its radios or its heading.
function tmrGroup() {
  const radios = document.querySelector(TMR_DECISION);
  if (radios) return radios.closest(TM_GROUP) || radios.closest(TM_BLOCK)?.parentElement || null;
  return Array.from(document.querySelectorAll(TM_GROUP)).find((g) => /review decision/i
    .test(oneLine(g.querySelector('[data-testid="form-block-group-header"]')?.textContent))) || null;
}

const isTmReviewPage = () => !!tmrGroup();

function tmrKind(block) {
  if (block.querySelector(TMR_DECISION)) return 'decision';
  const t = tmTitle(block);
  if (/accept or reject|\bverdict\b|\bdecision\b/i.test(t) && block.querySelector('button[role="radio"]')) return 'decision';
  if (/\bnotes?\b/i.test(t)) return 'notes';
  if (/time spent/i.test(t)) return 'time';
  return null;
}

function tmrBlocks() {
  const group = tmrGroup();
  if (!group) return [];
  return Array.from(group.querySelectorAll(TM_BLOCK))
    .filter((el) => !el.querySelector(TM_BLOCK))
    .map((el) => ({ el, kind: tmrKind(el) }))
    .filter((b) => b.kind);
}

const tmrBlock = (kind) => tmrBlocks().find((b) => b.kind === kind)?.el || null;

// The verdict the page holds, as its stored value: yes, no, needs_revision.
function tmrChosen() {
  const on = tmRadios(tmrBlock('decision')).find((o) => o.checked);
  return on ? { value: on.value, text: on.text } : null;
}

// The notes box. One shows at a time; should the page ever show more, the
// one headed for the verdict is the one meant. `strict` takes no other.
function tmrNotesBlock(verdict, strict = false) {
  const all = tmrBlocks().filter((b) => b.kind === 'notes').map((b) => b.el);
  const own = TMR_VERDICTS[verdict]?.notes;
  const match = own ? all.find((el) => own.test(tmTitle(el))) : null;
  if (match || strict) return match || null;
  // A box headed plainly "Notes" serves any verdict; one headed for another
  // verdict is that verdict's, and is only taken where nothing is chosen.
  const plain = all.find((el) => !Object.values(TMR_VERDICTS).some((v) => v.notes.test(tmTitle(el))));
  return plain || (verdict ? null : all[0]) || null;
}

/* ---------- catching ---------- */

function tmrRead() {
  if (!tmrGroup()) return null;
  const decision = tmrBlock('decision');
  const options = tmRadios(decision);
  const chosen = tmrChosen();
  const notes = tmrNotesBlock(chosen?.value);
  const time = tmrBlock('time');
  return {
    question: tmTitle(decision) || 'Review Decision',
    options: options.map((o) => o.text),
    verdict: chosen?.text || null,
    // Which box is on the page, and the key its notes go by: both follow
    // the verdict.
    notesKey: TMR_VERDICTS[chosen?.value]?.key || null,
    notesLabel: notes ? tmTitle(notes) : null,
    notesHint: tmControl(notes)?.getAttribute('placeholder') || null,
    notes: tmValue(notes),
    minutes: tmValue(time)
  };
}

// The notes go by the verdict's own key - accept_notes on an Accept,
// reject_notes on a Reject, revision_notes on a Needs Revision - so the
// answers name one of them; with no verdict yet, all three, empty.
function tmrAnswers(r) {
  const out = { verdict: r.verdict };
  if (r.notesKey) out[r.notesKey] = r.notes;
  else for (const v of Object.values(TMR_VERDICTS)) out[v.key] = null;
  out.review_minutes = r.minutes;
  return out;
}

/* ---------- reading the answers ---------- */

const TMR_KEYS = new Map([
  ['verdict', 'verdict'], ['decision', 'verdict'], ['reviewdecision', 'verdict'], ['outcome', 'verdict'],
  ['result', 'verdict'], ['review', 'verdict'],
  ['notes', 'notes'], ['note', 'notes'], ['reviewnotes', 'notes'], ['reviewernotes', 'notes'],
  ['feedback', 'notes'], ['comments', 'notes'], ['comment', 'notes'],
  ['reviewminutes', 'review_minutes'], ['reviewtime', 'review_minutes'], ['timespent', 'review_minutes'],
  ['time', 'review_minutes'], ['minutes', 'review_minutes'], ['reviewtimeminutes', 'review_minutes'],
  ['recordyourtimespentonthisreview', 'review_minutes']
]);

// "accept_notes", "accepting note", "rejection_notes", "need_revision_note" …
function tmrNotesKey(k) {
  if (!/notes?$/.test(k)) return null;
  if (/^accept/.test(k)) return 'accept_notes';
  if (/^reject/.test(k)) return 'reject_notes';
  if (/revis/.test(k)) return 'revision_notes';
  return null;
}

function tmrNormalize(input) {
  let data = input;
  if (typeof data === 'string') data = JSON.parse(data);
  if (data && !Array.isArray(data) && data.answers && typeof data.answers === 'object') data = data.answers;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('JSON must be an object of review answers: "verdict", its notes, "review_minutes".');
  }
  const out = {};
  const unknownKeys = [];
  for (const [key, value] of Object.entries(data)) {
    const k = tmKeyName(key);
    const name = TMR_KEYS.get(k) || tmrNotesKey(k);
    if (!name) { unknownKeys.push(key); continue; }
    if (tmGiven(value)) out[name] = value;
  }
  return { answers: out, unknownKeys };
}

// Accept, Reject and Needs Revision as a person says them, turned into the
// value the page stores. Revision is looked for first: "needs revision"
// would otherwise never be reached past a "no".
function tmrVerdictValue(value) {
  const v = tmLoose(value);
  if (/revis|send ?back|sent back|rework|needs? (a )?(change|fix|work)/.test(v)) return 'needs_revision';
  if (/^(yes|accept|accepted|approve|approved|ok|pass|passed)\b/.test(v)) return 'yes';
  if (/^(no|reject|rejected|decline|declined|fail|failed)\b/.test(v)) return 'no';
  return null;
}

/* ---------- writing the review back ---------- */

// The verdict first, whatever the order written: the notes box follows it.
// Then the notes for that verdict - the one of "accept_notes",
// "reject_notes" and "revision_notes" that belongs to it, a plain "notes"
// serving where that one is not given - and the minutes.
async function applyTelemanusReview(input, options = {}) {
  if (busy) throw new Error('Already typing. Press Stop first.');

  const { answers: a, unknownKeys } = tmrNormalize(input);
  if (!Object.keys(a).length) {
    throw new Error(unknownKeys.some((k) => TM_KEYS.has(tmKeyName(k)))
      ? 'These are Submission answers - switch the tab to Submission, or give "verdict", its notes and "review_minutes".'
      : 'No answers to write - nothing in the JSON is a review field.');
  }
  if (!isTmReviewPage()) {
    throw new Error(isTelemanusPage()
      ? 'No Review Decision on this page - it is a Submission page, or the review form is on the next page.'
      : 'This does not look like a Telemanus review page.');
  }

  const base = Math.max(0, Number(options.speed ?? 200));
  const paste = options.entry === 'paste';
  const gap = Math.max(0, Number(options.gap ?? 2000));

  let want = null;
  if (a.verdict !== undefined) {
    want = tmrVerdictValue(a.verdict);
    if (!want) throw new Error(`Verdict "${oneLine(a.verdict)}" is not Accept, Reject or Needs Revision.`);
  }
  const noteKeys = ['notes', ...Object.values(TMR_VERDICTS).map((v) => v.key)];
  const hasNotes = noteKeys.some((k) => a[k] !== undefined);
  const plan = [];
  if (want) plan.push('verdict');
  if (hasNotes) plan.push('notes');
  if (a.review_minutes !== undefined) plan.push('review_minutes');
  const total = plan.length;

  hiddenDuringRun = false;
  settleMs = settleFor(gap);
  busy = true;
  cancelled = false;
  stayAwake();
  progress = { index: 0, total, phase: 'opening', unit: 'answer' };

  const refused = [];
  const skippedFields = [];
  const truncated = [];
  const warnings = [];
  const leftOut = []; // notes prepared for a verdict that was not the one chosen
  let filled = 0;
  let done = 0;
  let notesLabel = null;

  try {
    for (const step of plan) {
      checkCancelled();
      if (document.hidden) hiddenDuringRun = true;
      done++;
      progress = { index: done, total, phase: 'filling', unit: 'answer' };

      if (step === 'verdict') {
        const pick = tmRadios(tmrBlock('decision')).find((o) => o.value === want);
        const r = pick
          ? await tmSetChoice(() => tmrBlock('decision'), pick.text, base)
          : { ok: false, why: `the page offers no "${TMR_VERDICTS[want].name}"` };
        if (r.ok) filled++; else refused.push(`"verdict" - ${r.why}`);
      } else if (step === 'notes') {
        const chosen = tmrChosen();
        if (!chosen) {
          refused.push('"notes" - no verdict is chosen, so there is no notes box to write in');
          continue;
        }
        const mine = TMR_VERDICTS[chosen.value]?.key;
        const text = (mine && a[mine] !== undefined) ? a[mine] : a.notes;
        // Notes written for a verdict that was not the one chosen stay out.
        for (const v of Object.values(TMR_VERDICTS)) {
          if (v.key !== mine && a[v.key] !== undefined) {
            leftOut.push(v.key);
          }
        }
        if (text === undefined) { done--; continue; }

        // The box for this verdict takes a moment to replace the last one.
        const block = await until(() => tmrNotesBlock(chosen.value, true), { timeout: 4000, step: 100 })
          || tmrNotesBlock(chosen.value);
        if (!block) { skippedFields.push(`"notes" (no notes box for ${chosen.text})`); continue; }
        notesLabel = tmTitle(block);
        block.scrollIntoView({ block: 'center' });
        const r = await tmWrite(block, text, base, paste);
        if (!r) skippedFields.push('"notes"');
        else { if (r.truncated) truncated.push('"notes"'); filled++; }
      } else {
        const r = await tmWrite(tmrBlock('time'), a.review_minutes, base, paste);
        if (!r) skippedFields.push('"review_minutes"');
        else filled++;
      }
      await gapPause(gap);
    }
  } finally {
    busy = false;
    progress = null;
    settleMs = SETTLE;
    letSleep();
  }

  const now = tmrRead();
  const stillToDo = [];
  if (now && !now.verdict) stillToDo.push('the verdict');
  if (now && now.minutes === null) stillToDo.push('the time spent on this review');

  return {
    project: 'telemanus',
    stage: 'review',
    requested: total,
    filled,
    verdict: now?.verdict || null,
    notesLabel: notesLabel || now?.notesLabel || null,
    ranInBackground: hiddenDuringRun,
    skippedFields,
    truncated,
    refused,
    unknownKeys,
    warnings,
    leftOut,
    stillToDo
  };
}
