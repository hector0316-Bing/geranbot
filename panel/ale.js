/* Criteria Catcher - side panel: ALE_final_review.

   The final review of one ALE task. The Content block opens with the task and
   what this review is to look at, then the list of files, every proposed
   issue with its evidence, fix and file change, the run details, Additional
   issues, and last the page's Guidelines, its Diff and each file's contents.

   The files come from the page's "Download review files (.zip)", read here,
   and from nowhere else.

   Needs panel/core.js, and panel/tbscience.js for tbsField and tbsIndent; for
   the zip, panel/unzip.js and panel/suitelife-auto.js, which load later. */

/* ---------- the task files, from the zip ----------
   Shared with ALE_blind_review: `project` is whose page is asked. */

// The site names its zip ALE-<number>-review-files.zip, after the number that
// ends the task's address. It is kept in the workspace under that name, so one
// put there by hand is the same file. Null for a task whose number is not known.
const ALE_ZIP_NAME = /(^|[\\/])ALE-\d+-review-files\b[^\\/]*$/i;
function aleZipName({ url, number }) {
  const n = String(url || '').match(/\/(\d+)\/?(?:[?#].*)?$/)?.[1] || number;
  return n ? `ALE-${n}-review-files` : null;
}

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

const ALE_ZIP_QUIET = 5 * 60000;  // no download and no sign of one being made
const ALE_ZIP_LONGEST = 45 * 60000; // even for a page that says it is at work

// The page gathers the files and packs them before its download starts, which
// takes as long as the files are many and large. It is waited on for as long as
// it shows any sign of that, and its own words are passed on.
// `said` is what it complained of the time before, which it may well say again.
async function aleWatchZip(ask, before, started, signal, tell, said) {
  const begun = Date.now();
  let last = begun;
  let seen = JSON.stringify(before);
  while (!started()) {
    await slaSleep(1000, signal);
    if (started()) return;
    const now = await ask('zipState').catch(() => null); // no answer: asked again
    if (now) {
      if (now.busy || JSON.stringify(now) !== seen) last = Date.now();
      seen = JSON.stringify(now);
      if (!now.busy && (now.says !== before.says || (now.says === said && Date.now() - begun > 3000)) && /\b(failed|could not|couldn['’]t|cannot|can['’]t|error|try again)\b/i.test(now.says)) {
        throw Object.assign(new Error(`the page says: ${now.says}`), { said: now.says });
      }
    }
    const waited = Math.round((Date.now() - begun) / 1000);
    tell?.(`Waiting for the page to make the zip, ${waited < 60 ? `${waited} s` : `${Math.floor(waited / 60)} min ${waited % 60} s`} so far${now?.says ? ` (it says: ${now.says})` : ''}…`);
    const over = Date.now() - begun > ALE_ZIP_LONGEST;
    if (over || Date.now() - last > ALE_ZIP_QUIET) {
      const e = new Error(over ? 'the page was still making the zip after 45 minutes'
        : 'no download started, and for 5 minutes the page showed no sign of making one');
      e.final = true; // pressing again would only start the same wait
      throw e;
    }
  }
}

// An address read in the page and handed over in parts: Chrome takes no message
// over 64 MB, which a large zip in one piece is.
async function aleReadInPage(ask, url, signal, tell) {
  let out = null;
  for (let at = 0; !out || at < out.length;) {
    if (signal?.aborted) throw new Error('Stopped.');
    const part = await ask('bytes', { url, at });
    const bytes = slaFromBase64(part.base64);
    out ||= new Uint8Array(part.size);
    if (part.size !== out.length || (!bytes.length && part.size)) throw new Error('the zip changed while it was read');
    out.set(bytes, at);
    at += bytes.length;
    if (at < out.length) tell?.(`Reading the zip, ${Math.round(at / 1048576)} of ${Math.round(out.length / 1048576)} MB…`);
    if (!part.size) break;
  }
  return out;
}

async function aleDownload(project, tabId, signal, tell, said) {
  const ask = async (name, args = {}) => (await send({ type: 'COMMAND', name, args, options: { project } }, tabId)).result;
  const { link } = await ask('zip');
  if (link) {
    try {
      const bytes = await aleReadInPage(ask, link, signal, tell);
      if (bytes[0] === 0x50 && bytes[1] === 0x4b) return bytes;
    } catch (e) { if (e.message === 'Stopped.') throw e; } // then it is pressed
  }
  const { origin } = new URL((await ask('state')).url);
  const here = (u) => String(u || '').replace(/^blob:/, '').startsWith(`${origin}/`);
  // Greyed out, the button may be at work on a zip asked for before.
  let before = await ask('zipState');
  for (const end = Date.now() + ALE_ZIP_LONGEST; before.off && Date.now() < end;) {
    tell?.(`Waiting for the page's download button${before.says ? ` (it says: ${before.says})` : ''}…`);
    await slaSleep(1000, signal);
    before = await ask('zipState');
  }
  await aleKeepBlobs(tabId, true);
  try {
    return await slaCatchDownload({
      label: 'Download review files', into: 'the panel', signal,
      press: () => ask('zip', { press: true }),
      watch: (started) => aleWatchZip(ask, before, started, signal, tell, said),
      inPage: async (url) => ({ bytes: await aleReadInPage(ask, url, signal, tell) }),
      ownPage: here,
      accept: (item) => here(item.url) || here(item.finalUrl) || here(item.referrer) || ALE_ZIP_NAME.test(item.filename || '')
    });
  } finally { await aleKeepBlobs(tabId, false).catch(() => { /* the page has gone */ }); }
}

// The zip's files under the picker's names. The zip may hold them in a folder
// of its own: it is the one most of the picker's files are found under.
function aleMatchFiles(paths, entries) {
  if (!paths.length && entries.length) return entries.map((entry) => ({ path: entry.path, entry, extra: true }));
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

const ALE_IMAGE = /\.(png|jpe?g|gif|webp|bmp|tiff?|svg)$/i;

// The contents, put into a catch that only listed the files. The zip is the one
// source: a download that fails is tried once more, and then the files stay
// listed only, with the reason in meta.zipFailed and null handed back. The zip
// and its bytes are handed back, and never go into the catch itself.
async function aleAddFiles(data, meta, tabId, signal, tell = (text) => { if (sessionTabId === tabId) setStatus(text); }) {
  if (!meta.withContents) return null;
  let failed = 'the page has no "Download review files" button';
  let said = null;
  for (let go = 1; meta.zip && go <= 2; go++) {
    try {
      const bytes = await aleDownload(data.project, tabId, signal, tell, said);
      const files = aleMatchFiles(data.content.files.map((f) => f.path), await unzip(bytes));
      if (!files) throw new Error('the zip holds none of the files the page lists');
      data.content.files = files.map(({ path, entry, extra }) => ({
        path,
        text: entry?.text ?? null,
        ...(extra ? { extra } : {}),
        ...(!entry ? { note: 'not in the downloaded zip' }
          : entry.text !== null ? {} : ALE_IMAGE.test(path) ? { image: true }
            : { note: entry.bytes ? 'not a text file' : 'could not be unpacked' })
      }));
      Object.assign(meta, {
        files: files.length, read: data.content.files.filter((f) => typeof f.text === 'string').length,
        images: data.content.files.filter((f) => f.image).length
      });
      return { bytes, files };
    } catch (e) {
      if (e.message === 'Stopped.' || signal?.aborted) throw new Error('Stopped.');
      failed = e.message;
      said = e.said;
      if (e.final) break;
    }
  }
  meta.zipFailed = failed;
  return null;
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

  catchOptions: () => ({ includeContents: $('aleFiles').checked }),
  finishCatch: (data, meta, tabId) => aleAddFiles(data, meta, tabId),
  catchStatus(data, meta) {
    const files = meta.withContents
      ? `${meta.read} of ${meta.files} task files read from the zip${meta.images ? `, ${meta.images} images listed` : ''}`
      : `${meta.files} task files listed`;
    const absent = data.content.files.filter((f) => /^(not in the|could not)/.test(f.note || '')).map((f) => f.path);
    return {
      msg: `Caught ${data.task || 'the task'}: ${meta.issues} issues, ${meta.done} answered; ${files}.`
        + `${meta.zipFailed ? `\nThe zip could not be downloaded, so the files are only listed: ${meta.zipFailed}.` : ''}`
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
