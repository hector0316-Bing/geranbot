/* Criteria Catcher - page side: ALE_final_review.

   An ALE Expert review page is the final review of one ALE task ("Chinese
   cursive transcription"). It is a plain page, not a Snorkel form: the task's
   name and what this review is to look at, the Task files (a picker showing
   one file at a time, with Diff and Guidelines beside it), then "Issues &
   fixes" - one folding block per proposed issue, of which the page keeps only
   one open at a time - then Run details and Additional issues.

   An issue carries its explanation, the evidence of two saved runs, the
   proposed fix and its file change. It is answered with a severity and a
   decision: Approve, Reject or Ask an expert (which takes an expertise). Every
   decision needs a reason, and a High severity three answers more: the kind of
   evidence, where to check it, and how the score would change. "Edit fix"
   opens the fix's wording and what it would improve.

   Only a page with nothing answered has been seen. Not seen, and so handled
   by what each control says it is, or left to the user: the "+ Add issue and
   fix" form, the file editor behind "Suggest file edit", and what Submit
   review shows beyond the user's screenshots. Nothing here attaches a file edit or returns a task, and a
   submission is confirmed only when asked for (aleSubmit).

   The page may draw an issue again after any answer, so an issue is looked up
   afresh before each step and never held on to.

   Needs core.js. */

const ALE_ISSUE = 'details[data-pair]';
const ALE_VOTES = { Accept: 'Approve', Reject: 'Reject', Route: 'Ask an expert' };

const aleIssues = () => Array.from(document.querySelectorAll(`#items > ${ALE_ISSUE}`));
const aleAdded = () => Array.from(document.querySelector('#added')?.children || []);

function isAlePage() {
  return !!document.querySelector('#items') && !!document.querySelector('#materials')
    && !!document.querySelector('[data-do="submit"], #newPair');
}

// A review that has gone in may have lost its buttons. It can still be read,
// though nothing else here takes it for a task to work on.
const aleReadable = () => isAlePage() || (!!document.querySelector('#items') && !!document.querySelector('#materials') && !document.querySelector('#tasks'));

/* ---------- reading text ---------- */

// The lines of a code block. The page gives each its own span.line, with no
// line break between them. A viewer that puts the line's number in an element
// of its own has it taken off, but only when every line starts with its number.
function aleCode(el) {
  const rows = Array.from(el.querySelectorAll('.line'));
  if (!rows.length) return (el.textContent || '').replace(/\r\n?/g, '\n');
  const first = rows.map((r) => r.firstElementChild);
  const from = Number(first[0]?.textContent);
  const numbered = first.every((c, i) => c && c === rows[i].firstChild
    && /^\s*\d+\s*$/.test(c.textContent) && Number(c.textContent) === from + i);
  return rows.map((r) => {
    if (!numbered) return r.textContent.replace(/\n$/, '');
    const copy = r.cloneNode(true);
    copy.firstElementChild.remove();
    return copy.textContent.replace(/\n$/, '');
  }).join('\n');
}

// A block as text, a line per paragraph, list item and table row. Read off
// the nodes rather than innerText, which says little about a closed fold.
const ALE_BLOCK = /^(P|DIV|LI|H[1-6]|TR|TABLE|SUMMARY|DETAILS|SECTION|ARTICLE|DL|DT|DD|UL|OL|BLOCKQUOTE)$/;
function aleText(el) {
  if (!el) return '';
  let out = '';
  const walk = (n) => {
    if (n.nodeType === 3) { out += n.data.replace(/\s+/g, ' '); return; }
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE|BUTTON|TEXTAREA|SELECT|INPUT|IMG|SVG)$/i.test(n.tagName)) return;
    if (n.tagName === 'BR') { out += '\n'; return; }
    if (n.tagName === 'PRE') { out += `\n${aleCode(n)}\n`; return; }
    const block = ALE_BLOCK.test(n.tagName);
    if (block) out += '\n';
    if (n.tagName === 'LI') out += '- ';
    if (n.tagName === 'SMALL') out += ' ';
    n.childNodes.forEach(walk);
    if (/^T[DH]$/.test(n.tagName)) out += ' | ';
    if (block) out += '\n';
  };
  walk(el);
  return out.split('\n').map((l) => l.replace(/\s+$/, '').replace(/ \|$/, '')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// A task's page as the reviewer sees it, for the Q&A tab: every word of it but
// the task files, with what is chosen and written in its fields. How a page
// looks once its review is in has not been seen, so nothing is taken for granted.
function aleSeen({ task, number }, skip) {
  const page = document.querySelector('#page') || document.body;
  const copy = page.cloneNode(true);
  const now = Array.from(page.querySelectorAll('select, textarea, input, button'));
  for (const [i, el] of Array.from(copy.querySelectorAll('select, textarea, input, button')).entries()) {
    const live = now[i];
    let says = '';
    if (live.tagName === 'BUTTON') says = live.getAttribute('aria-pressed') === 'true' ? oneLine(live.textContent) : '';
    else if (/^(checkbox|radio)$/.test(live.type)) says = live.checked ? 'ticked' : '';
    else if (live.tagName === 'SELECT') says = live.value ? oneLine(live.selectedOptions[0]?.textContent) : '';
    else if (!/^(hidden|password|file)$/.test(live.type)) says = live.value.trim();
    el.replaceWith(says ? ` [${says}] ` : ' ');
  }
  copy.querySelectorAll(`${skip}, dialog, [hidden]`).forEach((x) => x.remove());
  const at = location.pathname.match(/\/(?:review|investigate)\/(\d+)/)?.[1] || null;
  return {
    onTask: !!at || !!task, url: location.href, number: number || at,
    task: task || oneLine(page.querySelector('h1')?.textContent) || null,
    text: aleText(copy).slice(0, 80000)
  };
}

/* ---------- reading an issue ---------- */

function aleVoteOf(det) {
  const on = det.querySelector('[data-vote][aria-pressed="true"]');
  return on ? ALE_VOTES[on.dataset.vote] || on.dataset.vote : null;
}

const aleField = (det, name) => det.querySelector(`[data-field="${name}"]`);
const aleValue = (det, name) => (aleField(det, name)?.value || '').trim();

// "What makes this High?": asked of a High issue only, and hidden otherwise.
const ALE_BASIS = { evidence_type: 'evidence type', example: 'where to check it', impact: 'how the score would change' };
const ALE_LONGEST = 2000; // characters, the page's limit on the last two

// What an issue still needs before the review can go in; empty when nothing.
function aleLacks(det) {
  const out = [];
  if (!aleValue(det, 'severity')) out.push('severity');
  const vote = aleVoteOf(det);
  if (det.querySelector('[data-vote]') && !vote) out.push('decision');
  if (vote === ALE_VOTES.Route && !aleValue(det, 'route')) out.push('expertise');
  if (aleField(det, 'note') && !aleValue(det, 'note')) out.push('reason for the decision');
  if (aleValue(det, 'severity') === 'High') {
    for (const [k, what] of Object.entries(ALE_BASIS)) if (aleField(det, k) && !aleValue(det, k)) out.push(what);
  }
  return out;
}

function aleReadIssue(det, i) {
  const title = det.querySelector('.pairtitle')?.cloneNode(true);
  title?.querySelectorAll('small').forEach((s) => s.remove());
  const item = det.querySelector('article.item') || det;
  const kid = (sel) => Array.from(item.children).find((c) => c.matches(sel)) || null;
  const proof = item.querySelector('.finding-proof');
  const diffs = [];
  for (const pre of item.querySelectorAll('.proposal-preview pre')) {
    diffs.push({ file: oneLine(pre.previousElementSibling?.textContent) || null, diff: aleCode(pre).trimEnd() });
  }
  return {
    n: i + 1,
    title: oneLine(title?.textContent) || null,
    state: oneLine(det.querySelector('summary .badge')?.textContent) || null,
    description: aleText(kid('div:not([class])')),
    where: oneLine(kid('small')?.textContent) || null,
    rule: oneLine(kid('.rule')?.textContent) || null,
    observed: Array.from(proof?.children || []).filter((c) => c.tagName === 'P').map(aleText).join('\n\n'),
    evidence: aleText(proof?.querySelector(':scope > details > .inner')),
    fix: aleValue(det, 'fix') || aleText(item.querySelector('.fixtext p')),
    effect: aleValue(det, 'effect') || aleText(item.querySelector('.outcome p')),
    diffs,
    fixState: oneLine(item.querySelector('[data-state]')?.textContent) || null,
    attached: aleText(item.querySelector('[data-attachment]')) || null,
    severity: aleValue(det, 'severity') || null,
    decision: aleVoteOf(det),
    route: aleValue(det, 'route') || null,
    note: aleValue(det, 'note'),
    ...Object.fromEntries(Object.keys(ALE_BASIS).map((k) => [k, aleValue(det, k) || null])),
    lacks: aleLacks(det)
  };
}

/* ---------- the added issue's form ----------
   Known from a screenshot: "New issue 1 · Untitled" folds round three boxes -
   What goes wrong?, Fix, What would this fix improve? - an optional file edit,
   a required severity, and Approve, Reject, Ask an expert and Remove. Since
   then the page asks each issue for a reason, and for what makes one High; the
   form is taken to ask the same, under the same names. There is
   no box for a title or a file. Its markup is unseen, so each control is known
   by its placeholder first, then its data-field and label. */

// A decision's button, by its data-vote or, failing that, its own words.
const aleVoteButton = (el, vote) => el?.querySelector(`[data-vote="${vote}"]`)
  || Array.from(el?.querySelectorAll('button') || []).find((b) => norm(b.textContent).replace(/^[^a-z]+/, '') === norm(ALE_VOTES[vote])) || null;
const aleAddedVote = (el) => aleVoteOf(el)
  || Object.entries(ALE_VOTES).find(([v]) => aleVoteButton(el, v)?.getAttribute('aria-pressed') === 'true')?.[1] || null;

// What an added issue still needs: the page counts one as pending until then.
function aleAddedLacks(el) {
  const c = aleAddedControls(el);
  const asked = ['problem', 'fix', 'effect', 'severity', 'note', ...(c.severity?.value === 'High' ? Object.keys(ALE_BASIS) : [])];
  const out = asked.filter((k) => c[k] && !c[k].value.trim()).map((k) => (k === 'note' ? 'reason for the decision' : ALE_BASIS[k] || k));
  if (aleVoteButton(el, 'Accept') && !aleAddedVote(el)) out.push('decision');
  return out;
}

function aleHint(ctl) {
  const label = ctl.closest('label') || (ctl.id ? document.querySelector(`label[for="${CSS.escape(ctl.id)}"]`) : null);
  const copy = label?.cloneNode(true);
  copy?.querySelectorAll('select, textarea').forEach((x) => x.remove());
  return [ctl.dataset.field, ctl.name, ctl.getAttribute('aria-label'), ctl.placeholder, copy?.textContent]
    .filter(Boolean).join(' ').toLowerCase();
}

function aleAddedControls(el) {
  const out = {};
  const put = (role, ctl) => { if (!out[role]) out[role] = ctl; };
  for (const ctl of el.querySelectorAll('textarea, select, input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]):not([type="file"])')) {
    if (ctl.closest('.routebox')) continue;
    const field = String(ctl.dataset.field || '').toLowerCase();
    const hint = aleHint(ctl);
    const says = String(ctl.placeholder || '').toLowerCase();
    if (/^(note|evidence_type|example|impact)$/.test(field)) put(field, ctl);
    else if (/one short reason|what did you check/.test(says) || /why did you choose/.test(hint)) put('note', ctl);
    else if (/evidence type/.test(hint) || (ctl.tagName === 'SELECT' && aleOption(ctl, 'Plausible'))) put('evidence_type', ctl);
    else if (/where can we check/.test(hint)) put('example', ctl);
    else if (/how would the score change/.test(hint)) put('impact', ctl);
    else if (/what goes wrong/.test(says)) put('problem', ctl);
    else if (/smallest change/.test(says)) put('fix', ctl);
    else if (/agent or author see/.test(says)) put('effect', ctl);
    else if (/^(severity|fix|effect|title)$/.test(field)) put(field, ctl);
    else if (/sever/.test(hint) || (ctl.tagName === 'SELECT' && ['High', 'Medium', 'Low'].every((v) => aleOption(ctl, v)))) put('severity', ctl);
    else if (/\b(file|path|where|location|source)\b/.test(field) || (!field && /\b(file|path|location)\b/.test(hint))) put('file', ctl);
    else if (/title|headline|short name/.test(hint)) put('title', ctl);
    else if (/improve|effect|solve/.test(hint)) put('effect', ctl);
    else if (/problem|issue|describe|description|finding|wrong|detail/.test(field || hint)) put('problem', ctl);
    else if (/\bfix\b|change/.test(hint)) put('fix', ctl);
    else if (/\b(file|path|where|location)\b/.test(hint)) put('file', ctl);
  }
  return out;
}

function aleReadAdded(el) {
  const out = {};
  const c = aleAddedControls(el);
  for (const role of ALE_ADDED) {
    if (c[role] && !(ALE_BASIS[role] && c.severity?.value !== 'High')) out[role] = (c[role].value || '').trim();
  }
  if (!Object.keys(out).length) out.problem = aleText(el);
  const vote = aleAddedVote(el);
  if (vote) out.decision = vote;
  return out;
}

/* ---------- the task files ----------
   The picker shows one file at a time, so reading them all means choosing
   each in turn. The one that was open is chosen again afterwards. */

const alePicker = () => document.querySelector('#picker');
const aleTab = (name) => document.querySelector(`#tabs [data-do="tab:${name}"]`);
const aleFilePaths = () => Array.from(alePicker()?.options || []).map((o) => o.value).filter(Boolean);

// Do something that makes the page draw part of the materials again, and wait
// until it has, and has gone quiet. Watching for the drawing itself, not for a
// different text, since two files can say the same.
async function aleRedraw(act, ready = () => true) {
  const box = document.querySelector('#materials');
  let last = 0;
  const seen = new MutationObserver(() => { last = Date.now(); });
  seen.observe(box, { childList: true, subtree: true, characterData: true });
  try {
    act();
    const ok = await until(() => last && Date.now() - last >= 120 && ready(), { timeout: 10000, step: 40 });
    return !!ok;
  } finally {
    seen.disconnect();
  }
}

const aleWrap = () => document.querySelector('#materials .codewrap');
const aleStillLoading = () => /^\s*(loading|opening|fetching)\b/i.test(aleWrap()?.textContent || '');

async function aleShowTab(name) {
  const tab = aleTab(name);
  if (!tab) return false;
  if (tab.classList.contains('selected')) return true;
  return aleRedraw(() => tab.click());
}

// The page's own word on the file shown, "instruction.md · 3,176 bytes in
// source": its size, or null when it says nothing of this file.
function aleSourceBytes(path) {
  const said = Array.from(document.querySelectorAll('#materials [role="status"]')).map((s) => oneLine(s.textContent))
    .find((t) => t.startsWith(path) && /\bbytes?\b/.test(t));
  const n = said?.slice(path.length).match(/([\d,.\s]*\d)\s*bytes?\b/)?.[1].replace(/\D/g, '');
  return n ? Number(n) : null;
}

// The viewer is a text box, drawn before its contents are put in.
const aleBoxEmpty = (path) => {
  const box = aleWrap()?.querySelector('textarea');
  return !!box && !box.value && aleSourceBytes(path) !== 0;
};

async function aleShowFile(path) {
  const picker = alePicker();
  if (!picker) return false;
  const start = Date.now();
  if (picker.value === path) {
    await until(() => !aleStillLoading() && !aleBoxEmpty(path), { timeout: 6000 });
    return true;
  }
  return aleRedraw(() => setDiscrete(picker, path), () => {
    if (aleStillLoading() || !aleWrap()) return false;
    if (aleBoxEmpty(path) && Date.now() - start < (aleSourceBytes(path) ? 6000 : 1500)) return false;
    // Nothing in it yet: still on its way, or an empty file.
    if (!aleWrap().childNodes.length && Date.now() - start < 1500) return false;
    const now = alePicker();
    const img = aleWrap().querySelector('img');
    return (!now || now.value === path) && (!img?.alt || img.alt === path);
  });
}

function aleReadShown(path) {
  const wrap = aleWrap();
  if (!wrap) return { path, text: null, note: 'the page showed nothing' };
  if (wrap.querySelector('img')) return { path, text: null, image: true };
  const box = wrap.querySelector('textarea');
  if (box) return box.value || !aleSourceBytes(path) ? { path, text: box.value } : { path, text: null, note: 'the page showed it empty' };
  const pre = wrap.querySelector('pre, code');
  if (pre || wrap.querySelector('.line')) return { path, text: aleCode(pre || wrap) };
  // Whatever the page says of a file it cannot show, or a viewer not seen yet.
  return { path, text: null, note: aleText(wrap).slice(0, 300) || 'empty, or not shown by the page' };
}

// The Files tab as it was found: open or shut, which tab, which file.
async function aleWithMaterials(fn) {
  const box = document.querySelector('#materials');
  const wasOpen = box.open;
  const tab = document.querySelector('#tabs .selected')?.dataset.do?.replace('tab:', '') || 'Files';
  box.open = true;
  await aleShowTab('Files');
  const file = alePicker()?.value;
  try {
    return await fn();
  } finally {
    await aleShowTab('Files');
    if (file) await aleShowFile(file);
    if (tab !== 'Files') await aleShowTab(tab);
    box.open = wasOpen;
  }
}

// "Download review files (.zip)", over the picker: every file at once. Known
// from a screenshot, not its markup, so by its words.
const aleZipButton = () => Array.from(document.querySelectorAll('#materials a, #materials button, #materials [role="button"]'))
  .find((b) => /\bdownload\b/i.test(buttonText(b)) && /\bzip\b/i.test(buttonText(b))) || null;

async function aleBase64(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`the address answered ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return { size: bytes.length, base64: btoa(bin) };
}

// A plain link is fetched here, with the page's sign-in. Anything else is said
// to need pressing, which starts a download for the panel to catch.
async function aleZip({ press = false } = {}) {
  document.querySelector('#materials').open = true;
  await aleShowTab('Files');
  return aleZipFrom(aleZipButton, press);
}

// The same for ALE_blind_review, whose button is elsewhere on the page.
async function aleZipFrom(find, press) {
  const b = await until(() => { const x = find(); return x && !x.disabled ? x : null; }, { timeout: 5000 });
  if (!b) throw new Error('The "Download review files" button cannot be pressed.');
  if (press) { b.click(); return { pressed: true }; }
  const link = b.closest('a[href]');
  if (!link || !/^https?:$/.test(link.protocol) || link.origin !== location.origin || link.getAttribute('href').startsWith('#')) return { press: true };
  try {
    const got = await aleBase64(link.href);
    return got.base64.startsWith('UEsD') ? got : { press: true }; // "PK\3": a zip
  } catch { return { press: true }; }
}

async function aleReadFiles(paths = aleFilePaths()) {
  const files = [];
  for (const [i, path] of paths.entries()) {
    checkCancelled();
    progress = { index: i + 1, total: paths.length, phase: 'reading', unit: 'file', text: `Reading file ${i + 1} of ${paths.length}: ${path}` };
    files.push(await aleShowFile(path) ? aleReadShown(path) : { path, text: null, note: 'the page did not open it' });
  }
  return files;
}

// Files the zip left out, read off the picker.
async function aleFiles({ paths }) {
  if (busy) throw new Error('Already working. Press Stop first.');
  busy = true;
  cancelled = false;
  try { return await aleWithMaterials(() => aleReadFiles(paths)); } finally { busy = false; progress = null; }
}

// The Guidelines and Diff tabs, as text.
async function aleReadTab(name) {
  if (!aleTab(name) || !await aleShowTab(name)) return null;
  await until(() => !/^\s*loading/i.test(document.querySelector('#files')?.textContent || ''), { timeout: 5000 });
  const copy = document.querySelector('#materials .inside-files')?.cloneNode(true);
  copy?.querySelectorAll('#tabs, [data-review-zip]').forEach((x) => x.remove());
  return aleText(copy) || null;
}

// One image of the task, as base64, for the review model to look at.
async function aleImage({ path }) {
  return aleWithMaterials(async () => {
    if (!await aleShowFile(path)) throw new Error(`The page did not open ${path}.`);
    const img = aleWrap()?.querySelector('img');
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

function aleHead() {
  const info = document.querySelector('.taskinfo');
  const line = oneLine(info?.querySelector('.eyebrow')?.textContent);
  return {
    task: oneLine(info?.querySelector('h1')?.textContent) || null,
    number: line.match(/#\s*(\d+)/)?.[1] || null,
    line: line || null,
    brief: Array.from(info?.children || []).filter((c) => c.matches('strong, .callout, .muted')).map(aleText).filter(Boolean)
  };
}

async function readAle(options = {}) {
  if (!aleReadable()) throw new Error('No issues or task files on this page. Open an ALE task first (this may be the dashboard).');
  const withContents = options.includeContents !== false;
  const head = aleHead();

  let files = aleFilePaths().map((path) => ({ path }));
  let guidelines = null;
  let diff = null;
  let zip = false; // the panel downloads the files; they are only listed here
  if (withContents) {
    if (busy) throw new Error('Already working. Press Stop first.');
    busy = true;
    cancelled = false;
    try {
      await aleWithMaterials(async () => {
        zip = options.files === 'zip' && !!await until(aleZipButton, { timeout: 1500 });
        if (!zip) files = await aleReadFiles();
        guidelines = await aleReadTab('Guidelines');
        diff = await aleReadTab('Diff');
      });
    } finally {
      busy = false;
      progress = null;
    }
  }

  const runs = document.querySelector('#runs');
  if (runs && !runs.open && (withContents || options.runs)) {
    runs.open = true; // its body is drawn only once it is opened
    await until(() => document.querySelector('#runbody')?.childNodes.length, { timeout: 2500 });
    await wait(settleMs);
  }

  const issues = aleIssues().map(aleReadIssue);
  const added = aleAdded().map(aleReadAdded);
  const content = {
    ...head,
    url: location.href,
    files,
    withContents,
    guidelines,
    diff,
    issues,
    added,
    runsTitle: aleText(runs?.querySelector(':scope > summary')) || null,
    runs: aleText(document.querySelector('#runbody')) || null
  };
  const answers = {
    issues: issues.map((x) => {
      const row = { n: x.n, severity: x.severity, decision: x.decision, note: x.note || null, fix: x.fix, effect: x.effect };
      if (x.decision === ALE_VOTES.Route) row.route = x.route;
      if (x.severity === 'High') for (const k of Object.keys(ALE_BASIS)) row[k] = x[k];
      return row;
    }),
    additional: added
  };
  return {
    data: { project: 'ale', uid: head.number ? `#${head.number}` : head.task, task: head.task, content, answers },
    meta: {
      project: 'ale', issues: issues.length, done: issues.filter((x) => !x.lacks.length).length,
      files: files.length, read: files.filter((f) => typeof f.text === 'string').length,
      images: files.filter((f) => f.image).length, withContents, zip
    }
  };
}

/* ---------- the answers, checked before anything is written ---------- */

function aleDecision(v) {
  const s = norm(v);
  if (/^(approve|accept)/.test(s)) return 'Accept';
  if (/^reject/.test(s)) return 'Reject';
  if (/^(ask|route|expert)/.test(s)) return 'Route';
  return null;
}

function aleOption(sel, v) {
  const want = norm(v);
  const opts = Array.from(sel?.options || []).filter((o) => o.value);
  return opts.find((o) => norm(o.value) === want) || opts.find((o) => norm(o.textContent) === want) || null;
}

// In the order they are written: a severity of High brings up its three
// questions, and a decision may be refused without its reason.
const ALE_ROW = ['n', 'severity', 'decision', 'fix', 'effect', 'route', 'note', 'reason', ...Object.keys(ALE_BASIS)];
const ALE_ADDED = ['title', 'file', 'problem', 'fix', 'effect', 'severity', ...Object.keys(ALE_BASIS), 'note', 'decision'];

function aleNormalize(input) {
  let data = typeof input === 'string' ? JSON.parse(input) : input;
  if (data?.answers && typeof data.answers === 'object') data = data.answers;
  if (Array.isArray(data)) data = { issues: data };
  if (!data || typeof data !== 'object') throw new Error('JSON must be an object of answers, or a list of issues.');
  const unknown = Object.keys(data).filter((k) => !['issues', 'additional'].includes(k));
  const rows = (list, keys, what) => {
    if (list === undefined || list === null) return [];
    if (!Array.isArray(list)) throw new Error(`"${what}" must be a list.`);
    return list.map((r, i) => {
      if (!r || typeof r !== 'object') throw new Error(`${what} ${i + 1} must be an object.`);
      const row = {};
      for (const [k, v] of Object.entries(r)) {
        if (!keys.includes(k)) unknown.push(`${what} ${i + 1} "${k}"`);
        else if (v !== null && v !== undefined) row[k] = v;
      }
      return row;
    });
  };
  const issues = rows(data.issues, ALE_ROW, 'issues');
  issues.forEach((r, i) => { r.n = Number(r.n ?? i + 1); });
  const additional = rows(data.additional, [...ALE_ADDED, 'reason'], 'additional')
    .filter((r) => Object.values(r).some((v) => String(v).trim()));

  for (const [what, list] of [['Issue', issues], ['Additional issue', additional]]) {
    list.forEach((r, i) => {
      const name = `${what} ${what === 'Issue' ? r.n : i + 1}`;
      if (r.reason !== undefined) { r.note ??= r.reason; delete r.reason; }
      if (r.evidence_type !== undefined && !/^(run|test|plausible|saved agent run|reproduced test|plausible submission)$/i.test(String(r.evidence_type).trim())) {
        throw new Error(`${name}: evidence_type "${r.evidence_type}" is not Run, Test or Plausible.`);
      }
      for (const k of ['example', 'impact']) {
        if (String(r[k] ?? '').trim().length > ALE_LONGEST) throw new Error(`${name}: "${k}" is over the page's ${ALE_LONGEST} characters.`);
      }
    });
  }

  const all = aleIssues();
  const seen = new Set();
  for (const r of issues) {
    const det = all[r.n - 1];
    if (!det) throw new Error(`There is no issue ${r.n}; the page has ${all.length}.`);
    if (seen.has(r.n)) throw new Error(`Issue ${r.n} is answered twice.`);
    seen.add(r.n);
    if (r.severity !== undefined && !aleOption(aleField(det, 'severity'), r.severity)) {
      throw new Error(`Issue ${r.n}: severity "${r.severity}" is not High, Medium, Low, No issue or Unsure.`);
    }
    if (r.decision !== undefined) {
      const vote = aleDecision(r.decision);
      if (!vote) throw new Error(`Issue ${r.n}: decision "${r.decision}" is not Approve, Reject or Ask an expert.`);
      r.vote = vote;
      if (vote === 'Route' && !(r.route && r.note)) {
        throw new Error(`Issue ${r.n}: Ask an expert needs "route" (Coding or Domain) and "note".`);
      }
    }
    if (r.route !== undefined && !aleOption(aleField(det, 'route'), r.route)) {
      throw new Error(`Issue ${r.n}: route "${r.route}" is not Coding or Domain.`);
    }
  }
  for (const [i, r] of additional.entries()) {
    if (r.severity !== undefined && !/^(high|medium|low)$/i.test(r.severity)) {
      throw new Error(`Additional issue ${i + 1}: severity "${r.severity}" is not High, Medium or Low.`);
    }
    if (r.decision !== undefined && !/^(Accept|Reject)$/.test(aleDecision(r.decision) || '')) {
      throw new Error(`Additional issue ${i + 1}: decision "${r.decision}" is not Approve or Reject. Ask an expert is for you to press.`);
    }
  }
  return { issues, additional, unknown };
}

/* ---------- writing them ---------- */

// A dialog the page has put up. One that asks whether to leave, and offers to
// go on, is answered by staying: Continue, else Stay or Cancel. One that asks
// whether the reviewer is there is not - the site gives the task back when
// nobody answers, and only a person can say they are there. Any other is the
// user's to answer too. Said as { open, left: "Continue" } or { open, text }.
const ALE_STAY = [/^(yes, )?continue\b/i, /^(stay|keep)\b/i, /^cancel\b/i];
const ALE_THERE = /still (there|here|working|reviewing|active|with us)|are you (there|here|working)|check(ing)?[- ]in\b|back to the (pool|queue)|(respond|answer|reply) (within|in|by|before)/i;
async function aleDialog() {
  const get = () => document.querySelector('dialog[open], [role="alertdialog"]:not([hidden])');
  const d = get();
  if (!d || !isVisible(d)) return { open: false };
  // The review is in, and this is the way home: not a question.
  if (d.contains(aleDashboard())) return { open: false };
  const text = aleText(d).replace(/\s+/g, ' ').slice(0, 300);
  if (ALE_THERE.test(text)) return { open: true, there: true, text };
  const buttons = Array.from(d.querySelectorAll('button')).filter((b) => isVisible(b) && !b.disabled);
  const stay = ALE_STAY.map((re) => buttons.filter((b) => re.test(buttonText(b)))).find((x) => x.length);
  if (!buttons.some((b) => /^(yes, )?leave\b/i.test(buttonText(b))) || stay?.length !== 1) return { open: true, text };
  const pressed = buttonText(stay[0]);
  stay[0].click();
  const gone = await until(() => get() !== d, { timeout: 3000 });
  return gone ? { open: false, pressed, text } : { open: true, text };
}

async function aleCheckDialog() {
  const d = await aleDialog();
  if (d.open) throw new Error(`The page is asking something, which is left to you: "${d.text}"`);
}

async function aleOpen(get) {
  const det = get();
  if (det?.tagName === 'DETAILS' && !det.open) {
    det.open = true; // the page shuts the one that was open
    await wait(settleMs);
  }
  return get();
}

async function aleChoose(sel, value, base) {
  const pick = aleOption(sel, value);
  if (!pick) return false;
  if (sel.value === pick.value) { unchanged(); return true; }
  skippedWrite = false;
  sel.scrollIntoView({ block: 'center' });
  await wait(base * 4);
  sel.focus({ preventScroll: true });
  setDiscrete(sel, pick.value);
  await wait(settleMs);
  return true;
}

async function aleWriteBox(ctl, value, base, paste) {
  if (ctl.tagName === 'SELECT') return aleChoose(ctl, value, base);
  await (paste ? pasteInto : typeInto)(ctl, value, base);
  await wait(settleMs);
  return true;
}

async function applyAle(input, options = {}) {
  if (busy) throw new Error('Already typing. Press Stop first.');
  if (!isAlePage()) throw new Error('This does not look like an ALE task page.');
  const a = aleNormalize(input);
  if (!a.issues.length && !a.additional.length) throw new Error('No answers to write - give "issues" or "additional".');
  await aleCheckDialog();

  const base = Math.max(0, Number(options.speed ?? 200));
  const paste = options.entry === 'paste';
  const gap = Math.max(0, Number(options.gap ?? 2000));
  const total = a.issues.length + a.additional.length;
  const missed = [];
  const warnings = [];
  let filled = 0;
  let at = 0;

  hiddenDuringRun = false;
  settleMs = settleFor(gap);
  busy = true;
  cancelled = false;
  stayAwake();

  try {
    for (const row of a.issues.sort((x, y) => x.n - y.n)) {
      const name = `Issue ${row.n}`;
      progress = { index: ++at, total, phase: 'writing', unit: 'issue', text: `${name} of ${aleIssues().length}…` };
      const get = () => aleIssues()[row.n - 1];
      const before = missed.length;
      const step = async (fn) => {
        checkCancelled();
        await fn(await aleOpen(get));
        await aleCheckDialog();
        await gapPause(gap);
      };

      // The fix's wording first: a decision is on the fix as revised.
      for (const key of ['fix', 'effect']) {
        if (row[key] === undefined || aleValue(get(), key) === String(row[key]).trim()) continue;
        await step(async (det) => {
          if (det.querySelector('[data-editarea]')?.hidden) {
            det.querySelector('[data-editfix]')?.click();
            await until(() => get()?.querySelector('[data-editarea]')?.hidden === false, { timeout: 3000 });
          }
          const box = aleField(get(), key);
          if (!box || get().querySelector('[data-editarea]')?.hidden) { missed.push(`${name} "${key}" - Edit fix did not open`); return; }
          await aleWriteBox(box, row[key], base, paste);
        });
      }

      const write = (key) => step(async (det) => {
        const box = aleField(det, key);
        if (!box) { missed.push(`${name} "${key}" - no such field`); return; }
        await aleWriteBox(box, row[key], base, paste);
      });
      const press = () => step(async (det) => {
        const button = (d) => d?.querySelector(`[data-vote="${row.vote}"]`);
        const on = () => button(get())?.getAttribute('aria-pressed') === 'true';
        if (on()) { unchanged(); return; } // a second press could take it back
        skippedWrite = false;
        const btn = button(det);
        if (!btn) { missed.push(`${name} decision - no ${ALE_VOTES[row.vote]} button`); return; }
        btn.scrollIntoView({ block: 'center' });
        await wait(base * 4);
        btn.click();
        await until(() => on() || document.querySelector('dialog[open]'), { timeout: 4000 });
      });
      const kept = (key) => {
        const box = aleField(get(), key);
        const now = aleValue(get(), key);
        return box?.tagName === 'SELECT' ? now === aleOption(box, row[key])?.value : now === String(row[key]).trim();
      };

      // Then the severity, which brings up what a High needs, and the reason:
      // the page may refuse a decision that comes without them.
      if (row.severity !== undefined) await write('severity');
      const high = aleValue(get(), 'severity') === 'High';
      if (high) await until(() => !aleField(get(), 'evidence_type')?.closest('[hidden]'), { timeout: 2000 });
      const rest = [...(high ? Object.keys(ALE_BASIS) : []), 'note'].filter((k) => row[k] !== undefined);
      for (const key of rest) await write(key);

      if (row.vote) await press();
      if (row.vote === 'Route') { await write('route'); rest.push('route'); }

      // Looked at again: the page may have redrawn it, or taken one back. What
      // it lost is written once more, and the decision pressed again if need be.
      const failed = (key) => missed.some((m) => m.startsWith(`${name} "${key}"`));
      if (row.severity !== undefined) rest.unshift('severity');
      for (const key of rest) if (!failed(key) && !kept(key)) await write(key);
      if (row.vote && missed.length === before && aleVoteOf(get()) !== ALE_VOTES[row.vote]) await press();
      for (const key of ['fix', 'effect', ...rest]) {
        if (row[key] !== undefined && !failed(key) && !kept(key)) missed.push(`${name} "${key}" - the page did not keep it`);
      }
      if (row.vote && aleVoteOf(get()) !== ALE_VOTES[row.vote]) missed.push(`${name} decision - the page did not keep ${ALE_VOTES[row.vote]}`);
      if (missed.length === before) filled++;
    }

    for (const [i, row] of a.additional.entries()) {
      const name = `Additional issue ${i + 1}`;
      progress = { index: ++at, total, phase: 'writing', unit: 'issue', text: `${name} of ${a.additional.length}…` };
      const before = missed.length;
      // One already there with this title or problem is that issue, from an
      // earlier fill; one with other words in it is someone's, and is left be.
      const same = (el) => {
        const has = aleReadAdded(el);
        return ['title', 'problem'].some((k) => row[k] && has[k] && has[k].includes(String(row[k]).trim()));
      };
      const blank = (el) => {
        const { title, problem, fix } = aleAddedControls(el);
        const boxes = [title, problem, fix].filter(Boolean);
        return boxes.length > 0 && boxes.every((c) => !c.value.trim());
      };
      let index = aleAdded().findIndex(same);
      if (index < 0) index = aleAdded().findIndex(blank);
      if (index < 0) {
        const had = aleAdded().length;
        const add = document.querySelector('#newPair');
        add?.scrollIntoView({ block: 'center' });
        await wait(settleMs);
        add?.click();
        await until(() => aleAdded().length > had || document.querySelector('dialog[open]'), { timeout: 4000 });
        await aleCheckDialog();
        if (aleAdded().length <= had) { missed.push(`${name} - "+ Add issue and fix" added nothing under Additional issues`); continue; }
        // The page may put the new one first or last: it is the blank one.
        index = aleAdded().findIndex(blank);
        if (index < 0) { missed.push(`${name} - its form was not recognised; fill it in by hand`); continue; }
      }
      const get = () => aleAdded()[index];
      const roles = aleAddedControls(await aleOpen(get));
      const want = { ...row };
      const vote = row.decision === undefined ? null : aleDecision(row.decision);
      delete want.decision;
      // With no box of its own, the file and the title go with the problem.
      const lead = [];
      for (const key of ['title', 'file']) if (want[key] && !roles[key]) { lead.push(want[key]); delete want[key]; }
      if (lead.length) want.problem = [...lead, want.problem].filter(Boolean).join('\n\n');
      for (const key of ALE_ADDED) {
        if (want[key] === undefined) continue;
        checkCancelled();
        await aleOpen(get);
        if (ALE_BASIS[key]) {
          if (aleAddedControls(get()).severity?.value !== 'High') continue; // asked of a High only
          await until(() => { const c = aleAddedControls(get())[key]; return c && !c.closest('[hidden]'); }, { timeout: 2000 });
        }
        const ctl = aleAddedControls(get())[key];
        if (!ctl) { missed.push(`${name} "${key}" - no such field on its form`); continue; }
        if (ctl.tagName === 'SELECT' && !aleOption(ctl, want[key])) { missed.push(`${name} "${key}" - the page does not offer "${want[key]}"`); continue; }
        await aleWriteBox(ctl, want[key], base, paste);
        await aleCheckDialog();
        const now = aleAddedControls(get())[key]?.value || '';
        if (norm(now) !== norm(want[key])) missed.push(`${name} "${key}" - the page did not keep it`);
        await gapPause(gap);
      }
      // The decision last, on the issue as it now reads.
      if (vote && aleAddedVote(get()) !== ALE_VOTES[vote]) {
        checkCancelled();
        const btn = aleVoteButton(await aleOpen(get), vote);
        if (btn) {
          btn.scrollIntoView({ block: 'center' });
          await wait(base * 4);
          btn.click();
          await until(() => aleAddedVote(get()) === ALE_VOTES[vote] || document.querySelector('dialog[open]'), { timeout: 4000 });
          await aleCheckDialog();
        }
        if (!btn) missed.push(`${name} decision - no ${ALE_VOTES[vote]} button`);
        else if (aleAddedVote(get()) !== ALE_VOTES[vote]) missed.push(`${name} decision - the page did not keep ${ALE_VOTES[vote]}`);
        await gapPause(gap);
      }
      const lacks = get() ? aleAddedLacks(get()) : [];
      if (lacks.length && missed.length === before) warnings.push(`${name} still needs: ${lacks.join(', ')}.`);
      if (missed.length === before) filled++;
    }

    // Answers save by themselves; Save draft is there for when the page has
    // not said so.
    const saved = () => /\bsaved\b/i.test(document.querySelector('#saving')?.textContent || '');
    if (!await until(saved, { timeout: 4000, step: 100 })) {
      document.querySelector('[data-do="save"]')?.click();
      if (!await until(saved, { timeout: 6000, step: 100 })) warnings.push('The page has not said "Saved". Look before leaving it.');
    }
  } finally {
    busy = false;
    progress = null;
    settleMs = SETTLE;
    letSleep();
  }

  return { project: 'ale', requested: total, filled, missed, warnings, unknownKeys: a.unknown, ranInBackground: hiddenDuringRun, state: aleState() };
}

/* ---------- for the auto review ---------- */

// Chrome may freeze a tab left behind, and a frozen page answers nothing. The
// auto review has it hold the same lock a fill does, for the whole run.
let aleHeld = false;
function aleHold({ on } = {}) {
  if (!!on === aleHeld) return;
  aleHeld = !!on;
  if (on) stayAwake(); else letSleep();
}

// "Leave site? Changes you made may not be saved." is Chrome's own box, and no
// script can press its buttons. The page brings it up on the first Confirm and
// submit, by going elsewhere with something still unsaved: Leave loses the
// answers, Cancel keeps them, and submitting again then works (the user's own
// finding). So while a review is being submitted, a move that would bring the
// box up is called off, which is what Cancel does. Chrome tells of the move
// before it asks. Should the box come up all the same, Cancel is the user's to
// press, and the submitting goes on from there.
let aleGuard = null;    // { blocked } while a review is being submitted
let aleProbing = false;
let aleLeaving = false; // the review is in: nothing is left to lose

// Whether the page would ask before being left: its own handlers are asked.
function aleWouldAsk() {
  const e = document.createEvent('BeforeUnloadEvent');
  e.initEvent('beforeunload', false, true);
  aleProbing = true;
  try { window.dispatchEvent(e); } finally { aleProbing = false; }
  return e.defaultPrevented || !!e.returnValue;
}

window.navigation?.addEventListener('navigate', (e) => {
  if (!aleGuard || !e.cancelable || e.hashChange || e.destination?.sameDocument) return;
  if (!aleWouldAsk()) return;
  e.preventDefault();
  aleGuard.blocked = true;
});
window.addEventListener('beforeunload', (e) => {
  if (aleProbing) return;
  if (aleLeaving) e.stopImmediatePropagation();
  else if (aleGuard && aleWouldAsk()) aleGuard.blocked = true;
}, true);

// "Go to dashboard", shown once a review is in.
const aleDashboard = () => Array.from(document.querySelectorAll('button, a[href], [role="button"]'))
  .find((b) => isVisible(b) && !b.disabled && /^(go|return|back) to (the |my )?dashboard\b/i.test(buttonText(b).replace(/^[^a-z]+/i, ''))) || null;

// Home from a review that is in: that button, else "← Dashboard" at the top.
async function aleGoDashboard() {
  if (!isAlePage()) return { pressed: false };
  const b = await until(aleDashboard, { timeout: 1500 }) || document.querySelector('[data-do="back"]');
  if (!b) return { pressed: false };
  setTimeout(() => b.click(), 50); // the answer goes out before the page does
  return { pressed: oneLine(b.textContent) || true };
}

function aleState() {
  const ale = isAlePage();
  const all = ale ? aleIssues() : [];
  const pending = all.map((d, i) => ({ n: i + 1, lacks: aleLacks(d) })).filter((x) => x.lacks.length);
  const added = (ale ? aleAdded() : []).map((d, i) => ({ n: i + 1, lacks: aleAddedLacks(d) })).filter((x) => x.lacks.length);
  return {
    ale, url: location.href, ...(ale ? aleHead() : { task: null }),
    issues: all.length, done: all.length - pending.length, pending, addedPending: added,
    allDone: ale && all.length > 0 && !pending.length && !added.length
  };
}

// What the report offers to choose: each radio group, select, set of toggle
// buttons and checkbox, with its options by their wording.
function aleReportChoices(d) {
  const label = (x) => oneLine(x.closest('label')?.textContent
    || (x.id && d.querySelector(`label[for="${CSS.escape(x.id)}"]`)?.textContent) || x.getAttribute('aria-label')
    || (x.type === 'checkbox' && x.parentElement !== d && x.parentElement.textContent) || x.value);
  const out = [];
  const groups = new Map();
  for (const r of d.querySelectorAll('input[type="radio"]')) groups.set(r.name, [...(groups.get(r.name) || []), r]);
  for (const g of groups.values()) out.push({ made: g.some((r) => r.checked), options: g.map((r) => ({ text: label(r), pick: () => r.click(), on: () => r.checked })) });
  for (const s of d.querySelectorAll('select')) {
    out.push({
      made: !!s.value,
      options: Array.from(s.options).filter((o) => o.value).map((o) => ({ text: oneLine(o.textContent), pick: () => setDiscrete(s, o.value), on: () => s.value === o.value }))
    });
  }
  const toggles = Array.from(d.querySelectorAll('button[aria-pressed]'));
  if (toggles.length) {
    const on = (b) => b.getAttribute('aria-pressed') === 'true';
    out.push({ made: toggles.some(on), options: toggles.map((b) => ({ text: buttonText(b), pick: () => b.click(), on: () => on(b) })) });
  }
  for (const b of d.querySelectorAll('input[type="checkbox"]')) out.push({ box: b, made: b.checked, options: [{ text: label(b), pick: () => b.click(), on: () => b.checked }] });
  return out;
}

// Submit review opens "Quick check before submitting": the report, then "What
// should the authors do before using this task?" (Essential, Helpful or Hold),
// "Why this recommendation? If on hold, what should we check?", required since
// 2026-12-24 with any of them (12 characters at least), a box saying the reviewer is
// comfortable sharing the findings, and Confirm and submit. Known from the
// user's screenshots, not its markup, so each is found by its wording. The
// box is the reviewer's own statement: ticked only when `share` says so.
// Anything else the report asks leaves it open, with the reason.
const ALE_REASON = 12;
async function aleSubmit({ recommendation, reason = '', share = false } = {}) {
  const s = aleState();
  if (!s.allDone) throw new Error('Not every issue is answered yet.');
  if (!/^(essential|helpful|hold)$/i.test(recommendation || '')) throw new Error('The recommendation must be Essential, Helpful or Hold.');
  const holding = /^hold$/i.test(recommendation);
  const because = reason.trim();
  if (because.length < ALE_REASON) throw new Error(`The recommendation needs a reason of at least ${ALE_REASON} characters.`);
  await aleCheckDialog();
  const btn = document.querySelector('[data-do="submit"]');
  if (!btn || btn.disabled) throw new Error('Submit review cannot be pressed.');
  const toast = () => oneLine(document.querySelector('#toast')?.textContent);
  const report = () => document.querySelector('dialog[open]');
  const openReport = async () => {
    document.querySelector('[data-do="submit"]')?.click();
    if (!await until(report, { timeout: 8000 })) return false;
    await wait(600);
    return true;
  };
  if (!await openReport()) {
    return { submitted: false, why: 'Submit review was pressed, but no report was seen. Look at the page', toast: toast() };
  }
  const leave = (why) => ({ submitted: false, why, text: aleText(report()), html: report()?.outerHTML || null });

  const picker = () => Array.from(report()?.querySelectorAll('select') || [])
    .find((x) => Array.from(x.options).some((o) => /^hold\b/i.test(oneLine(o.textContent))));
  const option = () => Array.from(picker()?.options || [])
    .find((o) => oneLine(o.textContent).toLowerCase().startsWith(recommendation.toLowerCase()));
  const boxes = () => Array.from(report()?.querySelectorAll('textarea, input[type="text"], input:not([type])') || []).filter(isVisible);
  const box = () => boxes().find((x) => /what should we check|why this recommendation/.test(aleHint(x))) || (boxes().length === 1 ? boxes()[0] : null);
  const isShare = (x) => x.box && /comfortable sharing/i.test(x.options[0].text);
  const shareBox = () => aleReportChoices(report()).find(isShare);
  // With Hold the box is another: "Keep this report on hold until the concern
  // is resolved." It says what Hold does, so it is ticked with it.
  const holdBox = () => aleReportChoices(report()).find((x) => x.box && /keep this report on hold/i.test(x.options[0].text));
  const confirms = () => Array.from(report()?.querySelectorAll('button') || []).filter((b) => isVisible(b) && /^confirm and submit$/i.test(buttonText(b)));
  const ready = () => confirms().length === 1 && !confirms()[0].disabled && confirms()[0].getAttribute('aria-disabled') !== 'true';
  // What the page says is wrong, in its own words.
  const complaint = () => {
    const el = Array.from(report()?.querySelectorAll('p, small, div, span, [role="alert"]') || [])
      .find((x) => isVisible(x) && !x.querySelector('p, div, select, textarea, button') && /^(choose|please|explain|check|tick|select)\b.*\b(recommendation|hold|box|confirm\w*)\b/i.test(oneLine(x.textContent)));
    return el ? oneLine(el.textContent).slice(0, 200) : '';
  };
  const tick = async (get, again) => {
    if (again && get()?.made) { get().options[0].pick(); await wait(300); } // taken off, and put back
    if (get() && !get().made) get().options[0].pick();
    await wait(400);
    return !!get()?.made;
  };

  // The report filled in, top to bottom. `again`: every control is told of its
  // value once more, for a page that has not taken note of one; the text is
  // typed then, not pasted. Says what went wrong, or nothing.
  const fillIn = async (again) => {
    if (!option()) return `the report does not offer "${recommendation}"`;
    picker().scrollIntoView({ block: 'center' });
    if (again) nativeSet(picker(), '');
    setDiscrete(picker(), option().value);
    await wait(500);
    if (!report() || picker()?.value !== option()?.value) return `the report did not keep "${recommendation}"`;

    if (!await until(box, { timeout: 4000 })) return 'the box "Why this recommendation?" was not found';
    if (again) { await clearField(box(), 20); await typeInto(box(), because, 5); } else await pasteInto(box(), because, 50);
    await wait(400);
    if (box()?.value.trim() !== because) return 'the report did not keep "Why this recommendation?"';
    if (share) {
      if (!shareBox()) return 'the "comfortable sharing" box was not found';
      if (!await tick(shareBox, again)) return 'the report did not keep the "comfortable sharing" box';
    }
    if (holding && await until(holdBox, { timeout: 1500 }) && !await tick(holdBox, again)) {
      return 'the report did not keep the "Keep this report on hold" box';
    }
    const open = aleReportChoices(report()).find((x) => !x.made && !isShare(x));
    if (open) return `the report asks something only you can answer: "${open.options.map((o) => o.text).join(' / ').slice(0, 160)}"`;
    return null;
  };

  // Sent when the page has gone on from the task, offers the way to the
  // dashboard, or its notice says so. The report's own words prove nothing: a
  // finding may well say "submitted".
  const before = toast();
  const hadDashboard = !!aleDashboard();
  const sent = () => !isAlePage() || (!hadDashboard && !!aleDashboard())
    || (toast() !== before && /\bsubmitted\b/i.test(toast()) && !/\b(not|could|fail)/i.test(toast()));
  const askShare = () => (shareBox() && !shareBox().made ? '. It may want the "comfortable sharing" box ticked' : '');
  const saving = () => /\b(saving|unsaved|not saved)\b/i.test(document.querySelector('#saving')?.textContent || '');
  let why = '';
  let again = false; // the report was not taken as filled in
  let stayed = 0;    // times the page was kept from leaving
  const guard = aleGuard = { blocked: false };
  try {
    for (let round = 0; round < 4; round++) {
      const wrong = await fillIn(again);
      if (wrong) return leave(wrong);
      if (confirms().length !== 1) return leave('"Confirm and submit" was not found');
      // The page may take a moment to allow it, and to save.
      await until(() => !saving(), { timeout: 8000, step: 100 });
      if (!await until(ready, { timeout: 5000, step: 100 })) {
        why = `"Confirm and submit" stays greyed out${complaint() ? `; the page says: "${complaint()}"` : ''}${askShare()}`;
        if (again) return leave(why);
        again = true;
        continue;
      }
      guard.blocked = false;
      confirms()[0].click();
      // Greyed out after the press, it is on its way: up to a minute and a half.
      // Still pressable with something the page says is wrong, it was refused.
      let refused = 0;
      for (let look = 0; look < 180 && refused < 6 && !guard.blocked; look++) {
        if (await until(() => sent() || guard.blocked, { timeout: 500, step: 100 }) && sent()) {
          aleLeaving = true;
          return { submitted: true, stayed };
        }
        if (report()) await aleDialog(); // "Leave or continue?" on the way out
        refused = ready() && complaint() ? refused + 1 : 0;
      }
      if (guard.blocked) {
        // Kept on the page. Once it has settled, Submit review once more.
        why = 'the page kept trying to leave with something unsaved';
        if (++stayed > 2) return leave(why);
        await wait(1500);
        if (sent()) { aleLeaving = true; return { submitted: true, stayed }; }
        await until(() => !saving(), { timeout: 8000, step: 100 });
        if (report()) {
          Array.from(report().querySelectorAll('button')).find((b) => /^keep editing$/i.test(buttonText(b)))?.click();
          await until(() => !report(), { timeout: 3000 });
        }
        if (!report() && !await openReport()) return leave(`${why}, and Submit review did not open the report again`);
        continue;
      }
      if (!refused) {
        return leave(`Confirm and submit was pressed, but the page has not said the review went in${toast() ? ` (it says: ${toast()})` : ''}${askShare()}. Look at the page before pressing it again`);
      }
      why = `the page did not accept the report: "${complaint()}"${askShare()}`;
      if (again) return leave(why);
      again = true;
    }
    return leave(why);
  } finally {
    aleGuard = null;
  }
}

/* ---------- the task list ----------
   The dashboard's table, #tasks: a row per task with its number, name, review
   type, files, a status badge and a button. A review that has gone in says
   "Submitted · …" and offers only "View review". One there is work on says
   "Open" or "In progress", in the badge or on the button (the user's word; no
   such row has been seen). Opening one may load a new page, which ends any
   command still running, so each command here does one short step. */

const ALE_FREE = /^(open|in progress|available|claim(?!ed)|continue|resume|start)\b/i;
const aleBare = (el) => oneLine(el?.textContent).replace(/^[^\p{L}]+/u, '');

function aleRows() {
  return Array.from(document.querySelectorAll('#tasks tr')).map((tr) => {
    const go = Array.from(tr.querySelectorAll('a[href], button, [role="button"]')).filter((b) => isVisible(b)).at(-1) || null;
    const status = aleBare(tr.querySelector('.badge')) || aleBare(tr.children[3]);
    const action = aleBare(go);
    return {
      go,
      number: oneLine(tr.querySelector('small')?.textContent).match(/#\s*(\d+)/)?.[1] || go?.getAttribute('href')?.match(/\/review\/(\d+)/)?.[1] || null,
      task: oneLine(tr.querySelector('strong')?.textContent) || null,
      status,
      action,
      available: !!go && !go.disabled && go.getAttribute('aria-disabled') !== 'true'
        && !/^view\b/i.test(action) && !/^submitted\b/i.test(status) && (ALE_FREE.test(status) || ALE_FREE.test(action)),
      started: /^(in progress|continue|resume)\b/i.test(status) || /^(in progress|continue|resume)\b/i.test(action)
    };
  }).filter((r) => r.number || r.task);
}

function aleTasks({ html = false } = {}) {
  return {
    home: !isAlePage() && !!document.querySelector('#tasks'),
    rows: aleRows().map(({ go, ...r }) => r),
    toast: oneLine(document.querySelector('#toast')?.textContent),
    ...(html ? { html: document.body.outerHTML.slice(0, 400000) } : {})
  };
}

function aleOpenTask({ number, task }) {
  const row = aleRows().find((r) => r.available && (number ? r.number === number : r.task === task));
  if (!row) return { pressed: false };
  row.go.scrollIntoView({ block: 'center' });
  setTimeout(() => row.go.click(), 50);
  return { pressed: true };
}

// The prompt that opening a task may put up. It has not been seen, so one that
// asks something, or has no one clear button to go on, is left open.
function aleClaimPrompt() {
  const d = document.querySelector('dialog[open]');
  if (!d || !isVisible(d) || isAlePage()) return { open: false };
  if (aleReportChoices(d).some((c) => !c.made)) return { open: true, why: 'the claim prompt asks something only you can answer' };
  const go = Array.from(d.querySelectorAll('button')).filter((b) => isVisible(b) && !b.disabled
    && /^(yes|claim|start|open|confirm|continue)\b/i.test(buttonText(b)));
  if (go.length !== 1) return { open: true, why: 'it was not clear which button of the claim prompt to press' };
  setTimeout(() => go[0].click(), 50);
  return { open: true, pressed: buttonText(go[0]) };
}

/* ---------- registration ---------- */

PAGE_PROJECTS.ale = {
  detect: () => (isAlePage() ? 'its issues and task files' : null),
  read: readAle,
  apply: applyAle,
  commands: { state: async () => aleState(), seen: async () => aleSeen(aleHead(), '#materials'), image: aleImage, zip: aleZip, files: aleFiles, bytes: ({ url }) => aleBase64(url), submit: aleSubmit, tasks: async (a) => aleTasks(a), open: async (a) => aleOpenTask(a), claimPrompt: async () => aleClaimPrompt(), dialog: aleDialog, hold: async (a) => aleHold(a), dashboard: aleGoDashboard },
  ping: () => {
    const s = aleState();
    return { ale: s.ale ? { task: s.task, issues: s.issues, done: s.done } : null };
  }
};
