/* Criteria Catcher - side panel: ALE_final_review.

   The final review of one ALE task. The Content block opens with the task and
   what this review is to look at, then the list of files, every proposed
   issue with its evidence, fix and file change, the run details, Additional
   issues, and last the page's Guidelines, its Diff and each file's contents.

   The files come from the page's "Download review files (.zip)", read here.

   Needs panel/core.js, and panel/tbscience.js for tbsField and tbsIndent; for
   the zip, panel/unzip.js and panel/suitelife-auto.js, which load later. */

/* ---------- the task files, from the zip ----------
   Shared with ALE_blind_review: `project` is whose page is asked. */

// A page that builds the zip itself may let go of it the moment its download
// starts, before it can be read. Until `on` is false it is held on to.
async function aleKeepBlobs(tabId, on) {
  await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    args: [on],
    func: (keep) => {
      const held = window.__ccBlobs;
      if (keep && !held) {
        const real = URL.revokeObjectURL;
        window.__ccBlobs = { real, urls: [] };
        URL.revokeObjectURL = (u) => { window.__ccBlobs.urls.push(u); };
      } else if (!keep && held) {
        URL.revokeObjectURL = held.real;
        delete window.__ccBlobs;
        for (const u of held.urls) URL.revokeObjectURL(u);
      }
    }
  });
}

async function aleDownload(project, tabId, signal) {
  const ask = async (name, args = {}) => (await send({ type: 'COMMAND', name, args, options: { project } }, tabId)).result;
  const got = await ask('zip');
  if (got.base64) return slaFromBase64(got.base64);
  const { origin } = new URL((await ask('state')).url);
  const here = (u) => String(u || '').replace(/^blob:/, '').startsWith(`${origin}/`);
  await aleKeepBlobs(tabId, true);
  try {
    return await slaCatchDownload({
      label: 'Download review files', into: 'the panel', signal, timeout: 60000,
      press: () => ask('zip', { press: true }),
      inPage: (url) => ask('bytes', { url }),
      ownPage: here,
      accept: (item) => here(item.url) || here(item.finalUrl) || here(item.referrer)
    });
  } finally { await aleKeepBlobs(tabId, false).catch(() => { /* the page has gone */ }); }
}

// The zip's files under the picker's names. The zip may hold them in a folder
// of its own: it is the one most of the picker's files are found under.
function aleMatchFiles(paths, entries) {
  const roots = new Map();
  for (const p of paths) {
    for (const e of entries) {
      if (e.path !== p && !e.path.endsWith(`/${p}`)) continue;
      const root = e.path.slice(0, e.path.length - p.length);
      roots.set(root, (roots.get(root) || 0) + 1);
    }
  }
  const root = [...roots].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0]?.[0];
  if (root === undefined) return null;
  const named = new Map(entries.map((e) => [e.path.startsWith(root) ? e.path.slice(root.length) : e.path, e]));
  return [
    ...paths.map((path) => ({ path, entry: named.get(path) || null, extra: false })),
    ...[...named].filter(([path]) => !paths.includes(path)).map(([path, entry]) => ({ path, entry, extra: true }))
  ];
}

// The page says which files its zip leaves out ("12 unavailable here. See
// OMITTED.txt."), and its picker may show them all the same.
async function aleReadOmitted(data, files, tabId) {
  const paths = files.filter((f) => !f.entry && !ALE_IMAGE.test(f.path)).map((f) => f.path);
  if (!paths.length) return;
  let got = [];
  try {
    got = (await send({ type: 'COMMAND', name: 'files', args: { paths }, options: { project: data.project } }, tabId)).result || [];
  } catch { /* they stay listed as not in the zip */ }
  for (const g of got) {
    const f = data.content.files.find((x) => x.path === g.path);
    if (typeof g.text === 'string') { f.text = g.text; delete f.note; } else if (g.image) { f.image = true; delete f.note; } else if (g.note) f.note = `not in the downloaded zip; the page says: ${g.note}`;
  }
}

const ALE_IMAGE = /\.(png|jpe?g|gif|webp|bmp|tiff?|svg)$/i;

// The contents, put into a catch that only listed the files. Without the zip
// they are read through the picker, as before, and that is said. The zip and
// its bytes are handed back, and never go into the catch itself.
async function aleAddFiles(data, meta, tabId, signal) {
  if (!meta.zip) return null;
  try {
    const bytes = await aleDownload(data.project, tabId, signal);
    const entries = await unzip(bytes);
    const files = aleMatchFiles(data.content.files.map((f) => f.path), entries);
    if (!files) throw new Error('the zip holds none of the files the page lists');
    data.content.files = files.map(({ path, entry, extra }) => ({
      path,
      text: entry?.text ?? null,
      ...(extra ? { extra } : {}),
      ...(!entry ? { note: 'not in the downloaded zip' }
        : entry.text !== null ? {} : ALE_IMAGE.test(path) ? { image: true }
          : { note: entry.bytes ? 'not a text file' : 'could not be unpacked' })
    }));
    await aleReadOmitted(data, files, tabId);
    Object.assign(meta, {
      files: files.length, read: data.content.files.filter((f) => typeof f.text === 'string').length,
      images: data.content.files.filter((f) => f.image).length
    });
    return { bytes, files };
  } catch (e) {
    if (e.message === 'Stopped.' || signal?.aborted) throw new Error('Stopped.');
    const again = await send({ type: 'EXTRACT', options: { project: data.project, includeContents: true } }, tabId);
    Object.assign(data, again.data);
    Object.assign(meta, again.meta, { zipFailed: e.message });
    return null;
  }
}

function aleRenderIssue(x) {
  const lines = [tbsField('What is wrong', x.description), tbsField('Where', x.where), tbsField('Rule', x.rule),
    tbsField('What we observed', x.observed)];
  if (x.evidence) lines.push(tbsField('Run evidence', `\n${x.evidence}`.trim()));
  lines.push(tbsField('Proposed fix', x.fix), tbsField('What this would solve', x.effect));
  for (const d of x.diffs || []) lines.push(`Proposed file change, ${d.file || 'file'}:\n${tbsIndent(d.diff)}`);
  if (x.fixState) lines.push(`Fix: ${x.fixState}`);
  if (x.attached) lines.push(tbsField('Attached edit', x.attached));
  lines.push(`Review: ${x.decision || '(no decision)'} · severity ${x.severity || '(none)'}`);
  if (x.decision === 'Ask an expert') lines.push(tbsField('Expert', x.route || 'no expertise chosen'));
  if (x.note) lines.push(tbsField('Why', x.note));
  if (x.severity === 'High') {
    lines.push(tbsField('Evidence for High', x.evidence_type), tbsField('Where to check it', x.example), tbsField('How the score would change', x.impact));
  }
  if (x.lacks.length) lines.push(`Still needs: ${x.lacks.join(', ')}`);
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
  part(`Task files (${files.length})`, files.map((f) => `  ${f.path}${f.image ? ' — image' : f.extra ? ' — in the zip only' : f.note ? ` — ${f.note}` : ''}`).join('\n'));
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

/* ---------- the Q&A tab's reply, as panel/ale-qa.js writes it ---------- */

let qaReply = null; // { about, text, notes }

function qaShowReply(reply) {
  qaReply = reply;
  $('qaAnswerPart').hidden = !reply;
  $('qaAbout').textContent = reply ? `Answer · ${reply.about}` : 'Answer';
  $('qaAnswer').textContent = reply?.text || '';
  $('qaNotes').hidden = !reply?.notes.length;
  $('qaNotes').textContent = (reply?.notes || []).map((x) => `- ${x}`).join('\n');
}

PROJECTS.ale = {
  name: 'ALE_final_review',
  catch: 'Catch task',
  toInput: 'Send answers to input',
  copied: 'Answers copied into the input box.',
  placeholder: `Paste or upload answers like this:

"answers": {
  "issues": [
    { "n": 1, "severity": "High", "decision": "Approve", "note": "Why, in one short reason",
      "evidence_type": "Run", "example": "Run 2, step 13", "impact": "How the score would change" },
    { "n": 2, "severity": "Low", "decision": "Reject", "note": "…" },
    { "n": 3, "severity": "Medium", "decision": "Ask an expert",
      "route": "Coding", "note": "I checked … Look at tests/scoring.py" }
  ],
  "additional": [
    { "problem": "What goes wrong, and in which file", "fix": "…",
      "effect": "What this improves", "severity": "Medium", "decision": "Approve", "note": "…" }
  ]
}

"fix" and "effect" on an issue rewrite its wording through Edit fix.
"note" is the reason the page asks for with every decision. A High also
needs "evidence_type" (Run, Test or Plausible), "example" and "impact".
Severity is High, Medium, Low, No issue or Unsure. Anything left
out or null is left alone on the page.`,

  render: (data) => renderAle(data.content || {}),
  answers: (data) => data.answers || null,
  toInputText: (data) => answersJson(data.answers),

  catchOptions: () => ({ includeContents: $('aleFiles').checked, files: 'zip' }),
  finishCatch: (data, meta, tabId) => aleAddFiles(data, meta, tabId),
  catchStatus(data, meta) {
    const files = meta.withContents
      ? `${meta.read} of ${meta.files} task files read${meta.zip ? ' from the zip' : ' one by one'}${meta.images ? `, ${meta.images} images listed` : ''}`
      : `${meta.files} task files listed`;
    const absent = data.content.files.filter((f) => /^(not in the|could not|the page)/.test(f.note || '')).map((f) => f.path);
    return {
      msg: `Caught ${data.task || 'the task'}: ${meta.issues} issues, ${meta.done} answered; ${files}.`
        + `${meta.zipFailed ? `\nThe zip could not be read, so the picker was used: ${meta.zipFailed}` : ''}`
        + `${absent.length ? `\nNot read: ${absent.join(', ')}` : ''}`,
      kind: meta.issues && !meta.zipFailed && !absent.length ? 'ok' : ''
    };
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
  // The Q&A tab is one for both ALE projects, and so is kept here.
  saveState: () => ({ aleFiles: $('aleFiles').checked, qaQuestion: $('qaQuestion').value, qaReply: qaReply }),
  loadState(s) {
    $('aleFiles').checked = s.aleFiles !== false;
    $('qaQuestion').value = s.qaQuestion || '';
    qaShowReply(s.qaReply || null);
  }
};
