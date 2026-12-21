/* Criteria Catcher - side panel: TB Science.

   The final review of a Terminal Bench science task. The Content block opens
   with the task's name, its status line ("2 High · 4 Medium · 5 Low") and
   the Task files - the zip, then each part's files - then the instruction,
   every finding with its evidence and the review given so far, Missing
   issues, the Recommended fix, and last, when the catch was asked for them,
   the contents of every task file. The Answers box is what gets edited and
   written back.

   Needs panel/core.js. */

const tbsIndent = (text, by = '  ') => String(text).split('\n').map((l) => by + l).join('\n');

// A value that may run over several lines, set under its label.
const tbsField = (label, value) => {
  const v = value === null || value === undefined || value === '' ? '(empty)' : String(value);
  return v.includes('\n') ? `${label}:\n${tbsIndent(v)}` : `${label}: ${v}`;
};

// The lines of one file as the finding shows them, numbered, with the
// highlighted ones marked ">".
function tbsRenderEvidence(e) {
  const width = Math.max(1, ...e.lines.map((l) => String(l.n ?? '').length));
  const lines = e.lines.map((l) => `${l.marked ? '>' : ' '} ${String(l.n ?? '').padStart(width)} | ${l.text}`.trimEnd());
  return `${e.file || '(no file named)'}\n${tbsIndent(lines.join('\n'))}`;
}

function tbsRenderFinding(f, total) {
  const head = [f.severity, f.origin, ...(f.chips || []), f.state || (f.done ? 'checked' : null)].filter(Boolean);
  const title = `Finding ${f.n} of ${total}${head.length ? ` — ${head.join(' · ')}` : ''}`;
  const lines = [];
  if (f.id) lines.push(`ID: ${f.id}`);
  lines.push(tbsField('Title', f.title));
  const paras = f.text || [];
  lines.push(tbsField('Text', paras.length ? paras.join('\n\n') : ''));
  if (f.bullets?.length) lines.push(`Bullets:\n${tbsIndent(f.bullets.map((b) => `- ${b}`).join('\n'))}`);
  if (f.evidence?.length) {
    lines.push(`Evidence:\n${tbsIndent(f.evidence.map(tbsRenderEvidence).join('\n\n'))}`);
  }
  const r = f.review || {};
  lines.push(`Review: ${r.verdict || '(no verdict)'} · severity ${r.severity || '(none)'} · ${f.done ? '👍 checked' : 'not checked yet'}`);
  lines.push(tbsField('Rationale', r.rationale));
  if (r.saved) lines.push(r.saved);
  if (r.message) lines.push(`Page says: ${r.message}`);
  if (f.edited?.length) lines.push(`Changed from the original: ${f.edited.join(', ')}`);
  return { title, body: lines.join('\n') };
}

function renderTbScience(c) {
  const out = [];
  const part = (title, body) => {
    if (!body) return;
    out.push(`${title}\n${'-'.repeat(Math.min(title.length, 72))}\n${body}\n`);
  };

  const findings = c.findings || [];
  const head = [c.task || '(no task name on this page)'];
  head.push(`Status: ${c.status || '(no status line)'}`);
  head.push(`Reviewed: ${findings.filter((f) => f.done).length} of ${findings.length} finding${findings.length === 1 ? '' : 's'} checked`);
  if (c.zip) {
    head.push(`Task files: ${c.zip.label || 'zip'}${c.zip.size ? ` (${c.zip.size})` : ''} — ${c.zip.url}`);
    if (c.zip.taskId || c.zip.review) {
      head.push([c.zip.taskId ? `Task id: ${c.zip.taskId}` : '', c.zip.review ? `Review: ${c.zip.review}` : ''].filter(Boolean).join(' · '));
    }
  }
  if (c.url) head.push(`Page: ${c.url}`);
  out.push(head.join('\n') + '\n');

  const sections = c.sections || [];
  const fileCount = sections.reduce((n, s) => n + s.files.length, 0);
  part(`Task files (${fileCount})`, sections.map((s) => {
    const lines = [s.title + (s.note ? ` — ${s.note}` : '')];
    if (/instruction/i.test(s.title) && c.instruction) lines.push('  instruction.md (below)');
    for (const f of s.files) {
      lines.push(`  ${f.path}${f.size ? ` (${f.size})` : ''}${f.shown === false ? ' — path and size only' : ''}`);
    }
    return lines.join('\n');
  }).join('\n\n'));

  part('Task instruction', c.instruction || '(not on this page)');

  const counts = Object.entries(c.counts || {}).map(([k, n]) => `${n} ${k}`).join(' · ');
  out.push(`Findings (${findings.length}${counts ? `: ${counts}` : ''})\n${'='.repeat(20)}\n`);
  for (const f of findings) {
    const { title, body } = tbsRenderFinding(f, findings.length);
    part(title, body);
  }

  const m = c.missing;
  if (m) {
    const lines = [];
    if (m.guidance) lines.push(m.guidance);
    lines.push(m.issues?.length
      ? m.issues.map((x, i) => `${i + 1}. ${Object.entries(x).map(([k, v]) => `${k}: ${v || '(empty)'}`).join(' · ')}`).join('\n')
      : '(no issue added)');
    lines.push(`Nothing missing: ${m.nothingMissing ? 'ticked' : 'not ticked'} · ${m.done ? '👍 checked' : 'not checked yet'}`);
    lines.push(tbsField('Comment', m.comment));
    if (m.saved) lines.push(m.saved);
    if (m.message) lines.push(`Page says: ${m.message}`);
    part(m.title || 'Missing issues', lines.join('\n'));
  }

  const fx = c.fix;
  if (fx) {
    const lines = [fx.bullets?.length ? fx.bullets.map((b) => `- ${b}`).join('\n') : '(no bullets)'];
    lines.push(`Review: ${fx.verdict || '(no verdict)'} · ${fx.done ? '👍 checked' : 'not checked yet'}`);
    lines.push(tbsField('Rationale', fx.rationale));
    if (fx.saved) lines.push(fx.saved);
    if (fx.message) lines.push(`Page says: ${fx.message}`);
    if (fx.edited?.length) lines.push(`Changed from the original: ${fx.edited.join(', ')}`);
    part(fx.title || 'Recommended fix', lines.join('\n'));
  }

  const o = c.options || {};
  const choices = [];
  if (o.verdicts?.length) choices.push(`Verdict: ${o.verdicts.join(', ')}`);
  if (o.severities?.length) choices.push(`Severity: ${o.severities.join(', ')}`);
  choices.push('Rationale: required on each finding and on the fix before 👍 Checked, done');
  part('What the answers are chosen from', choices.join('\n'));

  if (c.withContents) {
    const files = sections.flatMap((s) => s.files).filter((f) => typeof f.text === 'string');
    if (files.length) {
      out.push(`File contents (${files.length})\n${'='.repeat(20)}\n`);
      for (const f of files) {
        out.push(`=== ${f.path}${f.size ? ` (${f.size})` : ''} ===\n${f.text.replace(/\s+$/, '')}\n`);
      }
    }
  }

  return out.join('\n').trim();
}

for (const id of ['tbsFiles', 'tbsDone']) {
  $(id).addEventListener('change', () => save());
}

function tbsCatchStatus(data, meta) {
  const c = data.content || {};
  const bits = [`${meta.findings} finding${meta.findings === 1 ? '' : 's'}${c.status ? ` (${c.status})` : ''}`];
  bits.push(`${meta.done} checked`);
  if (meta.instruction) bits.push('the instruction');
  bits.push(`${meta.files} task file${meta.files === 1 ? '' : 's'}${meta.withContents ? ' with their contents' : ''}`);
  if (meta.missing) bits.push('Missing issues');
  if (meta.fix) bits.push('the Recommended fix');
  let msg = `Caught ${c.task || 'the task'}: ${bits.join(', ')}.`;
  if (!meta.withContents) msg += '\nFile contents left out — tick "Include each task file\'s contents" to catch them too.';
  return { msg, kind: meta.findings ? 'ok' : '' };
}

function tbsApplyStatus(result) {
  const verb = $('entry').value === 'type' ? 'Typed' : 'Pasted';
  let msg = `${verb} ${result.filled} of ${result.requested} part${result.requested === 1 ? '' : 's'}`
    + ` (${result.findings} finding${result.findings === 1 ? '' : 's'}).`;
  if (result.pressed.length) msg += `\n👍 pressed on: ${result.pressed.join(', ')}.`;
  if (result.notPressed.length) msg += `\n👍 not pressed:\n${result.notPressed.join('\n')}`;
  msg += `\n${result.doneOnPage} of ${result.findingsOnPage} findings now show as checked.`;

  if (result.ranInBackground) msg += '\nPart of this ran while the tab was behind, which Chrome slows down.';
  for (const w of result.warnings) msg += `\n${w}`;
  if (result.unknownKeys.length) msg += `\nNot a TB-Science_final_review field: ${result.unknownKeys.join(', ')}`;
  if (result.skippedFields.length) msg += `\nNo field for: ${result.skippedFields.join(', ')}`;
  if (result.refused.length) msg += `\nWould not take: ${result.refused.join('\n')}`;
  if (result.truncated.length) msg += `\nCut to the field limit: ${result.truncated.join(', ')}`;

  const clean = result.filled === result.requested && !result.warnings.length && !result.notPressed.length
    && !result.unknownKeys.length && !result.skippedFields.length && !result.refused.length
    && !result.truncated.length;
  return { msg, clean };
}

function tbsBadge(res) {
  const t = res.tbscience;
  if (!t) return 'no TB-Science_final_review review found';
  return `${t.task || 'task'} · ${t.done} of ${t.findings} checked`;
}

/* ---------- registration ---------- */

const TBS_PLACEHOLDER = `Paste or upload answers like this:

"answers": {
  "findings": [
    { "n": 1, "id": "b91a16922964d0ed",
      "title": "Filling both stages from the 34 discrete results…",
      "text": "The two costs are already equal in 25 cases…",
      "verdict": "Real issue",
      "severity": "High",
      "rationale": "Checked against tests/test_outputs.py:109-129…" }
  ],
  "missing": { "issues": [], "nothing_missing": true, "comment": "" },
  "fix": { "bullets": ["Ask for the route…", "Reject a refined cost…"],
           "verdict": "Real issue", "rationale": "…" }
}

A finding is found by its id, else its n. Verdict is Real issue,
Not a real issue, Can't judge or Duplicate; severity High, Medium
or Low. "text" is a string, or a list for more paragraphs. A
missing issue is { "title", "text", "severity" } or a sentence or
two. Anything left out or null is left alone on the page.`;

PROJECTS.tbscience = {
  name: 'TB-Science_final_review',
  catch: 'Catch task',
  toInput: 'Send answers to input',
  copied: 'Answers copied into the input box.',
  placeholder: TBS_PLACEHOLDER,
  // Wording is fixed in place, as a reviewer would type it.
  entry: 'type',

  render: (data) => renderTbScience(data.content || {}),
  answers: (data) => data.answers || null,
  toInputText: (data) => answersJson(data.answers),

  catchOptions: () => ({ includeContents: $('tbsFiles').checked }),
  catchStatus: tbsCatchStatus,
  applyOptions: () => ({ pressDone: $('tbsDone').checked }),
  applyStatus: tbsApplyStatus,
  badge: tbsBadge,

  saveState: () => ({ tbsFiles: $('tbsFiles').checked, tbsDone: $('tbsDone').checked }),
  loadState(s) {
    $('tbsFiles').checked = s.tbsFiles !== false;
    $('tbsDone').checked = s.tbsDone !== false;
  }
};
