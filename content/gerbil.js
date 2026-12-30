/* Criteria Catcher - page side: Gerbil.

   A Gerbil task is uploaded as a zip. The form is short: the upload and its
   Fast Static Checks, a box for each automated run's feedback (Agentic
   Review, Oracle / NOP / Difficulty, Grader Probes, Trace Analysis, Quality
   Check, Rubric Quality, Additional), and the minutes the submission took.
   The sidebar's Task overview holds a Timeline and the Feedback left on it,
   of which only the latest is caught.

   The page is made of form blocks, as Telemanus's is, so a block is known by
   its heading. The numbering has gaps (2.4 is followed by 2.7), so blocks
   nobody has seen may turn up: every box is read by whatever it is headed,
   rather than from a fixed list.

   The feedback boxes can be typed in, but it is the automated runs that fill
   them. The answers handed out hold only the minutes, and a feedback box is
   written only when the JSON names it. The upload is left to the person, and
   Submit is never pressed.

   Needs core.js, and telemanus.js for reading form blocks. */

/* ---------- the page ---------- */

const GB_OWN = [/^agentic review feedback/i, /^oracle\s*\/\s*nop\b/i, /^grader probes/i,
  /^trace analysis/i, /^rubric quality feedback/i];
const GB_UPLOAD = /^upload your submission/i;
const GB_STATIC = /^fast static checks/i;
const GB_MINUTES = /^how long did it take/i;

const gbBlocks = () => Array.from(document.querySelectorAll(TM_BLOCK));
const gbBlock = (re) => gbBlocks().find((b) => re.test(tmTitle(b))) || null;

// Two of its own headings: one alone could be shared with some other project.
function isGerbilPage() {
  if (!document.querySelector('[data-testid="form-block"]')) return false;
  const titles = gbBlocks().map(tmTitle);
  return GB_OWN.filter((re) => titles.some((t) => re.test(t))).length >= 2;
}

// The feedback boxes: every block holding a text area.
function gbBoxes() {
  return gbBlocks()
    .filter((el) => el.querySelector('textarea'))
    .map((el) => ({ el, n: tmNumber(el), title: tmTitle(el), text: tmValue(el) }));
}

/* ---------- the upload ---------- */

const GB_FILE = /\.(zip|tar\.gz|tgz|mp3|m4a|aac|wav)$/i;

// No uploaded file has been seen on this page, so its name is looked for as
// any text or title in the block that ends like a file; failing that, the
// page's own word on whether the block is answered.
function gbReadUpload() {
  const block = gbBlock(GB_UPLOAD);
  if (!block) return null;
  let file = null;
  for (const el of block.querySelectorAll('*')) {
    if (el.closest('[data-testid="rich-content-display"]')) continue;
    const said = [el.childElementCount ? '' : el.textContent, el.getAttribute('title')].map(oneLine);
    file = said.find((t) => GB_FILE.test(t)) || null;
    if (file) break;
  }
  return { label: tmTitle(block), file, done: !!file || tmAnswered(block) };
}

/* ---------- the static checks ---------- */

const gbStaticButton = () => Array.from(gbBlock(GB_STATIC)?.querySelectorAll('button') || [])
  .find((b) => CHECK_BUTTON.test(buttonText(b))) || null;

function gbReadStatic() {
  const block = gbBlock(GB_STATIC);
  if (!block) return null;
  const said = tmReadFeedback(block);
  if (said) return said;
  const text = tmResult(block) || '';
  return TM_BLOCKED.test(text) ? { waitingOn: text.replace(TM_BLOCKED, '') } : null;
}

// Pressed only when the page offers it, which it does once the upload is in,
// and only when it has not answered already. Answered when a result panel or
// "Clear feedback results" shows; failing those, when the block says something
// and has stopped changing.
async function gbRunStatic({ timeout = 180000 } = {}) {
  const block = gbBlock(GB_STATIC);
  if (!block) return { skipped: 'no static checks on this page' };
  if (checkFinished(block) || gbReadStatic()?.text) return { skipped: 'already answered' };
  const btn = gbStaticButton();
  if (!btn) return { skipped: 'no button' };
  if (btn.disabled) return { skipped: gbReadUpload()?.done ? 'the button is disabled' : 'no upload yet' };

  btn.scrollIntoView({ block: 'center' });
  btn.click();
  checkProgress = { phase: 'checks', index: 0, total: 1 };
  try {
    const deadline = Date.now() + timeout;
    let last = null;
    let steady = 0;
    while (Date.now() < deadline) {
      await wait(500);
      const now = gbBlock(GB_STATIC);
      const text = gbReadStatic()?.text || null;
      const idle = !!now && !tmBusy(now) && !gbStaticButton()?.disabled;
      steady = text && idle && text === last ? steady + 1 : 0;
      last = text;
      if (steady >= (checkFinished(now || block) ? 2 : 8)) return { ran: true };
    }
    return { ran: true, waiting: true };
  } finally {
    checkProgress = null;
  }
}

/* ---------- the Task overview ---------- */

// Timeline entries are buttons, a line for who and a line for what.
function gbReadTimeline() {
  const section = document.querySelector(TM_OVERVIEW);
  const tab = Array.from(section?.querySelectorAll('[role="tab"]') || [])
    .find((t) => /^timeline/i.test(oneLine(t.textContent)));
  const panel = tab && document.getElementById(tab.getAttribute('aria-controls') || '');
  return Array.from(panel?.querySelectorAll('button') || [])
    .map((b) => Array.from(b.querySelectorAll('span, p, div'))
      .filter((el) => !el.childElementCount && !el.closest('[aria-hidden="true"]'))
      .map((el) => oneLine(el.textContent))
      .filter(Boolean)
      .join(' - ') || buttonText(b))
    .filter(Boolean);
}

// What a feedback says, a line to a block and list items numbered. Taken from
// the markup, not the layout: a panel that is hidden has none.
function gbNoteText(root) {
  let out = '';
  const line = () => { if (out && !out.endsWith('\n')) out += '\n'; };
  const walk = (node, pre) => {
    if (node.nodeType === Node.TEXT_NODE) {
      out += pre ? node.data : node.data.replace(/\s+/g, ' ');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.matches('button, svg, [role="checkbox"]')) return;
    if (node.tagName === 'BR') { out += '\n'; return; }
    const block = /^(DIV|P|OL|UL|LI|H[1-6]|PRE|BLOCKQUOTE|SECTION|TR)$/.test(node.tagName);
    if (block) line();
    if (node.tagName === 'LI') {
      const list = node.parentElement;
      out += list?.tagName === 'OL' ? `${Array.from(list.children).indexOf(node) + 1}. ` : '- ';
    }
    const keeps = pre || node.tagName === 'PRE' || /whitespace-pre/.test(node.getAttribute('class') || '');
    for (const child of node.childNodes) walk(child, keeps);
    if (block) line();
  };
  walk(root, false);
  // A block opening right after a list number would leave it on its own line.
  return out.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n')
    .replace(/^(\d+\.|-)\n+/gm, '$1 ').replace(/\n{3,}/g, '\n\n').trim();
}

// Each feedback is an <article>: a row with who left it and the day, then what
// it says. The older ones stand first, under "Previously addressed".
function gbPanelNotes(panel) {
  const articles = Array.from(panel.querySelectorAll('article'))
    .filter((a) => !a.parentElement.closest('article'));
  if (!articles.length) return tmPanelNotes(panel);
  return articles.map((a) => {
    const [head, ...body] = a.children;
    const said = Array.from(head?.querySelectorAll('span') || [])
      .filter((s) => !s.childElementCount).map((s) => oneLine(s.textContent)).filter(Boolean);
    const from = oneLine(a.getAttribute('aria-label')) || said[0] || null;
    const time = said.filter((t) => t !== from).pop() || null;
    const note = { from, time, text: body.map(gbNoteText).filter(Boolean).join('\n') };
    const asks = Array.from(a.querySelectorAll('[role="checkbox"]')).map((c) => ({
      question: oneLine(c.textContent) || textOfMarkup(c.getAttribute('aria-label')),
      answer: c.getAttribute('aria-checked') === 'true'
    })).filter((q) => q.question);
    if (asks.length) note.asks = asks;
    return note;
  }).filter((n) => n.text);
}

// Only the latest feedback is caught: the one at the bottom of the panel. Its
// date is not gone by, since several can be left on the same day.
function gbLatestFeedback(overview) {
  return overview.map(({ title, notes }) => ({ title, notes: notes.slice(-1) }));
}

/* ---------- catching ---------- */

async function readGerbil(options = {}) {
  if (!isGerbilPage()) {
    throw new Error('Nothing found on this page - no automated feedback boxes. Is this a Gerbil task?');
  }
  const opened = await tmOpenAssets();
  const staticRun = options.runChecks === false ? { skipped: 'turned off' } : await gbRunStatic();

  const uid = oneLine(document.querySelector('[data-testid="topbar-task-uid"]')?.textContent).match(UUID)?.[0]
    || readUid();
  const overview = ((await tmReadOverview(gbPanelNotes)) || []).filter((t) => !/^timeline/i.test(t.title));
  const timeline = gbReadTimeline();
  const boxes = gbBoxes();
  const upload = gbReadUpload();
  const staticChecks = gbReadStatic();
  const minutes = tmValue(gbBlock(GB_MINUTES));
  const timeLeft = oneLine(document.querySelector('[data-testid="task-expiration-timer"]')?.textContent) || null;
  const lastSaved = (document.body.innerText || '')
    .match(/last saved at\s*([^\n]+)/i)?.[1].trim() || null;

  const content = {};
  if (timeLeft) content.timeLeft = timeLeft;
  if (lastSaved) content.lastSaved = lastSaved;
  if (timeline.length) content.timeline = timeline;
  content.notes = gbLatestFeedback(overview);
  if (upload) content.upload = upload;
  if (staticChecks) content.staticChecks = staticChecks;
  if (staticRun.waiting) content.pendingChecks = ['Fast Static Checks'];
  content.automatedFeedback = boxes.map(({ n, title, text }) => ({ n, title, text }));
  content.minutes = minutes;

  // Anything else on the form, so a block not seen before is not lost.
  const known = (b) => b.querySelector('textarea')
    || [GB_UPLOAD, GB_STATIC, GB_MINUTES].some((re) => re.test(tmTitle(b)));
  const others = gbBlocks().filter((b) => !known(b) && tmTitle(b)).map((b) => ({
    n: tmNumber(b),
    title: tmTitle(b),
    value: tmRadios(b).find((o) => o.checked)?.text || tmValue(b) || tmResult(b)
  }));
  if (others.length) content.otherFields = others;

  const data = { project: 'gerbil' };
  if (uid) data.uid = uid;
  data.content = content;
  data.answers = { minutes };

  return {
    data,
    meta: {
      project: 'gerbil',
      opened,
      boxes: boxes.length,
      filled: boxes.filter((b) => b.text).length,
      feedback: content.notes.some((t) => t.notes.length),
      staticRun
    }
  };
}

/* ---------- reading the answers ---------- */

const gbLoose = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const GB_MINUTES_KEYS = new Set(['minutes', 'timespent', 'time', 'timeminutes', 'howlong', 'duration']);

// { "minutes": 90 }, with or without an "answers" wrapper, or the number
// alone. A feedback box is named by its heading, or enough of the start of it
// to tell it from the rest, beside "minutes" or inside "feedback". Anything
// left out, empty or null is left alone.
function gbNormalize(input) {
  let data = input;
  if (data && typeof data === 'object' && data.answers !== undefined) data = data.answers;
  if (typeof data === 'number') data = { minutes: data };
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('JSON must be an object of answers, like { "minutes": 90 }.');
  }
  const { feedback, ...rest } = data;
  if (feedback && (typeof feedback !== 'object' || Array.isArray(feedback))) {
    throw new Error('"feedback" must be an object: a box\'s heading, then its text.');
  }

  const boxes = gbBoxes();
  const out = { minutes: undefined, boxes: [] };
  const unknownKeys = [];
  for (const [key, value] of Object.entries({ ...rest, ...feedback })) {
    const want = gbLoose(key);
    const isMinutes = GB_MINUTES_KEYS.has(want) || GB_MINUTES.test(key);
    const same = boxes.filter((b) => gbLoose(b.title) === want);
    const near = want.length >= 4 ? boxes.filter((b) => gbLoose(b.title).startsWith(want)) : [];
    const box = same[0] || (near.length === 1 ? near[0] : null);
    if (!isMinutes && !box) { unknownKeys.push(key); continue; }
    if (value === null || value === undefined || value === '') continue;
    if (isMinutes) {
      const n = Number(value);
      if (typeof value === 'boolean' || !Number.isFinite(n) || n <= 0) {
        throw new Error(`"${key}" must be a number of minutes above 0, not "${oneLine(value)}".`);
      }
      out.minutes = n;
    } else {
      if (typeof value === 'object') throw new Error(`"${key}" must be text.`);
      out.boxes.push({ title: box.title, value: String(value) });
    }
  }
  return { ...out, unknownKeys };
}

/* ---------- writing the answers back ---------- */

async function applyGerbil(input, options = {}) {
  if (busy) throw new Error('Already typing. Press Stop first.');
  if (!isGerbilPage()) throw new Error('This does not look like a Gerbil task page.');

  const { minutes, boxes, unknownKeys } = gbNormalize(input);
  // In the page's order, the minutes last.
  const order = gbBoxes().map((b) => b.title);
  const steps = boxes
    .sort((a, b) => order.indexOf(a.title) - order.indexOf(b.title))
    .map((b) => ({ name: b.title, value: b.value, find: () => gbBoxes().find((x) => x.title === b.title)?.el }));
  if (minutes !== undefined) steps.push({ name: 'minutes', value: minutes, find: () => gbBlock(GB_MINUTES) });
  if (!steps.length) {
    throw new Error(unknownKeys.length
      ? `No answers to write - not on this page: ${unknownKeys.join(', ')}.`
      : 'No answers to write - "minutes" is empty.');
  }

  const base = Math.max(0, Number(options.speed ?? 200));
  const paste = options.entry === 'paste';
  const gap = Math.max(0, Number(options.gap ?? 2000));

  hiddenDuringRun = false;
  settleMs = settleFor(gap);
  busy = true;
  cancelled = false;
  stayAwake();
  progress = { index: 0, total: steps.length, phase: 'filling', unit: 'answer' };

  const refused = [];
  const skippedFields = [];
  const truncated = [];
  let filled = 0;

  try {
    for (let i = 0; i < steps.length; i++) {
      checkCancelled();
      progress = { index: i + 1, total: steps.length, phase: 'filling', unit: 'answer' };
      if (document.hidden) hiddenDuringRun = true;

      const { name, value, find } = steps[i];
      const ctl = tmControl(find());
      if (!ctl) { skippedFields.push(name); continue; }
      if (ctl.disabled || ctl.readOnly) { refused.push(`"${name}" - the page has it locked`); continue; }

      const r = await (paste ? pasteInto : typeInto)(ctl, value, base);
      if (r.truncated) truncated.push(name);
      // The page may redraw the box, so what it holds is read afresh.
      const now = tmControl(find());
      const want = r.truncated ? String(value).slice(0, ctl.maxLength) : String(value);
      if (now && fieldHolds(now, want)) filled++;
      else refused.push(`"${name}" - the page did not keep it`);
      if (i < steps.length - 1) await gapPause(gap);
    }
  } finally {
    busy = false;
    progress = null;
    settleMs = SETTLE;
    letSleep();
  }

  return {
    project: 'gerbil',
    requested: steps.length,
    filled,
    ranInBackground: hiddenDuringRun,
    skippedFields,
    truncated,
    refused,
    unknownKeys,
    uploadMissing: gbReadUpload()?.done === false,
    minutesMissing: tmValue(gbBlock(GB_MINUTES)) === null
  };
}

/* ---------- registration ---------- */

PAGE_PROJECTS.gerbil = {
  detect: () => (isGerbilPage() ? 'its automated feedback boxes' : null),
  read: readGerbil,
  apply: applyGerbil,
  ping: () => {
    if (!isGerbilPage()) return { gerbil: null };
    const boxes = gbBoxes();
    return {
      gerbil: {
        boxes: boxes.length,
        filled: boxes.filter((b) => b.text).length,
        uploaded: !!gbReadUpload()?.done
      }
    };
  }
};
