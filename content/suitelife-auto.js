/* Criteria Catcher - page side: Suite Life, the auto review's hands.

   The Reviewer tab's auto review runs in the panel - it holds the folder,
   the zips and the conversation with the model - and asks this file for the
   few things only the page can do:

   - the "Maximum Revisions Reached" notice a task on its last round opens
     with: its words are kept and its "I understand" button pressed;
   - the task zips: every uploaded file with its Download button, found
     section by section, and one of them pressed;
   - the bytes behind a blob: address, which only the page's origin can read;
   - Submit, and the "are you sure?" after it;
   - "Continue to review", once the page offers it;
   - the "All done! No assignments remaining." notice of an empty queue and
     its OK button, and the project page's "Begin review".

   Each is a command, registered on the Suite Life project and reached by the
   panel's COMMAND message.

   Needs core.js, geranium.js (the Submit button), suitelife.js and
   suitelife-review.js. */

/* ---------- the revision limit notice ---------- */

const SLR_LIMIT = /maximum\s+revisions?\s+reached/i;

// What the notice said, kept for as long as the page lives: a catch made
// after it was dismissed still knows this round is the last.
let slrLimitSeen = null;

function slrLimitDialog() {
  const dialog = openDialog();
  if (dialog && SLR_LIMIT.test(dialog.textContent || '')) return dialog;
  // A notice built without a dialog role: the smallest block that holds the
  // heading and a button.
  const head = Array.from(document.querySelectorAll('h1, h2, h3, h4, [role="heading"], p, div, span'))
    .find((el) => !el.children.length && SLR_LIMIT.test(el.textContent || '') && isVisible(el));
  for (let el = head?.parentElement, i = 0; el && el !== document.body && i < 8; el = el.parentElement, i++) {
    if (el.querySelector('button')) return el;
  }
  return null;
}

function slrLimitRank(t) {
  if (/understand/i.test(t)) return 0;
  if (/^(got it|ok|okay|acknowledge|continue|proceed)\b/i.test(t)) return 1;
  if (/^(close|dismiss)\b/i.test(t)) return 2;
  return 99;
}

// The notice is read and its button pressed. With a timeout it is waited
// for, since it comes up a moment after the page does.
async function slrAcknowledgeLimit({ timeout = 0 } = {}) {
  const dialog = timeout ? await until(slrLimitDialog, { timeout, step: 150 }) : slrLimitDialog();
  if (!dialog) return slrLimitSeen ? { ...slrLimitSeen, seen: true, earlier: true } : { seen: false };

  const text = blockText(dialog);
  const title = oneLine(dialog.querySelector('h1, h2, h3, h4, [role="heading"]')?.textContent)
    || text.split('\n').map((l) => l.trim()).find(Boolean) || 'Maximum Revisions Reached';
  const btn = Array.from(dialog.querySelectorAll('button'))
    .filter((b) => !b.disabled && isVisible(b))
    .map((b) => ({ b, rank: slrLimitRank(buttonText(b) || b.getAttribute('aria-label') || '') }))
    .filter((x) => x.rank < 99)
    .sort((a, b) => a.rank - b.rank)[0]?.b || null;

  let dismissed = false;
  let pressed = null;
  if (btn) {
    pressed = buttonText(btn);
    // The words on its buttons are not part of what it said.
    await wait(400);
    btn.click();
    dismissed = !!(await until(() => !slrLimitDialog(), { timeout: 4000, step: 100 }));
  }
  slrLimitSeen = { title, text: pressed ? text.replace(new RegExp(`\\n?${pressed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`), '').trim() : text, pressed, dismissed };
  return { ...slrLimitSeen, seen: true };
}

// The verdicts the page offers. On the last round Needs Revision is gone,
// or there and disabled.
function slrVerdictOptions() {
  const q = slrQuestions().find((x) => x.reviewer && x.name === 'verdict');
  if (!q) return [];
  return slRadioOptions(q.field, q.seg).map((o) => ({
    text: o.text,
    disabled: !!(o.input?.disabled || o.btn?.disabled || o.btn?.getAttribute('aria-disabled') === 'true'
      || o.btn?.hasAttribute('data-disabled'))
  }));
}

/* ---------- the zips ---------- */

const SLR_DOWNLOAD = '[data-testid="s3-file-download"], button[aria-label*="ownload"], button[title*="ownload"], a[download]';

function slrFilesIn(root) {
  const out = [];
  const fields = slFields(root).filter((f) => slKind(f) === 'file');
  for (const field of fields) {
    for (const box of slOwn(field, '[data-testid="s3-uploaded-file"]')) {
      const name = blockText(box).split('\n').map((l) => l.trim()).find(Boolean);
      if (!name) continue;
      out.push({ key: slKey(field), field: fieldLabel(field) || slKey(field), name, btn: box.querySelector(SLR_DOWNLOAD) });
    }
  }
  return out;
}

// Every uploaded file, in the page's order. A shut section has nothing in
// the DOM, so each is opened in turn; `visit` is called while the file's
// own section is the open one, which is when its button can be pressed.
async function slrWalkFiles(visit) {
  const seen = new Set();
  const list = [];
  const take = async (root) => {
    for (const f of slrFilesIn(root)) {
      const id = `${f.key}|${f.name}`;
      if (seen.has(id)) continue;
      seen.add(id);
      const entry = { index: list.length, key: f.key, field: f.field, name: f.name, canDownload: !!f.btn };
      list.push(entry);
      if (visit && (await visit(entry, f.btn)) === false) return false;
    }
    return true;
  };
  if ((await take(document)) === false) return list;
  for (const sec of document.querySelectorAll(SECTION)) {
    await slOpenSection(sec);
    if ((await take(sec)) === false) return list;
  }
  return list;
}

async function slrListFiles() {
  return { files: await slrWalkFiles(null) };
}

async function slrPressDownload({ index }) {
  let hit = null;
  await slrWalkFiles(async (entry, btn) => {
    if (entry.index !== index) return true;
    hit = { ...entry, pressed: false };
    if (btn && !btn.disabled) {
      btn.scrollIntoView({ block: 'center' });
      await wait(300);
      slPress(btn);
      hit.pressed = true;
    }
    return false;
  });
  if (!hit) throw new Error(`No uploaded file number ${index + 1} on this page.`);
  if (!hit.pressed) throw new Error(`"${hit.name}" has no Download button to press.`);
  return hit;
}

// A blob: address belongs to the page's origin, so only the page can read
// it. The bytes go back as base64, a slice at a time.
async function slrFetchBytes({ url }) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`The download answered ${res.status}.`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return { base64: btoa(bin), size: bytes.length };
}

/* ---------- Submit, then Continue to review ---------- */

async function slrSubmit() {
  const btn = findSubmitButton();
  if (!btn) return { submitted: false, reason: 'no Submit button found' };
  btn.scrollIntoView({ block: 'center' });
  await wait(600);
  if (btn.disabled) return { submitted: false, reason: 'the Submit button is disabled' };
  btn.click();
  const confirmed = await confirmIfAsked(submitConfirmRank);
  return { submitted: true, confirmed };
}

function slrContinueButton() {
  const all = Array.from(document.querySelectorAll('button, a[href], [role="button"]'))
    .filter((b) => isVisible(b) && !b.disabled);
  return all.find((b) => /continue\s+(to\s+)?review/i.test(buttonText(b)))
    || all.find((b) => /^(continue reviewing|review (the )?next( task)?|next task|continue)$/i.test(buttonText(b)))
    || null;
}

async function slrContinue({ timeout = 45000 } = {}) {
  const btn = await until(slrContinueButton, { timeout, step: 250 });
  if (!btn) return { pressed: false };
  const text = buttonText(btn);
  btn.click();
  return { pressed: true, text };
}

/* ---------- an empty queue ---------- */

// "All done! No assignments remaining." - what the platform says when there
// is nothing left to review.
const SLR_DONE = /no\s+assignments?\s+remaining/i;

// The deepest visible element that says it. The words may be split over
// tags ("All done!<br>No assignments remaining."), so it is the element none
// of whose children says it, not one with no children at all.
function slrDoneLine() {
  if (!SLR_DONE.test(document.body?.textContent || '')) return null;
  const says = (el) => SLR_DONE.test(el.textContent || '');
  return Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, [role="heading"], [role="alert"], [role="status"], p, div, span, strong, b'))
    .find((el) => says(el) && !Array.from(el.children).some(says) && isVisible(el)) || null;
}

// The notice: its dialog, else the smallest block round the words that has a
// button, else - a message with no button to press - the words themselves.
function slrDoneDialog() {
  const dialog = openDialog();
  if (dialog && SLR_DONE.test(dialog.textContent || '')) return dialog;
  const line = slrDoneLine();
  for (let el = line?.parentElement, i = 0; el && el !== document.body && i < 8; el = el.parentElement, i++) {
    if (el.querySelector('button')) return el;
  }
  return line;
}

function slrDoneRank(t) {
  if (/^ok(ay)?\b/i.test(t)) return 0;
  if (/^(got it|understand|i understand|continue|done)\b/i.test(t)) return 1;
  if (/^(close|dismiss)\b/i.test(t)) return 2;
  return 99;
}

async function slrAcknowledgeDone() {
  const dialog = slrDoneDialog();
  if (!dialog) return { seen: false };
  const text = blockText(dialog);
  const btn = Array.from(dialog.querySelectorAll('button'))
    .filter((b) => !b.disabled && isVisible(b))
    .map((b) => ({ b, rank: slrDoneRank(buttonText(b) || b.getAttribute('aria-label') || '') }))
    .filter((x) => x.rank < 99)
    .sort((a, b) => a.rank - b.rank)[0]?.b || null;
  if (!btn) return { seen: true, text, pressed: null, dismissed: false };
  const pressed = buttonText(btn) || 'OK';
  await wait(400);
  btn.click();
  // Pressing it may take the page somewhere else, which is as good as gone.
  const dismissed = !!(await until(() => !slrDoneDialog(), { timeout: 4000, step: 100 }));
  return { seen: true, text, pressed, dismissed };
}

// The project page's way into the queue: "Begin review" on a fresh visit,
// and what the platform may offer in its place when a task is already
// assigned or the button has been renamed.
function slrBeginButton() {
  const all = Array.from(document.querySelectorAll('button, a[href], [role="button"]'))
    .filter((b) => isVisible(b) && !b.disabled && b.getAttribute('aria-disabled') !== 'true');
  const says = (re) => all.find((b) => re.test(buttonText(b)));
  return says(/^begin\s+review(ing)?$/i)
    || says(/\bbegin\s+review/i)
    || says(/^(start|resume|continue)\s+(review(ing)?|task)$/i)
    || says(/^(review|get)\s+(the\s+)?next(\s+task)?$/i)
    || says(/^(start|resume)\s+review(ing)?\b/i)
    || null;
}

// For the log when the run does not know a page: its title and the buttons
// it offers.
function slrButtons() {
  return Array.from(document.querySelectorAll('button, a[href], [role="button"]'))
    .filter((b) => isVisible(b) && !b.disabled)
    .map((b) => (buttonText(b) || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim())
    .filter((t) => t && t.length <= 40)
    .filter((t, i, a) => a.indexOf(t) === i)
    .slice(0, 15);
}

async function slrBegin({ timeout = 0 } = {}) {
  const btn = timeout ? await until(slrBeginButton, { timeout, step: 250 }) : slrBeginButton();
  if (!btn) return { pressed: false };
  const text = buttonText(btn);
  btn.scrollIntoView({ block: 'center' });
  await wait(300);
  btn.click();
  return { pressed: true, text };
}

// Where the page is: which task, whether its Reviewer Feedback has mounted,
// whether a notice is up, whether Continue to review or Begin review is on
// offer.
function slrState() {
  const suite = isSuiteLifePage();
  return {
    href: location.href,
    uid: readUid() || null,
    suite,
    review: suite && isSlReviewPage(),
    limitOpen: !!slrLimitDialog(),
    limitSeen: !!slrLimitSeen,
    doneOpen: !!slrDoneDialog(),
    beginOffered: !!slrBeginButton(),
    continueOffered: !!slrContinueButton(),
    verdicts: suite ? slrVerdictOptions() : [],
    title: (document.querySelector('h1')?.textContent || document.title || '').replace(/\s+/g, ' ').trim().slice(0, 80),
    buttons: slrButtons()
  };
}

PAGE_PROJECTS.suitelife.commands = {
  state: slrState,
  acknowledgeLimit: slrAcknowledgeLimit,
  files: slrListFiles,
  pressDownload: slrPressDownload,
  fetchBytes: slrFetchBytes,
  submit: slrSubmit,
  continueReview: slrContinue,
  acknowledgeDone: slrAcknowledgeDone,
  beginReview: slrBegin
};
