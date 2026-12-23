/* Criteria Catcher - side panel: TB Science Blind review.

   The four-step expert annotation of one TB-Science task. The Content block
   opens with the task, its path, domain and status and the task zip, then
   the task files by part and the instruction, then step 2 (the eight axes
   with what each answer means, the rating and rationale given so far, the
   issues), step 3 once it is open (the quick check and every finding card),
   step 4, and last, when the catch was asked for them, the contents of the
   task files. The Answers box is what gets edited and written back.

   Needs panel/core.js and panel/tbscience.js (its field helpers). */

function tbbRenderRoute(r) {
  if (!r || !r.on) return null;
  return `Routed to another expert: ${r.domain === 'Other' ? r.other || 'Other' : r.domain || '(no domain)'}${r.note ? ` — ${r.note}` : ''}`;
}

function tbbRenderAxis(a) {
  const lines = [`${a.label || a.key} (${a.key}) — ${a.question || ''}`.trim()];
  if (a.lookFor) lines.push(`  Look for: ${a.lookFor}`);
  if (a.note) lines.push(`  ${a.note}`);
  for (const o of a.options) lines.push(`  - ${o.value}${o.meaning ? `: ${o.meaning}` : ''}`);
  lines.push(`  Rating: ${a.rating || '(none)'}`);
  lines.push(tbsIndent(tbsField('Rationale', a.rationale)));
  const route = tbbRenderRoute(a.route);
  if (route) lines.push(`  ${route}`);
  return lines.join('\n');
}

function tbbRenderCard(c, total) {
  const lines = [];
  if (c.id) lines.push(`ID: ${c.id}`);
  lines.push(c.text || '(no text read)');
  lines.push('');
  for (const [role, opts] of Object.entries(c.asks || {})) {
    lines.push(`${role}: ${c[role] ?? '(none)'}   [${opts.join(' / ')}]`);
  }
  lines.push(tbsField('Rationale', c.rationale));
  for (const [k, v] of Object.entries(c.wording || {})) {
    lines.push(tbsField(`Our wording, ${k}${c.wordingLabels?.[k] ? ` (${c.wordingLabels[k]})` : ''}`, v));
  }
  const route = tbbRenderRoute(c.route);
  if (route) lines.push(route);
  lines.push(c.answered ? 'Answered.' : 'Not answered yet.');
  return { title: `Finding ${c.n} of ${total}${c.title ? ` — ${c.title}` : ''}`, body: lines.join('\n') };
}

function renderTbBlind(c) {
  const out = [];
  const part = (title, body) => {
    if (!body) return;
    out.push(`${title}\n${'-'.repeat(Math.min(title.length, 72))}\n${body}\n`);
  };

  const head = [c.task || '(no task name on this page)'];
  if (c.path) head.push(`Path: ${c.path}`);
  if (c.domain) head.push(`Domain: ${c.domain}`);
  head.push(`Status: ${c.status || '(none shown)'}`);
  if (c.project) head.push(c.project);
  if (c.source) head.push(c.source);
  if (c.zip) head.push(`Task zip: ${c.zip.label || 'zip'} — ${c.zip.url}${c.zip.note ? ` (${c.zip.note})` : ''}`);
  if (c.url) head.push(`Page: ${c.url}`);
  const route = tbbRenderRoute(c.taskRoute);
  if (route) head.push(`Whole task: ${route}`);
  out.push(head.join('\n') + '\n');

  const sections = c.sections || [];
  const fileCount = sections.reduce((n, s) => n + s.files.length, 0);
  part(`Step 1. Task files (${fileCount})`, sections.map((s) => {
    const lines = [`${s.title || s.key}${s.count ? ` (${s.count})` : ''}${s.note ? ` — ${s.note}` : ''}`];
    for (const f of s.files) lines.push(`  ${f.path}${f.size ? ` (${f.size})` : ''}${f.note ? ` — ${f.note}` : ''}`);
    return lines.join('\n');
  }).join('\n\n'));

  part('Task instruction', c.instruction?.text || '(not on this page)');

  const b = c.blind;
  if (b) {
    const lines = b.axes.map(tbbRenderAxis);
    lines.push('');
    lines.push(b.issues.length
      ? `Issues found (${b.issues.length}):\n${b.issues.map((x, i) => `${i + 1}. ${Object.entries(x).map(([k, v]) => `${k}: ${v || '(empty)'}`).join(' · ')}`).join('\n')}`
      : 'Issues found: none yet');
    lines.push(b.locked ? 'Submitted: step 2 is locked.' : `Not submitted yet${b.submit ? ` (${b.submit.text}${b.submit.disabled ? ', disabled' : ''})` : ''}.`);
    if (b.message) lines.push(`Page says: ${b.message}`);
    part('Step 2. Blind review', lines.join('\n'));
  }

  const f = c.findings;
  if (f) {
    if (!f.open) part('Step 3. Review our findings', f.note || 'Not open yet.');
    else {
      const lines = [];
      if (f.quick) {
        lines.push(`Quick check: ${f.quick.question || ''}`.trim());
        if (f.quick.text) lines.push(tbsIndent(f.quick.text));
        lines.push(`  Answer: ${f.quick.answer || '(none)'}   [${f.quick.options.join(' / ')}]`);
        if (f.quick.note !== null) lines.push(tbsIndent(tbsField('Note', f.quick.note)));
      }
      lines.push(`${f.cards.length} finding card${f.cards.length === 1 ? '' : 's'}, ${f.cards.filter((x) => x.answered).length} answered.`);
      if (f.raw) lines.push(`No finding card was recognised. The step reads:\n${tbsIndent(f.raw)}`);
      part('Step 3. Review our findings', lines.join('\n'));
      for (const card of f.cards) {
        const { title, body } = tbbRenderCard(card, f.cards.length);
        part(title, body);
      }
    }
  }

  const d = c.done;
  if (d) {
    part('Step 4. Done', [
      `Minutes: ${d.minutes || '(empty)'}`,
      d.mark ? `${d.mark.text}${d.mark.disabled ? ' (disabled)' : ''}` : d.note || '',
      d.done ? 'The task is done.' : 'Not done yet.'
    ].filter(Boolean).join('\n'));
  }

  if (c.withContents) {
    const files = [c.instruction ? { ...c.instruction, path: c.instruction.name } : null, ...sections.flatMap((s) => s.files)]
      .filter((x) => x && typeof x.text === 'string');
    if (files.length) {
      out.push(`File contents (${files.length})\n${'='.repeat(20)}\n`);
      for (const x of files) out.push(`=== ${x.path}${x.size ? ` (${x.size})` : ''} ===\n${x.text.replace(/\s+$/, '')}\n`);
    }
  }
  return out.join('\n').trim();
}

for (const id of ['tbbFiles', 'tbbSubmit', 'tbbDone']) {
  $(id).addEventListener('change', () => save());
}

function tbbCatchStatus(data, meta) {
  const c = data.content || {};
  const bits = [`${meta.rated} of ${meta.axes} axes rated`, `${meta.issues} issue${meta.issues === 1 ? '' : 's'}`];
  bits.push(meta.locked ? 'step 2 submitted' : 'step 2 not submitted');
  if (meta.step3) bits.push(`${meta.answered} of ${meta.findings} finding${meta.findings === 1 ? '' : 's'} answered`);
  bits.push(`${meta.files} task file${meta.files === 1 ? '' : 's'}${meta.withContents ? `, ${meta.fetched} with their contents` : ''}`);
  if (meta.done) bits.push('marked done');
  let msg = `Caught ${c.task || 'the task'}: ${bits.join(', ')}.`;
  if (meta.step3 && !meta.findings) msg += '\nStep 3 is open, but no finding card was recognised; its text is in the Content block.';
  return { msg, kind: meta.axes ? 'ok' : '' };
}

function tbbApplyStatus(result) {
  const verb = $('entry').value === 'type' ? 'Typed' : 'Pasted';
  let msg = `${verb} ${result.filled} of ${result.requested} part${result.requested === 1 ? '' : 's'}.`;
  for (const s of result.steps) msg += `\n${s}`;
  const st = result.state || {};
  if (st.stage) {
    msg += `\nNow: ${{ blind: 'step 2 open', waiting: 'step 2 submitted, step 3 not open yet', findings: 'step 3 open', ready: 'every step answered', done: 'task done' }[st.stage] || st.stage}`
      + `${st.unrated?.length && st.stage === 'blind' ? ` (not rated: ${st.unrated.join(', ')})` : ''}`
      + `${st.unanswered?.length && st.stage === 'findings' ? ` (not answered: ${st.unanswered.join(', ')})` : ''}.`;
  }
  if (result.ranInBackground) msg += '\nPart of this ran while the tab was behind, which Chrome slows down.';
  for (const w of result.warnings) msg += `\n${w}`;
  if (result.unknownKeys.length) msg += `\nNot a TB Science Blind field: ${result.unknownKeys.join(', ')}`;
  if (result.skippedFields.length) msg += `\nNo field for: ${result.skippedFields.join(', ')}`;
  if (result.refused.length) msg += `\nWould not take: ${result.refused.join('\n')}`;
  if (result.truncated.length) msg += `\nCut to the field limit: ${result.truncated.join(', ')}`;
  const clean = result.filled === result.requested && !result.warnings.length && !result.unknownKeys.length
    && !result.skippedFields.length && !result.refused.length && !result.truncated.length;
  return { msg, clean };
}

function tbbBadge(res) {
  const t = res.tbblind;
  if (!t) return 'no TB Science Blind review found';
  const where = {
    blind: `step 2, ${t.axes - t.unrated} of ${t.axes} rated`,
    waiting: 'step 2 submitted',
    findings: `step 3, ${t.findings - t.unanswered} of ${t.findings} answered`,
    ready: 'ready to mark done',
    done: 'done'
  }[t.stage] || t.stage;
  return `${t.task || 'task'} · ${where}`;
}

// Submit blind review and Mark task done may ask "are you sure?" through the
// page's own confirm(), which would hold the page - and the fill - until a
// person answered. So before a fill that presses either, the page's confirm
// is answered OK once, for a question about submitting, locking or being
// done, and its alerts are noted rather than shown; the message is left on
// the root element for the page side to report. Both go back as they were
// after the answer, or after `minutes` if nothing asks.
async function tbbArmConfirm(tabId, minutes = 30) {
  await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    args: [minutes * 60000],
    func: (ms) => {
      const w = window;
      const keep = w.__ccConfirm || { confirm: w.confirm, alert: w.alert };
      clearTimeout(keep.timer);
      clearTimeout(keep.alertTimer);
      w.__ccConfirm = keep;
      const said = (m) => document.documentElement.setAttribute('data-cc-dialog', String(m ?? '').slice(0, 300));
      const restore = () => {
        w.confirm = keep.confirm;
        clearTimeout(keep.timer);
        keep.alertTimer = setTimeout(() => { w.alert = keep.alert; delete w.__ccConfirm; }, 15000);
      };
      w.confirm = function (m) {
        if (/submit|send|lock|done|complete|final|sure|cannot|can't|change/i.test(String(m))) {
          said(m);
          restore();
          return true;
        }
        return keep.confirm.call(w, m);
      };
      w.alert = function (m) { said(m); };
      keep.timer = setTimeout(() => { restore(); }, ms);
    }
  });
}

/* ---------- registration ---------- */

const TBB_PLACEHOLDER = `Paste or upload answers like this:

"answers": {
  "axes": {
    "instructions": { "rating": "Grader enforces unstated rules",
                      "rationale": "Line 212 of tests/test_predictor.py…" },
    "correct_work": { "rating": "Probably", "rationale": "…" },
    "overall": { "rating": "Keep with fixes", "rationale": "…" }
  },
  "issues": [ { "description": "…", "type": "…",
                "severity": "Medium", "evidence": "tests/x.py lines 40 to 52" } ],
  "quick_check": { "answer": "No" },
  "findings": [
    { "n": 1, "real": "Partly", "severity": "Medium",
      "evidence": "My own read of the task files and grader code",
      "impact": "Pass/fail flips", "fix_valid": "Partly",
      "rationale": "…", "wording": { "title": "…" } }
  ]
}

An axis is its key (correct_work) or its label; "Can't judge"
takes "route": { "domain", "note" }. Step 3 opens only once the
blind review is submitted. Anything left out is left alone.`;

PROJECTS.tbblind = {
  name: 'TB Science Blind',
  catch: 'Catch task',
  toInput: 'Send answers to input',
  copied: 'Answers copied into the input box.',
  placeholder: TBB_PLACEHOLDER,
  entry: 'type',

  render: (data) => renderTbBlind(data.content || {}),
  answers: (data) => data.answers || null,
  toInputText: (data) => answersJson(data.answers),

  catchOptions: () => ({ includeContents: $('tbbFiles').checked }),
  catchStatus: tbbCatchStatus,
  applyOptions: () => ({ submit: $('tbbSubmit').checked, submitFindings: $('tbbDone').checked, markDone: $('tbbDone').checked }),
  async beforeApply(tabId) {
    if ($('tbbSubmit').checked || $('tbbDone').checked) await tbbArmConfirm(tabId);
  },
  applyStatus: tbbApplyStatus,
  badge: tbbBadge,

  saveState: () => ({ tbbFiles: $('tbbFiles').checked, tbbSubmit: $('tbbSubmit').checked, tbbDone: $('tbbDone').checked }),
  loadState(s) {
    $('tbbFiles').checked = s.tbbFiles === true;
    $('tbbSubmit').checked = s.tbbSubmit === true;
    $('tbbDone').checked = s.tbbDone === true;
  }
};
