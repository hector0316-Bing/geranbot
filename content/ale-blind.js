/* Criteria Catcher - page side: ALE_blind_review.

   An ALE "Expert investigation" page asks one question about one ALE task:
   the question and what to check, How to investigate, the Task files (a
   picker showing one file at a time), what happened in the saved runs, and
   Your assessment - Decision, Severity, the reason, and a last box whose
   label follows the decision. A severity of High brings up three fields more.

   Some pages put Issues and proposed fixes first, in the same form: a card per
   proposal, each to be accepted, rejected or left unsure, with a reason. A
   proposal is told by its place, since the names of its fields are made up.

   Severity is greyed out until a decision is chosen. Seen only with nothing
   answered: how the form looks once sent, and the page before the task is
   claimed, are not known.

   Submit assessment is pressed only when asked for (albSubmit). Nothing here
   presses Return to pool, or answers "Still working on this question?", which
   only the reviewer can.

   Needs core.js, and ale.js for aleSeen, aleText, aleCode, aleOption, aleDialog,
   aleReportChoices, aleDashboard, aleBare, aleClaimPrompt, aleBase64, aleZipFrom and
   aleHold. */

const ALB_DECISIONS = ['Issue', 'No issue', 'Unsure'];
const ALB_SEVERITIES = ['High', 'Medium', 'Low'];
const ALB_HIGH = ['evidence_type', 'example', 'impact']; // asked with High only
const ALB_FIELDS = ['decision', 'severity', ...ALB_HIGH, 'reason', 'fix'];
const ALB_VERDICTS = ['Accept', 'Reject', 'Unsure'];

const albForm = () => document.querySelector('#inv-form');
const albCtl = (name) => albForm()?.querySelector(`[name="${name}"]`) || null;
const albValue = (name) => (albCtl(name)?.value || '').trim();
const albPicker = () => document.querySelector('#inv-file');
const albView = () => document.querySelector('#inv-view');

// The proposals, in the page's order: { n, card, decision, reason }.
const albProposals = () => Array.from(albForm()?.querySelectorAll('[data-suggestion]') || [])
  .map((card, i) => ({ n: i + 1, card, decision: card.querySelector('select'), reason: card.querySelector('textarea') }));

const isAlbPage = () => !!(albForm() || (albPicker() && albView()));

/* ---------- the task files ---------- */

// Each option of the picker, with its path. The button beside it carries the
// full path in its title, should the option ever show less.
function albFiles() {
  return Array.from(albPicker()?.options || []).filter((o) => o.value).map((o) => {
    const button = document.querySelector(`button[data-ref="${CSS.escape(o.value)}"]`);
    return { ref: o.value, path: oneLine(button?.title) || oneLine(o.textContent) };
  });
}

// "Download review files (.zip)", over the picker: every file at once. Older
// pages have no such button.
const albZipButton = () => {
  const card = albPicker()?.closest('.card');
  return Array.from(card?.querySelectorAll('[data-review-zip] button, [data-review-zip] a, button, a[href]') || [])
    .find((b) => /\bdownload\b/i.test(buttonText(b)) && /\bzip\b/i.test(buttonText(b))) || null;
};

function albLoading() {
  const view = albView();
  return !view || view.getAttribute('aria-busy') === 'true'
    || (!view.querySelector('pre, table, img') && /^\s*(loading|opening|fetching|reading|please wait)\b/i.test(view.textContent));
}

// Show one file, and wait until the page has drawn it and gone quiet. The
// drawing itself is watched for, since two files can hold the same text.
async function albShow(ref) {
  const view = albView();
  const picker = albPicker();
  if (!view || !picker) return false;
  let last = 0;
  const start = Date.now();
  const seen = new MutationObserver(() => { last = Date.now(); });
  // The parent, in case the page puts a new view in the old one's place.
  seen.observe(view.parentElement, { childList: true, subtree: true, characterData: true });
  try {
    // Chosen already: only its button makes the page draw it again.
    const same = picker.value === ref;
    if (same) document.querySelector(`button[data-ref="${CSS.escape(ref)}"]`)?.click();
    else setDiscrete(picker, ref);
    return !!await until(() => {
      if (albLoading()) return false;
      const empty = !albView().textContent.trim() && !albView().querySelector('img');
      if (empty && Date.now() - start < 2500) return false; // on its way, or an empty file
      if (last) return Date.now() - last >= 200;
      return same && Date.now() - start > 2500; // nothing to redraw: it is what is shown
    }, { timeout: 15000, step: 40 });
  } finally {
    seen.disconnect();
  }
}

const albCell = (s) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

function albReadShown(path) {
  const view = albView();
  if (view.querySelector('img')) return { path, text: null, image: true };
  const pre = view.querySelector('pre');
  if (pre) return { path, text: aleCode(pre) };
  const table = view.querySelector('table');
  if (table) {
    // A CSV drawn as a table goes back to being one.
    return { path, text: `${Array.from(table.rows).map((r) => Array.from(r.cells).map((c) => albCell(oneLine(c.textContent))).join(',')).join('\n')}\n` };
  }
  return { path, text: null, note: aleText(view).slice(0, 300) || 'empty, or not shown by the page' };
}

// The view put back as it was found, known by what it showed.
async function albWithView(fn) {
  const before = albView()?.textContent;
  const value = albPicker()?.value;
  const shown = new Map();
  try {
    return await fn(shown);
  } finally {
    const ref = Array.from(shown).find(([, text]) => norm(text) === norm(before))?.[0] || value;
    if (ref && before?.trim()) await albShow(ref);
  }
}

async function albReadFiles(list = albFiles()) {
  const files = [];
  await albWithView(async (shown) => {
    for (const [i, f] of list.entries()) {
      checkCancelled();
      progress = { index: i + 1, total: list.length, phase: 'reading', unit: 'file', text: `Reading file ${i + 1} of ${list.length}: ${f.path}` };
      if (!await albShow(f.ref)) { files.push({ path: f.path, text: null, note: 'the page did not open it' }); continue; }
      let got = albReadShown(f.path);
      const twin = () => got.text && files.find((x) => x.text === got.text);
      if (twin()) {
        // Word for word an earlier file: looked at once more, in case the
        // page was still showing that one.
        await wait(1500);
        got = albReadShown(f.path);
        if (twin()) got.sameAs = twin().path;
      }
      shown.set(f.ref, albView().textContent);
      files.push(got);
    }
  });
  return files;
}

// Files the zip left out, read off the picker.
async function albFilesAt({ paths }) {
  if (busy) throw new Error('Already working. Press Stop first.');
  busy = true;
  cancelled = false;
  try { return await albReadFiles(albFiles().filter((f) => paths.includes(f.path))); } finally { busy = false; progress = null; }
}

// One image of the task, as base64, for the review model to look at.
async function albImage({ path }) {
  const file = albFiles().find((f) => f.path === path);
  if (!file) throw new Error(`There is no ${path} on the page.`);
  return albWithView(async () => {
    const img = await albShow(file.ref) && albView().querySelector('img');
    if (!img) throw new Error(`${path} is not shown as an image.`);
    const res = await fetch(img.src);
    if (!res.ok) throw new Error(`${path} answered ${res.status}.`);
    const blob = await res.blob();
    const url = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.readAsDataURL(blob);
    });
    return { path, type: blob.type, size: blob.size, base64: url.slice(url.indexOf(',') + 1) };
  });
}

/* ---------- catching ---------- */

function albHead() {
  const sheet = document.querySelector('#page .sheet') || document.querySelector('#page') || document.body;
  const line = oneLine(sheet.querySelector('.eyebrow')?.textContent);
  return {
    task: oneLine(sheet.querySelector('h1')?.textContent) || null,
    number: line.match(/#\s*(\d+)/)?.[1] || null,
    line: line || null,
    about: oneLine(sheet.querySelector(':scope > .spread .muted')?.textContent) || null
  };
}

// What the page does not ask for is left out: older pages have no proposals,
// and no fields for High.
function albAnswers() {
  const proposals = albProposals().map((p) => ({ n: p.n, decision: p.decision?.value || null, reason: p.reason?.value.trim() || null }));
  return {
    ...(proposals.length ? { proposals } : {}),
    ...Object.fromEntries(ALB_FIELDS.filter((k) => !ALB_HIGH.includes(k) || albCtl(k)).map((k) => [k, albValue(k) || null]))
  };
}

// What the form still needs before it can go in, by name.
function albLacks(a) {
  const out = (a.proposals || []).filter((p) => !p.decision || !p.reason).map((p) => `proposal ${p.n}`);
  for (const k of ['decision', 'reason']) if (!a[k]) out.push(k);
  if (!a.severity && a.decision !== 'No issue') out.push('severity');
  if (a.severity === 'High') out.push(...ALB_HIGH.filter((k) => k in a && !a[k]));
  return out;
}

// One proposal as the page words it, with the source it points to.
function albReadProposal({ n, card }) {
  const under = (re) => {
    const head = Array.from(card.querySelectorAll('strong')).find((s) => re.test(oneLine(s.textContent)));
    if (!head) return null;
    const box = head.parentElement.cloneNode(true);
    box.querySelector('strong').remove();
    return aleText(box) || null;
  };
  const source = card.querySelector('details');
  const pre = source?.querySelector('pre');
  return {
    n,
    issue: under(/^issue\b/i),
    fix: under(/^proposed fix\b/i),
    source: oneLine(source?.querySelector('summary')?.textContent).replace(/^view source\s*[·:-]?\s*/i, '') || null,
    text: pre ? aleCode(pre) : null
  };
}

function albState() {
  const on = isAlbPage();
  const answers = albAnswers();
  const lacks = on ? albLacks(answers) : [];
  return {
    aleblind: on, url: location.href, ...(on ? albHead() : { task: null }), answers,
    // A form shown before the task is claimed is not there to be filled.
    canFill: !albClaimButtons().some((b) => /^claim/i.test(aleBare(b))) && !!albCtl('decision') && !albCtl('decision').disabled && !albCtl('reason')?.disabled && !albCtl('reason')?.readOnly,
    // Work of the reviewer's that a review must not write over, and a form
    // that is ready to go in: the two differ once there are proposals.
    answered: !!(answers.decision && answers.reason) || !!answers.proposals?.some((p) => p.decision && p.reason),
    complete: on && !lacks.length,
    lacks
  };
}

async function readAlb(options = {}) {
  if (!isAlbPage()) throw new Error('No question or assessment form on this page. Open an ALE investigation first (this may be the dashboard).');
  const withContents = options.includeContents !== false;
  let files = albFiles().map((f) => ({ path: f.path }));
  // With the zip the panel downloads the files; they are only listed here.
  const zip = withContents && options.files === 'zip' && files.length > 0 && !!albZipButton();
  if (withContents && !zip) {
    if (busy) throw new Error('Already working. Press Stop first.');
    busy = true;
    cancelled = false;
    try { files = await albReadFiles(); } finally { busy = false; progress = null; }
  }

  // The cards, by what each holds: the question is the first plain one, the
  // rest (the saved runs, and any not seen yet) are kept under their titles.
  const fileCard = albView()?.closest('.card');
  const cards = Array.from(document.querySelectorAll('#page .card'))
    .filter((c) => c !== fileCard && c !== albForm() && !c.parentElement.closest('.card'));
  const section = (c) => {
    const copy = c.cloneNode(true);
    const head = copy.querySelector('h2, summary');
    const title = oneLine(head?.textContent);
    head?.remove();
    return { title, text: aleText(copy) };
  };
  const question = cards.find((c) => c.tagName !== 'DETAILS' && c.querySelector('.callout')) || cards.find((c) => c.tagName !== 'DETAILS');
  const guide = cards.find((c) => c.tagName === 'DETAILS');
  const head = albHead();
  const proposals = albProposals();
  const asked = question ? section(question) : { title: null, text: '' };
  const content = {
    ...head,
    url: location.href,
    question: asked.title,
    brief: asked.text,
    guide: guide ? section(guide).text : null,
    proposals: proposals.map(albReadProposal),
    proposalsGuide: aleText(proposals[0]?.card.parentElement.querySelector(':scope > p')) || null,
    asksHigh: !!albCtl('evidence_type'),
    sections: cards.filter((c) => c !== question && c !== guide).map(section),
    files,
    withContents,
    severityGuide: aleText(document.querySelector('#inv-guide')) || null,
    lastLabel: oneLine(document.querySelector('#inv-fix-label')?.textContent) || null
  };
  return {
    data: { project: 'aleblind', uid: head.number ? `#${head.number}` : head.task, task: head.task, content, answers: albAnswers() },
    meta: {
      project: 'aleblind', files: files.length, read: files.filter((f) => typeof f.text === 'string').length,
      images: files.filter((f) => f.image).length, withContents, zip, proposals: proposals.length
    }
  };
}

/* ---------- writing the answers ---------- */

function albNormalize(input) {
  let data = typeof input === 'string' ? JSON.parse(input) : input;
  if (data?.answers && typeof data.answers === 'object') data = data.answers;
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('JSON must be an object of answers.');
  const unknown = Object.keys(data).filter((k) => !ALB_FIELDS.includes(k) && k !== 'proposals');
  const a = {};
  for (const k of ALB_FIELDS) {
    if (data[k] === undefined || data[k] === null || !String(data[k]).trim()) continue;
    a[k] = String(data[k]).trim();
  }
  const pick = (list, v) => list.find((x) => norm(x) === norm(v));
  if (a.decision) {
    const d = pick(ALB_DECISIONS, a.decision);
    if (!d) throw new Error(`decision "${a.decision}" is not Issue, No issue or Unsure.`);
    a.decision = d;
  }
  const decision = a.decision || albValue('decision');
  if (a.severity) {
    const s = pick([...ALB_SEVERITIES, 'No issue'], a.severity);
    if (!s) throw new Error(`severity "${a.severity}" is not High, Medium or Low.`);
    if (!decision) throw new Error('A severity needs a decision first: the page keeps it greyed out until then.');
    if ((s === 'No issue') !== (decision === 'No issue')) throw new Error(`severity "${s}" does not go with the decision "${decision}".`);
    a.severity = s;
  }
  const least = albCtl('reason')?.minLength > 0 ? albCtl('reason').minLength : 30;
  if (a.reason && a.reason.length < least) throw new Error(`"reason" must be at least ${least} characters.`);

  if (a.evidence_type && albCtl('evidence_type')) {
    const e = aleOption(albCtl('evidence_type'), a.evidence_type);
    if (!e) throw new Error(`evidence_type "${a.evidence_type}" is not Run, Test or Plausible.`);
    a.evidence_type = e.value;
  }
  if (ALB_HIGH.some((k) => a[k]) && (a.severity || albValue('severity')) !== 'High') {
    throw new Error('"evidence_type", "example" and "impact" go with severity High only.');
  }

  if (data.proposals !== undefined && data.proposals !== null && !Array.isArray(data.proposals)) throw new Error('"proposals" must be a list.');
  const cards = albProposals();
  const proposals = (data.proposals || []).map((p, i) => {
    const n = Number(p?.n ?? i + 1);
    const card = cards.find((x) => x.n === n);
    if (!card) throw new Error(`There is no proposal ${p?.n ?? i + 1} on the page (it has ${cards.length}).`);
    const row = { n, decision: String(p.decision ?? '').trim(), reason: String(p.reason ?? '').trim() };
    if (row.decision) {
      const v = pick(ALB_VERDICTS, row.decision);
      if (!v) throw new Error(`Proposal ${n}: decision "${row.decision}" is not Accept, Reject or Unsure.`);
      row.decision = v;
    }
    const short = card.reason?.minLength > 0 ? card.reason.minLength : 12;
    if (row.reason && row.reason.length < short) throw new Error(`Proposal ${n}: the reason must be at least ${short} characters.`);
    if (card.reason?.maxLength > 0 && row.reason.length > card.reason.maxLength) throw new Error(`Proposal ${n}: the reason is over ${card.reason.maxLength} characters.`);
    return row;
  });
  if (new Set(proposals.map((p) => p.n)).size !== proposals.length) throw new Error('A proposal is given twice.');
  for (const k of ALB_FIELDS) {
    const most = albCtl(k)?.maxLength;
    if (a[k] && most > 0 && a[k].length > most) throw new Error(`"${k}" is over ${most} characters.`);
  }
  return { a, proposals, decision, unknown };
}

const albSaved = () => /^\s*(draft |all changes )?saved\b/i.test(document.querySelector('#inv-state')?.textContent || '');

async function applyAlb(input, options = {}) {
  if (busy) throw new Error('Already typing. Press Stop first.');
  if (!isAlbPage()) throw new Error('This does not look like an ALE investigation page.');
  if (!albState().canFill) throw new Error('The assessment form cannot be filled: the task may not be claimed yet, or is already submitted.');
  const { a, proposals, decision, unknown } = albNormalize(input);
  // With No issue the page may set the severity itself. If it leaves the
  // required select open and empty, its own "No issue" is the answer.
  const settle = decision === 'No issue' && !a.severity;
  // Each answer with its field, looked up anew every time. In the page's order.
  const items = [
    ...proposals.flatMap((p) => ['decision', 'reason'].filter((k) => p[k])
      .map((k) => ({ key: `proposal ${p.n} ${k}`, value: p[k], get: () => albProposals()[p.n - 1]?.[k] || null }))),
    ...ALB_FIELDS.filter((k) => a[k] !== undefined).map((k) => ({ key: k, value: a[k], get: () => albCtl(k) }))
  ];
  if (!items.length) throw new Error('No answers to write - give "proposals", "decision", "severity", "reason" or "fix".');

  const check = async () => {
    const d = await aleDialog();
    if (d.open) throw new Error(`The page is asking something, which is left to you: "${d.text}"`);
  };
  await check();

  const base = Math.max(0, Number(options.speed ?? 200));
  const paste = options.entry !== 'type';
  const gap = Math.max(0, Number(options.gap ?? 2000));
  const missed = [];
  const warnings = [];
  hiddenDuringRun = false;
  settleMs = settleFor(gap);
  busy = true;
  cancelled = false;
  stayAwake();

  const choose = async (get, value) => {
    // Severity, and its "No issue", open only once the page has taken the
    // decision in.
    await until(() => get() && !get().disabled && !aleOption(get(), value)?.disabled, { timeout: 3000 });
    const sel = get();
    const opt = aleOption(sel, value);
    if (!opt) return `the page does not offer "${value}"`;
    if (sel.value === opt.value) { unchanged(); return null; }
    if (sel.disabled || opt.disabled) return 'the page keeps it greyed out';
    skippedWrite = false;
    sel.scrollIntoView({ block: 'center' });
    await wait(base * 4);
    sel.focus({ preventScroll: true });
    setDiscrete(sel, opt.value);
    await wait(settleMs);
    return null;
  };

  try {
    for (const [i, { key, value, get }] of items.entries()) {
      checkCancelled();
      progress = { index: i + 1, total: items.length, phase: 'writing', unit: 'answer', text: `Writing ${key}, ${i + 1} of ${items.length}…` };
      // The three for High are shown once the page has taken High in.
      if (ALB_HIGH.includes(key)) await until(() => isVisible(get()), { timeout: 3000 });
      const ctl = get();
      let wrong = null;
      if (!ctl) wrong = 'no such field on the page';
      else if (!isVisible(ctl)) wrong = 'the page does not show it';
      else if (ctl.tagName === 'SELECT') wrong = await choose(get, value);
      else { await (paste ? pasteInto : typeInto)(ctl, value, base); await wait(settleMs); }
      if (wrong) missed.push(`"${key}" - ${wrong}`);
      if (key === 'decision' && settle && !wrong) {
        await wait(400);
        const sev = albCtl('severity');
        if (sev && !sev.disabled && sev.value !== 'No issue') {
          const bad = await choose(() => albCtl('severity'), 'No issue');
          if (bad) missed.push(`"severity" - ${bad}`);
        }
      }
      await check();
      await gapPause(gap);
    }

    // Read back at the end, once the page has had its say on all of them.
    for (const { key, value, get } of items) {
      if (missed.some((m) => m.startsWith(`"${key}"`))) continue;
      const ctl = get();
      const want = ctl?.tagName === 'SELECT' ? aleOption(ctl, value)?.value : value;
      if ((ctl?.value || '').trim().replace(/\r\n?/g, '\n') !== want) missed.push(`"${key}" - the page did not keep it`);
    }

    // Save draft, whatever the page has saved by itself. It reads "Saved"
    // before anything is written too, so it is given a moment to notice.
    checkCancelled();
    await wait(600);
    const save = document.querySelector('#inv-save');
    save?.scrollIntoView({ block: 'center' });
    save?.click();
    await wait(800);
    if (!await until(albSaved, { timeout: 10000, step: 100 })) warnings.push('The page has not said "Saved". Press Save draft before leaving it.');
    const says = oneLine(document.querySelector('#inv-feedback')?.textContent);
    if (says) warnings.push(`The page says: ${says}`);
  } finally {
    busy = false;
    progress = null;
    settleMs = SETTLE;
    letSleep();
  }
  return {
    project: 'aleblind', requested: items.length, filled: items.length - items.filter((x) => missed.some((m) => m.startsWith(`"${x.key}"`))).length,
    missed, warnings, unknownKeys: unknown, ranInBackground: hiddenDuringRun, state: albState()
  };
}

/* ---------- submitting ----------
   Submit assessment, then the "go ahead?" the page puts up, answered with its
   Send button. The user described that box; its markup has not been seen, so
   the button is known by its words, and a box that asks anything more is left
   open. Should it be the browser's own confirm() instead, the panel has it
   answered OK beforehand (tbbArmConfirm). Pressed once, never again: a second
   press could send twice. */
const ALB_SEND = [/^(yes,? )?send\b/i, /^(yes,? )?submit\b/i, /^(yes\b|confirm\b|ok$|proceed\b|continue$)/i];

async function albSubmit() {
  if (busy) throw new Error('Already working. Press Stop first.');
  const s = albState();
  if (!s.canFill || !s.complete) throw new Error(`The assessment is not filled in yet${s.lacks.length ? `: ${s.lacks.join(', ')}` : ''}.`);
  const d = await aleDialog();
  if (d.open) throw new Error(`The page is asking something, which is left to you: "${d.text}"`);
  const btn = albForm().querySelector('button[type="submit"]');
  if (!btn || btn.disabled) throw new Error('Submit assessment cannot be pressed.');
  if (!albForm().checkValidity()) throw new Error('The page does not take the form as complete.');

  const box = () => Array.from(document.querySelectorAll('dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"]')).find(isVisible) || null;
  const says = () => [document.querySelector('#inv-feedback'), document.querySelector('#toast')].map((x) => oneLine(x?.textContent)).filter(Boolean).join(' ');
  const native = () => document.documentElement.getAttribute('data-cc-dialog') || '';
  const before = says();
  const hadDashboard = !!aleDashboard();
  const failed = () => says() !== before && /\b(not|could|fail\w*|error|unable|try again|required)\b/i.test(says());
  const sent = () => !isAlbPage() || albHead().number !== s.number || (!box() && !albState().canFill && !failed())
    || (!hadDashboard && !!aleDashboard())
    || (!failed() && ((says() !== before && /\b(submitted|sent|thank)/i.test(says())) || /\bsubmitted\b/i.test(document.querySelector('#inv-state')?.textContent || '')));
  const leave = (why) => ({ submitted: false, why, says: says(), html: box()?.outerHTML || null });

  document.documentElement.removeAttribute('data-cc-dialog');
  btn.scrollIntoView({ block: 'center' });
  await wait(500);
  btn.click();
  await until(() => box() || native() || sent() || failed(), { timeout: 10000, step: 100 });
  let pressed = native() ? 'OK' : null;
  if (box()) {
    await wait(600);
    const asks = aleText(box()).replace(/\s+/g, ' ').slice(0, 300);
    if (box().id === 'inv-check' || ALE_THERE.test(asks)) return leave(`the page is checking that you are there: "${asks}"`);
    if (aleReportChoices(box()).some((c) => !c.made)) return leave(`the confirmation asks something only you can answer: "${asks}"`);
    const buttons = Array.from(box().querySelectorAll('button, [role="button"], input[type="submit"]')).filter((b) => isVisible(b) && !b.disabled);
    const word = (b) => buttonText(b) || oneLine(b.value);
    const go = ALB_SEND.map((re) => buttons.filter((b) => re.test(word(b)))).find((x) => x.length);
    if (go?.length !== 1) return leave(`it was not clear which button of the confirmation sends it: "${asks}"`);
    pressed = word(go[0]);
    go[0].click();
  }
  const done = await until(() => sent() || failed(), { timeout: 60000, step: 200 });
  if (done && !failed()) return { submitted: true, pressed };
  if (failed()) return leave(`the page says: "${says()}"`);
  return leave(pressed ? `"${pressed}" was pressed, but the page has not said the assessment went in. Look at the page before pressing it again`
    : 'Submit assessment was pressed, but no confirmation was seen. Look at the page');
}

/* ---------- the task list ----------
   The dashboard's table of investigations has no id: a row is known by its
   link to /investigate/<number>. Its columns are Task, Domain, Status and
   Investigation. A finished row says "Submitted" and "Read", one that can be
   taken "Open" and "View". What one in progress says has not been seen, so any
   other is taken as open unless its words say it is finished or someone
   else's. Opening one loads a new page, which ends any command still
   running, so each command here does one short step. */

const ALB_CLOSED = /\b(submitted|completed?|done|closed|locked|expired|unavailable|under review|approved|rejected|(claimed|taken|assigned|in progress) (by|to|with) (?!(you|me)\b))/i;

function albRows() {
  return Array.from(document.querySelectorAll('a[href*="/investigate/"]')).map((go) => {
    const tr = go.closest('tr');
    if (!tr || !isVisible(go)) return null;
    const heads = Array.from(tr.closest('table').querySelectorAll('thead th')).map((h) => norm(h.textContent));
    const cell = (name, at) => tr.cells[heads.includes(name) ? heads.indexOf(name) : at];
    const title = cell('task', 0)?.cloneNode(true);
    title?.querySelector('small')?.remove();
    const status = aleBare(cell('status', 2));
    const action = aleBare(go);
    return {
      go,
      number: go.getAttribute('href').match(/\/investigate\/(\d+)/)?.[1] || null,
      task: oneLine(title?.textContent) || null,
      status,
      action,
      available: go.getAttribute('aria-disabled') !== 'true' && !/^read\b/i.test(action) && !ALB_CLOSED.test(status)
        && (!!status || !/^view\b/i.test(action)),
      started: /^(in progress|draft|continue|resume|claimed)\b/i.test(status) || /^(continue|resume)\b/i.test(action)
    };
  }).filter((r) => r?.number);
}

function albTasks({ html = false } = {}) {
  const rows = albRows().map(({ go, ...r }) => r);
  return {
    home: !isAlbPage() && rows.length > 0,
    rows,
    toast: oneLine(document.querySelector('#toast')?.textContent),
    ...(html ? { html: document.body.outerHTML.slice(0, 400000) } : {})
  };
}

function albOpenTask({ number }) {
  const row = albRows().find((r) => r.available && r.number === number);
  if (!row) return { pressed: false };
  row.go.scrollIntoView({ block: 'center' });
  row.go.removeAttribute('target'); // in this tab, where the run is
  setTimeout(() => row.go.click(), 50);
  return { pressed: true };
}

// What may stand between a task and its form: a prompt, or a button on the
// task's page that claims it. Neither has been seen, so only one that is clear
// is pressed. "Are you still there?" is never answered here.
const albClaimButtons = () => (!/\/investigate\/\d+/.test(location.pathname) ? []
  : Array.from(document.querySelectorAll('#page button, #page a[href], #page [role="button"]'))
    .filter((b) => isVisible(b) && !b.disabled && /^(claim(?!ed)|start|begin)\b(?!.*\b(another|next|new|more)\b)/i.test(aleBare(b))));

// `button` is false once the page's button was pressed: from then on only the
// prompt that may follow it is looked at.
function albClaim({ button = true } = {}) {
  const d = document.querySelector('dialog[open], [role="alertdialog"]:not([hidden])');
  if (d && isVisible(d)) {
    if (d.id === 'inv-check' || ALE_THERE.test(aleText(d))) return { why: 'the page is checking that you are there' };
    const p = aleClaimPrompt();
    return p.open ? { ...p, prompt: true } : { why: 'the page is asking something' };
  }
  if (!button || albState().canFill) return {};
  const go = albClaimButtons();
  if (go.length > 1) return { why: 'it was not clear which button claims the task' };
  if (!go.length) return {};
  setTimeout(() => go[0].click(), 50);
  return { pressed: aleBare(go[0]) };
}

// Back to the list: the button shown once an assessment is in, else the
// "← Review dashboard" link at the top.
function albGoDashboard() {
  const b = aleDashboard() || Array.from(document.querySelectorAll('a[href]'))
    .find((a) => isVisible(a) && /^(review |my )?dashboard$/i.test(aleBare(a)));
  if (!b) return { pressed: false };
  setTimeout(() => b.click(), 50); // the answer goes out before the page does
  return { pressed: aleBare(b) || true };
}

/* ---------- registration ---------- */

PAGE_PROJECTS.aleblind = {
  detect: () => (isAlbPage() ? 'its question and assessment form' : null),
  read: readAlb,
  apply: applyAlb,
  commands: { state: async () => albState(), seen: async () => aleSeen(isAlbPage() ? albHead() : {}, '#inv-view'), image: albImage, zip: async ({ press = false } = {}) => aleZipFrom(albZipButton, press), files: albFilesAt, bytes: ({ url }) => aleBase64(url), submit: albSubmit, tasks: async (a) => albTasks(a), open: async (a) => albOpenTask(a), claim: async (a) => albClaim(a), dashboard: async () => albGoDashboard(), dialog: aleDialog, hold: async (a) => aleHold(a) },
  ping: () => {
    const s = albState();
    return { aleblind: s.aleblind ? { task: s.task, number: s.number, answered: s.complete } : null };
  }
};
