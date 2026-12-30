/* Criteria Catcher - side panel: Gerbil.

   Tasks uploaded as a zip. The Content block is the latest feedback on the task,
   the upload, the static checks and what each automated run said, and ends
   with the answers: the minutes the submission took, which is what the page
   asks the person for. There is no Answers box of its own.

   Needs panel/core.js. */

function renderGerbil(c) {
  const out = [];
  const part = (title, body) => {
    if (!body) return;
    out.push(`${title}\n${'-'.repeat(title.length)}\n${body}\n`);
  };

  const head = [];
  if (c.timeLeft) head.push(`Time left: ${c.timeLeft}`);
  if (c.lastSaved) head.push(`Last saved at: ${c.lastSaved}`);
  if (head.length) out.push(head.join('\n') + '\n');

  if (c.pendingChecks?.length) {
    part('Checks still waiting when this was caught', c.pendingChecks.join('\n'));
  }
  part('Timeline', c.timeline?.join('\n'));

  for (const tab of c.notes || []) {
    part(tab.title, tab.notes.length ? tab.notes.map((n) => {
      const lines = [];
      const head = [n.from, n.time].filter(Boolean).join(', ');
      if (head) lines.push(`[${head}]`);
      if (n.text) lines.push(n.text);
      for (const a of n.asks || []) lines.push(`${a.question} ${a.answer ? 'Yes (ticked)' : 'No (not ticked)'}`);
      return lines.join('\n');
    }).join('\n\n') : '(none on this task)');
  }

  if (c.upload) part('Upload', c.upload.file || (c.upload.done ? '(uploaded)' : '(not uploaded)'));

  const s = c.staticChecks;
  part('Fast Static Checks', s?.text
    ? `${s.passed === true ? 'PASSED\n' : s.passed === false ? 'FAILED\n' : ''}${s.text}`
    : s?.waitingOn ? `(not run - the page still wants: ${s.waitingOn})` : '(not run)');

  // The empty ones share a line: before the first submit that is all of them.
  const boxes = c.automatedFeedback || [];
  for (const b of boxes) part(b.title, b.text);
  const empty = boxes.filter((b) => !b.text).map((b) => b.title);
  part('Automated feedback not in yet', empty.join('\n'));

  for (const f of c.otherFields || []) part(f.title, String(f.value ?? '(empty)'));

  return out.join('\n').trim();
}

const GB_STATIC_SKIPPED = {
  'turned off': 'Fast Static Checks not run, the toggle is off.',
  'no upload yet': 'Fast Static Checks not run, there is no upload yet.',
  'the button is disabled': 'Fast Static Checks not run, the page has its button disabled.'
};

function gerbilCatchStatus(data, meta) {
  const c = data.content || {};
  let msg = `Caught ${meta.filled} of ${meta.boxes} automated feedback boxes`;
  if (meta.feedback) msg += ' and the latest feedback';
  msg += '.';
  if (c.staticChecks?.passed === false) msg += '\nThe static checks failed.';
  else if (c.staticChecks?.passed) msg += '\nThe static checks passed.';
  const skipped = GB_STATIC_SKIPPED[meta.staticRun?.skipped];
  if (skipped) msg += `\n${skipped}`;
  const waiting = !!meta.staticRun?.waiting;
  if (waiting) msg += '\nRead before the static checks answered. Catch again once they land.';
  return { msg, kind: waiting ? '' : 'ok' };
}

function gerbilApplyStatus(result) {
  const verb = $('entry').value === 'type' ? 'Typed' : 'Pasted';
  let msg = `${verb} ${result.filled} of ${result.requested} answer${result.requested === 1 ? '' : 's'}.`;
  if (result.ranInBackground) {
    msg += '\nPart of this ran while the tab was behind, which Chrome slows down.';
  }
  if (result.unknownKeys.length) msg += `\nNot on this page: ${result.unknownKeys.join(', ')}`;
  if (result.skippedFields.length) msg += `\nNo field for: ${result.skippedFields.join(', ')}`;
  if (result.refused.length) msg += `\nWould not take: ${result.refused.join('\n')}`;
  if (result.truncated.length) msg += `\nCut to the field limit: ${result.truncated.join(', ')}`;
  if (result.minutesMissing) msg += '\nThe minutes are still empty, and the page requires them.';
  msg += `\n${result.uploadMissing ? 'The upload is left to you. ' : ''}Submit is not pressed.`;

  const clean = result.filled === result.requested && !result.unknownKeys.length
    && !result.skippedFields.length && !result.refused.length && !result.truncated.length;
  return { msg, clean };
}

/* ---------- registration ---------- */

PROJECTS.gerbil = {
  name: 'Gerbil',
  catch: 'Catch task',
  toInput: 'Send answers to input',
  copied: 'Answers copied into the input box.',
  placeholder: `Paste or upload answers like this:

"answers": {
  "minutes": 90
}

"minutes" is how long this submission took; the page asks for it
to be updated on every iteration.

The automated feedback boxes are filled by the page's own runs.
To write in one anyway, name it by its heading:

"answers": {
  "minutes": 90,
  "feedback": { "Additional Feedback": "…" }
}

Anything left out or null is left alone on the page.`,
  // The form is one a person fills in by hand, so it is typed out.
  entry: 'type',

  render: (data) => renderGerbil(data.content || {}),
  answers: (data) => data.answers || null,
  answersInContent: true,
  toInputText: (data) => answersJson(data.answers),

  catchOptions: () => ({ runChecks: $('runChecks').checked }),
  catchStatus: gerbilCatchStatus,
  applyStatus: gerbilApplyStatus,
  badge(res) {
    const g = res.gerbil;
    return g
      ? `${g.uploaded ? 'uploaded' : 'no upload yet'} · ${g.filled} of ${g.boxes} feedback boxes in`
      : 'no Gerbil task found';
  }
};
