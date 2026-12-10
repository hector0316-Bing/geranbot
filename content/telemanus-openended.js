/* Criteria Catcher - page side: Telemanus Open-ended.

   A project of its own, not a stage of Telemanus: the same kind of video,
   but five open questions with one short answer each instead of eight
   lettered choices. The Assets sidebar carries the authoring guidance, the
   Group Type and up to four skill options; the form runs Group Type, the
   video, then five repeated "Write Your Question and Answer" entries, then
   Group Design and the time spent.

   Each entry is, in the page's order: Question Taxonomy (a Level and a
   Secondhead, each a segment of radios, and whatever head the page brings in
   under them), Question, Correct Answer, Check the Model (a Run button - the
   model answers five times), Difficulty and quality checks (Run the checks),
   Accepted Variants (a list of choices, with Add choice for more and an
   optional one marked correct), Timestamps & Notes, Grading Note (a Run
   Grading Note Prompt button - the page writes the note) and Grading Note
   Override (the note as it stands, pasted or rewritten).

   Group Design is Group Structure, Reasoning Steps and Group Checks (Run the
   checks again, once everything is in).

   The form is the "form-block" layout: a block is found by its heading, an
   entry by its repeatable-entry testid. A task sent back for revision adds a
   "Task overview" section under the assets, read as Telemanus reads it.

   Shares nothing with telemanus.js; every name here starts with toe.
   Submit is never pressed.

   Needs core.js. */

/* ---------- the page ---------- */

const TOE_BLOCK = '[data-block-id]';
const TOE_ENTRY = '[data-testid^="repeatable-entry-"]';
const TOE_VIDEO = 'video[data-testid="video-hls-player"], video';
const TOE_ASSETS = '[data-testid="static-assets-section"]';
const TOE_SEGMENT = '[data-testid^="segment-selector-"][data-testid$="-radiogroup"]';

// What only this project's form has. A heading is matched whole, and the
// sidebar's rail names every block - "2.3.1.8 Accepted Variants" - even on
// the page before the form, so the page is known before the form is reached.
const TOE_OWN = /^(accepted variants|grading note|grading note override|correct answer|timestamps (&|and) notes)$/i;

function isTelemanusOpenPage() {
  if (!document.querySelector('[data-testid="form-block"]')) return false;
  if (document.querySelector('[data-asset-field-slug="question-authoring-guidance"]')) return true;
  const names = [
    ...Array.from(document.querySelectorAll(`${TOE_BLOCK} h2`), (h) => h.textContent),
    ...Array.from(document.querySelectorAll('[data-testid="form-blocks-sidebar"] button[aria-label]'),
      (b) => b.getAttribute('aria-label').replace(/^[\d.]+\s+/, ''))
  ];
  return names.some((n) => TOE_OWN.test(oneLine(n)));
}

// What a block is headed: its first heading.
function toeTitle(root) {
  return oneLine(root?.querySelector('h1, h2, h3')?.textContent);
}

// The outer wrapper holds the page's own word on whether a block is answered.
function toeAnswered(block) {
  return block?.closest('[data-testid="form-block"]')?.getAttribute('data-answered') === 'true';
}

// "Write Your Question and Answer 1" … 5, by the index in their testid.
function toeEntries() {
  const out = [];
  for (const el of document.querySelectorAll(TOE_ENTRY)) {
    const i = Number(el.getAttribute('data-testid').match(/-(\d+)$/)?.[1]);
    if (Number.isFinite(i)) out.push({ n: i + 1, el });
  }
  return out.sort((a, b) => a.n - b.n);
}

// What each block of an entry is, from its heading. Anything else the page
// shows in an entry is kept under its own heading as an extra.
function toeKind(title) {
  const t = oneLine(title);
  if (/^question taxonomy/i.test(t)) return 'taxonomy';
  if (/^question$/i.test(t)) return 'question';
  if (/^correct answer$/i.test(t)) return 'correct_answer';
  if (/^check the model/i.test(t)) return 'model';
  if (/^difficulty/i.test(t)) return 'difficulty';
  if (/^accepted variants/i.test(t)) return 'variants';
  if (/^timestamps/i.test(t)) return 'timestamps';
  if (/^grading note override/i.test(t)) return 'override';
  if (/^grading note$/i.test(t)) return 'grading_note';
  return t ? 'extra' : null;
}

function toeEntryBlocks(entryEl) {
  return Array.from(entryEl.querySelectorAll(TOE_BLOCK))
    .map((el) => ({ el, title: toeTitle(el), kind: toeKind(toeTitle(el)) }))
    .filter((b) => b.kind);
}

// A block outside the entries, by its heading.
function toeTopBlock(re) {
  return Array.from(document.querySelectorAll(TOE_BLOCK))
    .find((b) => !b.closest(TOE_ENTRY) && re.test(toeTitle(b))) || null;
}

const TOE_TOP = {
  group_type: /^group type/i,
  group_structure: /^group structure/i,
  reasoning_steps: /^reasoning steps/i,
  group_checks: /^group checks/i,
  time_spent: /^record your time spent/i
};

// An entry folded shut shows nothing of itself, so every one is opened.
async function toeOpenEntries() {
  let opened = 0;
  for (const btn of document.querySelectorAll(`${TOE_ENTRY} button[aria-expanded="false"][aria-label$=" fields"]`)) {
    btn.click();
    opened++;
    await wait(settleMs);
  }
  return opened;
}

/* ---------- reading the controls ---------- */

function toeRadios(root) {
  if (!root) return [];
  return Array.from(root.querySelectorAll('button[role="radio"]')).map((btn) => {
    const id = btn.getAttribute('id');
    const label = (id && root.querySelector(`label[for="${CSS.escape(id)}"]`))
      || btn.parentElement?.querySelector('label');
    return {
      value: btn.getAttribute('value') || '',
      text: oneLine(label?.textContent) || btn.getAttribute('value') || oneLine(btn.getAttribute('aria-label')),
      checked: btn.getAttribute('aria-checked') === 'true' || btn.hasAttribute('data-checked'),
      group: btn.closest('[role="radiogroup"]'),
      btn,
      label
    };
  });
}

// The taxonomy is a segment per head - "Level", "Secondhead", and whatever
// the page brings in under them - each named in its testid.
function toeSegments(block) {
  return Array.from(block?.querySelectorAll(TOE_SEGMENT) || []).map((el) => ({
    name: el.getAttribute('data-testid').replace(/^segment-selector-/, '').replace(/-radiogroup$/, ''),
    el
  }));
}

function toeReadTaxonomy(block) {
  const out = {};
  for (const s of toeSegments(block)) {
    out[s.name] = toeRadios(s.el).find((o) => o.checked)?.text || null;
  }
  // A taxonomy drawn without named segments: its radio groups, in order.
  if (!Object.keys(out).length) {
    const groups = new Set(toeRadios(block).map((o) => o.group));
    let i = 0;
    for (const g of groups) out[i++ ? `Head ${i}` : 'Level'] = toeRadios(g).find((o) => o.checked)?.text || null;
  }
  return out;
}

function toeControl(block) {
  return block?.querySelector('textarea, input[type="number"], input[type="text"], input:not([type])') || null;
}

function toeValue(block) {
  const ctl = toeControl(block);
  if (!ctl) return null;
  const v = (ctl.value || '').trim();
  if (!v) return null;
  return ctl.type === 'number' ? Number(v) : v;
}

// The text of a copy with its controls taken out, a line per piece.
function toeLinesOf(copy) {
  for (const el of copy.querySelectorAll('label, textarea, input, button, svg, [data-testid="prompting-attachments"]')) {
    el.remove();
  }
  const lines = [];
  const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const t = oneLine(node.nodeValue);
    if (t) lines.push(t);
  }
  return lines.join('\n');
}

// Whatever a block says beyond its heading, description and controls: what a
// run came back with, or the page's reason for not running it yet.
function toeResult(block) {
  if (!block) return null;
  const copy = block.cloneNode(true);
  copy.querySelector('[data-testid="block-field-header"]')?.remove();
  const title = copy.querySelector('h1, h2, h3');
  (title?.parentElement && title.parentElement !== copy ? title.parentElement : title)?.remove();
  return toeLinesOf(copy) || null;
}

const TOE_BLOCKED = /^complete required fields first:?\s*/i;

// A run's answer, or null while it still waits on fields.
function toeAnswer(block) {
  const text = toeResult(block);
  return text && !TOE_BLOCKED.test(text) ? text : null;
}

function toeWaitingOn(block) {
  const text = toeResult(block);
  return text && TOE_BLOCKED.test(text) ? text.replace(TOE_BLOCKED, '').split('\n')[0].trim() || null : null;
}

// Pass/fail panels where the page draws them, otherwise whatever the block
// says, read for the word.
function toeReadVerdict(block) {
  if (!block) return null;
  const panels = Array.from(block.querySelectorAll(RESULT_PANEL))
    .filter((p) => !p.parentElement?.closest(RESULT_PANEL));
  const parts = panels.map((p) => {
    const text = toeLinesOf(p.cloneNode(true));
    const word = text.split('\n').find((t) => /^(pass(ed)?|fail(ed)?|warn(ing)?|error)$/i.test(t));
    return { text, passed: word ? /^pass/i.test(word) : /bg-success-subtle/.test(p.getAttribute('class') || '') };
  }).filter((x) => x.text);
  if (parts.length) {
    return { passed: parts.every((x) => x.passed), text: parts.map((x) => x.text).join('\n\n') };
  }
  const text = toeAnswer(block);
  if (!text) return null;
  const verdict = autoVerdict(text);
  return { passed: verdict ? verdict === 'passed' : null, text };
}

// A checks block for the catch: its result, or what it still waits on.
function toeReadCheck(block) {
  // A pass/fail panel is an answer, whatever else the block still says.
  const panel = block?.querySelector(RESULT_PANEL) && toeReadVerdict(block);
  if (panel) return { result: panel.text, passed: panel.passed };
  const waitingOn = toeWaitingOn(block);
  if (waitingOn) return { waitingOn };
  const said = toeReadVerdict(block);
  return said ? { result: said.text, passed: said.passed } : null;
}

// The note the Grading Note prompt wrote: its rendered body where it has one,
// otherwise everything the block says beyond its own words.
const TOE_NOTE_BODY = '[class*="whitespace-pre"], [data-testid="rich-doc-rendered"], [class*="prose"]';

function toeGeneratedNote(block) {
  if (!block || toeWaitingOn(block)) return null;
  const header = block.querySelector('[data-testid="block-field-header"]');
  const title = block.querySelector('h1, h2, h3');
  const body = Array.from(block.querySelectorAll(TOE_NOTE_BODY))
    .filter((el) => !header?.contains(el) && !title?.parentElement?.contains(el) && !el.contains(title))
    .map(blockText).find(Boolean);
  return body || toeAnswer(block);
}

/* ---------- Accepted Variants ---------- */

function toeVariantBoxes(block) {
  return Array.from(block?.querySelectorAll('textarea') || []);
}

function toeReadVariants(block) {
  const boxes = toeVariantBoxes(block);
  const marks = toeRadios(block);
  const out = { variants: boxes.map((b) => (b.value || '').trim()).filter(Boolean), correct: null };
  const marked = marks.find((m) => m.checked);
  if (marked) {
    const letter = (marked.text.match(/choice\s+([a-z])\b/i) || [])[1];
    out.correct = letter ? letter.toUpperCase() : marked.text;
  }
  return out;
}

/* ---------- the video and the assets ---------- */

function toePlaylistRequested() {
  try {
    const names = performance.getEntriesByType('resource')
      .map((e) => e.name)
      .filter((n) => /\.m3u8(\?|$)/i.test(n));
    return names.find((n) => /master\.m3u8/i.test(n)) || names[0] || null;
  } catch {
    return null;
  }
}

function toeClock(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const p = (n, w = 2) => String(n).padStart(w, '0');
  const m = Math.floor(ms / 60000);
  return `${p(m)}:${p(Math.floor((ms % 60000) / 1000))}.${p(Math.round(ms % 1000), 3)}`;
}

// The player is HLS: the <video> holds the signed playlist where the browser
// plays it natively, a blob: where hls.js feeds it - and then the playlist is
// found among the page's own requests.
function toeReadVideos() {
  const seen = new Set();
  const out = [];
  for (const v of document.querySelectorAll(TOE_VIDEO)) {
    let url = v.currentSrc || v.src || v.getAttribute('src') || v.querySelector('source')?.src || '';
    if (!url || /^blob:/i.test(url)) url = toePlaylistRequested() || '';
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const state = v.parentElement?.querySelector('[data-testid="video-port-state"]');
    const shown = oneLine(v.parentElement?.querySelector('[data-testid="video-time-display"]')?.textContent)
      .match(/\/\s*([\d:.]+)$/)?.[1];
    const ms = Number(state?.getAttribute('data-duration'))
      || (Number.isFinite(v.duration) ? Math.round(v.duration * 1000) : 0);
    const video = { url };
    const duration = toeClock(ms) || shown || null;
    if (duration) video.duration = duration;
    out.push(video);
  }
  return out;
}

async function toeOpenAssets() {
  let opened = 0;
  for (const btn of document.querySelectorAll(
    '[data-testid^="form-blocks-sidebar-section"] button[aria-expanded="false"]:not([aria-haspopup])'
  )) {
    btn.click();
    opened++;
    await wait(settleMs);
  }
  return opened;
}

// Each asset is a heading over a value, or over "key:" / value pairs - the
// skill options are the second kind. The page's own "Static asset · no
// property selected" footnote is not part of any.
function toeReadAssets() {
  const out = [];
  const clean = (t) => (t || '').split('\n').filter((l) => !/^static asset\b/i.test(l.trim())).join('\n').trim();
  for (const h of document.querySelectorAll(`${TOE_ASSETS} h4`)) {
    const title = oneLine(h.textContent);
    const body = h.nextElementSibling;
    if (!title) continue;

    const fields = {};
    let pairs = 0;
    for (const key of body ? body.querySelectorAll('div, span, p') : []) {
      if (key.childElementCount) continue;
      const name = oneLine(key.textContent);
      const next = key.nextElementSibling;
      if (!/:$/.test(name) || !next) continue;
      pairs++;
      fields[name.replace(/:$/, '')] = clean(blockText(next)) || null;
    }
    out.push(pairs ? { title, fields } : { title, text: clean(blockText(body)) || null });
  }
  return out;
}

/* ---------- the feedback on a task sent back ---------- */

const TOE_OVERVIEW = '[data-testid="form-blocks-sidebar-section-feedback"]';
const TOE_FB_BODY = '[class*="whitespace-pre-line"], [data-testid="rich-doc-rendered"]';
const TOE_NO_NOTES = /^no (notes?|feedback|comments?)\b[^.]*$/i;

function toeNoteText(el) {
  if (el.childElementCount) return blockText(el);
  return (el.textContent || '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// The notes in one tab's panel: each body under the date above it, with the
// boxes that follow it.
function toePanelNotes(panel) {
  const notes = [];
  let time = null;
  let note = null;
  const start = (text) => {
    note = time ? { time, text } : { text };
    notes.push(note);
  };
  for (const el of panel.querySelectorAll(`p, ${TOE_FB_BODY}, [role="checkbox"]`)) {
    if (el.getAttribute('role') === 'checkbox') {
      const question = oneLine(el.textContent) || textOfMarkup(el.getAttribute('aria-label'));
      if (!question) continue;
      if (!note) start(null);
      (note.asks ||= []).push({ question, answer: el.getAttribute('aria-checked') === 'true' });
      continue;
    }
    if (el.matches(TOE_FB_BODY)) {
      if (el.parentElement?.closest(TOE_FB_BODY)) continue;
      const text = toeNoteText(el);
      if (text) start(text);
      continue;
    }
    if (!el.closest(TOE_FB_BODY) && !el.closest('[role="checkbox"]')) {
      time = oneLine(el.textContent) || null;
      note = null;
    }
  }
  if (notes.some((n) => n.text)) return notes.filter((n) => n.text);

  const copy = panel.cloneNode(true);
  for (const el of copy.querySelectorAll('[role="checkbox"], button, svg')) el.remove();
  const text = blockText(copy);
  if (!text || TOE_NO_NOTES.test(oneLine(text))) return [];
  const only = { text };
  if (notes[0]?.asks) only.asks = notes[0].asks;
  return [only];
}

// Both tabs, whichever is showing; one not in the page is opened, read, and
// the one that was showing put back.
async function toeReadOverview() {
  const section = document.querySelector(TOE_OVERVIEW);
  if (!section) return null;

  const tabs = Array.from(section.querySelectorAll('[role="tab"]'));
  const panelOf = (tab) => {
    const id = tab.getAttribute('aria-controls');
    const panel = id && document.getElementById(id);
    return panel && panel.childElementCount ? panel : null;
  };
  const showing = tabs.find((t) => t.getAttribute('aria-selected') === 'true') || null;
  const out = [];
  let moved = false;

  for (const tab of tabs) {
    const title = oneLine(tab.textContent);
    if (!title) continue;
    let panel = panelOf(tab);
    if (!panel && tab !== showing && tab.getAttribute('aria-disabled') !== 'true') {
      tab.click();
      moved = true;
      panel = await until(() => panelOf(tab), { timeout: 2500 });
      await wait(settleMs);
    }
    out.push({ title, notes: panel ? toePanelNotes(panel) : [] });
  }
  if (moved && showing) {
    showing.click();
    await wait(settleMs);
  }
  if (!out.length) {
    const notes = toePanelNotes(section.querySelector('[role="tabpanel"]') || section);
    if (notes.length) out.push({ title: oneLine(section.querySelector('h3')?.textContent) || 'Feedback', notes });
  }
  return out;
}

/* ---------- catching ---------- */

function toeReadEntry({ n, el }) {
  const q = { n };
  const answers = {
    taxonomy: {},
    question: null,
    correct_answer: null,
    accepted_variants: [],
    timestamps: null,
    grading_note: null
  };
  for (const b of toeEntryBlocks(el)) {
    if (b.kind === 'taxonomy') answers.taxonomy = toeReadTaxonomy(b.el);
    else if (b.kind === 'model') {
      q.modelChecked = toeAnswered(b.el);
      const said = toeAnswer(b.el);
      if (said) q.modelCheck = said;
      else if (toeWaitingOn(b.el)) q.modelWaitingOn = toeWaitingOn(b.el);
    } else if (b.kind === 'difficulty') {
      const check = toeReadCheck(b.el);
      if (check) q.difficulty = check;
    } else if (b.kind === 'variants') {
      const v = toeReadVariants(b.el);
      answers.accepted_variants = v.variants;
      if (v.correct) answers.correct_variant = v.correct;
    } else if (b.kind === 'grading_note') {
      const note = toeGeneratedNote(b.el);
      if (note) q.generatedNote = note;
      else if (toeWaitingOn(b.el)) q.gradingNoteWaitingOn = toeWaitingOn(b.el);
    } else if (b.kind === 'override') answers.grading_note = toeValue(b.el);
    else if (b.kind === 'extra') {
      // A block this file does not know: its value, or what it says.
      (q.extra ||= {})[b.title] = toeValue(b.el) ?? toeAnswer(b.el);
    } else answers[b.kind] = toeValue(b.el);
  }
  return { q: { ...q, ...answers }, answers };
}

const toeWritten = (a) => !!(a.question || a.correct_answer || a.grading_note || a.timestamps
  || a.accepted_variants.length || Object.values(a.taxonomy).some(Boolean));

async function readTelemanusOpen(options = {}) {
  if (!document.querySelector('[data-testid="form-block"]')) {
    throw new Error('Nothing found on this page - no form blocks. Is this a Telemanus Open-ended task?');
  }
  const withForm = options.includeForm !== false;
  const opened = (await toeOpenAssets()) + (withForm ? await toeOpenEntries() : 0);

  const uid = oneLine(document.querySelector('[data-testid="topbar-task-uid"]')?.textContent).match(UUID)?.[0]
    || readUid();
  const videos = toeReadVideos();
  const assets = toeReadAssets();
  const feedback = await toeReadOverview();
  const entries = toeEntries();
  const timeLeft = oneLine(document.querySelector('[data-testid="task-expiration-timer"]')?.textContent) || null;
  const lastSaved = (document.body.innerText || document.body.textContent || '')
    .match(/last saved at\s*(\d{1,2}:\d{2}\s*(?:[AP]M)?)/i)?.[1].trim() || null;

  const content = {};
  const page = oneLine(document.querySelector('[data-testid="page-indicator"]')?.textContent);
  if (page) content.page = page;
  if (timeLeft) content.timeLeft = timeLeft;
  if (lastSaved) content.lastSaved = lastSaved;
  content.videos = videos;
  content.assets = assets;
  if (feedback) content.feedback = feedback;

  const data = { project: 'telemanus_openended' };
  if (uid) data.uid = uid;
  if (videos[0]) data.video = videos[0].url;
  data.content = content;

  let written = 0;
  if (withForm) {
    const groupType = toeRadios(toeTopBlock(TOE_TOP.group_type));
    const read = entries.map(toeReadEntry);
    written = read.filter((r) => toeWritten(r.answers)).length;

    const form = {
      groupType: groupType.find((o) => o.checked)?.text || null,
      questions: read.map((r) => r.q),
      groupStructure: toeValue(toeTopBlock(TOE_TOP.group_structure)),
      reasoningSteps: toeValue(toeTopBlock(TOE_TOP.reasoning_steps)),
      timeSpent: toeValue(toeTopBlock(TOE_TOP.time_spent))
    };
    const groupChecks = toeReadCheck(toeTopBlock(TOE_TOP.group_checks));
    if (groupChecks) form.groupChecks = groupChecks;
    content.form = form;

    // Everything an answer may be chosen from. A head comes in only once the
    // one above it is chosen, so the heads are gathered from every entry, and
    // each question's answers name them all - null where not chosen yet.
    const taxonomy = {};
    for (const e of entries) {
      const block = toeEntryBlocks(e.el).find((x) => x.kind === 'taxonomy')?.el;
      for (const s of toeSegments(block)) taxonomy[s.name] ||= toeRadios(s.el).map((o) => o.text);
    }
    for (const r of read) {
      const own = r.answers.taxonomy;
      r.answers.taxonomy = Object.fromEntries(Object.keys(taxonomy).map((k) => [k, own[k] ?? null])
        .concat(Object.entries(own).filter(([k]) => !(k in taxonomy))));
      r.q.taxonomy = r.answers.taxonomy;
    }
    content.options = { groupTypes: groupType.map((o) => o.text), taxonomy };

    data.answers = {
      group_type: form.groupType,
      questions: read.map((r) => r.answers),
      group_structure: form.groupStructure,
      reasoning_steps: form.reasoningSteps,
      time_spent: form.timeSpent
    };
  }

  return {
    data,
    meta: {
      project: 'telemanus_openended',
      opened,
      form: withForm,
      videos: videos.length,
      assets: assets.length,
      revised: !!feedback,
      feedback: (feedback || []).filter((f) => f.notes.length).map((f) => f.title),
      questions: entries.length,
      written
    }
  };
}

/* ---------- reading the answers ---------- */

const toeKeyName = (k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
const toeGiven = (v) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)
  && !(typeof v === 'object' && !Array.isArray(v) && !Object.values(v).some((x) => x !== null && x !== ''));

const TOE_KEYS = new Map([
  ['grouptype', 'group_type'],
  ['questions', 'questions'],
  ['groupstructure', 'group_structure'],
  ['reasoningsteps', 'reasoning_steps'],
  ['timespent', 'time_spent'], ['time', 'time_spent'], ['minutes', 'time_spent'],
  ['recordyourtimespentonthistask', 'time_spent']
]);

const TOE_ROW_KEYS = new Map([
  ['taxonomy', 'taxonomy'], ['questiontaxonomy', 'taxonomy'],
  ['question', 'question'], ['text', 'question'],
  ['correctanswer', 'correct_answer'], ['answer', 'correct_answer'],
  ['acceptedvariants', 'accepted_variants'], ['variants', 'accepted_variants'],
  ['correctvariant', 'correct_variant'],
  ['timestamps', 'timestamps'], ['timestampsnotes', 'timestamps'], ['timestampsandnotes', 'timestamps'],
  ['notes', 'timestamps'],
  ['gradingnote', 'grading_note'], ['gradingnoteoverride', 'grading_note'], ['override', 'grading_note']
]);

// What a catch hands out beside the answers: sent back, passed over rather
// than called unknown.
const TOE_ROW_IGNORED = new Set(['n', 'modelchecked', 'modelcheck', 'modelwaitingon', 'difficulty',
  'generatednote', 'gradingnotewaitingon', 'extra']);

// The taxonomy: an object naming each head, a list in order, or one line
// with " > " between them. Out as [head name or null, value] pairs.
function toeTaxonomyPairs(v) {
  if (Array.isArray(v)) return v.map(oneLine).filter(Boolean).map((x) => [null, x]);
  if (v && typeof v === 'object') {
    return Object.entries(v).filter(([, x]) => toeGiven(x)).map(([k, x]) => [k, oneLine(x)]);
  }
  return String(v).split(/\s*(?:>|→|\|)\s*/).map(oneLine).filter(Boolean).map((x) => [null, x]);
}

function toeNormalizeRow(r, i) {
  if (r === null || r === undefined) return { row: {}, unknown: [] };
  if (typeof r !== 'object' || Array.isArray(r)) throw new Error(`Question ${i + 1} must be an object.`);
  const out = {};
  const unknown = [];
  for (const [key, value] of Object.entries(r)) {
    const k = toeKeyName(key);
    if (TOE_ROW_IGNORED.has(k)) continue;
    const name = TOE_ROW_KEYS.get(k);
    if (!name) { unknown.push(`questions[${i + 1}].${key}`); continue; }
    if (!toeGiven(value)) continue;
    if (name === 'taxonomy') out.taxonomy = toeTaxonomyPairs(value);
    else if (name === 'accepted_variants') {
      out.accepted_variants = (Array.isArray(value) ? value : String(value).split('\n'))
        .map((x) => String(x ?? '').trim()).filter(Boolean);
    } else out[name] = value;
  }
  return { row: out, unknown };
}

// { group_type, questions: [ … ], group_structure, reasoning_steps,
// time_spent }, with or without an "answers" wrapper; a bare list is the
// questions on their own. Anything left out, empty or null is left alone.
function toeNormalize(input) {
  let data = input;
  if (typeof data === 'string') data = JSON.parse(data);
  if (data && !Array.isArray(data) && data.answers && typeof data.answers === 'object') data = data.answers;
  if (Array.isArray(data)) data = { questions: data };
  if (!data || typeof data !== 'object') {
    throw new Error('JSON must be an object of answers, or a list of questions.');
  }
  const out = {};
  const unknownKeys = [];
  for (const [key, value] of Object.entries(data)) {
    const name = TOE_KEYS.get(toeKeyName(key));
    if (!name) { unknownKeys.push(key); continue; }
    if (toeGiven(value)) out[name] = value;
  }
  if (out.questions !== undefined) {
    if (!Array.isArray(out.questions)) throw new Error('"questions" must be a list.');
    out.questions = out.questions.map((r, i) => {
      const got = toeNormalizeRow(r, i);
      unknownKeys.push(...got.unknown);
      return got.row;
    });
  }
  return { answers: out, unknownKeys };
}

/* ---------- writing one control ---------- */

function toeLoose(s) {
  return oneLine(s).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
}

const toeBare = (s) => toeLoose(s).replace(/^[\d ]+/, '');

// "2. Temporal Dynamics" is matched whole, by its words without the number,
// or by its start.
function toeMatch(options, value) {
  const want = toeLoose(value);
  if (!want) return null;
  return options.find((o) => toeLoose(o.text) === want)
    || options.find((o) => toeLoose(o.value) === want)
    || options.find((o) => toeBare(o.text) && toeBare(o.text) === toeBare(value))
    || (want.length >= 4 ? options.find((o) => toeLoose(o.text).startsWith(want)) : null)
    || null;
}

// A choice re-renders the moment it is made, so what the click did is read
// back off the page rather than off the node that was clicked.
async function toeSetChoice(find, value, base) {
  const options = toeRadios(find());
  if (!options.length) return { ok: false, why: 'no options to choose from' };
  const pick = toeMatch(options, value);
  if (!pick) {
    return { ok: false, why: `no option matching "${oneLine(value)}" (it offers: ${options.map((o) => o.text).join(', ')})` };
  }
  const chosen = () => toeRadios(find()).some((o) => o.checked && o.value === pick.value && o.text === pick.text);
  if (chosen()) return unchanged({ ok: true, already: true });

  pick.btn.scrollIntoView({ block: 'center' });
  await wait(base * 6);
  pick.btn.click();
  if (await until(chosen, { timeout: 2000 })) return { ok: true };
  pick.label?.click();
  return await until(chosen, { timeout: 1500 })
    ? { ok: true }
    : { ok: false, why: 'the page did not take the choice' };
}

// Head by head, in order. A named head is waited for by its name - choosing
// one can bring the next in - and an unnamed one is the first head not yet
// chosen here that offers the value.
async function toeSetTaxonomy(findBlock, pairs, base) {
  const used = new Set();
  let acted = false;
  for (let i = 0; i < pairs.length; i++) {
    checkCancelled();
    const [name, value] = pairs[i];
    const segment = () => {
      const all = toeSegments(findBlock());
      if (name) return all.find((s) => toeLoose(s.name) === toeLoose(name)) || null;
      return all.find((s) => !used.has(s.name) && toeMatch(toeRadios(s.el), value)) || null;
    };
    const found = await until(segment, { timeout: i ? 4000 : 1500, step: 100 });
    if (!found) {
      const offered = toeSegments(findBlock()).filter((s) => !used.has(s.name));
      return {
        ok: false,
        why: name
          ? `no "${name}" head on the page${offered.length ? ` (it shows: ${offered.map((s) => s.name).join(', ')})` : ''}`
          : `no head offers "${value}"${offered.length ? ` (open: ${offered.map((s) => `${s.name}: ${toeRadios(s.el).map((o) => o.text).join(', ')}`).join('; ')})` : ''}`
      };
    }
    const segName = found.name;
    const r = await toeSetChoice(() => toeSegments(findBlock()).find((s) => s.name === segName)?.el, value, base);
    if (!r.ok) return { ok: false, why: `${segName} "${value}" - ${r.why}` };
    if (!r.already) acted = true;
    used.add(segName);
    await wait(settleMs);
  }
  if (acted) skippedWrite = false;
  return { ok: true };
}

async function toeWrite(ctl, value, base, paste) {
  if (!ctl || ctl.readOnly || ctl.disabled) return null;
  return paste ? pasteInto(ctl, value, base) : typeInto(ctl, value, base);
}

// The list of variants: written box by box, Add choice pressed for each one
// the page does not have yet, and boxes past the end emptied - by their own
// delete button where they have one. Then the one marked correct, if given.
async function toeSetVariants(find, list, correct, base, paste) {
  const addButton = () => Array.from(find()?.querySelectorAll('button') || [])
    .find((b) => /^add choice\b/i.test(buttonText(b)) && !b.disabled) || null;
  let wrote = 0;
  for (let i = 0; i < list.length; i++) {
    checkCancelled();
    let box = toeVariantBoxes(find())[i];
    if (!box) {
      const add = addButton();
      if (!add) return { ok: false, why: `only ${i} variant box${i === 1 ? '' : 'es'}, and no Add choice to press` };
      add.scrollIntoView({ block: 'center' });
      await wait(base * 3);
      add.click();
      box = await until(() => toeVariantBoxes(find())[i], { timeout: 3000 });
      if (!box) return { ok: false, why: 'Add choice was pressed and no new box came' };
      await wait(settleMs);
    }
    const r = await toeWrite(box, list[i], base, paste);
    if (!r) return { ok: false, why: `variant ${i + 1}'s box would not take text` };
    wrote++;
    if (i < list.length - 1) await pause(base * rand(3, 6));
  }

  // Left over from before: removed where the row has its own button for it,
  // emptied where it has not.
  for (let i = toeVariantBoxes(find()).length - 1; i >= list.length; i--) {
    checkCancelled();
    const box = toeVariantBoxes(find())[i];
    if (!box) continue;
    const row = box.closest('[role="radiogroup"] > *') || box.parentElement;
    const del = Array.from(row?.querySelectorAll('button') || [])
      .find((b) => /remove|delete/i.test(b.getAttribute('aria-label') || buttonText(b)) && !b.disabled);
    if (del) {
      del.click();
      await confirmIfAsked();
      await wait(settleMs);
    } else if (box.value) {
      await clearField(box, base);
      box.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  if (correct !== undefined) {
    const marks = () => toeRadios(find());
    const letter = String(correct).trim().replace(/\.$/, '').toUpperCase();
    let idx = /^[A-Z]$/.test(letter) ? letter.charCodeAt(0) - 65
      : list.findIndex((v) => toeLoose(v) === toeLoose(correct));
    if (idx < 0) idx = toeVariantBoxes(find()).findIndex((b) => toeLoose(b.value) === toeLoose(correct));
    const mark = marks()[idx];
    if (!mark) return { ok: false, why: `no variant "${oneLine(correct)}" to mark correct` };
    if (!mark.checked) {
      mark.btn.scrollIntoView({ block: 'center' });
      await wait(base * 4);
      mark.btn.click();
      if (!await until(() => marks()[idx]?.checked, { timeout: 2000 })) {
        return { ok: false, why: 'the page did not take the correct mark' };
      }
    }
  }
  return { ok: true, wrote };
}

/* ---------- the Run buttons ---------- */

// A wait that Stop can end, for the answers the server takes its time over.
async function toeWaitFor(fn, timeout, step = 400) {
  const deadline = Date.now() + timeout;
  for (;;) {
    checkCancelled();
    const v = fn();
    if (v) return v;
    if (Date.now() > deadline) return null;
    if (document.hidden) hiddenDuringRun = true;
    await wait(step);
  }
}

const TOE_BUSY = '.animate-spin, [aria-busy="true"], [role="progressbar"], '
  + '[data-testid*="spinner" i], [data-testid*="loading" i]';

function toeBusy(block) {
  if (!block) return false;
  if (block.querySelector(TOE_BUSY)) return true;
  return Array.from(block.querySelectorAll('button'))
    .some((b) => /^(stop|cancel)\b/i.test(b.getAttribute('aria-label') || b.getAttribute('title') || buttonText(b)));
}

function toePress(el) {
  const at = { bubbles: true, cancelable: true, view: window };
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
    el.dispatchEvent(new (type.startsWith('pointer') ? PointerEvent : MouseEvent)(type, at));
  }
  el.click();
}

// What each Run button is, and how long its answer takes.
const TOE_RUNS = {
  model: { button: /^(re-?)?run( again)?$/i, quiet: 8000, timeout: 300000, what: 'the model check' },
  difficulty: { button: /^(re-?)?run the checks\b|^check feedback\b/i, quiet: 4000, timeout: 180000, what: 'the checks', panels: true },
  grading_note: { button: /run grading note/i, quiet: 5000, timeout: 180000, what: 'the grading note prompt' },
  group_checks: { button: /^(re-?)?run the checks\b|^check feedback\b/i, quiet: 4000, timeout: 300000, what: 'the group checks', panels: true }
};

const TOE_ENABLE_WAIT = 60000;

// "Complete required fields first: …" less what the run sees to itself:
// what is left is missing for good.
function toeStillMissing(block, selfHandled) {
  const waitingOn = toeWaitingOn(block);
  if (!waitingOn) return null;
  const rest = waitingOn.split(',').map((x) => x.trim()).filter(Boolean)
    .filter((x) => !selfHandled.some((re) => re.test(x)));
  return rest.length ? rest.join(', ') : null;
}

// Press a block's Run button and wait out its answer: enabled first (the page
// lists what it still wants under it), pressed, seen to start, then given
// until what it says has stopped changing. A block the page already counts
// as answered is left alone unless `again` says otherwise. An old result
// with a "Clear" beside it is cleared first, being about something else.
async function toeRun(find, kind, { again = false, selfHandled = [], enableWait = TOE_ENABLE_WAIT, ready: extraReady } = {}) {
  const spec = TOE_RUNS[kind];
  const buttons = () => Array.from(find()?.querySelectorAll('button') || []);
  const runButton = () => buttons().find((b) => spec.button.test(buttonText(b))) || null;
  const clearButton = () => buttons().find((b) => /^clear\b/i.test(buttonText(b))) || null;

  if (!find()) return { ok: false, why: 'no such block on the page' };
  if (!again && toeAnswered(find()) && toeAnswer(find())) {
    return unchanged({ ok: true, already: true });
  }

  const stale = clearButton();
  if (stale && !stale.disabled) {
    stale.scrollIntoView({ block: 'center' });
    await wait(settleMs);
    stale.click();
    await toeWaitFor(() => !clearButton() && runButton(), 8000, 200);
  }
  if (!runButton()) return { ok: false, why: `no button for ${spec.what}` };

  const started = Date.now();
  let missing = null;
  const enabled = await toeWaitFor(() => {
    const b = runButton();
    if (b && !b.disabled && (!extraReady || extraReady())) return b;
    missing = toeStillMissing(find(), selfHandled);
    return missing && Date.now() - started > 8000 ? 'missing' : null;
  }, enableWait);
  if (!enabled || enabled === 'missing') {
    const waitingOn = missing || toeWaitingOn(find());
    return { ok: false, why: waitingOn ? `not pressed, the page still wants: ${waitingOn}` : 'not pressed, the button stayed disabled' };
  }

  const before = toeResult(find()) || '';
  const sent = () => {
    const block = find();
    if (!block) return true;
    const b = runButton();
    return !b || b.disabled || toeBusy(block) || (toeResult(block) || '') !== before;
  };
  enabled.scrollIntoView({ block: 'center' });
  await wait(settleMs * 2);
  enabled.click();
  if (!await toeWaitFor(sent, 5000, 150)) {
    const b = runButton();
    if (b && !b.disabled) toePress(b);
    if (!await toeWaitFor(sent, 8000, 150)) {
      return { ok: false, why: `${spec.what} was pressed and the page showed no sign of running` };
    }
  }

  // Done once something new is said, nothing turns, and it has held still
  // for the quiet; a pass/fail panel with the button back is done sooner.
  let last = null;
  let since = Date.now();
  const landed = await toeWaitFor(() => {
    const block = find();
    if (!block) return true;
    const now = toeResult(block) || '';
    if (now !== last) { last = now; since = Date.now(); }
    if (toeBusy(block)) { since = Date.now(); return false; }
    if (!now || now === before || TOE_BLOCKED.test(now)) {
      if (runButton()?.disabled) since = Date.now();
      // Nothing new to read: taken as done only on the page's word, after a
      // long quiet.
      return toeAnswered(block) && Date.now() - since >= Math.max(spec.quiet, 30000);
    }
    if (spec.panels && block.querySelector(RESULT_PANEL)) return Date.now() - since >= 1500;
    return Date.now() - since >= spec.quiet;
  }, spec.timeout, 500);
  return landed ? { ok: true } : { ok: true, waiting: true, timeout: spec.timeout };
}

/* ---------- writing the answers back ---------- */

// Group Type first, then each question in the page's own order - taxonomy,
// question, correct answer, Check the Model, the Difficulty checks, the
// variants, the timestamps, Grading Note and its Override - then Group
// Structure, Reasoning Steps, Group Checks and the time spent. Submit is
// never pressed.
async function applyTelemanusOpen(input, options = {}) {
  if (busy) throw new Error('Already typing. Press Stop first.');

  const { answers: a, unknownKeys } = toeNormalize(input);
  const rows = (a.questions || []).map((row) => (Object.keys(row).length ? row : null));
  if (!Object.keys(a).length || (Object.keys(a).length === 1 && a.questions && !rows.some(Boolean))) {
    throw new Error('No answers to write - nothing in the JSON is a Telemanus Open-ended field.');
  }
  if (!document.querySelector('[data-testid="form-block"]')) {
    throw new Error('This does not look like a Telemanus Open-ended task page.');
  }

  const base = Math.max(0, Number(options.speed ?? 200));
  const paste = options.entry === 'paste';
  const gap = Math.max(0, Number(options.gap ?? 2000));
  const runModel = options.modelCheck !== false;
  const runChecks = options.runChecks !== false;
  const runGrading = options.gradingNote !== false;

  hiddenDuringRun = false;
  settleMs = settleFor(gap);
  busy = true;
  cancelled = false;
  stayAwake();
  progress = { index: 0, total: 0, phase: 'opening', unit: 'answer' };

  const refused = [];
  const skippedFields = [];
  const truncated = [];
  const warnings = [];
  const checks = [];
  const copiedNotes = [];
  let filled = 0;
  let total = 0;

  try {
    await toeOpenEntries();
    const entries = toeEntries();
    if (rows.some(Boolean) && !entries.length) {
      throw new Error('No questions on this page - the form is on the page after the instructions. Go to it and try again.');
    }
    if (rows.length > entries.length && entries.length) {
      throw new Error(`${rows.length} questions given - the page has ${entries.length}.`);
    }

    // One step per thing done, so the count on the panel means something.
    const plan = [];
    if (a.group_type !== undefined) plan.push({ top: 'group_type' });
    rows.forEach((row, i) => {
      if (!row) return;
      for (const b of toeEntryBlocks(entries[i].el)) {
        if (b.kind === 'model') { if (runModel) plan.push({ q: i, kind: b.kind }); }
        else if (b.kind === 'difficulty') { if (runChecks) plan.push({ q: i, kind: b.kind }); }
        else if (b.kind === 'grading_note') { if (runGrading) plan.push({ q: i, kind: b.kind }); }
        else if (b.kind === 'variants') {
          if (row.accepted_variants !== undefined || row.correct_variant !== undefined) plan.push({ q: i, kind: b.kind });
        } else if (b.kind === 'override') {
          if (row.grading_note !== undefined || runGrading) plan.push({ q: i, kind: b.kind });
        } else if (b.kind !== 'extra' && row[b.kind] !== undefined) plan.push({ q: i, kind: b.kind });
      }
    });
    for (const key of ['group_structure', 'reasoning_steps']) {
      if (a[key] !== undefined) plan.push({ top: key });
    }
    if (runChecks && toeTopBlock(TOE_TOP.group_checks)) plan.push({ top: 'group_checks' });
    if (a.time_spent !== undefined) plan.push({ top: 'time_spent' });
    total = plan.length;

    const took = (name, r) => { if (r.ok) filled++; else refused.push(`${name} - ${r.why}`); };
    const wrote = (name, r) => {
      if (!r) return skippedFields.push(name);
      if (r.truncated) truncated.push(name);
      filled++;
    };
    const blockOf = (i, kind) => {
      const entry = toeEntries()[i];
      return entry ? toeEntryBlocks(entry.el).find((b) => b.kind === kind)?.el || null : null;
    };
    const notePending = new Set();
    const modelPending = new Set();
    // Questions this run changed: their model check and grading note, and
    // the checks after them, are about the old wording and are run again.
    const touched = new Set();
    const changed = (i, r) => { if (r && !r.same && !r.already) touched.add(i); return r; };
    let done = 0;

    for (const step of plan) {
      checkCancelled();
      if (document.hidden) hiddenDuringRun = true;
      done++;

      if (step.top) {
        const name = `"${step.top}"`;
        progress = { index: done, total, phase: 'filling', unit: 'answer' };
        if (step.top === 'group_type') {
          took(name, await toeSetChoice(() => toeTopBlock(TOE_TOP.group_type), a.group_type, base));
        } else if (step.top === 'group_checks') {
          progress.text = 'Group Checks — running the checks…';
          const find = () => toeTopBlock(TOE_TOP.group_checks);
          const r = await toeRun(find, 'group_checks', { again: true });
          if (r.waiting) warnings.push(`Group Checks were pressed and had not answered after ${r.timeout / 60000} minutes.`);
          const said = toeReadVerdict(find());
          checks.push({ title: 'Group Checks', pressed: r.ok, passed: said ? said.passed : null, text: said?.text || (r.ok ? null : r.why) });
          took('"Group Checks"', r);
        } else {
          wrote(name, await toeWrite(toeControl(toeTopBlock(TOE_TOP[step.top])), a[step.top], base, paste));
        }
        await gapPause(gap);
        continue;
      }

      const i = step.q;
      const row = rows[i];
      const at = `Question ${i + 1}`;
      const say = (what) => {
        progress = { index: done, total, phase: 'filling', unit: 'answer', text: `${at} of ${entries.length} — ${what}…` };
      };

      if (step.kind === 'taxonomy') {
        say('taxonomy');
        const r = await toeSetTaxonomy(() => blockOf(i, 'taxonomy'), row.taxonomy, base);
        if (r.ok && !skippedWrite) touched.add(i);
        took(`${at} "taxonomy"`, r);
      } else if (step.kind === 'model') {
        say('running Check the Model and waiting for its five answers');
        const r = await toeRun(() => blockOf(i, 'model'), 'model', { again: touched.has(i) });
        if (r.ok && !r.already) touched.add(i);
        if (r.waiting) {
          modelPending.add(i);
          warnings.push(`${at}: the model check had not finished after ${r.timeout / 60000} minutes.`);
        }
        took(`${at} "Check the Model"`, r);
      } else if (step.kind === 'difficulty') {
        say('running the difficulty and quality checks');
        const find = () => blockOf(i, 'difficulty');
        const r = modelPending.has(i)
          ? { ok: false, why: 'not pressed, the model check had not finished' }
          : await toeRun(find, 'difficulty', {
            again: touched.has(i),
            selfHandled: runModel ? [/^check the model$/i] : [],
            enableWait: runModel ? TOE_ENABLE_WAIT : 15000
          });
        if (r.waiting) warnings.push(`${at}: the checks were pressed and had not answered after ${r.timeout / 60000} minutes.`);
        const said = toeReadVerdict(find());
        checks.push({ title: `${at} — Difficulty and quality checks`, n: i + 1, pressed: r.ok, passed: said ? said.passed : null, text: said?.text || (r.ok ? null : r.why) });
        took(`${at} "Difficulty and quality checks"`, r);
      } else if (step.kind === 'variants') {
        say('accepted variants');
        took(`${at} "accepted_variants"`, await toeSetVariants(() => blockOf(i, 'variants'),
          row.accepted_variants || [], row.correct_variant, base, paste));
      } else if (step.kind === 'grading_note') {
        say('running the Grading Note prompt');
        const r = await toeRun(() => blockOf(i, 'grading_note'), 'grading_note', { again: touched.has(i) });
        if (r.waiting) {
          notePending.add(i);
          warnings.push(`${at}: the grading note prompt had not answered after ${r.timeout / 60000} minutes.`);
        }
        took(`${at} "Grading Note"`, r);
      } else if (step.kind === 'override') {
        say('grading note override');
        // The JSON's note where it gives one; otherwise the one the prompt
        // just wrote, pasted in as the page asks.
        let text = row.grading_note;
        if (text === undefined) {
          text = notePending.has(i) ? null : toeGeneratedNote(blockOf(i, 'grading_note'));
          if (!text) {
            refused.push(`${at} "Grading Note Override" - no grading_note in the JSON and no note from the prompt to paste`);
            await gapPause(gap);
            continue;
          }
          copiedNotes.push(i + 1);
        }
        wrote(`${at} "grading_note"`, await toeWrite(toeControl(blockOf(i, 'override')), text, base, paste));
      } else {
        say(step.kind.replace(/_/g, ' '));
        wrote(`${at} "${step.kind}"`, changed(i, await toeWrite(toeControl(blockOf(i, step.kind)), row[step.kind], base, paste)));
      }
      await gapPause(gap);
    }
  } finally {
    busy = false;
    progress = null;
    settleMs = SETTLE;
    letSleep();
  }

  return {
    project: 'telemanus_openended',
    requested: total,
    filled,
    questions: rows.filter(Boolean).length,
    checks,
    copiedNotes,
    ranInBackground: hiddenDuringRun,
    skippedFields,
    truncated,
    refused,
    unknownKeys,
    warnings
  };
}

/* ---------- registration ---------- */

PAGE_PROJECTS.telemanus_openended = {
  detect: () => (isTelemanusOpenPage() ? 'its question-and-answer entries' : null),
  read: readTelemanusOpen,
  apply: applyTelemanusOpen,
  ping: () => {
    if (!isTelemanusOpenPage()) return { telemanus_openended: null };
    const entries = toeEntries();
    return {
      telemanus_openended: {
        questions: entries.length,
        written: entries.filter((e) => toeWritten(toeReadEntry(e).answers)).length
      }
    };
  }
};
