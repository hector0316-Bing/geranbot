/* Criteria Catcher - side panel: Telemanus Open-ended.

   A project of its own beside Telemanus: a video and five open questions,
   each with one short correct answer, its accepted variants, timestamps and
   a grading note. The Content block opens with the video link and the assets
   (and, on a task sent back, the feedback), then the form when the catch was
   asked to include it. The Answers box is what gets edited and written back.

   Shares nothing with panel/telemanus.js; every name here starts with toe.

   Needs panel/core.js. */

const toeIndent = (text, by = '  ') => String(text).split('\n').map((l) => by + l).join('\n');

function toeRenderCheck(check) {
  if (!check) return null;
  if (check.result) {
    const verdict = check.passed === true ? 'PASSED\n' : check.passed === false ? 'FAILED\n' : '';
    return verdict + check.result;
  }
  return check.waitingOn ? `(not run - the page still wants: ${check.waitingOn})` : null;
}

// A value that may run over several lines, set under its label.
const toeField = (label, value) => {
  const v = value === null || value === undefined || value === '' ? '(empty)' : String(value);
  return v.includes('\n') ? `${label}:\n${toeIndent(v)}` : `${label}: ${v}`;
};

function renderTelemanusOpen(c) {
  const out = [];
  const part = (title, body) => {
    if (!body) return;
    out.push(`${title}\n${'-'.repeat(title.length)}\n${body}\n`);
  };

  const head = [];
  if (c.page) head.push(c.page);
  if (c.timeLeft) head.push(`Time left: ${c.timeLeft}`);
  if (c.lastSaved) head.push(`Last saved at: ${c.lastSaved}`);
  if (head.length) out.push(head.join('\n') + '\n');

  const videos = c.videos || [];
  part(videos.length > 1 ? 'Videos' : 'Video', videos.length
    ? videos.map((v) => (v.duration ? `${v.url}\nLength: ${v.duration}` : v.url)).join('\n\n')
    : '(no video link found on this page)');

  part('Assets', (c.assets || []).map((a) => {
    if (!a.fields) return a.text && a.text.includes('\n') ? `${a.title}\n${toeIndent(a.text)}` : `${a.title}: ${a.text || '(empty)'}`;
    const rows = Object.entries(a.fields).map(([k, v]) => `${k}: ${v || '(empty)'}`);
    return `${a.title}\n${toeIndent(rows.join('\n'))}`;
  }).join('\n'));

  for (const tab of c.feedback || []) {
    part(tab.title, tab.notes.length ? tab.notes.map((n) => {
      const lines = [];
      if (n.time) lines.push(`[${n.time}]`);
      if (n.text) lines.push(n.text);
      for (const a of n.asks || []) lines.push(`${a.question} ${a.answer ? 'Yes (ticked)' : 'No (not ticked)'}`);
      return lines.join('\n');
    }).join('\n\n') : '(none on this task)');
  }

  const f = c.form;
  if (!f) return out.join('\n').trim();

  part('Group Type', f.groupType || '(not chosen)');

  for (const q of f.questions || []) {
    const tax = Object.entries(q.taxonomy || {});
    const variants = q.accepted_variants || [];
    const lines = [
      `Taxonomy: ${tax.length ? tax.map(([k, v]) => `${k}: ${v || '(not chosen)'}`).join(' · ') : '(not chosen)'}`,
      toeField('Question', q.question),
      toeField('Correct answer', q.correct_answer),
      toeField('Check the model', q.modelCheck
        || (q.modelWaitingOn ? `(not run - the page still wants: ${q.modelWaitingOn})` : q.modelChecked ? 'done' : '(not run)'))
    ];
    const difficulty = toeRenderCheck(q.difficulty);
    if (difficulty) lines.push(toeField('Difficulty and quality checks', difficulty));
    lines.push(`Accepted variants: ${variants.length
      ? variants.map((v, i) => `${String.fromCharCode(65 + i)}. ${v}`).join(' | ') : '(none)'}`
      + (q.correct_variant ? ` (marked correct: ${q.correct_variant})` : ''));
    lines.push(toeField('Timestamps & notes', q.timestamps));
    lines.push(toeField('Grading note (from the prompt)', q.generatedNote
      || (q.gradingNoteWaitingOn ? `(not run - the page still wants: ${q.gradingNoteWaitingOn})` : '(not run)')));
    lines.push(toeField('Grading note override', q.grading_note));
    for (const [k, v] of Object.entries(q.extra || {})) lines.push(toeField(k, v));
    part(`Question ${q.n}`, lines.join('\n'));
  }

  const design = [
    toeField('Group Structure', f.groupStructure),
    `Reasoning Steps: ${f.reasoningSteps ?? '(empty)'}`
  ];
  const groupChecks = toeRenderCheck(f.groupChecks);
  if (groupChecks) design.push(toeField('Group Checks', groupChecks));
  part('Group Design', design.join('\n'));

  part('Time spent (minutes)', String(f.timeSpent ?? '(empty)'));

  const o = c.options || {};
  const choices = [];
  if (o.groupTypes?.length) choices.push(`Group Type: ${o.groupTypes.join(', ')}`);
  for (const [head, values] of Object.entries(o.taxonomy || {})) {
    choices.push(`Taxonomy ${head}: ${values.join(', ')}`);
  }
  if (Object.keys(o.taxonomy || {}).length) choices.push('(any head the page brings in under these is named the same way)');
  part('What the answers are chosen from', choices.join('\n'));

  return out.join('\n').trim();
}

for (const id of ['toeForm', 'toeModel', 'toeChecks', 'toeGrading']) {
  $(id).addEventListener('change', () => save());
}

function telemanusOpenCatchStatus(data, meta) {
  const bits = [];
  bits.push(meta.videos ? 'the video link' : 'no video link');
  if (meta.assets) bits.push(`${meta.assets} asset${meta.assets === 1 ? '' : 's'}`);
  if (meta.form) bits.push(`the form, ${meta.written} of ${meta.questions} question${meta.questions === 1 ? '' : 's'} written`);
  let msg = `Caught ${bits.join(', ')}.`;
  if (meta.revised) {
    msg += meta.feedback.length
      ? `\nSent back for revision — caught: ${meta.feedback.join(', ')}.`
      : '\nSent back for revision, with no feedback written on it.';
  }
  if (!meta.form) msg += '\nThe submit form was left out — tick "Include the submit form" to catch it too.';
  else if (!meta.questions) msg += '\nNo questions on this page — the form is on the page after the instructions.';
  const ok = meta.videos > 0 && (!meta.form || meta.questions > 0);
  return { msg, kind: ok ? 'ok' : '' };
}

/* ---------- what the checks said ---------- */

const toeVerdict = (f) => (!f.pressed ? 'NOT RUN' : f.passed === true ? 'PASSED' : f.passed === false ? 'FAILED'
  : f.text ? 'NO VERDICT READ' : 'NO RESULT');

function toeChecksReport(checks) {
  const passed = checks.filter((f) => f.passed === true).length;
  const head = `Telemanus Open-ended - check results: ${passed} of ${checks.length} passed`;
  return [head, ...checks.map((f) => `${f.title} - ${toeVerdict(f)}\n${f.text || '(no result on the page)'}`)].join('\n\n');
}

let toeLastReport = '';

function toeShowReport(report) {
  toeLastReport = report;
  $('toeCopyChecks').hidden = !report;
}

$('toeCopyChecks').addEventListener('click', async () => {
  if (!toeLastReport) return setStatus('No check results yet - run a fill with the checks on.', 'err');
  const ok = await copyText(toeLastReport);
  setStatus(ok ? 'Check results copied to clipboard.' : 'Could not copy the check results.', ok ? 'ok' : 'err');
});

function telemanusOpenApplyStatus(result) {
  const verb = $('entry').value === 'type' ? 'Typed' : 'Pasted';
  let msg = `${verb} ${result.filled} of ${result.requested} step${result.requested === 1 ? '' : 's'}`
    + ` across ${result.questions} question${result.questions === 1 ? '' : 's'}.`;
  if (result.copiedNotes.length) {
    msg += `\nGrading Note Override filled with the prompt's own note on question ${result.copiedNotes.join(', ')}.`;
  }

  const checks = result.checks || [];
  const allPassed = checks.length > 0 && checks.every((f) => f.passed === true);
  if (checks.length) {
    const failed = checks.filter((f) => f.passed === false);
    const other = checks.filter((f) => f.passed !== true && f.passed !== false);
    if (allPassed) msg += `\nChecks: all ${checks.length} passed.`;
    else {
      msg += `\nChecks: ${checks.length - failed.length - other.length} of ${checks.length} passed.`;
      if (failed.length) msg += ` Failed: ${failed.map((f) => f.title).join('; ')}.`;
      if (other.length) msg += ` No verdict: ${other.map((f) => f.title).join('; ')}.`;
    }
  }
  toeShowReport(checks.length ? toeChecksReport(checks) : '');

  if (result.ranInBackground) msg += '\nPart of this ran while the tab was behind, which Chrome slows down.';
  for (const w of result.warnings) msg += `\n${w}`;
  if (result.unknownKeys.length) msg += `\nNot a Telemanus Open-ended field: ${result.unknownKeys.join(', ')}`;
  if (result.skippedFields.length) msg += `\nNo field for: ${result.skippedFields.join(', ')}`;
  if (result.refused.length) msg += `\nWould not take: ${result.refused.join('\n')}`;
  if (result.truncated.length) msg += `\nCut to the field limit: ${result.truncated.join(', ')}`;
  msg += '\nSubmit is not pressed.';

  const clean = result.filled === result.requested && !result.warnings.length
    && !result.unknownKeys.length && !result.skippedFields.length && !result.refused.length
    && !result.truncated.length && (!checks.length || allPassed);

  // Not all passed: every result goes to the clipboard, passed with failed.
  if (checks.length && !allPassed) {
    copyText(toeLastReport).then((ok) => {
      setStatus(`${msg}${unchangedLine(result)}\n${ok
        ? `All ${checks.length} check results are on the clipboard.`
        : 'Could not copy the check results - press "Copy check results".'}`, ok ? '' : 'err');
    }, () => {});
  }
  return { msg, clean };
}

// What Send to input writes when the form was left out of the catch.
function toeBlankAnswers() {
  return {
    group_type: null,
    questions: Array.from({ length: 5 }, () => ({
      taxonomy: { Level: null, Secondhead: null },
      question: null,
      correct_answer: null,
      accepted_variants: [],
      timestamps: null,
      grading_note: null
    })),
    group_structure: null,
    reasoning_steps: null,
    time_spent: null
  };
}

function telemanusOpenBadge(res) {
  const t = res.telemanus_openended;
  if (!t) return 'no Telemanus Open-ended task found';
  return t.questions
    ? `${t.written} of ${t.questions} question${t.questions === 1 ? '' : 's'} written`
    : 'no questions on this page';
}

/* ---------- registration ---------- */

const TOE_PLACEHOLDER = `Paste or upload answers like this:

"answers": {
  "group_type": "coherence",
  "questions": [
    { "taxonomy": { "Level": "2. Temporal Dynamics",
                    "Secondhead": "Frames & Audio" },
      "question": "How many cups are on the table when…?",
      "correct_answer": "3",
      "accepted_variants": ["three", "3 cups"],
      "timestamps": "01:21 - 01:29; the cups are all in view",
      "grading_note": "The answer must be 3. …" }
  ],
  "group_structure": "…",
  "reasoning_steps": 3,
  "time_spent": 90
}

Questions go in order, one row each; a row left empty or null
skips that question. Check the Model, the checks and the Grading
Note prompt are run in their places; with no "grading_note", the
prompt's own note is pasted into Grading Note Override.
"correct_variant" (a letter) marks one variant correct.`;

PROJECTS.telemanus_openended = {
  name: 'Telemanus Open-ended',
  catch: 'Catch task',
  toInput: 'Send answers to input',
  copied: 'Answers copied into the input box.',
  placeholder: TOE_PLACEHOLDER,
  // The form is one a person fills in by hand, so it is typed out.
  entry: 'type',

  render: (data) => renderTelemanusOpen(data.content || {}),
  answers: (data) => data.answers || null,
  toInputText: (data) => answersJson(data.answers || toeBlankAnswers()),

  catchOptions: () => ({ includeForm: $('toeForm').checked }),
  catchStatus: telemanusOpenCatchStatus,
  applyOptions: () => ({
    modelCheck: $('toeModel').checked,
    runChecks: $('toeChecks').checked,
    gradingNote: $('toeGrading').checked
  }),
  applyStatus: telemanusOpenApplyStatus,
  badge: telemanusOpenBadge,

  saveState: () => ({
    toeForm: $('toeForm').checked,
    toeModel: $('toeModel').checked,
    toeChecks: $('toeChecks').checked,
    toeGrading: $('toeGrading').checked
  }),
  loadState(s) {
    $('toeForm').checked = s.toeForm !== false;
    $('toeModel').checked = s.toeModel !== false;
    $('toeChecks').checked = s.toeChecks !== false;
    $('toeGrading').checked = s.toeGrading !== false;
  }
};
