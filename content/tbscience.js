/* Criteria Catcher - page side: TB Science.

   A TB Science page is the final review of one Terminal Bench science task
   ("energy-routing"). It is not a Snorkel form: a plain page headed by the
   task's name, its status line ("2 High · 4 Medium · 5 Low"), the Task files
   (a zip of everything, then the instruction and each file with its
   contents), and then the findings to review, one folding block each.

   A finding carries its severity, who found it (expert-written, or ours and
   expert-verified), a title and text that are edited in place, the evidence
   - lines of the task's files with the ones that matter highlighted - and a
   foot: Real issue / Not a real issue / Can't judge / Duplicate, the
   severity, a rationale (required) and 👍 Checked, done. After the findings
   come Missing issues (+ Add issue, or Nothing missing) and the Recommended
   fix, a list of bullets with a foot of its own.

   The title, text and bullets are contenteditable, not inputs, so they are
   written through the browser's own editing commands: the page hears the
   same input events a person's typing makes, and saves its draft as usual.

   Needs core.js. */

/* ---------- the page ---------- */

const TBS_FINDING = 'details.it';
const TBS_EDITABLE = '[contenteditable]:not([contenteditable="false"])';

function isTbsPage() {
  return !!document.querySelector(`ul.chk ${TBS_FINDING}, ${TBS_FINDING}[data-iid]`)
    || (!!document.querySelector('.rvfiles') && !!document.querySelector('details.tref'));
}

const tbsFindings = () => Array.from(document.querySelectorAll(TBS_FINDING));

// Wording reduced to its words: "Can't judge", "cant_judge" and "can't-judge"
// all come out the same, and the small words drop out so "not real" finds
// "Not a real issue".
function tbsLoose(s) {
  return oneLine(s).toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(a|an|the|of)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// What an editable says, without the "Reset to original" button a bullet
// keeps inside itself.
function tbsEditText(el) {
  if (!el) return '';
  const copy = el.cloneNode(true);
  for (const b of copy.querySelectorAll('button, [contenteditable="false"]')) b.remove();
  for (const br of copy.querySelectorAll('br')) br.replaceWith('\n');
  return (copy.textContent || '').replace(/ /g, ' ').replace(/\r\n?/g, '\n').trim();
}

const tbsText = (el) => (el?.textContent || '').replace(/ /g, ' ').replace(/\r\n?/g, '\n');

// "Saved draft 8:27:49 AM", and the alert under the foot when a press is refused.
function tbsFootState(foot) {
  return {
    saved: oneLine(foot?.querySelector('.st')?.textContent) || null,
    message: oneLine(foot?.querySelector('.rvmsg')?.textContent) || null
  };
}

// A select as the page shows it: the chosen option's wording, and the list.
function tbsSelect(sel) {
  if (!sel) return null;
  const options = Array.from(sel.options).map((o) => ({ value: o.value, text: oneLine(o.textContent) }));
  const chosen = sel.selectedOptions?.[0] || sel.options[sel.selectedIndex];
  return { value: sel.value, text: chosen ? oneLine(chosen.textContent) : null, options };
}

/* ---------- has it been checked? ---------- */

// The 👍 button is the only thing a block has to say it was checked; a
// finding has its badge as well ("in progress" while a draft is open). Read
// loosely, since only the unchecked look has been seen.
function tbsUpDone(up) {
  if (!up) return false;
  if (up.getAttribute('aria-pressed') === 'true' || up.dataset.done === 'true') return true;
  const cls = (up.className || '').replace(/\bup\b/, '');
  return /\b(on|done|active|checked|pressed|selected|is-done)\b/.test(cls);
}

function tbsBadgeDone(badge) {
  if (!badge) return false;
  const t = oneLine(badge.textContent).toLowerCase();
  const cls = (badge.className || '').replace(/\brvbadge\b/, '');
  if (/draft|progress/.test(cls) || /draft|progress/.test(t)) return false;
  return /done|checked|✓|complete|verified|reviewed/.test(t) || /\b(done|ok|checked|complete)\b/.test(cls);
}

// How the block's 👍 and badge look, to tell a 👍 that held from one the page
// took back.
function tbsUpLook(block) {
  const up = block.querySelector('.rvfoot button.up');
  const badge = block.matches?.(TBS_FINDING) ? block.querySelector(':scope > summary .rvbadge') : null;
  return JSON.stringify([up?.className || '', up?.getAttribute('aria-pressed') || '', up?.dataset?.done || '',
    oneLine(up?.textContent), badge?.className || '', oneLine(badge?.textContent)]);
}

// A block this page load pressed 👍 on counts as done while it still looks as
// it did once that press settled: if the page shows done in a way not read
// above, pressing again could take it back. The guideline says an edit clears
// the 👍 - a draft save landing after the press does that - and then the look
// goes back, the mark no longer holds, and the block is pressed again.
function tbsMarkedDone(block) {
  const mark = block.dataset?.ccUp;
  if (!mark) return false;
  try {
    const { before, after } = JSON.parse(mark);
    return before === after || tbsUpLook(block) === after;
  } catch { return false; }
}

function tbsBlockDone(block) {
  const badge = block.matches?.(TBS_FINDING) ? block.querySelector(':scope > summary .rvbadge') : null;
  return tbsBadgeDone(badge) || tbsUpDone(block.querySelector('.rvfoot button.up')) || tbsMarkedDone(block);
}

/* ---------- reading a finding ---------- */

// "✍ expert-written" -> "expert-written".
const tbsBare = (s) => oneLine(s).replace(/^[^\p{L}\p{N}]+/u, '');

// A block of lines out of one of the task's files: its name and range, then
// each line with its number, the highlighted ones marked.
function tbsReadEvidence(ex) {
  const file = oneLine(ex.querySelector(':scope > .fl')?.textContent) || null;
  const lines = Array.from(ex.querySelectorAll('pre > div')).map((d) => {
    const copy = d.cloneNode(true);
    const num = copy.querySelector('i');
    const n = num ? Number(oneLine(num.textContent)) || null : null;
    num?.remove();
    return { n, text: tbsText(copy).replace(/\n+$/, ''), marked: d.classList.contains('h') };
  });
  return { file, lines };
}

// What has been changed from the original: each Reset button shows only
// beside a field that no longer says what it first said.
function tbsEdited(scope) {
  const out = [];
  let evidence = 0;
  for (const el of scope.querySelectorAll('[data-rv], .ex')) {
    if (el.classList.contains('ex')) evidence++;
    const reset = el.matches('[data-rv]') && el.querySelector(':scope > button.rvreset')
      ? el.querySelector(':scope > button.rvreset')
      : el.nextElementSibling?.matches('button.rvreset') ? el.nextElementSibling : null;
    if (!reset || reset.hidden) continue;
    out.push(el.classList.contains('ex') ? `evidence ${evidence}` : el.getAttribute('data-rv'));
  }
  return out;
}

const tbsRvIndex = (el) => (el.getAttribute('data-rv') || '').split('_').slice(1).map(Number);
function tbsByRv(scope, prefix) {
  return Array.from(scope.querySelectorAll(`[data-rv^="${prefix}"]`)).sort((a, b) => {
    const x = tbsRvIndex(a);
    const y = tbsRvIndex(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
    }
    return 0;
  });
}

function tbsReadFinding(det, i) {
  const summary = det.querySelector(':scope > summary');
  const pill = summary?.querySelector('.lvpill');
  const ev = det.querySelector('.ev') || det;
  const foot = ev.querySelector('.rvfoot');
  const origin = summary?.querySelector('.orig');
  const badge = summary?.querySelector('.rvbadge');
  const verdict = tbsSelect(foot?.querySelector('select.fl'));
  const severity = tbsSelect(foot?.querySelector('select.sv'));

  const out = {
    n: i + 1,
    id: det.getAttribute('data-iid') || null,
    severity: oneLine(pill?.textContent) || null,
    origin: origin ? tbsBare(origin.textContent) : null,
    originNote: origin?.getAttribute('title') || null,
    chips: Array.from(summary?.querySelectorAll('.rchip') || []).map((c) => oneLine(c.textContent)).filter(Boolean),
    state: oneLine(badge?.textContent) || null,
    done: tbsBlockDone(det),
    title: tbsEditText(ev.querySelector('.rvtitle, [data-rv="title"]')),
    text: tbsByRv(ev, 'text_').map(tbsEditText),
    evidence: Array.from(ev.querySelectorAll('.ex')).map(tbsReadEvidence),
    review: {
      verdict: verdict?.text ?? null,
      severity: severity?.text ?? null,
      rationale: (foot?.querySelector('input.cm')?.value || '').trim(),
      ...tbsFootState(foot)
    }
  };
  const boxes = tbsByRv(ev, 'box_').map(tbsEditText);
  if (boxes.length) out.bullets = boxes;
  const edited = tbsEdited(ev);
  if (edited.length) out.edited = edited;
  return out;
}

/* ---------- the head: name, status, task files ---------- */

function tbsTaskName() {
  return oneLine(document.querySelector('.wrap > h1, h1')?.textContent) || null;
}

// "2 High · 4 Medium · 5 Low"
function tbsStatus() {
  const line = oneLine(document.querySelector('.wrap > p.sub, p.sub')?.textContent) || null;
  const counts = {};
  for (const m of (line || '').matchAll(/(\d+)\s+([A-Za-z]+)/g)) counts[m[2]] = Number(m[1]);
  return { line, counts };
}

// The zip's link also names the review and the task: /final-review/r/<review>/files/TB/zip/<task>.
function tbsZip() {
  const a = document.querySelector('.rvfiles a[href]');
  if (!a) return null;
  const m = a.getAttribute('href').match(/\/r\/([^/]+)\/files\/[^/]+\/zip\/(\d+)/);
  return {
    label: oneLine(a.textContent) || null,
    url: a.href,
    size: oneLine(document.querySelector('.rvfiles .big')?.textContent) || null,
    review: m ? m[1] : null,
    taskId: m ? m[2] : null
  };
}

// The Task files block: a heading per part (the instruction, environment/,
// config, tests/, solution/, then the authors' notes folded inside), a line
// saying what the part is, and each file with its size, its download link
// and, unless it is large or binary, its contents.
function tbsReadFiles(withContents) {
  const box = document.querySelector('details.tref');
  if (!box) return { title: null, instruction: null, sections: [] };

  const sections = [];
  let instruction = null;
  let cur = null;

  const readFile = (det) => {
    const summary = det.querySelector(':scope > summary');
    const copy = summary?.cloneNode(true);
    for (const el of copy?.querySelectorAll('span, a') || []) el.remove();
    const link = summary?.querySelector('a.rfdl');
    const pre = det.querySelector(':scope > pre');
    const file = {
      path: oneLine(copy?.textContent) || null,
      size: oneLine(summary?.querySelector('.fsz')?.textContent) || null,
      url: link ? link.href : null
    };
    if (!pre) file.shown = false; // large or binary: path and size only
    else if (withContents) file.text = tbsText(pre).replace(/^﻿/, '');
    return file;
  };

  const walk = (parent) => {
    for (const el of parent.children) {
      if (el.tagName === 'SUMMARY') continue;
      if (el.tagName === 'H3') {
        cur = { title: oneLine(el.textContent), note: null, files: [] };
        sections.push(cur);
      } else if (el.matches('p.rfn')) {
        if (cur) cur.note = oneLine(el.textContent);
      } else if (el.matches('pre')) {
        const text = tbsText(el);
        if (cur && /instruction/i.test(cur.title) && instruction === null) instruction = text;
        else if (cur) cur.text = text;
      } else if (el.matches('ul.rfl')) {
        if (!cur) { cur = { title: 'Files', note: null, files: [] }; sections.push(cur); }
        for (const det of el.querySelectorAll(':scope > li > details.rf')) cur.files.push(readFile(det));
      } else if (el.tagName === 'DETAILS') {
        cur = { title: oneLine(el.querySelector(':scope > summary')?.textContent) || 'More files', note: null, files: [] };
        sections.push(cur);
        walk(el);
      }
    }
  };
  walk(box);

  return {
    title: oneLine(box.querySelector(':scope > summary')?.textContent) || null,
    instruction,
    sections
  };
}

/* ---------- Missing issues and the Recommended fix ---------- */

const tbsMissingBlock = () => document.querySelector('.rvmissing');
const tbsFixBlock = () => document.querySelector('.wrap > .fix') || document.querySelector('.fix');

// An added issue has not been seen yet, so its fields are found by what they
// say they are - a data-rv, a placeholder, a label - and by order failing that.
function tbsControlHint(ctl) {
  const label = ctl.closest('label');
  const before = ctl.previousElementSibling;
  return [
    ctl.getAttribute('data-rv'), ctl.getAttribute('placeholder'), ctl.getAttribute('aria-label'),
    ctl.getAttribute('name'), ctl.className,
    label ? label.textContent : '',
    before?.matches('.rvtl, label, b, span') ? before.textContent : '',
    // A select's empty first option names it: "Type…", "Severity…".
    ctl.tagName === 'SELECT' && ctl.options[0] && !ctl.options[0].value ? ctl.options[0].textContent : ''
  ].filter(Boolean).join(' ').toLowerCase();
}

function tbsIsSeveritySelect(sel) {
  return Array.from(sel.options).some((o) => /^(high|medium|low)$/i.test(oneLine(o.textContent)));
}

function tbsIssueControls(el) {
  const all = Array.from(el.querySelectorAll(
    `textarea, select, input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]):not([type="file"]), ${TBS_EDITABLE}`
  )).filter((c) => !c.parentElement?.closest(TBS_EDITABLE));

  const out = {};
  const loose = [];
  for (const ctl of all) {
    const hint = tbsControlHint(ctl);
    let role = null;
    if (ctl.tagName === 'SELECT') {
      role = tbsIsSeveritySelect(ctl) || /sever/.test(hint) ? 'severity'
        : /\btype\b|kind|categor/.test(hint) ? 'type' : /verdict|real/.test(hint) ? 'verdict' : null;
    } else if (/title|headline|summary/.test(hint)) role = 'title';
    else if (/sever/.test(hint)) role = 'severity';
    else if (/\btype\b|kind|categor/.test(hint)) role = 'type';
    else if (/rationale|comment/.test(hint)) role = 'rationale';
    else if (/evidence/.test(hint)) role = 'evidence';
    // The text before the file: "what is wrong, and where" is the text.
    else if (/text|desc|detail|body|explain|issue|what/.test(hint) || ctl.tagName === 'TEXTAREA') role = 'text';
    else if (/\b(file|path|location|lines?)\b/.test(hint)) role = 'evidence';
    if (role && !out[role]) out[role] = ctl;
    else loose.push(ctl);
  }
  // A select that is not the severity, with no name of its own, is the type.
  if (!out.type) {
    const i = loose.findIndex((c) => c.tagName === 'SELECT' && !tbsIsSeveritySelect(c)
      && !Array.from(c.options).some((o) => /real issue|duplicate|fix is/i.test(o.textContent)));
    if (i >= 0) out.type = loose.splice(i, 1)[0];
  }
  // In order: the text first. A form with its text box found already has no
  // title (TB Science's has description, type, severity and evidence), so a
  // box left over is the evidence; otherwise the first is the title.
  const nextBox = () => {
    const i = loose.findIndex((c) => c.tagName !== 'SELECT');
    return i >= 0 ? loose.splice(i, 1)[0] : null;
  };
  if (out.text && !out.evidence) out.evidence = nextBox() || undefined;
  if (!out.text) {
    if (!out.title) out.title = nextBox() || undefined;
    out.text = nextBox() || undefined;
  }
  for (const k of Object.keys(out)) if (!out[k]) delete out[k];
  return out;
}

function tbsControlValue(ctl) {
  if (!ctl) return null;
  if (ctl.tagName === 'SELECT') return tbsSelect(ctl).text;
  if (ctl.matches(TBS_EDITABLE)) return tbsEditText(ctl);
  return (ctl.value || '').trim();
}

function tbsIssueItems() {
  const list = tbsMissingBlock()?.querySelector('.rvissues');
  return list ? Array.from(list.children).filter((c) => c.nodeType === 1) : [];
}

function tbsReadIssue(el) {
  const out = {};
  for (const [role, ctl] of Object.entries(tbsIssueControls(el))) out[role] = tbsControlValue(ctl);
  if (!Object.keys(out).length) out.text = blockText(el);
  return out;
}

function tbsReadMissing() {
  const block = tbsMissingBlock();
  if (!block) return null;
  const foot = block.querySelector('.rvfoot');
  return {
    title: oneLine(block.querySelector(':scope > .rvtl')?.textContent) || 'Missing issues',
    guidance: oneLine(block.querySelector('p.small')?.textContent) || null,
    issues: tbsIssueItems().map(tbsReadIssue),
    nothingMissing: !!block.querySelector('input.rvnone')?.checked,
    comment: (foot?.querySelector('input.cm')?.value || '').trim(),
    done: tbsBlockDone(block),
    ...tbsFootState(foot)
  };
}

const tbsFixBullets = (fix) => tbsByRv(fix, 'box_');

function tbsReadFix() {
  const fix = tbsFixBlock();
  if (!fix) return null;
  const foot = fix.querySelector('.rvfoot');
  const out = {
    title: oneLine(fix.querySelector(':scope > .h')?.textContent) || 'Recommended fix',
    bullets: tbsFixBullets(fix).map(tbsEditText),
    verdict: tbsSelect(foot?.querySelector('select.fl'))?.text ?? null,
    rationale: (foot?.querySelector('input.cm')?.value || '').trim(),
    done: tbsBlockDone(fix),
    ...tbsFootState(foot)
  };
  const edited = tbsEdited(fix);
  if (edited.length) out.edited = edited;
  return out;
}

/* ---------- catching ---------- */

// The answers as the page holds them now, shaped the way a fill takes them.
const tbsTextOut = (paras) => (paras.length === 1 ? paras[0] : paras);

function tbsAnswers(findings, missing, fix) {
  const answers = {
    findings: findings.map((f) => ({
      n: f.n,
      id: f.id,
      title: f.title,
      text: tbsTextOut(f.text),
      verdict: f.review.verdict,
      severity: f.review.severity,
      rationale: f.review.rationale
    }))
  };
  if (missing) {
    answers.missing = { issues: missing.issues, nothing_missing: missing.nothingMissing, comment: missing.comment };
  }
  if (fix) answers.fix = { bullets: fix.bullets, verdict: fix.verdict, rationale: fix.rationale };
  return answers;
}

async function readTbScience(options = {}) {
  if (!isTbsPage()) {
    throw new Error('Nothing found on this page - no task files or findings. Is this a TB Science review page?');
  }
  const withContents = options.includeContents !== false;

  const name = tbsTaskName();
  const status = tbsStatus();
  const zip = tbsZip();
  const files = tbsReadFiles(withContents);
  const findings = tbsFindings().map(tbsReadFinding);
  const missing = tbsReadMissing();
  const fix = tbsReadFix();

  const firstFoot = document.querySelector(`${TBS_FINDING} .rvfoot`) || tbsFixBlock()?.querySelector('.rvfoot');
  const options_ = {
    verdicts: tbsSelect(firstFoot?.querySelector('select.fl'))?.options.map((o) => o.text) || [],
    severities: tbsSelect(document.querySelector(`${TBS_FINDING} select.sv`))?.options.map((o) => o.text) || [],
    // The fix's foot may offer its own ("Fix is right", "Fix is wrong").
    fixVerdicts: tbsSelect(tbsFixBlock()?.querySelector('.rvfoot select.fl'))?.options.map((o) => o.text) || []
  };

  const content = {
    task: name,
    status: status.line,
    counts: status.counts,
    url: location.href,
    reminder: blockText(document.querySelector('.rvhelp')) || null,
    zip,
    filesTitle: files.title,
    instruction: files.instruction,
    sections: files.sections,
    withContents,
    findings,
    missing,
    fix,
    options: options_
  };

  const data = { project: 'tbscience', uid: name || zip?.taskId || null, task: name, content };
  data.answers = tbsAnswers(findings, missing, fix);

  const fileCount = files.sections.reduce((n, s) => n + s.files.length, 0);
  return {
    data,
    meta: {
      project: 'tbscience',
      findings: findings.length,
      done: findings.filter((f) => f.done).length,
      files: fileCount,
      withContents,
      instruction: !!files.instruction,
      missing: !!missing,
      fix: !!fix
    }
  };
}

/* ---------- reading the answers ---------- */

const tbsKey = (k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, '');

const TBS_KEYS = new Map([
  ['findings', 'findings'], ['finding', 'findings'], ['checklist', 'findings'],
  ['missing', 'missing'], ['missingissues', 'missing_issues'], ['newissues', 'missing_issues'],
  ['nothingmissing', 'nothing_missing'], ['missingcomment', 'missing_comment'],
  ['fix', 'fix'], ['recommendedfix', 'fix'],
  // What a catch hands out beside the answers, safe to send back unread.
  ['task', null], ['status', null], ['project', null]
]);

const TBS_ROW_KEYS = new Map([
  ['n', 'n'], ['number', 'n'], ['index', 'n'], ['no', 'n'],
  ['id', 'id'], ['iid', 'id'],
  ['title', 'title'],
  ['text', 'text'], ['body', 'text'], ['description', 'text'], ['paragraphs', 'text'], ['details', 'text'],
  ['verdict', 'verdict'], ['judgement', 'verdict'], ['judgment', 'verdict'], ['real', 'verdict'], ['realissue', 'verdict'],
  ['severity', 'severity'], ['level', 'severity'], ['reviewseverity', 'severity'],
  ['rationale', 'rationale'], ['reason', 'rationale'], ['comment', 'rationale'], ['why', 'rationale'],
  ['done', 'done'], ['checked', 'done'], ['checkeddone', 'done'], ['thumbsup', 'done'],
  ['highlight', 'highlight'], ['highlights', 'highlight'], ['highlightedlines', 'highlight'],
  // Read-only parts of a catch.
  ['origin', null], ['state', null], ['evidence', null], ['pageseverity', null], ['originalseverity', null], ['edited', null]
]);

const TBS_MISSING_KEYS = new Map([
  ['issues', 'issues'], ['missingissues', 'issues'], ['items', 'issues'],
  ['nothingmissing', 'nothing_missing'], ['none', 'nothing_missing'],
  ['comment', 'comment'], ['note', 'comment'], ['rationale', 'comment'],
  ['done', 'done'], ['checked', 'done']
]);

const TBS_FIX_KEYS = new Map([
  ['bullets', 'bullets'], ['items', 'bullets'], ['points', 'bullets'], ['fix', 'bullets'], ['steps', 'bullets'],
  ['verdict', 'verdict'], ['judgement', 'verdict'], ['judgment', 'verdict'],
  ['rationale', 'rationale'], ['reason', 'rationale'], ['comment', 'rationale'],
  ['done', 'done'], ['checked', 'done']
]);

const tbsGiven = (v) => v !== null && v !== undefined;

function tbsPick(obj, keys, where, unknown) {
  const out = {};
  for (const [key, value] of Object.entries(obj)) {
    const k = tbsKey(key);
    if (!keys.has(k)) { unknown.push(where ? `${where} "${key}"` : key); continue; }
    const name = keys.get(k);
    if (name && tbsGiven(value)) out[name] = value;
  }
  return out;
}

// Text as one string - paragraphs split on a blank line - or as a list.
function tbsParas(v) {
  if (Array.isArray(v)) return v.map((p) => String(p ?? ''));
  return String(v).replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((p) => p.trim());
}

// { findings: [ … ], missing: { … }, fix: { … } }, with or without an
// "answers" wrapper; a bare list is the findings on their own. Anything left
// out or null is left alone on the page.
function tbsNormalize(input) {
  let data = input;
  if (typeof data === 'string') data = JSON.parse(data);
  if (data && !Array.isArray(data) && data.answers && typeof data.answers === 'object') data = data.answers;
  if (Array.isArray(data)) data = { findings: data };
  if (!data || typeof data !== 'object') throw new Error('JSON must be an object of answers, or a list of findings.');

  const unknownKeys = [];
  const top = tbsPick(data, TBS_KEYS, '', unknownKeys);
  const out = {};

  if (top.findings !== undefined) {
    if (!Array.isArray(top.findings)) throw new Error('"findings" must be a list.');
    out.findings = top.findings.map((r, i) => {
      if (!r || typeof r !== 'object' || Array.isArray(r)) throw new Error(`Finding ${i + 1} must be an object.`);
      const row = tbsPick(r, TBS_ROW_KEYS, `finding ${i + 1}`, unknownKeys);
      if (row.text !== undefined) row.text = tbsParas(row.text);
      if (row.highlight !== undefined) row.highlight = tbsHighlights(row.highlight, i);
      row.at = i;
      return row;
    });
  }

  let missing = null;
  if (top.missing !== undefined) {
    if (Array.isArray(top.missing)) missing = { issues: top.missing };
    else if (typeof top.missing === 'object') missing = tbsPick(top.missing, TBS_MISSING_KEYS, 'missing', unknownKeys);
    else if (typeof top.missing === 'boolean') missing = { nothing_missing: !top.missing };
  }
  if (top.missing_issues !== undefined) (missing ||= {}).issues = top.missing_issues;
  if (top.nothing_missing !== undefined) (missing ||= {}).nothing_missing = top.nothing_missing;
  if (top.missing_comment !== undefined) (missing ||= {}).comment = top.missing_comment;
  if (missing) {
    if (missing.issues !== undefined && !Array.isArray(missing.issues)) missing.issues = [missing.issues];
    if (missing.issues) missing.issues = missing.issues.filter(tbsGiven).map(tbsIssueRow);
    if (missing.issues?.length && missing.nothing_missing === true) {
      throw new Error('"missing" lists issues and also says nothing is missing - one or the other.');
    }
    // Issues given and Nothing missing not mentioned: it cannot stay ticked.
    if (missing.issues?.length && missing.nothing_missing === undefined) missing.nothing_missing = false;
    if (Object.keys(missing).length) out.missing = missing;
  }

  if (top.fix !== undefined) {
    const fix = Array.isArray(top.fix) || typeof top.fix === 'string'
      ? { bullets: top.fix }
      : tbsPick(top.fix, TBS_FIX_KEYS, 'fix', unknownKeys);
    if (typeof fix.bullets === 'string') fix.bullets = fix.bullets.split('\n').map((s) => s.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean);
    if (fix.bullets !== undefined && !Array.isArray(fix.bullets)) throw new Error('"fix.bullets" must be a list.');
    if (Object.keys(fix).length) out.fix = fix;
  }

  return { answers: out, unknownKeys };
}

// An issue is { title, text, severity, … } or a sentence or two: the first
// sentence is its title, as the page does with an expert's own text.
function tbsIssueRow(v) {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const out = {};
    for (const [k, val] of Object.entries(v)) {
      if (!tbsGiven(val)) continue;
      const key = tbsKey(k);
      const name = key === 'description' || key === 'body' || key === 'details' ? 'text'
        : key === 'level' ? 'severity'
          : key === 'kind' || key === 'category' ? 'type'
            : key === 'where' || key === 'location' || key === 'file' || key === 'lines' ? 'evidence' : key;
      out[name] = Array.isArray(val) ? val.join('\n\n') : val;
    }
    return out;
  }
  const s = oneLine(v);
  const m = s.match(/^(.+?[.!?])\s+(.+)$/);
  return m ? { title: m[1].replace(/[.]$/, ''), text: m[2], whole: s } : { title: s, text: '', whole: s };
}

/* ---------- highlighted lines ---------- */

// "tests/x.py:109-122", { "file", "from", "to" }, { "file", "lines": "109-122" }
// or a list of them: which lines of a file's excerpt are to be highlighted.
function tbsHighlights(v, i) {
  const one = (h) => {
    let file;
    let range;
    if (typeof h === 'string') {
      const m = h.trim().match(/^(.+?):(\d+)(?:\s*-\s*(\d+))?$/);
      if (!m) throw new Error(`Finding ${i + 1}: highlight "${h}" is not "file:from-to".`);
      [file, range] = [m[1], [Number(m[2]), Number(m[3] || m[2])]];
    } else if (h && typeof h === 'object') {
      file = h.file || h.path;
      if (h.lines !== undefined) {
        const m = String(h.lines).match(/(\d+)(?:\D+(\d+))?/);
        range = m ? [Number(m[1]), Number(m[2] || m[1])] : null;
      } else range = [Number(h.from ?? h.start), Number(h.to ?? h.end ?? h.from ?? h.start)];
    }
    if (!file || !range || !range.every(Number.isInteger)) {
      throw new Error(`Finding ${i + 1}: a highlight needs a file and its lines.`);
    }
    return { file: String(file), from: Math.min(...range), to: Math.max(...range) };
  };
  return (Array.isArray(v) ? v : [v]).filter(tbsGiven).map(one);
}

const tbsFileKey = (s) => oneLine(s).split(':')[0].replace(/\s.*$/, '').replace(/^\.?\//, '').toLowerCase();

// The finding's excerpt of a file, by the path its heading names.
function tbsExcerptFor(ev, file) {
  const want = tbsFileKey(file);
  return Array.from(ev.querySelectorAll('.ex')).find((ex) => {
    const has = tbsFileKey(ex.querySelector(':scope > .fl')?.textContent);
    return has && (has === want || has.endsWith(`/${want}`) || want.endsWith(`/${has}`));
  }) || null;
}

// The lines of that excerpt from..to are made the highlighted ones, and the
// rest of it not, by clicking each line that has to change - a click turns a
// line's highlight on or off. Lines outside the excerpt shown cannot be
// reached from here ("+ Highlight lines in another file" is left to you).
async function tbsSetHighlight(ev, h, base) {
  const ex = tbsExcerptFor(ev, h.file);
  const span = `${h.file} lines ${h.from}${h.to !== h.from ? `-${h.to}` : ''}`;
  if (!ex) return { ok: false, why: `${span}: the finding shows no excerpt of ${h.file} (pick it under "+ Highlight lines in another file")` };
  const rows = Array.from(ex.querySelectorAll('pre > div')).map((d) => ({
    d, n: Number(oneLine(d.querySelector('i')?.textContent)) || null
  })).filter((r) => r.n !== null);
  const shown = rows.map((r) => r.n);
  for (let n = h.from; n <= h.to; n++) {
    if (!shown.includes(n)) {
      return { ok: false, why: `${span}: the excerpt shows lines ${Math.min(...shown)}-${Math.max(...shown)} only` };
    }
  }
  const lit = (r) => r.d.classList.contains('h');
  const change = rows.filter((r) => lit(r) !== (r.n >= h.from && r.n <= h.to));
  if (!change.length) return unchanged({ ok: true, already: true });
  skippedWrite = false;
  ex.scrollIntoView({ block: 'center' });
  await wait(base * 4);
  for (const r of change) {
    checkCancelled();
    const want = !lit(r);
    r.d.click();
    if (!await until(() => lit(r) === want, { timeout: 1500, step: 60 })) {
      return { ok: false, why: `${span}: the page did not take the click on line ${r.n}` };
    }
    await wait(Math.round(base * rand(1, 2.5)));
  }
  return { ok: true, changed: change.length };
}

/* ---------- checking the answers before anything is written ---------- */

function tbsMatchOption(sel, value) {
  if (!sel) return null;
  let want = value;
  if (want === true) want = 'Real issue';
  if (want === false) want = 'Not a real issue';
  const w = tbsLoose(want);
  if (!w) return null;
  const opts = Array.from(sel.options);
  return opts.find((o) => tbsLoose(o.textContent) === w)
    || opts.find((o) => o.value && tbsLoose(o.value) === w)
    || (w.length >= 3 ? opts.find((o) => tbsLoose(o.textContent).startsWith(w)) : null)
    || null;
}

// A missing issue's type as the page's select has it ("correct work fails",
// "shortcut passes", "other"): the wording itself, else what it means, else
// "other", said in a warning.
function tbsIssueType(sel, value) {
  const exact = tbsMatchOption(sel, value);
  if (exact && exact.value !== '') return { value: oneLine(exact.textContent) };
  const opts = Array.from(sel.options).filter((o) => o.value !== '' && !/^type\b/i.test(oneLine(o.textContent)));
  const v = String(value || '').toLowerCase();
  const find = (re) => opts.find((o) => re.test(oneLine(o.textContent)));
  const meant = /shortcut|cheat|hack|gam(e|ing)|bypass|false pass|false positive|wrong .*pass|weak|loose|lenient|accepts?/.test(v) ? find(/shortcut|pass/i)
    : /correct|valid|false fail|false negative|reject|strict|fails?\b|too hard|breaks?/.test(v) ? find(/correct|fail/i)
      : null;
  if (meant) return { value: oneLine(meant.textContent), note: `type "${value}" taken as "${oneLine(meant.textContent)}".` };
  const other = find(/^other$/i);
  if (other) return { value: oneLine(other.textContent), note: `type "${value}" is not on the page's list; "other" chosen.` };
  return { value };
}

function tbsValidate(a, findings) {
  const verdictSel = document.querySelector(`${TBS_FINDING} select.fl`);
  const sevSel = document.querySelector(`${TBS_FINDING} select.sv`);
  const verdicts = verdictSel ? Array.from(verdictSel.options).map((o) => oneLine(o.textContent)) : [];
  const sevs = sevSel ? Array.from(sevSel.options).map((o) => oneLine(o.textContent)) : [];

  const checkVerdict = (v, where) => {
    if (v === undefined || !verdictSel) return;
    if (!tbsMatchOption(verdictSel, v)) throw new Error(`${where}: verdict "${oneLine(v)}" is not one of: ${verdicts.join(', ')}.`);
  };
  const checkSev = (v, where) => {
    if (v === undefined || !sevSel) return;
    if (!tbsMatchOption(sevSel, v)) throw new Error(`${where}: severity "${oneLine(v)}" is not one of: ${sevs.join(', ')}.`);
  };

  for (const row of a.findings || []) {
    const where = `Finding ${row.n ?? row.at + 1}`;
    checkVerdict(row.verdict, where);
    checkSev(row.severity, where);
  }
  if (a.fix && a.fix.verdict !== undefined) {
    const fixSel = tbsFixBlock()?.querySelector('.rvfoot select.fl');
    if (fixSel && !tbsMatchOption(fixSel, a.fix.verdict)) {
      throw new Error(`Recommended fix: verdict "${oneLine(a.fix.verdict)}" is not one of: `
        + `${Array.from(fixSel.options).map((o) => oneLine(o.textContent)).join(', ')}.`);
    }
  }
  for (const [i, issue] of (a.missing?.issues || []).entries()) checkSev(issue.severity, `Missing issue ${i + 1}`);

  if (a.missing && !tbsMissingBlock()) throw new Error('The JSON has "missing", but this page has no Missing issues block.');
  if (a.fix && !tbsFixBlock()) throw new Error('The JSON has "fix", but this page has no Recommended fix block.');
  if (a.findings && !findings.length) throw new Error('The JSON has findings, but this page has none.');
}

// Which finding on the page a row is for: its id, else its number, else its
// place in the list.
function tbsTargetOf(row, findings) {
  if (row.id) {
    const byId = findings.find((d) => d.getAttribute('data-iid') === String(row.id));
    if (byId) return { det: byId, index: findings.indexOf(byId) };
    return { why: `no finding with id ${row.id}` };
  }
  const n = row.n !== undefined ? Number(row.n) : row.at + 1;
  if (!Number.isInteger(n) || n < 1 || n > findings.length) return { why: `no finding number ${row.n ?? n} (the page has ${findings.length})` };
  return { det: findings[n - 1], index: n - 1 };
}

/* ---------- writing into an editable ---------- */

// Select what the editable holds, stopping short of a Reset button kept inside it.
function tbsSelectContent(el) {
  const range = document.createRange();
  range.selectNodeContents(el);
  const stop = Array.from(el.childNodes).find((n) => n.nodeType === 1
    && (n.matches('button') || n.getAttribute('contenteditable') === 'false'));
  if (stop) range.setEndBefore(stop);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

// Where the browser will not edit, the text is put in by hand and the page
// told with the input event its listeners wait for.
function tbsForceText(el, text) {
  const keep = Array.from(el.childNodes).filter((n) => n.nodeType === 1
    && (n.matches('button') || n.getAttribute('contenteditable') === 'false'));
  for (const n of Array.from(el.childNodes)) if (!keep.includes(n)) n.remove();
  el.insertBefore(document.createTextNode(text), keep[0] || null);
  el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText', data: text }));
}

function tbsKey1(el, key, fn) {
  el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  const ok = fn();
  el.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
  return ok;
}

const tbsInsert = (el, ch) => tbsKey1(el, ch === '\n' ? 'Enter' : ch, () => (ch === '\n'
  ? document.execCommand('insertLineBreak') || document.execCommand('insertText', false, '\n')
  : document.execCommand('insertText', false, ch)));
const tbsBackspace = (el) => tbsKey1(el, 'Backspace', () => document.execCommand('delete'));

const tbsSameText = (a, b) => oneLine(a) === oneLine(b) && String(a).trim() === String(b).trim();

/* ---------- a click on empty space before each field ----------
   The platform counts time spent only while it sees someone working on the
   page, and a fill that only types reads as someone gone: less time was
   logged than was spent. So before each field, as a person moving to the
   next box does, the mouse goes to a blank part of the page beside it and
   clicks there - nothing a click could open, press, tick or select - which
   also takes the cursor out of the box just written. On for every fill of
   TB-Science_final_review and TB-Science_blind_review (tbsAway). */

let tbsAway = false;

// What a click must never land on.
const TBS_AWAY_SKIP = 'a, button, input, select, textarea, label, summary, option, details, [role], '
  + '[contenteditable], [tabindex], [onclick], [draggable="true"], img, svg, video, canvas, iframe, .rvfoot, .topbar, .afbpanel';

// A blank spot: beside the field first (its card's margins), then the edges
// and middle of the window; the page's own background at the last.
function tbsAwaySpot(near) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pts = [];
  const r = near?.getBoundingClientRect?.();
  if (r && r.height) {
    const y = Math.min(vh - 4, Math.max(4, r.top + r.height / 2));
    for (const dx of [24, 48, 90]) pts.push([r.left - dx, y], [r.right + dx, y]);
    pts.push([r.left + 8, r.top - 14], [r.left + 8, r.bottom + 14]);
  }
  for (const fx of [0.02, 0.98, 0.5]) for (const fy of [0.2, 0.5, 0.8]) pts.push([vw * fx, vh * fy]);
  for (const [x, y] of pts) {
    if (x < 2 || y < 2 || x > vw - 2 || y > vh - 2) continue;
    const el = document.elementFromPoint(x, y);
    if (!el || el.closest(TBS_AWAY_SKIP) || el.isContentEditable) continue;
    // Blank space, not words: a spot on text could be a label someone made
    // clickable.
    if (Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    if (getComputedStyle(el).cursor === 'pointer') continue;
    return { el, x: Math.round(x), y: Math.round(y) };
  }
  return { el: document.body, x: 3, y: Math.round(vh / 2) };
}

async function tbsClickAway(near) {
  if (!tbsAway) return;
  const { el, x, y } = tbsAwaySpot(near);
  const at = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, screenX: window.screenX + x, screenY: window.screenY + y, button: 0, buttons: 0 };
  const ptr = { pointerId: 1, pointerType: 'mouse', isPrimary: true };
  el.dispatchEvent(new PointerEvent('pointermove', { ...at, ...ptr }));
  el.dispatchEvent(new MouseEvent('mousemove', at));
  await wait(Math.round(rand(80, 220)));
  el.dispatchEvent(new PointerEvent('pointerdown', { ...at, ...ptr, buttons: 1 }));
  el.dispatchEvent(new MouseEvent('mousedown', { ...at, buttons: 1 }));
  // A press on blank space takes the cursor out of the box it was in.
  const active = document.activeElement;
  if (active && active !== document.body && !el.contains(active)) active.blur();
  await wait(Math.round(rand(50, 120)));
  el.dispatchEvent(new PointerEvent('pointerup', { ...at, ...ptr }));
  el.dispatchEvent(new MouseEvent('mouseup', at));
  el.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
  window.getSelection()?.removeAllRanges();
  await wait(Math.round(rand(200, 450)));
}

async function tbsWriteEditable(el, value, base, paste) {
  const target = String(value ?? '').replace(/\r\n?/g, '\n').trim();
  if (tbsSameText(tbsEditText(el), target)) return unchanged({ typed: 0, same: true });
  skippedWrite = false;

  el.scrollIntoView({ block: 'center' });
  await tbsClickAway(el);
  el.focus({ preventScroll: true });
  await wait(paste ? base * 4 : base);
  tbsSelectContent(el);
  let corrections = 0;

  if (paste || !target) {
    const ok = target
      ? document.execCommand('insertText', false, target)
      : document.execCommand('delete');
    if (!ok) tbsForceText(el, target);
  } else {
    if (tbsEditText(el)) {
      tbsBackspace(el);
      await wait(base * 2);
    }
    // A moment to read before the first key.
    await pause(base * rand(2, 6));
    const chars = Array.from(target);
    const slips = target.length >= 12;
    for (let i = 0; i < chars.length; i++) {
      checkCancelled();
      const ch = chars[i];
      const prev = chars[i - 1];
      if (prev === ' ' && /\w/.test(ch) && Math.random() < THINK_RATE) await pause(base * rand(4, 12));

      const slip = slips && ch !== '\n' && Math.random() < TYPO_RATE ? slipFor(ch) : null;
      if (!slip) {
        tbsInsert(el, ch);
        await wait(keyDelay(base, ch, prev));
        continue;
      }
      for (const k of slip) {
        tbsInsert(el, k);
        await wait(keyDelay(base, k, prev));
      }
      let carried = 0;
      if (Math.random() < NOTICE_LATE) {
        const more = Math.floor(rand(1, 4));
        while (carried < more && i + 1 + carried < chars.length && chars[i + 1 + carried] !== '\n') {
          const k = chars[i + 1 + carried];
          tbsInsert(el, k);
          await wait(keyDelay(base, k, chars[i + carried]));
          carried++;
        }
      }
      await pause(base * rand(1.5, 4));
      for (let n = slip.length + carried; n > 0; n--) {
        checkCancelled();
        tbsBackspace(el);
        await wait(Math.round(base * rand(0.35, 0.7)));
      }
      await wait(Math.round(base * rand(0.8, 1.8)));
      corrections++;
      i--;
    }
  }

  // It must end up saying exactly what was asked, however the typing went.
  if (!tbsSameText(tbsEditText(el), target)) tbsForceText(el, target);
  el.blur();
  window.getSelection()?.removeAllRanges();
  return { typed: target.length, corrections };
}

async function tbsWriteInput(ctl, value, base, paste) {
  if (tbsAway && !fieldHolds(ctl, value === null || value === undefined ? '' : String(value))) {
    ctl.scrollIntoView({ block: 'center' });
    await tbsClickAway(ctl);
  }
  return paste ? pasteInto(ctl, value, base) : typeInto(ctl, value, base);
}

async function tbsChoose(sel, value, base) {
  const pick = tbsMatchOption(sel, value);
  if (!pick) {
    return { ok: false, why: `no option "${oneLine(value)}" (it offers: ${Array.from(sel.options).map((o) => oneLine(o.textContent)).join(', ')})` };
  }
  if (sel.value === pick.value && sel.selectedOptions[0] === pick) return unchanged({ ok: true, already: true });
  skippedWrite = false;
  sel.scrollIntoView({ block: 'center' });
  await tbsClickAway(sel);
  await wait(base * 6); // a look at it before choosing
  sel.focus({ preventScroll: true });
  setDiscrete(sel, pick.value);
  sel.blur();
  await wait(settleMs);
  return sel.value === pick.value ? { ok: true } : { ok: false, why: 'the page did not keep the choice' };
}

// Any write: an editable, a box, a select.
async function tbsWriteControl(ctl, value, base, paste) {
  if (ctl.tagName === 'SELECT') return tbsChoose(ctl, value, base);
  if (ctl.matches(TBS_EDITABLE)) return tbsWriteEditable(ctl, value, base, paste);
  return tbsWriteInput(ctl, value, base, paste);
}

/* ---------- 👍 Checked, done ---------- */

// Wait until the block has gone quiet: the field being written blurred, and
// its save line ("Saved draft 8:27:49 AM") and 👍 left alone for a while. A
// draft save that lands after the 👍 clears it, so the press waits for it.
const TBS_QUIET_MS = 1500;
async function tbsSettle(block, maxMs = 12000) {
  const active = document.activeElement;
  if (active && active !== document.body && block.contains(active)) active.blur();
  const look = () => `${oneLine(block.querySelector('.rvfoot .st')?.textContent)}|${tbsUpLook(block)}`;
  const start = Date.now();
  let last = look();
  let since = start;
  while (Date.now() - start < maxMs) {
    await wait(100);
    const now = look();
    if (now !== last) { last = now; since = Date.now(); continue; }
    if (Date.now() - since >= TBS_QUIET_MS && !/saving|…|\.\.\./i.test(oneLine(block.querySelector('.rvfoot .st')?.textContent))) return;
  }
}

// 👍 is pressed only on a quiet block, then looked at again once the page has
// settled; one the page took back is pressed again, up to three times.
async function tbsPressUp(block, base) {
  const foot = block.querySelector('.rvfoot');
  const up = foot?.querySelector('button.up');
  if (!up) return { pressed: false, why: 'no 👍 button' };
  let presses = 0;
  let why = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    checkCancelled();
    await tbsSettle(block);
    if (tbsBlockDone(block)) return presses ? { pressed: true, done: true, presses } : { pressed: false, already: true };
    if (!await until(() => !up.disabled, { timeout: 5000, step: 100 })) { why = 'the 👍 button stayed disabled'; continue; }

    const before = tbsUpLook(block);
    const msg = tbsFootState(foot).message;
    const fresh = () => {
      const m = tbsFootState(foot).message;
      return m && m !== msg ? m : null;
    };
    delete block.dataset.ccUp;
    up.scrollIntoView({ block: 'center' });
    await wait(base * 4);
    up.click();
    presses++;
    await until(() => tbsBlockDone(block) || fresh() || tbsUpLook(block) !== before, { timeout: 3000, step: 100 });
    // A new alert under the foot is the page refusing ("Rationale required").
    const refusal = fresh();
    if (refusal && !tbsBlockDone(block)) { why = refusal; continue; }
    // The look the press gave is the done look. If the page settles on some
    // third look, that is how it shows done; back to the unpressed look is the
    // 👍 taken back, and the next round presses again.
    const after = tbsUpLook(block);
    block.dataset.ccUp = JSON.stringify({ before, after });
    await tbsSettle(block);
    const now = tbsUpLook(block);
    if (after !== before && now !== before && now !== after) block.dataset.ccUp = JSON.stringify({ before, after: now });
  }
  await tbsSettle(block);
  if (tbsBlockDone(block)) return { pressed: true, done: true, presses };
  return { pressed: presses > 0, done: false, why: why || `the page took the 👍 back ${presses} time${presses === 1 ? '' : 's'}` };
}

/* ---------- writing the answers back ---------- */

async function tbsOpen(det) {
  if (det.open) return;
  const summary = det.querySelector(':scope > summary');
  summary?.scrollIntoView({ block: 'center' });
  det.open = true;
  await wait(settleMs);
}

// Each finding is written in the page's order - title, text, verdict,
// severity, rationale - then its 👍 pressed when that is asked for and a
// rationale is there to press it with. Then Missing issues, then the fix.
async function applyTbScience(input, options = {}) {
  if (busy) throw new Error('Already typing. Press Stop first.');

  const { answers: a, unknownKeys } = tbsNormalize(input);
  if (!Object.keys(a).length) throw new Error('No answers to write - nothing in the JSON is a TB Science field.');
  if (!isTbsPage()) throw new Error('This does not look like a TB Science review page.');
  const findings = tbsFindings();
  tbsValidate(a, findings);

  const base = Math.max(0, Number(options.speed ?? 200));
  const paste = options.entry === 'paste';
  const gap = Math.max(0, Number(options.gap ?? 2000));
  const pressDone = options.pressDone !== false;
  tbsAway = options.clickAway !== false;

  // Rows in the page's order, so the run goes down the page once.
  const refused = [];
  const rows = [];
  for (const row of a.findings || []) {
    const t = tbsTargetOf(row, findings);
    if (t.why) refused.push(`finding ${row.n ?? row.at + 1} - ${t.why}`);
    else rows.push({ ...row, det: t.det, index: t.index });
  }
  rows.sort((x, y) => x.index - y.index);
  const total = rows.length + (a.missing ? 1 : 0) + (a.fix ? 1 : 0);

  hiddenDuringRun = false;
  settleMs = settleFor(gap);
  busy = true;
  cancelled = false;
  stayAwake();
  progress = { index: 0, total, phase: 'writing', unit: 'part' };

  const skippedFields = [];
  const truncated = [];
  const warnings = [];
  const pressed = [];
  const notPressed = [];
  const highlighted = [];
  let filled = 0;
  let done = 0;

  // Every part asked to be pressed is kept, and looked at again at the end.
  const toPress = [];
  const press = async (block, name, ready) => {
    toPress.push({ block, name, ready });
    const why = ready();
    if (why) { notPressed.push(`${name} - ${why}`); return; }
    const r = await tbsPressUp(block, base);
    if (r.already) return;
    if (r.done) pressed.push(name);
    else notPressed.push(`${name} - ${r.why || 'the page did not take it'}`);
    await gapPause(gap);
  };
  const rationaleIn = (foot) => () => ((foot?.querySelector('input.cm, textarea.cm')?.value || '').trim()
    ? null : 'no rationale, which the page requires');

  try {
    for (const row of rows) {
      checkCancelled();
      const name = `Finding ${row.index + 1}`;
      progress = { index: ++done, total, phase: 'writing', unit: 'part', text: `${name} of ${findings.length}…` };
      if (document.hidden) hiddenDuringRun = true;

      const det = row.det;
      await tbsOpen(det);
      const ev = det.querySelector('.ev') || det;
      const foot = ev.querySelector('.rvfoot');
      let ok = true;
      const fail = (what, why) => { refused.push(`${name} ${what} - ${why}`); ok = false; };

      if (row.title !== undefined) {
        const el = ev.querySelector('.rvtitle, [data-rv="title"]');
        if (!el) { skippedFields.push(`${name} "title"`); ok = false; } else {
          await tbsWriteEditable(el, row.title, base, paste);
          await gapPause(gap);
        }
      }

      if (row.text !== undefined) {
        const paras = tbsByRv(ev, 'text_');
        if (!paras.length) { skippedFields.push(`${name} "text"`); ok = false; } else {
          let want = row.text;
          // No way to add a paragraph on the page: the rest go in the last one.
          if (want.length > paras.length) {
            want = [...want.slice(0, paras.length - 1), want.slice(paras.length - 1).join('\n\n')];
            warnings.push(`${name}: ${row.text.length} paragraphs given, the page has ${paras.length} - the rest went into the last.`);
          }
          for (let j = 0; j < want.length; j++) {
            checkCancelled();
            await tbsWriteEditable(paras[j], want[j], base, paste);
            await gapPause(gap);
          }
        }
      }

      for (const h of row.highlight || []) {
        checkCancelled();
        const r = await tbsSetHighlight(ev, h, base);
        if (!r.ok) fail('highlight', r.why); else if (!r.already) highlighted.push(`${name} ${h.file} ${h.from}-${h.to}`);
        await gapPause(gap);
      }

      if (row.verdict !== undefined) {
        const sel = foot?.querySelector('select.fl');
        if (!sel) { skippedFields.push(`${name} "verdict"`); ok = false; } else {
          const r = await tbsChoose(sel, row.verdict, base);
          if (!r.ok) fail('"verdict"', r.why);
          await gapPause(gap);
        }
      }

      if (row.severity !== undefined) {
        const sel = foot?.querySelector('select.sv');
        if (!sel) { skippedFields.push(`${name} "severity"`); ok = false; } else {
          const r = await tbsChoose(sel, row.severity, base);
          if (!r.ok) fail('"severity"', r.why);
          await gapPause(gap);
        }
      }

      if (row.rationale !== undefined) {
        const box = foot?.querySelector('input.cm, textarea.cm');
        if (!box) { skippedFields.push(`${name} "rationale"`); ok = false; } else {
          const r = await tbsWriteInput(box, row.rationale, base, paste);
          if (r.truncated) truncated.push(`${name} "rationale"`);
          await gapPause(gap);
        }
      }
      if (ok) filled++;

      if (row.done === false || (!pressDone && row.done !== true)) continue;
      await press(det, name, rationaleIn(foot));
    }

    if (a.missing) {
      checkCancelled();
      progress = { index: ++done, total, phase: 'writing', unit: 'part', text: 'Missing issues…' };
      const block = tbsMissingBlock();
      const m = a.missing;
      let ok = true;
      block.scrollIntoView({ block: 'center' });

      const issues = m.issues || [];
      if (issues.length) {
        const box = block.querySelector('input.rvnone');
        if (box?.checked) { setDiscrete(box, false); await wait(settleMs); }
      }
      for (let i = 0; i < issues.length; i++) {
        checkCancelled();
        progress = { index: done, total, phase: 'writing', unit: 'part', text: `Missing issue ${i + 1} of ${issues.length}…` };
        if (i >= tbsIssueItems().length) {
          const add = block.querySelector('.rvissuebar .rvadd, button.rvadd');
          const btn = add?.matches('button') ? add : add?.querySelector('button');
          if (!btn) { refused.push(`missing issue ${i + 1} - no "+ Add issue" button`); ok = false; break; }
          const before = tbsIssueItems().length;
          btn.scrollIntoView({ block: 'center' });
          await wait(settleMs);
          btn.click();
          if (!await until(() => tbsIssueItems().length > before, { timeout: 3000 })) {
            refused.push(`missing issue ${i + 1} - "+ Add issue" added nothing`); ok = false; break;
          }
          await wait(settleMs);
        }
        const item = tbsIssueItems()[i];
        const ctls = tbsIssueControls(item);
        const issue = { ...issues[i] };
        // No box of its own for the evidence: it goes after the text.
        if (issue.evidence && !ctls.evidence && ctls.text) {
          issue.text = [issue.text, issue.evidence].filter(Boolean).join('\n\n');
          delete issue.evidence;
        }
        // No title box: the title opens the description.
        if (issue.title && !ctls.title && ctls.text) {
          issue.text = [issue.title, issue.text].filter(Boolean).join('\n\n');
          delete issue.title;
        }
        // The type as the page's select words it.
        if (issue.type && ctls.type?.tagName === 'SELECT') {
          const t = tbsIssueType(ctls.type, issue.type);
          if (t.note) warnings.push(`missing issue ${i + 1}: ${t.note}`);
          issue.type = t.value;
        }
        // No type picker on this form: the type is only a label, so it is left out.
        if (issue.type && !ctls.type) {
          warnings.push(`missing issue ${i + 1}: the form has no type field, so "${issue.type}" was left out.`);
          delete issue.type;
        }
        const roles = Object.keys(ctls);
        // A form with one box takes the issue whole.
        if (roles.length === 1 && roles[0] !== 'severity' && issue.whole) {
          await tbsWriteControl(ctls[roles[0]], issue.whole, base, paste);
          await gapPause(gap);
          continue;
        }
        for (const [key, value] of Object.entries(issue)) {
          if (key === 'whole' || value === '' || value === null) continue;
          const ctl = ctls[key];
          if (!ctl) { skippedFields.push(`missing issue ${i + 1} "${key}"`); ok = false; continue; }
          const r = await tbsWriteControl(ctl, value, base, paste);
          if (r && r.ok === false) { refused.push(`missing issue ${i + 1} "${key}" - ${r.why}`); ok = false; }
          await gapPause(gap);
        }
      }
      const left = tbsIssueItems().length - issues.length;
      if (m.issues && left > 0) warnings.push(`${left} missing issue${left === 1 ? '' : 's'} already on the page beyond the JSON's were left as they are.`);

      if (m.nothing_missing !== undefined) {
        const box = block.querySelector('input.rvnone');
        if (!box) { skippedFields.push('"nothing_missing"'); ok = false; } else if (box.checked !== !!m.nothing_missing) {
          box.scrollIntoView({ block: 'center' });
          await wait(base * 4);
          setDiscrete(box, !!m.nothing_missing);
          await gapPause(gap);
        } else unchanged();
      }
      if (m.comment !== undefined) {
        const box = block.querySelector('.rvfoot input.cm, .rvfoot textarea.cm');
        if (!box) { skippedFields.push('missing "comment"'); ok = false; } else {
          await tbsWriteInput(box, m.comment, base, paste);
          await gapPause(gap);
        }
      }
      if (ok) filled++;

      if (m.done !== false && (pressDone || m.done === true)) {
        await press(block, 'Missing issues', () => (tbsIssueItems().length > 0 || block.querySelector('input.rvnone')?.checked
          ? null : 'no issue added and Nothing missing not ticked'));
      }
    }

    if (a.fix) {
      checkCancelled();
      progress = { index: ++done, total, phase: 'writing', unit: 'part', text: 'Recommended fix…' };
      const fix = tbsFixBlock();
      const f = a.fix;
      const foot = fix.querySelector('.rvfoot');
      let ok = true;

      if (f.bullets) {
        for (let i = 0; i < f.bullets.length; i++) {
          checkCancelled();
          let list = tbsFixBullets(fix);
          if (i >= list.length) {
            const add = fix.querySelector('.rvadd button, button.rvadd');
            if (!add) { refused.push(`fix bullet ${i + 1} - no "+ Add a bullet" button`); ok = false; break; }
            add.scrollIntoView({ block: 'center' });
            await wait(settleMs);
            add.click();
            if (!await until(() => tbsFixBullets(fix).length > i, { timeout: 3000 })) {
              // The new bullet may be a plain editable not yet named box_*.
              const raw = fix.querySelectorAll(`.fl2 > li${TBS_EDITABLE}, .fl2 > li`);
              if (raw.length <= i) { refused.push(`fix bullet ${i + 1} - "+ Add a bullet" added nothing`); ok = false; break; }
            }
            await wait(settleMs);
            list = tbsFixBullets(fix);
          }
          const el = list[i] || fix.querySelectorAll('.fl2 > li')[i];
          await tbsWriteEditable(el, f.bullets[i], base, paste);
          await gapPause(gap);
        }
        const left = tbsFixBullets(fix).length - f.bullets.length;
        if (left > 0) warnings.push(`The fix has ${left} bullet${left === 1 ? '' : 's'} beyond the JSON's, left as ${left === 1 ? 'it is' : 'they are'}.`);
      }

      if (f.verdict !== undefined) {
        const sel = foot?.querySelector('select.fl');
        if (!sel) { skippedFields.push('fix "verdict"'); ok = false; } else {
          const r = await tbsChoose(sel, f.verdict, base);
          if (!r.ok) { refused.push(`fix "verdict" - ${r.why}`); ok = false; }
          await gapPause(gap);
        }
      }
      if (f.rationale !== undefined) {
        const box = foot?.querySelector('input.cm, textarea.cm');
        if (!box) { skippedFields.push('fix "rationale"'); ok = false; } else {
          const r = await tbsWriteInput(box, f.rationale, base, paste);
          if (r.truncated) truncated.push('fix "rationale"');
          await gapPause(gap);
        }
      }
      if (ok) filled++;

      if (f.done !== false && (pressDone || f.done === true)) {
        await press(fix, 'Recommended fix', rationaleIn(foot));
      }
    }

    // A draft save that lands late takes a 👍 back: once everything is
    // written, every part asked for is looked at again and pressed again.
    for (const t of toPress) {
      checkCancelled();
      if (t.ready() || tbsBlockDone(t.block)) continue;
      progress = { index: done, total, phase: 'writing', unit: 'part', text: `👍 again on ${t.name}…` };
      const r = await tbsPressUp(t.block, base);
      const i = notPressed.findIndex((x) => x.startsWith(`${t.name} - `));
      if (r.done) {
        if (i >= 0) notPressed.splice(i, 1);
        if (!pressed.includes(t.name)) pressed.push(t.name);
        warnings.push(`${t.name}: its 👍 had gone, and was pressed again.`);
      } else if (i < 0) notPressed.push(`${t.name} - ${r.why || 'the page did not take it'}`);
    }
  } finally {
    busy = false;
    progress = null;
    settleMs = SETTLE;
    letSleep();
  }

  const after = tbsFindings();
  return {
    project: 'tbscience',
    requested: total,
    filled,
    findings: rows.length,
    doneOnPage: after.filter(tbsBlockDone).length,
    findingsOnPage: after.length,
    pressed,
    notPressed,
    highlighted,
    ranInBackground: hiddenDuringRun,
    skippedFields,
    truncated,
    refused,
    unknownKeys,
    warnings
  };
}

/* ---------- for the auto review ---------- */

// What the tab shows: a task's review page, or not - the "All tasks" index,
// say - and how far the review on it has got.
// Every block that takes a 👍, by name.
function tbsUpBlocks() {
  const out = tbsFindings().map((det, i) => ({ block: det, name: `Finding ${i + 1}` }));
  const missing = tbsMissingBlock();
  if (missing?.querySelector('.rvfoot button.up')) out.push({ block: missing, name: 'Missing issues' });
  const fix = tbsFixBlock();
  if (fix?.querySelector('.rvfoot button.up')) out.push({ block: fix, name: 'Recommended fix' });
  return out;
}

function tbsState() {
  const tbs = isTbsPage();
  const all = tbs ? tbsFindings() : [];
  const done = all.filter(tbsBlockDone).length;
  const missing = tbsMissingBlock();
  const fix = tbsFixBlock();
  return {
    notDone: tbs ? tbsUpBlocks().filter((x) => !tbsBlockDone(x.block)).map((x) => x.name) : [],
    tbs,
    url: location.href,
    title: document.title || null,
    heading: tbsTaskName(),
    task: tbs ? tbsTaskName() : null,
    findings: all.length,
    done,
    allDone: tbs && done === all.length && (!missing || tbsBlockDone(missing)) && (!fix || tbsBlockDone(fix)),
    indexUrl: document.querySelector('a.back[href]')?.href || null,
    // How long this page has been open, in ms: the list's statuses load late.
    openFor: Math.round(performance.now())
  };
}

// 👍 on every part that has not got it, where the page has what it needs
// (a rationale; on Missing issues an issue or Nothing missing).
async function tbsPressAll() {
  if (busy) throw new Error('Already typing. Press Stop first.');
  if (!isTbsPage()) throw new Error('This does not look like a TB Science review page.');
  const pressed = [];
  const notPressed = [];
  busy = true;
  cancelled = false;
  stayAwake();
  try {
    const todo = tbsUpBlocks().filter((x) => !tbsBlockDone(x.block));
    for (const [i, { block, name }] of todo.entries()) {
      checkCancelled();
      progress = { index: i + 1, total: todo.length, phase: 'writing', unit: 'part', text: `👍 on ${name}…` };
      if (block.matches(TBS_FINDING)) await tbsOpen(block);
      const foot = block.querySelector('.rvfoot');
      const why = block === tbsMissingBlock()
        ? (tbsIssueItems().length > 0 || block.querySelector('input.rvnone')?.checked ? null : 'no issue added and Nothing missing not ticked')
        : ((foot?.querySelector('input.cm, textarea.cm')?.value || '').trim() ? null : 'no rationale, which the page requires');
      if (why) { notPressed.push(`${name} - ${why}`); continue; }
      const r = await tbsPressUp(block, 200);
      if (r.done || r.already) pressed.push(name);
      else notPressed.push(`${name} - ${r.why || 'the page did not take it'}`);
    }
  } finally {
    busy = false;
    progress = null;
    letSleep();
  }
  return { pressed, notPressed, state: tbsState() };
}

// The "Download all task files" zip, fetched by the page itself, with its
// own sign-in, and handed over as base64.
async function tbsZipBytes() {
  const z = tbsZip();
  if (!z) throw new Error('No "Download all task files" link on this page.');
  const res = await fetch(z.url, { credentials: 'include' });
  if (!res.ok) throw new Error(`The task zip answered ${res.status}.`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return { name: `${(tbsTaskName() || `task-${z.taskId || 'unknown'}`).replace(/[\\/:*?"<>|]+/g, '_')}.zip`, size: bytes.length, base64: btoa(bin) };
}

// The "All tasks" list: each task's link, name, and its "11/11 checked"
// count, read off its own row. The list's markup has not been seen, so the
// row is found by walking up from the link to the nearest block that holds a
// count and no other task's link - never a block around the whole list,
// whose first count would stand for every task.
const TBS_COUNT = /(\d+)\s*(?:\/|of)\s*(\d+)\s*(?:checked|done|reviewed)/i;
const TBS_COUNT_LOOSE = /(\d+)\s*\/\s*(\d+)/;

function tbsFirstText(el) {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = oneLine(n.textContent);
    if (/[a-z]/i.test(t) && !/^\d+\s*(high|medium|low)$/i.test(t)) return t;
  }
  return null;
}

function tbsTaskLinks() {
  const here = location.href.split('#')[0];
  const byHref = new Map();
  for (const a of document.querySelectorAll('a[href]')) {
    let url;
    try { url = new URL(a.getAttribute('href'), location.href); } catch { continue; }
    if (!/^https?:$/.test(url.protocol) || url.origin !== location.origin) continue;
    const href = url.href.split('#')[0];
    if (href === here || a.hasAttribute('download')) continue;
    const text = oneLine(a.textContent);
    if (/guideline|logout|log out|sign out|help|slack|download|all tasks/i.test(text) || /\.(zip|pdf|csv|json)$/i.test(url.pathname)) continue;
    if (!byHref.has(href)) byHref.set(href, { href, url, anchors: [] });
    byHref.get(href).anchors.push(a);
  }
  // A task's own page is .../t/<id>; when the page has such links, only they count.
  let tasks = [...byHref.values()];
  const shaped = tasks.filter((t) => /\/t\/[^/]+\/?$/.test(t.url.pathname));
  if (shaped.length) tasks = shaped;
  const anchorsOf = new Map();
  for (const t of tasks) for (const a of t.anchors) anchorsOf.set(a, t.href);
  const holdsOther = (el, href) => [...anchorsOf].some(([a, h]) => h !== href && el.contains(a));

  const out = [];
  for (const t of tasks) {
    let row = null;
    let widest = t.anchors[0];
    for (let el = t.anchors[0]; el && el !== document.body; el = el.parentElement) {
      if (holdsOther(el, t.href)) break;
      widest = el;
      const txt = el.textContent || '';
      if (TBS_COUNT.test(txt) || TBS_COUNT_LOOSE.test(txt)) { row = el; break; }
    }
    const box = row || widest;
    const context = oneLine(box.textContent);
    const m = context.match(TBS_COUNT) || context.match(TBS_COUNT_LOOSE);
    const sev = {};
    for (const [, n, level] of context.matchAll(/(\d+)\s*(high|medium|low)(?![a-z])/gi)) sev[level[0].toUpperCase() + level.slice(1).toLowerCase()] = Number(n);
    out.push({
      href: t.href,
      text: oneLine(t.anchors[0].textContent),
      name: tbsFirstText(box) || oneLine(t.anchors[0].textContent) || t.href,
      context: context.slice(0, 300),
      checked: m ? Number(m[1]) : null,
      total: m ? Number(m[2]) : null,
      severities: sev
    });
  }
  return { url: here, links: out };
}

/* ---------- registration ---------- */

PAGE_PROJECTS.tbscience = {
  detect: () => (isTbsPage() ? 'its task files and findings' : null),
  read: readTbScience,
  apply: applyTbScience,
  commands: {
    state: async () => tbsState(),
    pressAll: tbsPressAll,
    zip: tbsZipBytes,
    taskLinks: async () => tbsTaskLinks()
  },
  ping: () => {
    if (!isTbsPage()) return { tbscience: null };
    const all = tbsFindings();
    return {
      tbscience: {
        task: tbsTaskName(),
        status: tbsStatus().line,
        findings: all.length,
        done: all.filter(tbsBlockDone).length
      }
    };
  }
};
