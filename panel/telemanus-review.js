/* Criteria Catcher - side panel: Telemanus, the Reviewer tab.

   The Review stage of a Telemanus task. The Content block is the task and
   the submission as panel/telemanus.js draws them, and then the Review
   Decision: the verdict and its choices, the notes box the page is showing -
   Accept Notes, Reject Notes or Revision Notes, by the verdict - and the time
   spent on the review. The Answers box holds those three, and they are what
   a fill on this tab writes.

   Nothing is registered here: panel/telemanus.js owns the project and hands
   a Review catch or fill to what is below.

   Needs panel/core.js and panel/telemanus.js. */

function tmrBanner(title) {
  const wide = '#'.repeat(60);
  return `${wide}\n${title}\n${wide}\n`;
}

function renderTmReview(r) {
  const lines = [tmrBanner('REVIEW DECISION — yours to answer')];
  lines.push(`[verdict]  ${r.question}`);
  if (r.options?.length) lines.push(`Options: ${r.options.join(', ')}`);
  lines.push(`Answer: ${r.verdict || '(not chosen)'}`);
  lines.push('');
  if (r.notesLabel) {
    lines.push(`[${r.notesKey || 'notes'}]  ${r.notesLabel}${r.notesHint ? `  (${r.notesHint})` : ''}`);
    lines.push(r.notes ? `Answer:\n${r.notes}` : 'Answer: (empty)');
  } else {
    lines.push('[accept_notes | reject_notes | revision_notes]  (the notes box appears once a verdict is chosen)');
  }
  lines.push('The notes follow the verdict: accept_notes on an Accept, reject_notes on a Reject,');
  lines.push('revision_notes on a Needs Revision.');
  lines.push('');
  lines.push('[review_minutes]  Time spent on this review, in minutes');
  lines.push(`Answer: ${r.minutes ?? '(empty)'}`);
  return lines.join('\n');
}

// The lines a Review catch adds to the status.
function tmrCatchLines(data, meta) {
  const r = data.content.review;
  let msg = r.verdict
    ? `\nVerdict so far: ${r.verdict}${r.notesLabel ? ` — ${r.notesLabel} ${r.notes ? 'written' : 'empty'}` : ''}.`
    : '\nNo verdict chosen yet.';
  if (meta.feedback?.length) msg += `\nTask overview caught: ${meta.feedback.join(', ')}.`;
  return msg;
}

function tmReviewApplyStatus(result) {
  const verb = $('entry').value === 'type' ? 'Typed' : 'Pasted';
  let msg = `${verb} ${result.filled} of ${result.requested} review answer${result.requested === 1 ? '' : 's'}.`;
  if (result.verdict) {
    msg += `\nVerdict: ${result.verdict}${result.notesLabel ? ` — notes box: ${result.notesLabel}` : ''}.`;
  }
  if (result.ranInBackground) {
    msg += '\nPart of this ran while the tab was behind, which Chrome slows down.';
  }
  if (result.leftOut?.length) {
    msg += `\nNot written, being for another verdict: ${result.leftOut.join(', ')}`;
  }
  for (const w of result.warnings) msg += `\n${w}`;
  if (result.unknownKeys.length) msg += `\nNot a review field: ${result.unknownKeys.join(', ')}`;
  if (result.skippedFields.length) msg += `\nNo field for: ${result.skippedFields.join(', ')}`;
  if (result.refused.length) msg += `\nWould not take: ${result.refused.join('\n')}`;
  if (result.truncated.length) msg += `\nCut to the field limit: ${result.truncated.join(', ')}`;
  if (result.stillToDo?.length) msg += `\nStill yours to answer: ${result.stillToDo.join(', ')}`;
  msg += '\nSubmit is not pressed.';

  const clean = result.filled === result.requested && !result.warnings.length
    && !result.unknownKeys.length && !result.skippedFields.length && !result.refused.length
    && !result.truncated.length;
  return { msg, clean };
}

// The input template on the Reviewer tab.
const TM_REVIEW_PLACEHOLDER = `Paste or upload answers like this:

"answers": {
  "verdict": "Accept",
  "accept_notes": "All five questions hold up…",
  "review_minutes": 25
}

The notes key follows the verdict:

  "verdict": "Accept"          with  "accept_notes"
  "verdict": "Reject"          with  "reject_notes"
  "verdict": "Needs Revision"  with  "revision_notes"

The verdict is answered first: the notes box on the page follows
it. Notes named for another verdict are not written. Anything
left out is left alone; Submit is never pressed.`;
