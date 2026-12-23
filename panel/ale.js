/* Criteria Catcher - side panel: ALE_final_review.

   The final review of one ALE task. The Content block opens with the task and
   what this review is to look at, then the list of files, every proposed
   issue with its evidence, fix and file change, the run details, Additional
   issues, and last the page's Guidelines, its Diff and each file's contents.

   Needs panel/core.js, and panel/tbscience.js for tbsField and tbsIndent. */

function aleRenderIssue(x) {
  const lines = [tbsField('What is wrong', x.description), tbsField('Where', x.where), tbsField('Rule', x.rule),
    tbsField('What we observed', x.observed)];
  if (x.evidence) lines.push(tbsField('Run evidence', `\n${x.evidence}`.trim()));
  lines.push(tbsField('Proposed fix', x.fix), tbsField('What this would solve', x.effect));
  for (const d of x.diffs || []) lines.push(`Proposed file change, ${d.file || 'file'}:\n${tbsIndent(d.diff)}`);
  if (x.fixState) lines.push(`Fix: ${x.fixState}`);
  if (x.attached) lines.push(tbsField('Attached edit', x.attached));
  lines.push(`Review: ${x.decision || '(no decision)'} · severity ${x.severity || '(none)'}`);
  if (x.route || x.note) lines.push(tbsField(`Expert (${x.route || 'no expertise chosen'})`, x.note));
  return lines.join('\n');
}

function renderAle(c) {
  const out = [];
  const part = (title, body) => { if (body) out.push(`${title}\n${'-'.repeat(Math.min(title.length, 72))}\n${body}\n`); };
  const issues = c.issues || [];
  const files = c.files || [];

  out.push([c.task || '(no task name)', c.line, ...(c.brief || []),
    `Reviewed: ${issues.filter((x) => !x.lacks.length).length} of ${issues.length} issues`, c.url ? `Page: ${c.url}` : '']
    .filter(Boolean).join('\n') + '\n');
  part(`Task files (${files.length})`, files.map((f) => `  ${f.path}${f.image ? ' — image' : f.note ? ` — ${f.note}` : ''}`).join('\n'));
  for (const x of issues) part(`Issue ${x.n} of ${issues.length} — ${x.title || ''}`, aleRenderIssue(x));
  part(c.runsTitle || 'Run details', c.runs);
  part('Additional issues', (c.added || []).length
    ? c.added.map((x, i) => `${i + 1}. ${Object.entries(x).map(([k, v]) => `${k}: ${v || '(empty)'}`).join('\n   ')}`).join('\n')
    : '(none added)');
  if (c.withContents) {
    part('Guidelines tab', c.guidelines);
    part('Diff tab', c.diff);
    for (const f of files) if (typeof f.text === 'string') out.push(`=== ${f.path} ===\n${f.text.trimEnd()}\n`);
  }
  return out.join('\n').trim();
}

$('aleFiles').addEventListener('change', () => save());

PROJECTS.ale = {
  name: 'ALE_final_review',
  catch: 'Catch task',
  toInput: 'Send answers to input',
  copied: 'Answers copied into the input box.',
  placeholder: `Paste or upload answers like this:

"answers": {
  "issues": [
    { "n": 1, "severity": "High", "decision": "Approve" },
    { "n": 2, "severity": "Low", "decision": "Reject" },
    { "n": 3, "severity": "Medium", "decision": "Ask an expert",
      "route": "Coding", "note": "I checked … Look at tests/scoring.py" }
  ],
  "additional": [
    { "problem": "What goes wrong, and in which file", "fix": "…",
      "effect": "What this improves", "severity": "Medium", "decision": "Approve" }
  ]
}

"fix" and "effect" on an issue rewrite its wording through Edit fix.
Severity is High, Medium, Low, No issue or Unsure. Anything left
out or null is left alone on the page.`,

  render: (data) => renderAle(data.content || {}),
  answers: (data) => data.answers || null,
  toInputText: (data) => answersJson(data.answers),

  catchOptions: () => ({ includeContents: $('aleFiles').checked }),
  catchStatus(data, meta) {
    const files = meta.withContents
      ? `${meta.read} of ${meta.files} task files read${meta.images ? `, ${meta.images} images listed` : ''}`
      : `${meta.files} task files listed`;
    return { msg: `Caught ${data.task || 'the task'}: ${meta.issues} issues, ${meta.done} answered; ${files}.`, kind: meta.issues ? 'ok' : '' };
  },

  applyStatus(r) {
    let msg = `Wrote ${r.filled} of ${r.requested} issue${r.requested === 1 ? '' : 's'}. ${r.state.done} of ${r.state.issues} proposed issues are answered.`;
    if (r.missed.length) msg += `\nNot written:\n${r.missed.join('\n')}`;
    for (const w of r.warnings) msg += `\n${w}`;
    if (r.unknownKeys.length) msg += `\nNot an ALE field: ${r.unknownKeys.join(', ')}`;
    if (r.ranInBackground) msg += '\nPart of this ran while the tab was behind, which Chrome slows down.';
    return { msg, clean: !r.missed.length && !r.warnings.length && !r.unknownKeys.length };
  },

  badge: (res) => (res.ale ? `${res.ale.task || 'task'} · ${res.ale.done} of ${res.ale.issues} answered` : 'no ALE task on this page'),
  saveState: () => ({ aleFiles: $('aleFiles').checked }),
  loadState(s) { $('aleFiles').checked = s.aleFiles !== false; }
};
