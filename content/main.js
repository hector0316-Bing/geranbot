/* Criteria Catcher - page side: which project, and the messages from the panel.

   Loaded last, once every project file has registered itself in
   PAGE_PROJECTS. Injection is on demand and only when the panel finds nothing
   answering, but the listener is guarded all the same so a second injection
   never answers every message twice.

   Needs core.js and the project files. */

// Which project's page this is. Each is settled by something only it has:
// Geranium's criteria list, Gondolin's rubric criteria list, Suite Life's task upload (at either stage - the
// Reviewer tab is Suite Life's own), Terminus's feedback boxes, Copperhead's
// task brief and review sections, Rudder's rating sections, then Geranium's
// "In this … project" blurb. The heading alone is the last resort - Terminus
// is headed "Submission" as Geranium is, and a Refinement page's first <h1>
// can be the "Rubric" inside its documents. Suite Life goes before Terminus:
// its Task Report is free text that could well mention a terminal bench.
// Telemanus and Telemanus Open-ended are the pages built of form blocks, with
// a video player in them; nothing the others look for exists there. Both
// have the video, so Open-ended - known by its own blocks (Correct Answer,
// Accepted Variants, Grading Note) - is asked first.
// TB Science is not a Snorkel form at all but a plain review page, known by
// its findings and task files. It goes first: its files are full of the words
// "terminal bench", which Terminus's last-resort check looks for. TB Science
// Blind, the expert annotation page known by its blind review axes, goes
// before it for the same reason.
// ALE, a plain page too, is known by its issues and materials, and its files
// can mention anything, so it is asked before all of them, and ALE_blind_review,
// known by its assessment form, right after it for the same reason.
// Gerbil is known by the headings of its automated feedback blocks. It goes
// before the other Snorkel forms: what those runs say could mention anything.
const DETECT_ORDER = ['ale', 'aleblind', 'tbblind', 'tbscience', 'gerbil', 'geranium', 'gondolin', 'suitelife', 'terminus', 'copperhead', 'rudder',
  'telemanus_openended', 'telemanus'];

function detectProject() {
  for (const name of DETECT_ORDER) {
    const source = PAGE_PROJECTS[name]?.detect();
    if (source) return { project: name, source };
  }
  const loose = PAGE_PROJECTS.geranium?.detectLoosely();
  if (loose) return { project: 'geranium', source: loose };
  return { project: null, source: 'unknown' };
}

// Which reader runs is the panel's call - it is the one that asked the user -
// and the page's own answer is only the fallback for a message that did not
// say. A page nobody recognises is read as Geranium, as it always was.
function projectFor(options) {
  const name = options?.project || detectProject().project || 'geranium';
  const found = PAGE_PROJECTS[name];
  if (!found) throw new Error(`Unknown project: ${name}`);
  return { name, found };
}

// Everything below runs for as long as the page takes, so hold the tab awake
// for the whole of it rather than per step.
async function extract(options = {}) {
  const { found } = projectFor(options);
  stayAwake();
  try {
    return await found.read(options);
  } finally {
    letSleep();
  }
}

async function fill(data, options = {}) {
  const { name, found } = projectFor(options);
  if (!found.apply) throw new Error(`${name} is only read from - there is nothing to type back in.`);
  unchangedWrites = 0;
  skippedWrite = false;
  const result = await found.apply(data, options);
  // How many answers the page already held, and so were left alone.
  if (result && typeof result === 'object') result.unchanged = unchangedWrites;
  return result;
}

/* ---------- messaging ---------- */

if (!window.__criteriaCatcherLoaded) {
  window.__criteriaCatcherLoaded = true;

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    (async () => {
      try {
        switch (msg?.type) {
          case 'PING': {
            // Each project adds what its badge needs.
            const extra = Object.values(PAGE_PROJECTS).map((p) => p.ping?.() || {});
            sendResponse(Object.assign({ ok: true }, ...extra, {
              project: detectProject(),
              busy,
              progress,
              checkProgress
            }));
            break;
          }
          case 'CANCEL':
            cancelled = true;
            sendResponse({ ok: true });
            break;
          case 'EXTRACT': {
            const r = await extract(msg.options);
            sendResponse({ ok: true, data: r.data, meta: r.meta });
            break;
          }
          case 'COMMAND': {
            // A project's own small jobs, by name: see its `commands`.
            const { name, found } = projectFor(msg.options);
            const fn = found.commands?.[msg.name];
            if (!fn) throw new Error(`${name} has no command "${msg.name}".`);
            sendResponse({ ok: true, result: await fn(msg.args || {}) });
            break;
          }
          case 'APPLY': {
            const result = await fill(msg.data, msg.options);
            sendResponse({ ok: true, result });
            break;
          }
          default:
            sendResponse({ ok: false, error: `Unknown command: ${msg?.type}` });
        }
      } catch (e) {
        sendResponse({ ok: false, error: e?.message || String(e) });
      }
    })();
    return true; // keep the channel open for the async response
  });
}
