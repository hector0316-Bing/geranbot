/* Criteria Catcher - side panel: reading a zip, and comparing two files.

   The auto review reads the task zips in the panel itself, so nothing is
   unpacked on disk and nothing from a bundle is ever run. A zip is read
   from its central directory; entries are stored or deflated, which the
   browser inflates natively. No zip64, no encryption - a task bundle is a
   few megabytes of source files.

   Needs nothing. */

const ZIP_MAX_ENTRY = 30 * 1024 * 1024; // an entry larger than this is listed, not read

async function zipInflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Every file in the zip: { path, size, bytes, text }. `text` is null for a
// binary file, and `bytes` null for one too large or packed some other way.
async function unzip(buffer) {
  const data = new Uint8Array(buffer);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (data.length < 22 || view.getUint32(0, true) !== 0x04034b50) {
    throw new Error('Not a zip file.');
  }

  let eocd = -1;
  for (let i = data.length - 22; i >= Math.max(0, data.length - 22 - 65535); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('The zip has no central directory - it may be cut short.');

  const count = view.getUint16(eocd + 10, true);
  let at = view.getUint32(eocd + 16, true);
  const utf8 = new TextDecoder('utf-8');
  const strict = new TextDecoder('utf-8', { fatal: true });
  const out = [];

  for (let n = 0; n < count; n++) {
    if (view.getUint32(at, true) !== 0x02014b50) break;
    const method = view.getUint16(at + 10, true);
    const packed = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const nameLen = view.getUint16(at + 28, true);
    const extraLen = view.getUint16(at + 30, true);
    const commentLen = view.getUint16(at + 32, true);
    const local = view.getUint32(at + 42, true);
    const path = utf8.decode(data.subarray(at + 46, at + 46 + nameLen)).replace(/\\/g, '/');
    at += 46 + nameLen + extraLen + commentLen;
    if (path.endsWith('/')) continue; // a folder

    const entry = { path, size, bytes: null, text: null };
    out.push(entry);
    if (size > ZIP_MAX_ENTRY || (method !== 0 && method !== 8)) continue;

    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = data.subarray(start, start + packed);
    try {
      entry.bytes = method === 0 ? raw.slice() : await zipInflate(raw);
    } catch {
      continue; // listed, unreadable
    }
    if (!entry.bytes.subarray(0, 8000).includes(0)) {
      try { entry.text = strict.decode(entry.bytes); } catch { entry.text = null; }
    }
  }
  return out;
}

/* ---------- a line diff ----------
   Common head and tail are set aside and the middle compared by longest
   common subsequence. A middle too large for that is reported as replaced
   whole, which is still true. */

const DIFF_MAX_CELLS = 6e6;

function diffOps(a, b) {
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head
    && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;

  const x = a.slice(head, a.length - tail);
  const y = b.slice(head, b.length - tail);
  const ops = []; // [kind, line], kind: ' ' same, '-' only in a, '+' only in b
  for (let i = 0; i < head; i++) ops.push([' ', a[i]]);

  if (x.length * y.length > DIFF_MAX_CELLS) {
    for (const l of x) ops.push(['-', l]);
    for (const l of y) ops.push(['+', l]);
  } else {
    const w = y.length + 1;
    const lcs = new Uint32Array((x.length + 1) * w);
    for (let i = x.length - 1; i >= 0; i--) {
      for (let j = y.length - 1; j >= 0; j--) {
        lcs[i * w + j] = x[i] === y[j]
          ? lcs[(i + 1) * w + j + 1] + 1
          : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < x.length && j < y.length) {
      if (x[i] === y[j]) { ops.push([' ', x[i]]); i++; j++; }
      else if (lcs[(i + 1) * w + j] >= lcs[i * w + j + 1]) ops.push(['-', x[i++]]);
      else ops.push(['+', y[j++]]);
    }
    while (i < x.length) ops.push(['-', x[i++]]);
    while (j < y.length) ops.push(['+', y[j++]]);
  }

  for (let i = a.length - tail; i < a.length; i++) ops.push([' ', a[i]]);
  return ops;
}

// A unified diff of two texts, three lines of context around each change.
function unifiedDiff(before, after, context = 3) {
  const split = (s) => s.replace(/\r\n/g, '\n').split('\n');
  const ops = diffOps(split(before), split(after));
  const keep = new Uint8Array(ops.length);
  ops.forEach(([kind], i) => {
    if (kind === ' ') return;
    for (let k = Math.max(0, i - context); k <= Math.min(ops.length - 1, i + context); k++) keep[k] = 1;
  });

  const out = [];
  let la = 1;
  let lb = 1;
  let open = false;
  ops.forEach(([kind, line], i) => {
    if (keep[i]) {
      if (!open) { out.push(`@@ -${la} +${lb} @@`); open = true; }
      out.push(kind + line);
    } else {
      open = false;
    }
    if (kind !== '+') la++;
    if (kind !== '-') lb++;
  });
  return out.join('\n');
}
