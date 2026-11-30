/* Criteria Catcher - side panel: Telemanus.

   Video question tasks: a video, the Assets sidebar with an AI-generated idea
   per question, and a form of five multiple-choice questions. The Content
   block opens with the video link and the assets, then - on a task sent back
   for revision - the eval and reviewer feedback; the form follows only when
   the catch was asked to include it. The Answers box is what gets edited and
   written back.

   The project has two stages, with a tab for each above Catch / Input:
   Submission, which is this file, and Reviewer, in
   panel/telemanus-review.js. The tab follows the page until one is picked by
   hand, and decides what a fill writes; a caught result is shown by the stage
   it was caught at.

   Needs panel/core.js; panel/telemanus-review.js follows it. */

const TM_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

const tmIndent = (text, by = '  ') => String(text).split('\n').map((l) => by + l).join('\n');

function tmRenderCheck(check) {
  if (!check) return null;
  if (check.result) {
    const verdict = check.passed === true ? 'PASSED\n' : check.passed === false ? 'FAILED\n' : '';
    return verdict + check.result;
  }
  return check.waitingOn ? `(not run - the page still wants: ${check.waitingOn})` : null;
}

function renderTelemanus(c) {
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
    if (!a.fields) return `${a.title}: ${a.text || '(empty)'}`;
    const rows = Object.entries(a.fields).map(([k, v]) => `${k}: ${v || '(empty)'}`);
    return `${a.title}\n${tmIndent(rows.join('\n'))}`;
  }).join('\n'));

  // What a task sent back was sent back with: a part per tab, the automatic
  // evaluation and the reviewer, each note under its date.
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
  if (c.review) out.push(tmrBanner('THE SUBMISSION — as the submitter left it'));

  part('Group Type', f.groupType || '(not chosen)');

  for (const q of f.questions || []) {
    const lines = [
      `Taxonomy: ${q.taxonomy?.length ? q.taxonomy.join(' > ') : '(not chosen)'}`,
      `Question: ${q.question || '(empty)'}`,
      ...TM_LETTERS.map((l) => `${l}. ${q[l] || '(empty)'}`),
      `Correct answer: ${q.correct_letter || '(none)'}${q.correct_text ? ` — ${q.correct_text}` : ''}`,
      `Check the model: ${q.modelCheck || (q.modelChecked ? 'done' : '(not run)')}`
    ];
    const difficulty = tmRenderCheck(q.difficulty);
    if (difficulty) lines.push(`Difficulty: ${difficulty}`);
    part(`Question ${q.n}`, lines.join('\n'));
  }

  const design = [
    `Group Structure: ${f.groupStructure || '(empty)'}`,
    `Reasoning Steps: ${f.reasoningSteps ?? '(empty)'}`
  ];
  const coherence = tmRenderCheck(f.coherenceCheck);
  if (coherence) design.push(`Coherence Quality Check: ${coherence}`);
  part('Group Design', design.join('\n'));

  part('Time spent (minutes)', String(f.timeSpent ?? '(empty)'));
  part('Latest automatic group difficulty result', f.latestGroupDifficulty);

  // On a Review the form is the submitter's; what is chosen is the verdict.
  if (c.review) return out.join('\n').trim();

  const o = c.options || {};
  const choices = [];
  if (o.groupTypes?.length) choices.push(`Group Type: ${o.groupTypes.join(', ')}`);
  if (o.levels?.length) choices.push(`Taxonomy level: ${o.levels.join(', ')} (then the heads the page offers under it)`);
  choices.push('Correct letter: A to H');
  part('What the answers are chosen from', choices.join('\n'));

  return out.join('\n').trim();
}

for (const id of ['tmForm', 'tmModel', 'tmFeedback']) {
  $(id).addEventListener('change', () => save());
}

function telemanusCatchStatus(data, meta) {
  const review = tmIsReviewCatch(data);
  const bits = [];
  bits.push(meta.videos ? 'the video link' : 'no video link');
  if (meta.assets) bits.push(`${meta.assets} asset${meta.assets === 1 ? '' : 's'}`);
  if (meta.form) {
    bits.push(`the ${review ? 'submission' : 'form'}, ${meta.written} of ${meta.questions} question${meta.questions === 1 ? '' : 's'} written`);
  }
  if (review) bits.push('the Review Decision');
  let msg = `Caught ${bits.join(', ')}.`;
  if (review) {
    msg += tmrCatchLines(data, meta);
  } else {
    if (tmStage() === 'review') msg += '\nNo Review Decision on this page — it was caught as a Submission.';
    if (meta.revised) {
      msg += meta.feedback.length
        ? `\nSent back for revision — caught: ${meta.feedback.join(', ')}.`
        : '\nSent back for revision, with no feedback written on it.';
    }
  }
  if (!meta.form) msg += `\nThe ${review ? 'submission' : 'submit form'} was left out — tick "Include the submit form" to catch it too.`;
  else if (!meta.questions) msg += '\nNo questions on this page — the form is on the page after the instructions.';
  const ok = meta.videos > 0 && (!meta.form || meta.questions > 0);
  return { msg, kind: ok ? 'ok' : '' };
}

/* ---------- what the Check feedback buttons said ---------- */

const tmVerdict = (f) => (f.passed === true ? 'PASSED' : f.passed === false ? 'FAILED'
  : f.text ? 'NO VERDICT READ' : 'NO RESULT');

// Every question's result, passed and failed alike, as one block of text.
function tmFeedbackReport(feedback) {
  const passed = feedback.filter((f) => f.passed === true).length;
  const head = `Telemanus - Check feedback results: ${passed} of ${feedback.length} passed`;
  const parts = feedback.map((f) => `${f.title} - ${tmVerdict(f)}\n${f.text || '(no result on the page)'}`);
  return [head, ...parts].join('\n\n');
}

// The last fill's report, kept for the Copy button.
let tmLastReport = '';

function tmShowReport(report) {
  tmLastReport = report;
  $('tmCopyFeedback').hidden = !report;
}

$('tmCopyFeedback').addEventListener('click', async () => {
  if (!tmLastReport) return setStatus('No feedback results yet - run a fill with Check feedback on.', 'err');
  const ok = await copyText(tmLastReport);
  setStatus(ok ? 'Feedback results copied to clipboard.' : 'Could not copy the feedback results.', ok ? 'ok' : 'err');
});

function telemanusApplyStatus(result) {
  const verb = $('entry').value === 'type' ? 'Typed' : 'Pasted';
  let msg = `${verb} ${result.filled} of ${result.requested} step${result.requested === 1 ? '' : 's'}`
    + ` across ${result.questions} question${result.questions === 1 ? '' : 's'}.`;
  if (result.checked.length) msg += `\nCheck feedback pressed on question ${result.checked.join(', ')}.`;

  const feedback = result.feedback || [];
  const allPassed = feedback.length > 0 && feedback.every((f) => f.passed === true);
  if (feedback.length) {
    const list = (rows) => rows.map((f) => f.n).join(', ');
    const failed = feedback.filter((f) => f.passed === false);
    const unread = feedback.filter((f) => f.passed === null);
    if (allPassed) msg += `\nCheck feedback: all ${feedback.length} passed.`;
    else {
      msg += `\nCheck feedback: ${feedback.length - failed.length - unread.length} of ${feedback.length} passed.`;
      if (failed.length) msg += ` Failed: question ${list(failed)}.`;
      if (unread.length) msg += ` No verdict read: question ${list(unread)}.`;
    }
  }
  tmShowReport(feedback.length ? tmFeedbackReport(feedback) : '');

  if (result.ranInBackground) {
    msg += '\nPart of this ran while the tab was behind, which Chrome slows down.';
  }
  for (const w of result.warnings) msg += `\n${w}`;
  if (result.unknownKeys.length) msg += `\nNot a Telemanus field: ${result.unknownKeys.join(', ')}`;
  if (result.skippedFields.length) msg += `\nNo field for: ${result.skippedFields.join(', ')}`;
  if (result.refused.length) msg += `\nWould not take: ${result.refused.join('\n')}`;
  if (result.truncated.length) msg += `\nCut to the field limit: ${result.truncated.join(', ')}`;
  msg += '\nSubmit is not pressed.';

  const clean = result.filled === result.requested && !result.warnings.length
    && !result.unknownKeys.length && !result.skippedFields.length && !result.refused.length
    && !result.truncated.length && (!feedback.length || allPassed);

  // Not all passed: all of the results go to the clipboard, the passed ones
  // with the failed. The line saying so follows once the copy has happened.
  if (feedback.length && !allPassed) {
    copyText(tmLastReport).then((ok) => {
      setStatus(`${msg}${unchangedLine(result)}\n${ok
        ? `All ${feedback.length} feedback results are on the clipboard.`
        : 'Could not copy the feedback results - press "Copy feedback results".'}`, ok ? '' : 'err');
    }, () => {});
  }
  return { msg, clean };
}

// What Send to input writes when the form was left out of the catch: the
// shape to fill in, with nothing in it.
function tmBlankAnswers() {
  const question = { taxonomy: [], question: null };
  for (const l of TM_LETTERS) question[l] = null;
  question.correct_letter = null;
  question.correct_text = null;
  return {
    group_type: null,
    questions: Array.from({ length: 5 }, () => ({ ...question })),
    group_structure: null,
    reasoning_steps: null,
    time_spent: null
  };
}

/* ---------- the stage tab ----------
   Submission or Reviewer. The page says which it is - a Review has a Review
   Decision group at its foot - and the tab follows it until the user picks
   one by hand, as Suite Life's does. */

const tmStageRadios = Array.from(document.querySelectorAll('input[name="tmStage"]'));
let tmStageTouched = false; // once the user picks, stop following the page

const TM_TAB_NAME = { submission: 'Submission', review: 'Reviewer' };

function tmStage() {
  return tmStageRadios.find((r) => r.checked)?.value || 'submission';
}

// The Input view's controls, the Catch button and the template follow the tab.
function tmSetStage(value) {
  const stage = TM_TAB_NAME[value] ? value : 'submission';
  for (const r of tmStageRadios) r.checked = r.value === stage;
  document.body.dataset.tmStage = stage;
  if (document.body.dataset.project === 'telemanus') {
    $('catch').textContent = PROJECTS.telemanus.catch;
    $('json').placeholder = PROJECTS.telemanus.placeholder;
  }
}

for (const r of tmStageRadios) {
  r.addEventListener('change', () => {
    tmStageTouched = true;
    tmSetStage(r.value);
    $('tmStageHint').textContent = `Set to ${TM_TAB_NAME[r.value]} by hand.`;
    save();
  });
}

function telemanusBadge(res) {
  const t = res.telemanus;
  if (!t) return 'no Telemanus task found';
  // Only a page with its questions on it says which stage it is: the page of
  // instructions before the form looks the same at both.
  if (t.questions || t.review) {
    const found = t.review ? 'review' : 'submission';
    if (!tmStageTouched) {
      if (tmStage() !== found) tmSetStage(found);
      $('tmStageHint').textContent = `Detected from the page: ${TM_TAB_NAME[found]}.`;
    } else if (tmStage() !== found) {
      $('tmStageHint').textContent = `This page looks like a ${found === 'review' ? 'Review' : 'Submission'} — the tab was set by hand.`;
    }
  }
  if (t.review) return `Review · ${t.review.verdict || 'no verdict yet'}`;
  return t.questions
    ? `${t.written} of ${t.questions} question${t.questions === 1 ? '' : 's'} written`
    : 'no questions on this page';
}

// A result caught on a Review page carries the Review Decision.
const tmIsReviewCatch = (data) => !!data?.content?.review;

/* ---------- registration ---------- */

const TM_SUBMISSION_PLACEHOLDER = `Paste or upload answers like this:

"answers": {
  "group_type": "Coherence",
  "questions": [
    { "taxonomy": ["2. Temporal Dynamics", "…", "…"],
      "question": "What happens right after…?",
      "A": "…", "B": "…", "C": "…", "D": "…",
      "E": "…", "F": "…", "G": "…", "H": "…",
      "correct_letter": "C",
      "correct_text": "…" }
  ],
  "group_structure": "…",
  "reasoning_steps": 3,
  "time_spent": 90
}

Questions go in order, one row each; a row left empty or null
skips that question. "Did you use the AI-generated proposal" is
not asked for: it is answered "No" in its place.`;

PROJECTS.telemanus = {
  name: 'Telemanus',
  // The button and the template follow the tab.
  get catch() { return tmStage() === 'review' ? 'Catch review' : 'Catch task'; },
  toInput: 'Send answers to input',
  copied: 'Answers copied into the input box.',
  get placeholder() { return tmStage() === 'review' ? TM_REVIEW_PLACEHOLDER : TM_SUBMISSION_PLACEHOLDER; },
  // The form is one a person fills in by hand, so it is typed out.
  entry: 'type',

  // A caught result is shown by the stage it was caught at, whatever the tab
  // says now: a Review's Content ends with the decision, and its Answers are
  // the verdict, the notes and the time.
  render: (data) => [renderTelemanus(data.content || {}),
    tmIsReviewCatch(data) ? renderTmReview(data.content.review) : null].filter(Boolean).join('\n\n'),
  answers: (data) => data.answers || null,
  toInputText: (data) => answersJson(data.answers || tmBlankAnswers()),

  catchOptions: () => ({ stage: tmStage(), includeForm: $('tmForm').checked }),
  catchStatus: telemanusCatchStatus,
  applyOptions: () => ({ stage: tmStage(), modelCheck: $('tmModel').checked, checkFeedback: $('tmFeedback').checked }),
  applyStatus: (result) => (result.stage === 'review' ? tmReviewApplyStatus(result) : telemanusApplyStatus(result)),
  badge: telemanusBadge,

  saveState: () => ({
    tmStage: tmStage(),
    tmForm: $('tmForm').checked,
    tmModel: $('tmModel').checked,
    tmFeedback: $('tmFeedback').checked
  }),
  loadState(s) {
    tmStageTouched = false;
    tmSetStage(s.tmStage || 'submission');
    $('tmStageHint').textContent = '';
    $('tmForm').checked = s.tmForm !== false;
    $('tmModel').checked = s.tmModel !== false;
    $('tmFeedback').checked = s.tmFeedback !== false;
  }
};
