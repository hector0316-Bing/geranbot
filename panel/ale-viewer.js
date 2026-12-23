/* Criteria Catcher - the ALE viewer window (viewer.html).

   Opened by the ALE auto review once its review is written. It shows every
   issue, the run details and every task file by itself, one after another,
   beside what the review says of each, spread over the wait before the page
   is filled. It shows the panel's own copy of the task and does nothing on
   the ALE page.

   The panel sends the items over a BroadcastChannel named in the address. */

const el = (id) => document.getElementById(id);
const channel = new BroadcastChannel(location.hash.slice(1) || 'ale-viewer');

const LONGEST = 90000;  // the most an item is shown for
let items = [];
let until = 0;          // when the wait ends
let at = -1;
let playing = true;
let over = null;        // why the wait ended, once it has
let left = 0;           // ms this item still has
let span = 0;           // ms it was given
let steered = false;    // the user scrolled this item: it no longer scrolls itself
let imageUrl = null;

// The time left, shared among the items still to come by their weight, so
// that all of them fit whatever was paused or gone back to.
function share() {
  const rest = items.slice(at).reduce((n, x) => n + x.weight, 0);
  return Math.min(LONGEST, Math.max(0, until - Date.now()) * items[at].weight / rest);
}

function show(i) {
  if (i < 0 || i >= items.length) return;
  at = i;
  const x = items[i];
  el('title').textContent = `${i + 1} of ${items.length} · ${x.label}`;
  el('note').textContent = x.note;
  const body = el('body');
  body.replaceChildren();
  if (imageUrl) { URL.revokeObjectURL(imageUrl); imageUrl = null; }
  if (x.bytes) {
    const img = document.createElement('img');
    imageUrl = img.src = URL.createObjectURL(new Blob([x.bytes], { type: x.type }));
    img.alt = x.label;
    body.append(img);
  } else {
    const pre = document.createElement('pre');
    const lines = String(x.text ?? '').split('\n');
    const wide = String(lines.length).length;
    pre.textContent = x.text === null ? '(The page does not show its contents.)'
      : x.numbered ? lines.map((l, n) => `${String(n + 1).padStart(wide)}  ${l}`).join('\n') : x.text;
    body.append(pre);
  }
  body.scrollTop = 0;
  steered = false;
  span = left = share();
  document.querySelectorAll('#list button').forEach((b, n) => {
    b.setAttribute('aria-current', String(n === i));
    if (n === i) { b.classList.add('seen'); b.scrollIntoView({ block: 'nearest' }); }
  });
  el('back').disabled = i === 0;
  el('next').disabled = i === items.length - 1;
  draw();
}

function draw() {
  const sec = Math.max(0, Math.round((until - Date.now()) / 1000));
  el('time').textContent = over || `page filled in ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  el('play').textContent = playing ? 'Pause' : 'Play';
  el('play').disabled = !!over;
}

let last = Date.now();
setInterval(() => {
  const now = Date.now();
  const step = now - last;
  last = now;
  if (at < 0) return;
  draw();
  if (!playing || over) return;
  left -= step;
  // A long file moves past by itself: still at first, at its end a little early.
  const body = el('body');
  const far = body.scrollHeight - body.clientHeight;
  if (!steered && far > 0 && span) body.scrollTop = far * Math.min(1, Math.max(0, (1 - left / span - 0.1) / 0.8));
  if (left <= 0 && at < items.length - 1) show(at + 1);
}, 100);

function setPlaying(on) {
  playing = on && !over;
  if (playing) { span = left = share(); steered = true; }
  draw();
}

el('back').addEventListener('click', () => show(at - 1));
el('next').addEventListener('click', () => show(at + 1));
el('play').addEventListener('click', () => setPlaying(!playing));
for (const e of ['wheel', 'pointerdown', 'keydown']) el('body').addEventListener(e, () => { steered = true; }, { passive: true });

channel.onmessage = ({ data }) => {
  if (data.items && !items.length) {
    items = data.items;
    until = data.until;
    document.title = `${data.task} — ALE task viewer`;
    el('list').replaceChildren(...items.map((x, i) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `${x.cited ? '● ' : ''}${x.label}`;
      b.addEventListener('click', () => show(i));
      li.append(b);
      return li;
    }));
    show(0);
  }
  // What is open stays open to be read; it only stops moving on.
  if (data.over) { over = data.over; playing = false; draw(); }
};
channel.postMessage({ ready: true });
