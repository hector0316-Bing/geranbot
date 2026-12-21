/* Criteria Catcher - page side: TB Science Blind review.

   An "Expert annotation" page for one TB-Science task ("honey-dipper-rupture"),
   in four steps, each a card of its own:

   1. Understand the task - the source, the task zip, instruction.md and the
      task files by part (environment/, config, tests/, solution/, the
      authors' notes), each with its size and download link.
   2. Blind review - eight axes (Instructions, Correct work passes, Credit
      without the work, Answer exposure, Grader tampering, Grader
      reliability, Reference and bars, Overall), each a radio choice and a
      required rationale; "Can't judge" opens a "which domain's experts"
      routing. Then "Issues found" (+ Add issue) and Submit blind review,
      which locks step 2.
   3. Review our findings - opens only once step 2 is submitted: the quick
      check (does the public repo hold the answer key?) and one card per red
      team finding (Real, Severity, Evidence, Impact, Fix valid, Rationale,
      Our wording, Needs another expert).
   4. Done - the time it took, feedback, and Mark task done.

   Step 3 and an added issue were never seen: the only sample is a task not
   started. Their questions are told apart by the answers they offer, which
   the guideline's Table 2 fixes (Yes / Partly / No / Can't judge, High /
   Medium / Low, "My own read of the task files…", "Pass/fail flips", Yes /
   No / Can't tell), and by the words around them.

   Needs core.js and tbscience.js (its select, option and editable helpers). */

/* ---------- the page ---------- */

const TBB_AXIS = '.aaxis[data-axis]';
const TBB_TEXT = `textarea, input[type="text"], input:not([type]), ${TBS_EDITABLE}`;

function isTbbPage() {
  return !!document.querySelector(`.ablind ${TBB_AXIS}`)
    || (!!document.querySelector('section.acur .ah2') && !!document.querySelector('section.astep'));
}

// Step n's card, by the number in its heading.
function tbbStep(n) {
  return Array.from(document.querySelectorAll('section.astep'))
    .find((s) => oneLine(s.querySelector(':scope > h2 .anum2')?.textContent) === String(n)) || null;
}

const tbbAxes = () => Array.from(document.querySelectorAll(`.ablind ${TBB_AXIS}`));

// "Answer exposure rationale" and the rest: the box that is not the routing's.
const tbbRationaleBox = (scope) => Array.from(scope.querySelectorAll('textarea'))
  .find((t) => !t.closest('.aroute') && !t.closest('.afb')) || null;

/* ---------- the head ---------- */

function tbbHead() {
  const cur = document.querySelector('section.acur');
  const lines = Array.from(cur?.querySelectorAll(':scope > .small.muted') || []).map((e) => oneLine(e.textContent));
  const where = lines.find((l) => l.includes('/')) || null;
  const [path, domain] = where ? where.split(/\s+·\s+/) : [null, null];
  const chip = cur?.querySelector('.chip.ast, .ast');
  return {
    task: oneLine(cur?.querySelector('.ah2')?.textContent) || null,
    path: path || null,
    domain: domain || null,
    status: oneLine(chip?.textContent) || null,
    statusKey: (chip?.className.match(/\bast-([\w-]+)/) || [])[1] || null,
    project: oneLine(document.querySelector('.rohome')?.textContent) || null,
    saved: oneLine(document.querySelector('.asave')?.textContent) || null
  };
}

/* ---------- routing to another expert ---------- */

// The whole task's routing has a checkbox; an axis's opens by itself on
// Can't judge. Either way: the domain picked, "Other" typed, a note.
function tbbRouteOn(route) {
  if (!route) return false;
  const cb = route.querySelector('.aroute-cb input[type="checkbox"], input[type="checkbox"]');
  if (cb) return cb.checked;
  return route.style.display !== 'none' && isVisible(route);
}

function tbbReadRoute(route) {
  if (!route) return null;
  const sel = route.querySelector('select.aroute-dom');
  const chosen = tbsSelect(sel);
  return {
    target: route.getAttribute('data-target') || null,
    on: tbbRouteOn(route),
    domain: chosen ? (chosen.value === '__other' ? 'Other' : chosen.value) : null,
    other: (route.querySelector('input.aroute-other')?.value || '').trim(),
    note: (route.querySelector('input.aroute-note, textarea.aroute-note')?.value || '').trim()
  };
}

const tbbDomains = () => tbsSelect(document.querySelector('select.aroute-dom'))?.options
  .filter((o) => o.value !== '__other').map((o) => o.value) || [];

/* ---------- step 1: the task files ---------- */

// "7.1 KB · binary", "18.6 KB · text not shown (section is long; use Download)".
function tbbSizeNote(span) {
  const [size, ...rest] = oneLine(span?.textContent).split(/\s+·\s+/);
  return { size: size || null, note: rest.join(' · ') || null };
}

function tbbSizeBytes(size) {
  const m = String(size || '').match(/([\d.]+)\s*(B|KB|MB|GB)/i);
  if (!m) return null;
  return Math.round(Number(m[1]) * { b: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3 }[m[2].toLowerCase()]);
}

function tbbReadFile(el) {
  const head = el.querySelector(':scope > summary') || el;
  const link = head.querySelector('a.adl');
  const { size, note } = tbbSizeNote(head.querySelector(':scope > .small.muted, :scope > span'));
  const pre = el.querySelector(':scope > pre');
  const file = { path: oneLine(head.querySelector('code')?.textContent) || null, size, url: link ? link.href : null };
  if (note) file.note = note;
  if (/binary/i.test(note || '')) file.binary = true;
  if (pre) file.text = tbsText(pre);
  return file;
}

function tbbReadFiles() {
  const step = tbbStep(1);
  const mat = step?.querySelector('.amat');
  const zipA = mat?.querySelector('.azip a[href]');
  const ins = mat?.querySelector('.ains');
  const sections = Array.from(mat?.querySelectorAll('details.asec[data-k], .asec[data-k]') || []).map((d) => {
    const summary = d.querySelector(':scope > summary');
    return {
      key: d.getAttribute('data-k'),
      title: oneLine(summary?.querySelector('b')?.textContent) || null,
      count: oneLine(summary?.querySelector('.small.muted')?.textContent) || null,
      note: oneLine(d.querySelector(':scope > div.small.muted')?.textContent) || null,
      files: Array.from(d.querySelectorAll('.afile')).map(tbbReadFile)
    };
  });
  return {
    source: oneLine(mat?.querySelector(':scope > .small.muted')?.textContent) || null,
    zip: zipA ? {
      label: oneLine(zipA.textContent) || null,
      url: zipA.href,
      name: zipA.getAttribute('download') || null,
      note: oneLine(mat.querySelector('.azip .small.muted')?.textContent) || null,
      taskId: (zipA.getAttribute('href').match(/zip\/(\d+)/) || [])[1] || null
    } : null,
    instruction: ins ? {
      name: oneLine(ins.querySelector(':scope > b')?.textContent) || 'instruction.md',
      url: ins.querySelector('a.adl')?.href || null,
      text: ins.querySelector('pre') ? tbsText(ins.querySelector('pre')) : null
    } : null,
    sections
  };
}

const TBB_BINARY = /\.(png|jpe?g|gif|bmp|tiff?|webp|ico|pdf|zip|gz|xz|bz2|tar|tgz|7z|npy|npz|h5|hdf5|nc|pkl|pickle|pt|pth|onnx|bin|so|o|a|whl|parquet|feather|arrow|sqlite|db|mat|fits|nii|dcm|mp[34]|wav|ogg|woff2?|ttf|otf)$/i;

// Each text file's contents, fetched through its own download link with the
// page's sign-in, a few at a time. Large and binary files are left out.
async function tbbFetchContents(files, maxBytes = 256 * 1024) {
  const todo = files.filter((f) => f.url && typeof f.text !== 'string' && !f.binary && !TBB_BINARY.test(f.path || '')
    && (tbbSizeBytes(f.size) ?? 0) <= maxBytes);
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const f = todo[next++];
      try {
        const res = await fetch(f.url, { credentials: 'include' });
        if (!res.ok) { f.fetchError = `HTTP ${res.status}`; continue; }
        const text = await res.text();
        if (text.includes('\u0000')) { f.binary = true; continue; }
        f.text = text.replace(/^﻿/, '');
      } catch (e) {
        f.fetchError = e.message;
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return todo.length;
}

/* ---------- step 2: the blind review ---------- */

function tbbReadAxis(ax) {
  const meanings = new Map();
  for (const li of ax.querySelectorAll('.atip .adefs li')) {
    const b = oneLine(li.querySelector('b')?.textContent);
    if (b) meanings.set(b, oneLine(li.textContent.slice(li.textContent.indexOf(b) + b.length)).replace(/^:\s*/, ''));
  }
  const radios = Array.from(ax.querySelectorAll('.aradio input[type="radio"], input[type="radio"]'));
  const box = tbbRationaleBox(ax);
  const look = ax.querySelector('.atipnote.alook');
  return {
    key: ax.getAttribute('data-axis'),
    label: oneLine(ax.querySelector('.aql')?.textContent) || null,
    question: oneLine(ax.querySelector('.aqq')?.textContent) || null,
    lookFor: look ? oneLine(look.textContent).replace(/^What to look for:\s*/i, '') : null,
    note: oneLine(ax.querySelector('.atipnote:not(.alook)')?.textContent) || null,
    options: radios.map((r) => ({ value: r.value, meaning: meanings.get(r.value) || null })),
    rating: radios.find((r) => r.checked)?.value || null,
    rationale: (box?.value || '').trim(),
    route: tbbReadRoute(ax.querySelector('.aroute')),
    locked: radios.length > 0 && radios.every((r) => r.disabled) || !!box?.disabled || !!box?.readOnly
  };
}

const tbbIssueBox = () => document.querySelector('.aissbox');

function tbbIssueItems() {
  const list = tbbIssueBox()?.querySelector('.aissues');
  if (!list) return [];
  return Array.from(list.children).filter((c) => c.querySelector('textarea, select, input, [contenteditable]'));
}

// An issue's own fields, by what they say they are (tbscience.js's reading),
// its "text" being the description here.
function tbbIssueControls(item) {
  const ctls = tbsIssueControls(item);
  if (ctls.text && !ctls.description) { ctls.description = ctls.text; delete ctls.text; }
  return ctls;
}

function tbbReadIssue(item) {
  const out = {};
  for (const [role, ctl] of Object.entries(tbbIssueControls(item))) out[role] = tbsControlValue(ctl);
  if (!Object.keys(out).length) out.description = blockText(item);
  return out;
}

const tbbSubmitBtn = () => tbbStep(2)?.querySelector('button.asubmit')
  || Array.from(tbbStep(2)?.querySelectorAll('button') || []).find((b) => /submit blind review/i.test(buttonText(b))) || null;

// Step 2 is locked once submitted: step 3 has opened, its choices no longer
// take a click, or it is drawn read-only (no choices, no Submit button). How
// a submitted step 2 looks was never seen.
function tbbLocked() {
  if (tbbStep3Open()) return true;
  const step = tbbStep(2);
  if (!step) return false;
  const radios = Array.from(step.querySelectorAll(`${TBB_AXIS} input[type="radio"]`));
  if (radios.length && radios.every((r) => r.disabled)) return true;
  const btn = tbbSubmitBtn();
  if (btn) return /\b(submitted|locked)\b/i.test(buttonText(btn));
  return !radios.length || /\b(submitted|locked)\b/i.test(oneLine(step.querySelector('.amsg')?.textContent));
}

function tbbReadBlind() {
  const step = tbbStep(2);
  if (!step) return null;
  const btn = tbbSubmitBtn();
  const issueBox = tbbIssueBox();
  return {
    axes: tbbAxes().map(tbbReadAxis),
    issues: tbbIssueItems().map(tbbReadIssue),
    issuesNote: oneLine(issueBox?.querySelector(':scope > div .small.muted')?.textContent) || null,
    submit: btn ? { text: buttonText(btn), disabled: btn.disabled } : null,
    message: oneLine(step.querySelector('.amsg')?.textContent) || null,
    locked: tbbLocked()
  };
}

/* ---------- step 3: the findings (never seen; read by what it offers) ---------- */

function tbbStep3Open() {
  const s = tbbStep(3);
  if (!s || s.querySelector('.ahidden')) return false;
  return !!s.querySelector('input[type="radio"], select, textarea');
}

// The words just before a control: its group's label, or the nearest text
// above it that holds no control of its own.
function tbbQuestionText(el, scope) {
  const said = [];
  const labelled = el.getAttribute?.('aria-labelledby');
  if (labelled) said.push(...labelled.split(/\s+/).map((id) => oneLine(document.getElementById(id)?.textContent)));
  said.push(el.getAttribute?.('aria-label') || '');
  const legend = el.querySelector?.(':scope > legend');
  if (legend) said.push(oneLine(legend.textContent));
  for (let at = el; at && at !== scope; at = at.parentElement) {
    let sib = at.previousElementSibling;
    for (let n = 0; sib && n < 3; n++, sib = sib.previousElementSibling) {
      if (sib.matches('input, select, textarea, button') || sib.querySelector('input, select, textarea')) break;
      const t = oneLine(sib.textContent);
      if (t) { said.push(t.slice(0, 200)); return said.filter(Boolean).join(' '); }
    }
    if (said.filter(Boolean).length) break;
  }
  return said.filter(Boolean).join(' ');
}

// Every choice in a scope: radio groups by name, and selects that are not a
// routing's domain.
function tbbChoices(scope) {
  const out = [];
  const byName = new Map();
  for (const r of scope.querySelectorAll('input[type="radio"]')) {
    if (r.closest('.aroute')) continue;
    const key = r.name || r.closest('[role="radiogroup"]')?.id || `r${byName.size}`;
    if (!byName.has(key)) byName.set(key, []);
    byName.get(key).push(r);
  }
  for (const [name, inputs] of byName) {
    const box = inputs[0].closest('[role="radiogroup"], .aradio, fieldset') || inputs[0].closest('label')?.parentElement || inputs[0].parentElement;
    out.push({
      kind: 'radio', name, el: box, inputs,
      options: inputs.map((i) => ({ value: i.value, text: oneLine(i.closest('label')?.textContent) || i.value })),
      value: inputs.find((i) => i.checked)?.value || null,
      hint: `${name} ${tbbQuestionText(box, scope)}`
    });
  }
  for (const sel of scope.querySelectorAll('select')) {
    if (sel.closest('.aroute')) continue;
    const s = tbsSelect(sel);
    out.push({
      kind: 'select', name: sel.name || null, el: sel,
      options: s.options, value: s.value ? s.text : null,
      hint: `${sel.name || ''} ${tbsControlHint(sel)} ${tbbQuestionText(sel, scope)}`
    });
  }
  out.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  return out;
}

const tbbOpts = (g) => g.options.map((o) => tbsLoose(o.text || o.value));

// Which of Table 2's questions a choice is.
function tbbChoiceRole(g) {
  const h = tbsLoose(g.hint);
  const o = tbbOpts(g);
  const has = (w) => o.includes(w);
  if (o.some((x) => x.startsWith('my own read') || x.startsWith('i ran it')) || /\bevidence\b|based .* on/.test(h)) return 'evidence';
  if (o.some((x) => x.startsWith('pass fail') || x.includes('score change')) || /\bimpact\b/.test(h)) return 'impact';
  if ((has('high') && has('low')) || /sever/.test(h)) return 'severity';
  if (has('cant tell') || /quick check|answer key|public repo/.test(h)) return 'quick';
  if (/\bfix\b/.test(h) && has('partly')) return 'fix_valid';
  if (/\breal\b|happen/.test(h) && has('partly')) return 'real';
  if (has('partly')) return 'partly';
  return null;
}

// A finding's card: the largest block in step 3 that holds one severity
// question and no other - each card has exactly one, the quick check none.
function tbbCards() {
  const sec = tbbStep(3);
  if (!tbbStep3Open()) return [];
  const sevs = tbbChoices(sec).filter((g) => tbbChoiceRole(g) === 'severity');
  const inside = (el) => sevs.filter((g) => el.contains(g.el)).length;
  const cards = [];
  for (const g of sevs) {
    let card = g.el;
    while (card.parentElement && card.parentElement !== sec && inside(card.parentElement) === 1) card = card.parentElement;
    if (!cards.includes(card)) cards.push(card);
  }
  return cards;
}

// A card's questions by role; the two Yes / Partly / No / Can't judge
// questions with nothing else to tell them apart are Real, then Fix valid.
function tbbCardChoices(card) {
  const roles = {};
  const loose = [];
  for (const g of tbbChoices(card)) {
    const r = tbbChoiceRole(g);
    if (r && r !== 'partly' && !roles[r]) roles[r] = g;
    else if (r === 'partly') loose.push(g);
  }
  for (const g of loose) {
    if (!roles.real) roles.real = g;
    else if (!roles.fix_valid) roles.fix_valid = g;
  }
  return roles;
}

// A card's text fields: the rationale, and the "Our wording" fields, named
// by what they say they hold.
function tbbWordingKey(hint, i) {
  const h = tbsLoose(hint);
  if (/should happen/.test(h)) return 'what_should_happen';
  if (/what happens|happens/.test(h)) return 'what_happens';
  if (/\btitle\b/.test(h)) return 'title';
  if (/\bfix\b/.test(h)) return 'fix_summary';
  if (/\bdesc/.test(h)) return 'description';
  return `field_${i + 1}`;
}

function tbbCardTexts(card) {
  const all = Array.from(card.querySelectorAll(TBB_TEXT))
    .filter((c) => !c.closest('.aroute') && !c.parentElement?.closest(TBS_EDITABLE) && c.type !== 'number');
  let rationale = null;
  const wording = [];
  for (const c of all) {
    const hint = `${tbsControlHint(c)} ${tbbQuestionText(c, card)}`;
    if (!rationale && /rationale|why you answered|reason/i.test(hint)) { rationale = c; continue; }
    wording.push({ el: c, hint });
  }
  // No box says "rationale": a lone textarea after the choices is it.
  if (!rationale) {
    const i = wording.findIndex((w) => w.el.tagName === 'TEXTAREA' && !/title|happen|fix|wording|desc/i.test(w.hint));
    if (i >= 0) rationale = wording.splice(i, 1)[0].el;
  }
  const keys = new Set();
  const fields = wording.map((w, i) => {
    let key = tbbWordingKey(w.hint, i);
    if (keys.has(key)) key = `${key}_${i + 1}`;
    keys.add(key);
    return { key, el: w.el, label: oneLine(w.hint).slice(0, 120) };
  });
  return { rationale, wording: fields };
}

function tbbCardId(card, i) {
  for (const el of [card, ...card.querySelectorAll('[data-fid], [data-id], [data-iid], [data-finding], [data-target^="finding"]')]) {
    for (const a of ['data-fid', 'data-id', 'data-iid', 'data-finding']) if (el.getAttribute?.(a)) return el.getAttribute(a);
    const t = el.getAttribute?.('data-target');
    if (t && /^finding/.test(t)) return t.replace(/^finding:?/, '') || null;
  }
  return null;
}

// What the card says, without its controls.
function tbbCardText(card) {
  const copy = card.cloneNode(true);
  for (const el of copy.querySelectorAll('input, select, textarea, .aradio, [role="radiogroup"], .aroute, .atip, button')) el.remove();
  // A detached copy has no layout, so its blocks are given their line breaks.
  for (const el of copy.querySelectorAll('div, p, li, summary, h1, h2, h3, h4, h5, pre, section, details, tr')) el.after('\n');
  for (const br of copy.querySelectorAll('br')) br.replaceWith('\n');
  return copy.textContent.replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 6000);
}

function tbbReadCard(card, i) {
  const roles = tbbCardChoices(card);
  const texts = tbbCardTexts(card);
  const pick = (r) => roles[r]?.value ?? null;
  const out = {
    n: i + 1,
    id: tbbCardId(card, i),
    title: null,
    text: tbbCardText(card),
    real: pick('real'),
    severity: pick('severity'),
    evidence: pick('evidence'),
    impact: pick('impact'),
    fix_valid: roles.fix_valid ? pick('fix_valid') : undefined,
    rationale: texts.rationale ? tbsControlValue(texts.rationale) : null,
    wording: Object.fromEntries(texts.wording.map((w) => [w.key, tbsControlValue(w.el)])),
    wordingLabels: Object.fromEntries(texts.wording.map((w) => [w.key, w.label])),
    route: tbbReadRoute(card.querySelector('.aroute')),
    asks: Object.fromEntries(Object.entries(roles).map(([r, g]) => [r, g.options.map((o) => o.text || o.value)]))
  };
  if (out.fix_valid === undefined) delete out.fix_valid;
  // The card's title: its Title field, else its heading.
  out.title = oneLine(out.wording.title || '').slice(0, 300)
    || oneLine(card.querySelector('.atitle, h3, h4, summary b, summary, b')?.textContent).slice(0, 300) || null;
  out.answered = !!(out.real && out.severity && (!roles.fix_valid || out.fix_valid) && out.rationale);
  return out;
}

function tbbQuickGroup() {
  const sec = tbbStep(3);
  if (!tbbStep3Open()) return null;
  const cards = tbbCards();
  return tbbChoices(sec).find((g) => tbbChoiceRole(g) === 'quick' && !cards.some((c) => c.contains(g.el))) || null;
}

function tbbReadQuick() {
  const g = tbbQuickGroup();
  if (!g) return null;
  const sec = tbbStep(3);
  let box = g.el;
  while (box.parentElement && box.parentElement !== sec && !tbbCards().some((c) => box.parentElement.contains(c))) box = box.parentElement;
  const note = Array.from(box.querySelectorAll(TBB_TEXT)).find((c) => !c.closest('.aroute')) || null;
  const copy = box.cloneNode(true);
  for (const el of copy.querySelectorAll('input, select, textarea, button')) el.remove();
  return {
    question: oneLine(tbbQuestionText(g.el, sec)) || null,
    text: blockText(copy).slice(0, 3000),
    options: g.options.map((o) => o.text || o.value),
    answer: g.value,
    note: note ? tbsControlValue(note) : null
  };
}

function tbbReadFindings() {
  const sec = tbbStep(3);
  if (!sec) return null;
  if (!tbbStep3Open()) {
    return { open: false, note: oneLine(sec.querySelector('.ahidden')?.textContent) || null, cards: [] };
  }
  const cards = tbbCards().map(tbbReadCard);
  const out = { open: true, quick: tbbReadQuick(), cards, submit: null };
  const btn = tbbStep3Submit();
  if (btn) out.submit = { text: buttonText(btn), disabled: btn.disabled };
  // Nothing recognised: the step as it reads, to work the markup out from.
  if (!cards.length) out.raw = blockText(sec).slice(0, 8000);
  return out;
}

// A step-3 button that sends the answers, if it has one of its own.
function tbbStep3Submit() {
  const sec = tbbStep(3);
  return Array.from(sec?.querySelectorAll('button') || [])
    .find((b) => /^(submit|save|send|finish|done)\b|submit (findings|review|step)/i.test(buttonText(b))
      && !/feedback|reset|add|remove|delete/i.test(buttonText(b))) || null;
}

/* ---------- step 4: done ---------- */

function tbbMarkBtn() {
  const scope = tbbStep(4) || document;
  return Array.from(scope.querySelectorAll('button')).find((b) => /mark (task|it|this)?\s*(as )?done|task (is )?done|mark complete/i.test(buttonText(b))) || null;
}

// Step 3 still has findings to answer: by its own count ("0 of 3
// reviewed"), by a finding's status chip, or by a card read unanswered.
function tbbStep3Left() {
  if (!tbbStep3Open()) return false;
  const sec = tbbStep(3);
  const count = blockText(sec).match(/\b(\d+)\s+of\s+(\d+)\s+reviewed\b/i);
  if (count && Number(count[1]) < Number(count[2])) return true;
  const chips = Array.from(sec.querySelectorAll('.chip, [class*="chip"], [class*="ast-"]')).map((c) => oneLine(c.textContent).toLowerCase());
  if (chips.some((t) => /^(not started|in progress|unanswered|to do|todo)$/.test(t))) return true;
  const quick = tbbReadQuick();
  if (quick && !quick.answer) return true;
  return tbbCards().some((c, i) => !tbbReadCard(c, i).answered);
}

// Finished means submitted, and nothing left open. The task's status chip
// may say "submitted" once the blind review is sent, while "Review our
// findings" is still to answer: what is still open on the page - a Mark task
// done button that takes a click, a finding left unanswered - outweighs the
// chip.
function tbbIsDone() {
  const h = tbbHead();
  const said = `${h.statusKey || ''} ${h.status || ''}`.toLowerCase();
  if (/not.?submitted|unsubmitted|not.?started|in.?progress|progress|todo|to.?do|revis|returned|reopen/.test(said)) return false;
  const btn = tbbMarkBtn();
  const offered = !!btn && !btn.disabled && /mark/i.test(buttonText(btn));
  if (offered || tbbStep3Left()) return false;
  if (/\bsubmitted\b/.test(said)) return true;
  if (/\b(done|complete|completed|finished)\b/.test(said)) return tbbLocked();
  const s4 = tbbStep(4);
  return !!s4 && !btn && /marked (as )?done|task (is )?done|completed/i.test(blockText(s4));
}

function tbbReadDone() {
  const s4 = tbbStep(4);
  if (!s4) return null;
  const btn = tbbMarkBtn();
  const lines = Array.from(s4.querySelectorAll(':scope > .small.muted, :scope > div.small')).map((e) => oneLine(e.textContent)).filter(Boolean);
  return {
    minutes: s4.querySelector('input.aselft')?.value || '',
    feedback: (s4.querySelector('textarea.afbtext')?.value || '').trim(),
    mark: btn ? { text: buttonText(btn), disabled: btn.disabled } : null,
    note: lines[lines.length - 1] || null,
    done: tbbIsDone()
  };
}

/* ---------- catching ---------- */

function tbbAnswers(blind, findings, done, taskRoute) {
  const answers = {};
  if (taskRoute?.on) answers.task_route = { domain: taskRoute.domain, other: taskRoute.other, note: taskRoute.note };
  if (blind) {
    answers.axes = Object.fromEntries(blind.axes.map((a) => {
      const row = { rating: a.rating, rationale: a.rationale };
      if (a.route?.on) row.route = { domain: a.route.domain, other: a.route.other || undefined, note: a.route.note };
      return [a.key, row];
    }));
    answers.issues = blind.issues;
  }
  if (findings?.open) {
    if (findings.quick) answers.quick_check = { answer: findings.quick.answer, ...(findings.quick.note !== null ? { note: findings.quick.note } : {}) };
    answers.findings = findings.cards.map((c) => {
      const row = { n: c.n };
      if (c.id) row.id = c.id;
      for (const k of ['real', 'severity', 'evidence', 'impact', 'fix_valid', 'rationale']) if (c[k] !== undefined) row[k] = c[k];
      if (Object.keys(c.wording).length) row.wording = c.wording;
      if (c.route) row.expert = c.route.on ? { domain: c.route.domain, note: c.route.note } : false;
      return row;
    });
  }
  if (done) answers.minutes = done.minutes === '' ? null : Number(done.minutes);
  return answers;
}

async function readTbBlind(options = {}) {
  if (!isTbbPage()) {
    throw new Error('Nothing found on this page - no blind review axes or task card. Is this a TB Science Blind review page?');
  }
  const head = tbbHead();
  const files = tbbReadFiles();
  const withContents = !!options.includeContents;
  if (withContents) {
    const all = [files.instruction, ...files.sections.flatMap((s) => s.files)].filter(Boolean);
    await tbbFetchContents(all.map((f) => (f.path ? f : Object.assign(f, { path: f.name }))));
  }
  const taskRoute = tbbReadRoute(document.querySelector('.atroute .aroute[data-target="task"], .atroute .aroute'));
  const blind = tbbReadBlind();
  const findings = tbbReadFindings();
  const done = tbbReadDone();

  const content = {
    ...head,
    url: location.href,
    source: files.source,
    zip: files.zip,
    instruction: files.instruction,
    sections: files.sections,
    withContents,
    taskRoute,
    domains: tbbDomains(),
    blind,
    findings,
    done
  };
  const data = { project: 'tbblind', uid: head.task || files.zip?.taskId || null, task: head.task, content };
  data.answers = tbbAnswers(blind, findings, done, taskRoute);

  const fileCount = files.sections.reduce((n, s) => n + s.files.length, 0);
  return {
    data,
    meta: {
      project: 'tbblind',
      axes: blind?.axes.length || 0,
      rated: blind?.axes.filter((a) => a.rating).length || 0,
      issues: blind?.issues.length || 0,
      locked: !!blind?.locked,
      step3: !!findings?.open,
      findings: findings?.cards.length || 0,
      answered: findings?.cards.filter((c) => c.answered).length || 0,
      files: fileCount,
      fetched: [files.instruction, ...files.sections.flatMap((s) => s.files)].filter((f) => f && typeof f.text === 'string').length,
      withContents,
      done: !!done?.done
    }
  };
}

/* ---------- reading the answers ---------- */

const TBB_TOP = new Map([
  ['axes', 'axes'], ['axis', 'axes'], ['blindreview', 'axes'], ['ratings', 'axes'], ['blind', 'blind'],
  ['issues', 'issues'], ['issuesfound', 'issues'],
  ['quickcheck', 'quick_check'], ['quick', 'quick_check'],
  ['findings', 'findings'], ['cards', 'findings'],
  ['minutes', 'minutes'], ['time', 'minutes'], ['timespent', 'minutes'],
  ['feedback', 'feedback'],
  ['taskroute', 'task_route'], ['routetask', 'task_route'], ['wholetask', 'task_route'],
  ['task', null], ['project', null], ['status', null]
]);

const TBB_CARD_KEYS = new Map([
  ['n', 'n'], ['number', 'n'], ['index', 'n'], ['id', 'id'],
  ['real', 'real'], ['isreal', 'real'], ['verdict', 'real'], ['isthisfindingreal', 'real'],
  ['severity', 'severity'], ['level', 'severity'],
  ['evidence', 'evidence'], ['whyevidence', 'evidence'], ['basis', 'evidence'],
  ['impact', 'impact'], ['whyimpact', 'impact'],
  ['fixvalid', 'fix_valid'], ['fix', 'fix_valid'], ['isthefixvalid', 'fix_valid'],
  ['rationale', 'rationale'], ['reason', 'rationale'], ['why', 'rationale'],
  ['wording', 'wording'], ['ourwording', 'wording'],
  ['expert', 'expert'], ['needsanotherexpert', 'expert'], ['route', 'expert'],
  ['title', null], ['text', null], ['answered', null], ['asks', null], ['wordinglabels', null]
]);

// Axes as { key: { rating, rationale, route } }, { key: "rating" }, or a list
// of { axis, rating, rationale }. A key is the page's (correct_work) or its
// label (Correct work passes), loosely.
function tbbAxisRows(v, unknown) {
  const rows = [];
  const add = (key, val, where) => {
    let row = val;
    if (typeof val === 'string') row = { rating: val };
    if (!row || typeof row !== 'object') throw new Error(`${where}: give a rating and a rationale.`);
    const out = { key: String(key) };
    for (const [k, value] of Object.entries(row)) {
      const kk = tbsKey(k);
      if (value === null || value === undefined) continue;
      if (['rating', 'answer', 'choice', 'value'].includes(kk)) out.rating = value;
      else if (['rationale', 'reason', 'why', 'comment'].includes(kk)) out.rationale = value;
      else if (['route', 'expert', 'needsanotherexpert', 'routing'].includes(kk)) out.route = value;
      else if (!['axis', 'key', 'name', 'label'].includes(kk)) unknown.push(`${where} "${k}"`);
    }
    rows.push(out);
  };
  if (Array.isArray(v)) v.forEach((r, i) => add(r?.axis ?? r?.key ?? r?.name ?? r?.label ?? i, r, `axis ${i + 1}`));
  else if (v && typeof v === 'object') for (const [k, r] of Object.entries(v)) add(k, r, `axis "${k}"`);
  else throw new Error('"axes" must be an object or a list.');
  return rows;
}

function tbbNormalize(input) {
  let data = input;
  if (typeof data === 'string') data = JSON.parse(data);
  if (data && !Array.isArray(data) && data.answers && typeof data.answers === 'object') data = data.answers;
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('JSON must be an object of answers.');

  const unknownKeys = [];
  const top = tbsPick(data, TBB_TOP, '', unknownKeys);
  // { "blind": { "axes", "issues" } } as well.
  if (top.blind && typeof top.blind === 'object') {
    for (const [k, v] of Object.entries(top.blind)) {
      const name = TBB_TOP.get(tbsKey(k));
      if (name && top[name] === undefined) top[name] = v;
    }
    delete top.blind;
  }
  const out = {};
  if (top.axes !== undefined) out.axes = tbbAxisRows(top.axes, unknownKeys);
  if (top.issues !== undefined) {
    out.issues = (Array.isArray(top.issues) ? top.issues : [top.issues]).filter(tbsGiven).map((v) => {
      const row = tbsIssueRow(v);
      if (row.text !== undefined && row.description === undefined) { row.description = row.whole ?? row.text; }
      if (typeof v !== 'object') delete row.title;
      delete row.text;
      delete row.whole;
      return row;
    });
  }
  if (top.quick_check !== undefined) {
    const q = top.quick_check;
    out.quick_check = typeof q === 'object' ? { answer: q.answer ?? q.value ?? q.choice, note: q.note ?? q.paths ?? q.text } : { answer: q };
  }
  if (top.findings !== undefined) {
    if (!Array.isArray(top.findings)) throw new Error('"findings" must be a list.');
    out.findings = top.findings.map((r, i) => {
      if (!r || typeof r !== 'object' || Array.isArray(r)) throw new Error(`Finding ${i + 1} must be an object.`);
      const row = tbsPick(r, TBB_CARD_KEYS, `finding ${i + 1}`, unknownKeys);
      if (row.wording !== undefined && (typeof row.wording !== 'object' || Array.isArray(row.wording))) {
        throw new Error(`Finding ${i + 1}: "wording" must be an object of field: text.`);
      }
      row.at = i;
      return row;
    });
  }
  if (top.minutes !== undefined) out.minutes = top.minutes;
  if (top.feedback !== undefined) out.feedback = top.feedback;
  if (top.task_route !== undefined) out.task_route = top.task_route;
  return { answers: out, unknownKeys };
}

const tbbAxisFor = (key) => {
  const w = tbsLoose(String(key).replace(/_/g, ' '));
  return tbbAxes().find((ax) => tbsLoose(ax.getAttribute('data-axis').replace(/_/g, ' ')) === w)
    || tbbAxes().find((ax) => tbsLoose(ax.querySelector('.aql')?.textContent) === w)
    || tbbAxes().find((ax) => tbsLoose(ax.querySelector('.aql')?.textContent).startsWith(w))
    || null;
};

// An option by its value or wording, loosely; "can't judge" finds "Can't judge".
function tbbMatch(options, value) {
  const w = tbsLoose(value);
  if (!w) return null;
  return options.find((o) => tbsLoose(o.value) === w || tbsLoose(o.text) === w)
    || (w.length >= 3 ? options.find((o) => tbsLoose(o.text || o.value).startsWith(w)) : null)
    || null;
}

function tbbValidate(a) {
  for (const row of a.axes || []) {
    const ax = tbbAxisFor(row.key);
    if (!ax) throw new Error(`No axis "${row.key}" on this page (it has: ${tbbAxes().map((x) => x.getAttribute('data-axis')).join(', ')}).`);
    if (row.rating !== undefined) {
      const opts = Array.from(ax.querySelectorAll('input[type="radio"]')).map((r) => ({ value: r.value, text: r.value }));
      if (!tbbMatch(opts, row.rating)) throw new Error(`${row.key}: "${row.rating}" is not one of: ${opts.map((o) => o.value).join(', ')}.`);
    }
  }
  if ((a.axes || a.issues) && !tbbStep(2)) throw new Error('This page has no Blind review step.');
}

/* ---------- writing ---------- */

async function tbbPick(g, value, base) {
  const opt = tbbMatch(g.options, value);
  if (!opt) return { ok: false, why: `no answer "${oneLine(value)}" (it offers: ${g.options.map((o) => o.text || o.value).join(', ')})` };
  if (g.kind === 'select') return tbsChoose(g.el, opt.text || opt.value, base);
  const input = g.inputs.find((i) => i.value === opt.value);
  if (input.checked) return unchanged({ ok: true, already: true });
  if (input.disabled) return { ok: false, why: 'the choice is locked' };
  skippedWrite = false;
  input.scrollIntoView({ block: 'center' });
  await tbsClickAway(input.closest('label') || input);
  await wait(base * 4);
  input.click();
  if (!await until(() => input.checked, { timeout: 1500, step: 60 })) {
    input.closest('label')?.click();
    if (!await until(() => input.checked, { timeout: 1500, step: 60 })) return { ok: false, why: 'the page did not take the click' };
  }
  await wait(settleMs);
  return { ok: true };
}

// A routing: true / false, or { domain, other, note }. A domain the list does
// not have goes in as "Other (type it)".
async function tbbWriteRoute(route, want, base, paste) {
  if (!route) return { ok: false, why: 'no routing here' };
  const on = want !== false && want !== null;
  const cb = route.querySelector('.aroute-cb input[type="checkbox"]');
  if (cb && cb.checked !== on) {
    cb.scrollIntoView({ block: 'center' });
    await wait(base * 3);
    setDiscrete(cb, on);
    await wait(settleMs);
  }
  if (!on || want === true) return { ok: true };
  const w = typeof want === 'string' ? { domain: want } : want;
  if (w.domain !== undefined && w.domain !== null) {
    const sel = route.querySelector('select.aroute-dom');
    if (sel) {
      const known = tbsMatchOption(sel, w.domain);
      if (known && known.value !== '__other') {
        const r = await tbsChoose(sel, known.textContent, base);
        if (!r.ok) return r;
      } else {
        const other = Array.from(sel.options).find((o) => o.value === '__other');
        if (!other) return { ok: false, why: `no domain "${w.domain}"` };
        await tbsChoose(sel, other.textContent, base);
        const box = route.querySelector('input.aroute-other');
        await until(() => box && isVisible(box), { timeout: 1500 });
        if (box) await tbsWriteInput(box, w.other || w.domain, base, paste);
      }
    }
  }
  if (w.other !== undefined && w.domain === undefined) {
    const box = route.querySelector('input.aroute-other');
    if (box && isVisible(box)) await tbsWriteInput(box, w.other, base, paste);
  }
  if (w.note !== undefined && w.note !== null) {
    const box = route.querySelector('input.aroute-note, textarea.aroute-note');
    if (!box) return { ok: false, why: 'no note box' };
    await until(() => isVisible(box), { timeout: 1500 });
    await tbsWriteInput(box, w.note, base, paste);
  }
  return { ok: true };
}

// A one-shot "OK" to the page's own confirm(), set up by the panel in the
// page's world; the message it answered is left on the root element.
const tbbDialogSaid = () => document.documentElement.getAttribute('data-cc-dialog') || null;

const tbbAccept = (t) => (DECLINE.test(t) ? 99 : /^(yes|submit|confirm|ok|mark|done|continue|lock)\b/i.test(t) ? 0 : 99);

async function tbbPressAndConfirm(btn, base) {
  btn.scrollIntoView({ block: 'center' });
  await wait(base * 5);
  document.documentElement.removeAttribute('data-cc-dialog');
  btn.click();
  await confirmIfAsked(tbbAccept);
}

async function tbbSubmitBlind(base = 200) {
  if (tbbLocked()) return { submitted: true, already: true };
  const btn = tbbSubmitBtn();
  if (!btn) return { submitted: false, why: 'no Submit blind review button' };
  const missing = tbbAxes().map(tbbReadAxis).filter((a) => !a.rating || !a.rationale).map((a) => a.label || a.key);
  if (missing.length) return { submitted: false, why: `not rated with a rationale yet: ${missing.join(', ')}` };
  if (!await until(() => !btn.disabled, { timeout: 5000 })) return { submitted: false, why: 'Submit blind review stayed disabled' };
  const msg = oneLine(tbbStep(2).querySelector('.amsg')?.textContent);
  await tbbPressAndConfirm(btn, base);
  const fresh = () => {
    const m = oneLine(tbbStep(2)?.querySelector('.amsg')?.textContent);
    return m && m !== msg ? m : null;
  };
  await until(() => tbbLocked() || fresh(), { timeout: 20000, step: 150 });
  if (tbbLocked()) {
    await until(tbbStep3Open, { timeout: 15000, step: 200 });
    return { submitted: true, step3: tbbStep3Open(), dialog: tbbDialogSaid(), message: fresh() };
  }
  return { submitted: false, why: fresh() || 'the page did not lock step 2', dialog: tbbDialogSaid() };
}

async function tbbMarkDone(base = 200) {
  if (tbbIsDone()) return { done: true, already: true };
  const btn = tbbMarkBtn();
  if (!btn) return { done: false, why: `no Mark task done button${tbbReadDone()?.note ? ` (${tbbReadDone().note})` : ''}` };
  if (!await until(() => !btn.disabled, { timeout: 5000 })) return { done: false, why: 'Mark task done stayed disabled' };
  await tbbPressAndConfirm(btn, base);
  await until(() => tbbIsDone() || !btn.isConnected, { timeout: 20000, step: 150 });
  return { done: tbbIsDone() || !btn.isConnected, dialog: tbbDialogSaid() };
}

async function tbbSubmitStep3(base = 200) {
  const btn = tbbStep3Submit();
  if (!btn) return { submitted: false, none: true };
  if (btn.disabled) return { submitted: false, why: `"${buttonText(btn)}" is disabled` };
  await tbbPressAndConfirm(btn, base);
  await wait(settleMs * 4);
  return { submitted: true, text: buttonText(btn), dialog: tbbDialogSaid() };
}

// Which card a row is for: its id, else its number, else its place.
function tbbCardFor(row, cards) {
  if (row.id) {
    const i = cards.findIndex((c, k) => tbbCardId(c, k) === String(row.id));
    if (i >= 0) return { card: cards[i], index: i };
    if (row.n === undefined) return { why: `no finding with id ${row.id}` };
  }
  const n = row.n !== undefined ? Number(row.n) : row.at + 1;
  if (!Number.isInteger(n) || n < 1 || n > cards.length) return { why: `no finding number ${row.n ?? n} (the page has ${cards.length})` };
  return { card: cards[n - 1], index: n - 1 };
}

async function tbbOpenAll(scope) {
  let opened = 0;
  for (const d of scope.querySelectorAll('details:not(.ahow)')) {
    if (!d.open) { d.open = true; opened++; }
  }
  if (opened) await wait(settleMs * 2);
}

async function applyTbBlind(input, options = {}) {
  if (busy) throw new Error('Already typing. Press Stop first.');
  const { answers: a, unknownKeys } = tbbNormalize(input);
  if (!Object.keys(a).length && !options.submit && !options.markDone) {
    throw new Error('No answers to write - nothing in the JSON is a TB Science Blind field.');
  }
  if (!isTbbPage()) throw new Error('This does not look like a TB Science Blind review page.');
  tbbValidate(a);

  const base = Math.max(0, Number(options.speed ?? 200));
  const paste = options.entry === 'paste';
  const gap = Math.max(0, Number(options.gap ?? 2000));
  tbsAway = options.clickAway !== false;

  const skippedFields = [];
  const refused = [];
  const warnings = [];
  const truncated = [];
  const steps = [];
  let filled = 0;
  let requested = 0;

  hiddenDuringRun = false;
  settleMs = settleFor(gap);
  busy = true;
  cancelled = false;
  stayAwake();
  const say = (text, index = 0, total = 0) => { progress = { index, total, phase: 'writing', unit: 'part', text }; };

  const writeText = async (ctl, value, where) => {
    const r = await tbsWriteControl(ctl, value, base, paste);
    if (r?.truncated) truncated.push(where);
    if (r && r.ok === false) { refused.push(`${where} - ${r.why}`); return false; }
    await gapPause(gap);
    return true;
  };

  try {
    /* the whole task's routing */
    if (a.task_route !== undefined) {
      requested++;
      const route = document.querySelector('.atroute .aroute');
      const r = await tbbWriteRoute(route, a.task_route, base, paste);
      if (r.ok) filled++; else refused.push(`whole task routing - ${r.why}`);
    }

    /* step 2 */
    const locked = tbbLocked();
    if ((a.axes || a.issues) && locked) {
      const differs = (a.axes || []).filter((row) => {
        const now = tbbReadAxis(tbbAxisFor(row.key));
        return (row.rating !== undefined && tbsLoose(row.rating) !== tbsLoose(now.rating))
          || (row.rationale !== undefined && oneLine(row.rationale) !== oneLine(now.rationale));
      });
      warnings.push(differs.length
        ? `Step 2 is submitted and locked; ${differs.length} axis answer(s) that differ were left as the page has them.`
        : 'Step 2 is submitted and locked; its answers were left as they are.');
    } else {
      const rows = (a.axes || []).map((row) => ({ ...row, ax: tbbAxisFor(row.key) }))
        .sort((x, y) => tbbAxes().indexOf(x.ax) - tbbAxes().indexOf(y.ax));
      for (const [i, row] of rows.entries()) {
        checkCancelled();
        const name = oneLine(row.ax.querySelector('.aql')?.textContent) || row.key;
        say(`${name}…`, i + 1, rows.length);
        if (document.hidden) hiddenDuringRun = true;
        requested++;
        let ok = true;
        if (row.rating !== undefined) {
          const radios = Array.from(row.ax.querySelectorAll('input[type="radio"]'));
          const g = { kind: 'radio', inputs: radios, options: radios.map((r) => ({ value: r.value, text: r.value })) };
          const r = await tbbPick(g, row.rating, base);
          if (!r.ok) { refused.push(`${name} rating - ${r.why}`); ok = false; } else await gapPause(gap);
        }
        if (row.route !== undefined) {
          const route = row.ax.querySelector('.aroute');
          await until(() => route && route.style.display !== 'none', { timeout: 1500 });
          const r = await tbbWriteRoute(route, row.route, base, paste);
          if (!r.ok) { refused.push(`${name} routing - ${r.why}`); ok = false; }
        }
        if (row.rationale !== undefined) {
          const box = tbbRationaleBox(row.ax);
          if (!box) { skippedFields.push(`${name} rationale`); ok = false; } else if (!await writeText(box, row.rationale, `${name} rationale`)) ok = false;
        }
        if (ok) filled++;
      }

      const issues = a.issues || [];
      for (let i = 0; i < issues.length; i++) {
        checkCancelled();
        say(`Issue ${i + 1} of ${issues.length}…`, i + 1, issues.length);
        requested++;
        if (i >= tbbIssueItems().length) {
          const add = Array.from(tbbIssueBox()?.querySelectorAll('button') || []).find((b) => /add issue/i.test(buttonText(b)));
          if (!add) { refused.push(`issue ${i + 1} - no "+ Add issue" button`); break; }
          const before = tbbIssueItems().length;
          add.scrollIntoView({ block: 'center' });
          await wait(settleMs);
          add.click();
          if (!await until(() => tbbIssueItems().length > before, { timeout: 3000 })) {
            refused.push(`issue ${i + 1} - "+ Add issue" added nothing`);
            break;
          }
          await wait(settleMs);
        }
        const item = tbbIssueItems()[i];
        const ctls = tbbIssueControls(item);
        const issue = { ...issues[i] };
        if (issue.evidence && !ctls.evidence && ctls.description) {
          issue.description = [issue.description, issue.evidence].filter(Boolean).join('\n\n');
          delete issue.evidence;
        }
        // The form asks for a description, type, severity and evidence; a
        // title is only kept where it has a box of its own.
        if (issue.title && !ctls.title) {
          if (!issue.description && ctls.description) issue.description = issue.title;
          delete issue.title;
        }
        let ok = true;
        for (const [key, value] of Object.entries(issue)) {
          if (value === '' || value === null || value === undefined) continue;
          const ctl = ctls[key];
          if (!ctl) { skippedFields.push(`issue ${i + 1} "${key}"`); ok = false; continue; }
          let v = value;
          // A type list not seen before: the nearest wording, said in the warnings.
          if (ctl.tagName === 'SELECT' && !tbsMatchOption(ctl, v)) {
            const near = tbbNearest(ctl, v);
            if (near) { warnings.push(`issue ${i + 1}: "${v}" is not a ${key} on the page; picked "${near}".`); v = near; }
          }
          if (!await writeText(ctl, v, `issue ${i + 1} ${key}`)) ok = false;
        }
        if (ok) filled++;
      }
      const left = tbbIssueItems().length - issues.length;
      if (a.issues && left > 0) warnings.push(`${left} issue(s) already on the page beyond the JSON's were left as they are.`);

      if (options.submit) {
        checkCancelled();
        say('Submit blind review…');
        const r = await tbbSubmitBlind(base);
        steps.push(r.submitted ? (r.already ? 'Step 2 was already submitted.' : 'Submitted the blind review.') : `Blind review not submitted - ${r.why}`);
        if (!r.submitted) refused.push(`Submit blind review - ${r.why}`);
        if (r.dialog) steps.push(`The page asked: "${r.dialog}" - answered OK.`);
      }
    }

    /* step 3 */
    if (a.quick_check || a.findings) {
      if (!tbbStep3Open() && tbbLocked()) await until(tbbStep3Open, { timeout: 15000, step: 200 });
      if (!tbbStep3Open()) {
        refused.push('Step 3 (Review our findings) is not open yet - it opens once the blind review is submitted');
      } else {
        await tbbOpenAll(tbbStep(3));
        if (a.quick_check) {
          checkCancelled();
          requested++;
          say('Quick check…');
          const g = tbbQuickGroup();
          if (!g) skippedFields.push('quick check');
          else {
            let ok = true;
            if (a.quick_check.answer !== undefined && a.quick_check.answer !== null) {
              const r = await tbbPick(g, a.quick_check.answer, base);
              if (!r.ok) { refused.push(`quick check - ${r.why}`); ok = false; } else await gapPause(gap);
            }
            if (a.quick_check.note) {
              const q = tbbReadQuick();
              const sec = tbbStep(3);
              let box = g.el;
              while (box.parentElement && box.parentElement !== sec && !tbbCards().some((c) => box.parentElement.contains(c))) box = box.parentElement;
              const note = Array.from(box.querySelectorAll(TBB_TEXT)).find((c) => !c.closest('.aroute'));
              if (!note) { if (q) warnings.push('The quick check has no text box; its note was left out.'); } else if (!await writeText(note, a.quick_check.note, 'quick check note')) ok = false;
            }
            if (ok) filled++;
          }
        }

        const cards = tbbCards();
        const rows = [];
        for (const row of a.findings || []) {
          const t = tbbCardFor(row, cards);
          if (t.why) refused.push(`finding ${row.n ?? row.at + 1} - ${t.why}`);
          else rows.push({ ...row, card: t.card, index: t.index });
        }
        rows.sort((x, y) => x.index - y.index);
        for (const [k, row] of rows.entries()) {
          checkCancelled();
          const name = `Finding ${row.index + 1}`;
          say(`${name} of ${cards.length}…`, k + 1, rows.length);
          if (document.hidden) hiddenDuringRun = true;
          requested++;
          row.card.scrollIntoView({ block: 'center' });
          let ok = true;
          let roles = tbbCardChoices(row.card);
          // Can't judge on Real, Severity or Fix valid turns on "needs another
          // expert": the routing comes after the choices.
          for (const role of ['real', 'severity', 'evidence', 'impact', 'fix_valid']) {
            if (row[role] === undefined || row[role] === null) continue;
            roles = tbbCardChoices(row.card);
            const g = roles[role];
            if (!g) {
              if (role === 'fix_valid') warnings.push(`${name}: no "Is the fix valid?" question (a finding without a proposed fix); left out.`);
              else { skippedFields.push(`${name} "${role}"`); ok = false; }
              continue;
            }
            const r = await tbbPick(g, row[role], base);
            if (!r.ok) { refused.push(`${name} ${role} - ${r.why}`); ok = false; } else await gapPause(gap);
          }
          if (row.wording) {
            let texts = tbbCardTexts(row.card);
            if (!texts.wording.length) {
              const edit = Array.from(row.card.querySelectorAll('button, summary')).find((b) => /our wording|edit/i.test(oneLine(b.textContent)));
              if (edit) { edit.click(); await wait(settleMs * 2); texts = tbbCardTexts(row.card); }
            }
            for (const [key, value] of Object.entries(row.wording)) {
              if (value === null || value === undefined) continue;
              const f = texts.wording.find((w) => w.key === key)
                || texts.wording.find((w) => tbsLoose(w.label).includes(tbsLoose(key.replace(/_/g, ' '))));
              if (!f) { skippedFields.push(`${name} wording "${key}"`); ok = false; continue; }
              if (!await writeText(f.el, value, `${name} wording ${key}`)) ok = false;
            }
          }
          if (row.expert !== undefined) {
            const route = row.card.querySelector('.aroute');
            if (!route) {
              if (row.expert) { skippedFields.push(`${name} "needs another expert"`); ok = false; }
            } else {
              const r = await tbbWriteRoute(route, row.expert, base, paste);
              if (!r.ok) { refused.push(`${name} needs another expert - ${r.why}`); ok = false; }
            }
          }
          if (row.rationale !== undefined) {
            const box = tbbCardTexts(row.card).rationale;
            if (!box) { skippedFields.push(`${name} rationale`); ok = false; } else if (!await writeText(box, row.rationale, `${name} rationale`)) ok = false;
          }
          if (ok) filled++;
        }
        if (options.submitFindings) {
          const r = await tbbSubmitStep3(base);
          if (r.submitted) steps.push(`Pressed "${r.text}" in step 3.`);
          else if (!r.none) refused.push(`step 3 - ${r.why}`);
        }
      }
    }

    /* step 4 */
    if (a.minutes !== undefined && a.minutes !== null && a.minutes !== '') {
      requested++;
      const box = tbbStep(4)?.querySelector('input.aselft');
      if (!box) skippedFields.push('"minutes"');
      else if (await writeText(box, String(Math.round(Number(a.minutes))), 'minutes')) filled++;
    }
    if (a.feedback) {
      requested++;
      const box = tbbStep(4)?.querySelector('textarea.afbtext');
      if (!box) skippedFields.push('"feedback"');
      else if (await writeText(box, a.feedback, 'feedback')) {
        filled++;
        warnings.push('The feedback is typed in but not sent: press Send feedback yourself if you want it sent.');
      }
    }
    if (options.markDone) {
      checkCancelled();
      say('Mark task done…');
      const r = await tbbMarkDone(base);
      steps.push(r.done ? (r.already ? 'The task was already done.' : 'Marked the task done.') : `Task not marked done - ${r.why}`);
      if (!r.done) refused.push(`Mark task done - ${r.why || 'the page did not take it'}`);
    }
  } finally {
    busy = false;
    progress = null;
    settleMs = SETTLE;
    letSleep();
  }

  return {
    project: 'tbblind',
    requested,
    filled,
    steps,
    state: tbbState(),
    ranInBackground: hiddenDuringRun,
    skippedFields,
    truncated,
    refused,
    unknownKeys,
    warnings
  };
}

// The option nearest some wording, by the words they share.
function tbbNearest(sel, value) {
  const want = new Set(tbsLoose(value).split(' ').filter((w) => w.length > 2));
  let best = null;
  let score = 0;
  for (const o of sel.options) {
    if (!o.value) continue;
    const words = tbsLoose(o.textContent).split(' ');
    const s = words.filter((w) => want.has(w)).length;
    if (s > score) { score = s; best = oneLine(o.textContent); }
  }
  if (best) return best;
  const other = Array.from(sel.options).find((o) => /^other\b/i.test(oneLine(o.textContent)));
  return other ? oneLine(other.textContent) : null;
}

/* ---------- for the auto review ---------- */

function tbbState() {
  const tbb = isTbbPage();
  const head = tbb ? tbbHead() : {};
  const axes = tbb ? tbbAxes().map(tbbReadAxis) : [];
  const cards = tbb ? tbbCards().map(tbbReadCard) : [];
  const quick = tbb ? tbbReadQuick() : null;
  const done = tbb && tbbIsDone();
  const locked = tbb && tbbLocked();
  const open3 = tbb && tbbStep3Open();
  const unrated = axes.filter((a) => !a.rating || !a.rationale).map((a) => a.label || a.key);
  const unanswered = cards.filter((c) => !c.answered).map((c) => `Finding ${c.n}`);
  if (quick && !quick.answer) unanswered.unshift('Quick check');
  // The page's own count ("0 of 3 reviewed") when the cards read answered.
  if (open3 && !unanswered.length && tbbStep3Left()) unanswered.push('Findings the page counts as not reviewed');
  const mark = tbb ? tbbMarkBtn() : null;
  let stage = null;
  if (tbb) {
    stage = done ? 'done'
      : !locked ? 'blind'
        : !open3 ? 'waiting'
          : unanswered.length || !cards.length ? 'findings' : 'ready';
  }
  return {
    tbb,
    url: location.href,
    title: document.title || null,
    task: head.task || null,
    path: head.path || null,
    status: head.status || null,
    stage,
    locked,
    step3: open3,
    axes: axes.length,
    unrated,
    findings: cards.length,
    unanswered,
    mark: mark ? { text: buttonText(mark), disabled: mark.disabled } : null,
    done,
    back: !!document.querySelector('button.aback, a.aback')
  };
}

// The "Download task folder" zip, fetched by the page with its own sign-in.
async function tbbZipBytes() {
  const z = tbbReadFiles().zip;
  if (!z) throw new Error('No "Download task folder" link on this page.');
  const res = await fetch(z.url, { credentials: 'include' });
  if (!res.ok) throw new Error(`The task zip answered ${res.status}.`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return { name: z.name || `${tbbHead().task || 'task'}.zip`, size: bytes.length, base64: btoa(bin) };
}

// Everything on an index page that could open a task, in a fixed order so
// openTask can find the same one again. "Your tasks" draws each task's
// status as a chip (chip ast ast-<status>), as the task page does: a row is
// the largest block around one chip that holds no other. Without chips:
// links, buttons, and rows that show a pointer.
const TBB_CHROME = /feedback|sign(ed)? (in|out)|log ?(in|out)|guideline|help|download|your tasks|expert annotation|send|reset/i;
const TBB_CHIP = '.chip.ast, .ast[class*="ast-"]';

function tbbListRows() {
  if (isTbbPage()) return [];
  const root = document.querySelector('.wrap, main') || document.body;
  const chips = Array.from(root.querySelectorAll(TBB_CHIP)).filter((c) => !c.closest('.topbar, .afbpanel'));
  const rows = [];
  for (const chip of chips) {
    let row = chip;
    while (row.parentElement && row.parentElement !== root && row.parentElement.querySelectorAll(TBB_CHIP).length === 1) row = row.parentElement;
    if (!rows.includes(row)) rows.push(row);
  }
  return rows;
}

function tbbOpeners() {
  const rows = tbbListRows();
  if (rows.length) return rows;
  const here = location.href.split('#')[0];
  const seen = new Set();
  const out = [];
  const consider = (el) => {
    if (seen.has(el) || el.closest('.topbar, .afbpanel') || el.hasAttribute('download')) return;
    const text = oneLine(el.textContent);
    if (!text || text.length > 300 || TBB_CHROME.test(text)) return;
    if (el.matches('a[href]')) {
      let url;
      try { url = new URL(el.getAttribute('href'), location.href); } catch { return; }
      if (!/^https?:$/.test(url.protocol) || url.origin !== location.origin) return;
      if (url.href === location.href || (url.href.split('#')[0] === here && !url.hash)) return;
      if (/\.(zip|pdf|csv|json)$/i.test(url.pathname) || /\/api\//.test(url.pathname)) return;
    }
    seen.add(el);
    out.push(el);
  };
  for (const el of document.querySelectorAll('a[href], button, [role="button"], [role="link"]')) consider(el);
  if (!out.length) {
    const root = document.querySelector('.wrap, main') || document.body;
    for (const el of Array.from(root.querySelectorAll('div, li, tr')).slice(0, 3000)) {
      if (getComputedStyle(el).cursor !== 'pointer') continue;
      if (el.parentElement && getComputedStyle(el.parentElement).cursor === 'pointer') continue;
      consider(el);
    }
  }
  return out;
}

// What an opener says, as drawn: a row's parts apart, not run together.
const tbbOpenerText = (el) => oneLine(el.innerText || el.textContent).slice(0, 200);

function tbbTaskLinks() {
  const rows = tbbListRows().length > 0;
  const links = tbbOpeners().map((el, index) => {
    const row = rows ? el : el.closest('li, tr, .card, [class*="task"], [class*="row"]') || el.parentElement;
    const chip = rows ? el.querySelector(TBB_CHIP) : null;
    return {
      index,
      text: tbbOpenerText(el),
      href: el.matches('a[href]') ? el.href : el.querySelector?.('a[href]')?.href || null,
      status: chip ? oneLine(chip.textContent) : null,
      context: oneLine(row?.innerText || row?.textContent).slice(0, 300)
    };
  });
  return { url: location.href, tbb: isTbbPage(), rows, links };
}

// What in a row may open it, the likeliest first: its own link or button,
// then what its handler may sit on (a pointer, an onclick, the task's name),
// deepest first, then the row itself. A click lands on what is clicked and
// bubbles up, never down, so a click on the row misses a handler on its
// title.
function tbbClickTargets(row) {
  const out = [];
  const add = (el) => { if (el && !out.includes(el) && !el.disabled && !TBB_CHROME.test(oneLine(el.textContent))) out.push(el); };
  for (const el of row.querySelectorAll('a[href], button, [role="button"], [role="link"], [onclick], [tabindex]')) add(el);
  const pointer = Array.from(row.querySelectorAll('*')).filter((el) => getComputedStyle(el).cursor === 'pointer');
  for (const el of pointer.reverse()) add(el);
  for (const el of row.querySelectorAll('h1, h2, h3, h4, b, strong, .ah2, [class*="name"], [class*="title"]')) add(el);
  add(row);
  return out.slice(0, 8);
}

function tbbFire(el) {
  const r = el.getBoundingClientRect();
  const at = { bubbles: true, cancelable: true, composed: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
  el.dispatchEvent(new PointerEvent('pointerdown', { ...at, pointerType: 'mouse', isPrimary: true }));
  el.dispatchEvent(new MouseEvent('mousedown', at));
  el.dispatchEvent(new PointerEvent('pointerup', { ...at, pointerType: 'mouse', isPrimary: true }));
  el.dispatchEvent(new MouseEvent('mouseup', at));
  el.click();
}

async function tbbOpenTask({ index, text }) {
  const el = tbbOpeners()[index];
  if (!el) throw new Error(`No task link ${index} on this page any more.`);
  if (text && tbbOpenerText(el) !== text) throw new Error('The task list changed; read it again.');
  const before = location.href;
  const moved = () => isTbbPage() || location.href !== before;
  const targets = tbbListRows().length ? tbbClickTargets(el) : [el];
  for (const [i, t] of targets.entries()) {
    t.scrollIntoView({ block: 'center' });
    await wait(i ? 300 : 600);
    tbbFire(t);
    if (await until(moved, { timeout: 2500, step: 150 })) return { clicked: true, opened: true, tries: i + 1 };
  }
  return { clicked: true, opened: false, tries: targets.length, why: `nothing in the row opened the task (${targets.length} place${targets.length === 1 ? '' : 's'} clicked)` };
}

async function tbbBack() {
  const btn = document.querySelector('button.aback, a.aback');
  if (!btn) return { clicked: false };
  btn.scrollIntoView({ block: 'center' });
  await wait(400);
  btn.click();
  return { clicked: true };
}

/* ---------- registration ---------- */

PAGE_PROJECTS.tbblind = {
  detect: () => (isTbbPage() ? 'its blind review steps' : null),
  read: readTbBlind,
  apply: applyTbBlind,
  commands: {
    state: async () => tbbState(),
    submitBlind: async () => tbbSubmitBlind(200),
    markDone: async () => tbbMarkDone(200),
    zip: tbbZipBytes,
    taskLinks: async () => tbbTaskLinks(),
    openTask: tbbOpenTask,
    back: tbbBack
  },
  ping: () => {
    if (!isTbbPage()) return { tbblind: null };
    const s = tbbState();
    return { tbblind: { task: s.task, stage: s.stage, axes: s.axes, unrated: s.unrated.length, findings: s.findings, unanswered: s.unanswered.length, done: s.done } };
  }
};
