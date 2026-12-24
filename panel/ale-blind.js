/* Criteria Catcher - side panel: ALE_blind_review.

   One question about one ALE task. The Content block opens with the question
   and what to check, then the list of files, the saved runs, the answers so
   far, How to investigate, and each file's contents.

   The files come from the page's "Download review files (.zip)" where it has
   one, else from its picker.

   Needs panel/core.js, panel/tbscience.js for tbsField, and panel/ale.js for
   aleAddFiles. */

// The zip's contents put into a catch that only listed the files. A file that
// is word for word an earlier one is named as such, as the picker's reading does.
async function albAddFiles(data, meta, tabId, signal) {
  const zip = await aleAddFiles(data, meta, tabId, signal);
  if (zip) {
    const { files } = data.content;
    for (const [i, f] of files.entries()) {
      const twin = f.text?.trim() && files.slice(0, i).find((x) => x.text === f.text);
      if (twin) f.sameAs = twin.path;
    }
  }
  return zip;
}

function renderAlb(c, answers = {}) {
  const out = [];
  const part = (title, body) => { if (body) out.push(`${title}\n${'-'.repeat(Math.min(title.length, 72))}\n${body}\n`); };
  const files = c.files || [];
  out.push([c.task || '(no task name)', c.line, c.about, c.url ? `Page: ${c.url}` : ''].filter(Boolean).join('\n') + '\n');
  part(`Question: ${c.question || '(none found)'}`, c.brief || '(no text)');
  part(`Task files (${files.length})`, files.map((f) => `  ${f.path}${f.image ? ' — image' : f.extra ? ' — in the zip only' : f.sameAs ? ` — word for word the same as ${f.sameAs}`
    : f.note ? ` — ${f.note}` : ''}`).join('\n'));
  for (const s of c.sections || []) part(s.title || 'More', s.text);
  if (c.proposals?.length) {
    part(`Issues and proposed fixes (${c.proposals.length})`, c.proposalsGuide || 'Does each fix follow from the task requirements?');
    for (const p of c.proposals) {
      const given = answers.proposals?.find((x) => x.n === p.n) || {};
      part(`Proposal ${p.n}`, [tbsField('Issue', p.issue), tbsField('Proposed fix', p.fix), tbsField(`Source${p.source ? ` (${p.source})` : ''}`, p.text),
        tbsField('Does this fix follow from the task requirements?', given.decision), tbsField('Why?', given.reason)].join('\n'));
    }
  }
  part('Your assessment', [tbsField('Decision', answers.decision), tbsField('Severity', answers.severity),
    ...(answers.severity === 'High' && c.asksHigh ? [tbsField('Evidence for High', answers.evidence_type),
      tbsField('Where to check it', answers.example), tbsField('How the score would change', answers.impact)] : []),
    tbsField('Why did you choose this?', answers.reason), tbsField(c.lastLabel || 'Last box', answers.fix)].join('\n'));
  part('Severity, as the page explains it', c.severityGuide);
  part('How to investigate', c.guide);
  if (c.withContents) for (const f of files) if (typeof f.text === 'string') out.push(`=== ${f.path} ===\n${f.text.trimEnd()}\n`);
  return out.join('\n').trim();
}

$('albFiles').addEventListener('change', () => save());

PROJECTS.aleblind = {
  name: 'ALE_blind_review',
  catch: 'Catch task',
  toInput: 'Send answers to input',
  copied: 'Answers copied into the input box.',
  placeholder: `Paste or upload answers like this:

"answers": {
  "decision": "Issue",
  "severity": "Medium",
  "reason": "I read … in scoring.py. …",
  "fix": "The smallest change that would address the issue."
}

"decision" is Issue, No issue or Unsure. "severity" is High, Medium or
Low; leave it out with No issue. "fix" is the last box: the smallest
change (Issue), further notes (No issue), or what else would help you
decide (Unsure). High also needs "evidence_type" (Run, Test or
Plausible), "example" (where to check it) and "impact" (how the score
would change).

Where the page has proposals, add them, each Accept, Reject or Unsure:

"proposals": [
  { "n": 1, "decision": "Accept", "reason": "…" }
]

Anything left out or null is left alone on the page.`,

  render: (data) => renderAlb(data.content || {}, data.answers || {}),
  answers: (data) => data.answers || null,
  toInputText: (data) => answersJson(data.answers),

  catchOptions: () => ({ includeContents: $('albFiles').checked, files: 'zip' }),
  finishCatch: (data, meta, tabId) => albAddFiles(data, meta, tabId),
  catchStatus(data, meta) {
    const files = meta.withContents
      ? `${meta.read} of ${meta.files} task files read${meta.zip ? ' from the zip' : ' one by one'}${meta.images ? `, ${meta.images} images listed` : ''}`
      : `${meta.files} task files listed`;
    const same = data.content.files.filter((f) => f.sameAs).map((f) => `\n${f.path} shows the same text as ${f.sameAs}.`).join('');
    const absent = data.content.files.filter((f) => f.note).map((f) => `\n${f.path}: ${f.note}.`).join('');
    const failed = meta.zipFailed ? `\nThe zip could not be read, so the picker was used: ${meta.zipFailed}` : '';
    const proposals = meta.proposals ? `, ${meta.proposals} proposal${meta.proposals === 1 ? '' : 's'}` : '';
    return { msg: `Caught ${data.task || 'the task'}: ${files}${proposals}.${failed}${same}${absent}`, kind: data.content.question && !failed && !absent ? 'ok' : '' };
  },

  applyStatus(r) {
    let msg = `Wrote ${r.filled} of ${r.requested} answers and pressed Save draft.`;
    if (r.missed.length) msg += `\nNot written:\n${r.missed.join('\n')}`;
    for (const w of r.warnings) msg += `\n${w}`;
    if (r.unknownKeys.length) msg += `\nNot a field of this form: ${r.unknownKeys.join(', ')}`;
    if (r.ranInBackground) msg += '\nPart of this ran while the tab was behind, which Chrome slows down.';
    return { msg, clean: !r.missed.length && !r.warnings.length && !r.unknownKeys.length };
  },

  badge: (res) => (res.aleblind ? `${res.aleblind.task || 'task'}${res.aleblind.answered ? ' · answered' : ''}` : 'no ALE investigation on this page'),
  saveState: () => ({ albFiles: $('albFiles').checked }),
  loadState(s) { $('albFiles').checked = s.albFiles !== false; }
};
