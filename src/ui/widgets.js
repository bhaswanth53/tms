const blessed = require('blessed');

function createScreen(title = 'TMS') {
  const screen = blessed.screen({
    smartCSR: true,
    title,
    fullUnicode: true,
    autoPadding: true,
  });
  screen.key(['C-c'], () => process.exit(0));
  return screen;
}

// ─── Reusable list box ────────────────────────────────────────────────────────
function createList(screen, opts = {}) {
  return blessed.list({
    parent: opts.parent || screen,
    top: opts.top || 0,
    left: opts.left || 0,
    width: opts.width || '100%',
    height: opts.height || '100%-3',
    keys: true,
    vi: true,
    mouse: true,
    border: opts.border !== false ? { type: 'line' } : undefined,
    scrollbar: { ch: '│', track: { bg: 'black' }, style: { inverse: true } },
    style: {
      selected: { bg: 'blue', fg: 'white', bold: true },
      border: { fg: 'cyan' },
      label: { fg: 'yellow', bold: true },
      item: { fg: 'white' },
    },
    label: opts.label ? ` ${opts.label} ` : undefined,
    items: opts.items || [],
    tags: true,
  });
}

// ─── Status bar ───────────────────────────────────────────────────────────────
function createStatusBar(screen, text = '') {
  return blessed.box({
    parent: screen,
    bottom: 0,
    left: 0,
    width: '100%',
    height: 1,
    content: text,
    style: { bg: 'blue', fg: 'white' },
    tags: true,
  });
}

// ─── Header bar ───────────────────────────────────────────────────────────────
function createHeader(screen, text = '') {
  return blessed.box({
    parent: screen,
    top: 0,
    left: 0,
    width: '100%',
    height: 1,
    content: text,
    style: { bg: 'cyan', fg: 'black', bold: true },
    tags: true,
  });
}

// ─── Simple dialog box ────────────────────────────────────────────────────────
function createBox(screen, opts = {}) {
  return blessed.box({
    parent: opts.parent || screen,
    top: opts.top || 'center',
    left: opts.left || 'center',
    width: opts.width || '60%',
    height: opts.height || 'shrink',
    border: { type: 'line' },
    style: { border: { fg: 'cyan' }, label: { fg: 'yellow' } },
    label: opts.label ? ` ${opts.label} ` : undefined,
    content: opts.content || '',
    tags: true,
    padding: { left: 1, right: 1, top: 0, bottom: 0 },
  });
}

// ─── Input form ───────────────────────────────────────────────────────────────
function prompt(screen, label, cb) {
  const box = blessed.form({
    parent: screen,
    top: 'center',
    left: 'center',
    width: 64,
    height: 7,
    border: { type: 'line' },
    style: { border: { fg: 'cyan' }, label: { fg: 'yellow' } },
    label: ` ${label} `,
    keys: true,
    tags: true,
  });

  blessed.text({
    parent: box,
    top: 1,
    left: 1,
    content: '{yellow-fg}>{/yellow-fg} ',
    tags: true,
  });

  const input = blessed.textbox({
    parent: box,
    top: 1,
    left: 3,
    width: '100%-6',
    height: 1,
    inputOnFocus: true,
    style: { fg: 'white', bg: 'black', focus: { bg: '#001f3f' } },
  });

  blessed.text({
    parent: box,
    bottom: 1,
    left: 1,
    content: '{grey-fg}[Enter] Confirm  [Esc] Cancel{/grey-fg}',
    tags: true,
  });

  input.key('escape', () => { box.destroy(); screen.render(); cb(null); });
  input.key('enter', () => {
    const val = input.getValue().trim();
    box.destroy();
    screen.render();
    cb(val || null);
  });

  box.focus();
  input.focus();
  screen.render();
}

// ─── Multi-field form ─────────────────────────────────────────────────────────
function multiPrompt(screen, title, fields, cb) {
  const height = fields.length * 3 + 4;
  const form = blessed.form({
    parent: screen,
    top: 'center',
    left: 'center',
    width: 70,
    height,
    border: { type: 'line' },
    style: { border: { fg: 'cyan' }, label: { fg: 'yellow' } },
    label: ` ${title} `,
    keys: true,
    tags: true,
  });

  const inputs = [];
  fields.forEach((field, i) => {
    blessed.text({
      parent: form,
      top: i * 3 + 1,
      left: 1,
      content: `{yellow-fg}${field.label}:{/yellow-fg}`,
      tags: true,
    });
    const inp = blessed.textbox({
      parent: form,
      top: i * 3 + 2,
      left: 1,
      width: '100%-4',
      height: 1,
      inputOnFocus: true,
      value: field.default || '',
      style: { fg: 'white', bg: '#111', focus: { bg: '#001f3f' } },
    });
    inputs.push(inp);
  });

  blessed.text({
    parent: form,
    bottom: 0,
    left: 1,
    content: '{grey-fg}[Tab] Next field  [Enter] Submit  [Esc] Cancel{/grey-fg}',
    tags: true,
  });

  let current = 0;
  const focus = (i) => { current = i; inputs[i].focus(); screen.render(); };

  inputs.forEach((inp, i) => {
    inp.key('tab', () => focus((i + 1) % inputs.length));
    inp.key('escape', () => { form.destroy(); screen.render(); cb(null); });
    inp.key('enter', () => {
      if (i < inputs.length - 1) { focus(i + 1); return; }
      const values = inputs.map(inp => inp.getValue().trim());
      form.destroy();
      screen.render();
      cb(values);
    });
  });

  focus(0);
  screen.render();
}

// ─── Confirm dialog ───────────────────────────────────────────────────────────
function confirm(screen, message, cb) {
  const box = blessed.question({
    parent: screen,
    top: 'center',
    left: 'center',
    width: 60,
    height: 7,
    border: { type: 'line' },
    style: { border: { fg: 'red' }, label: { fg: 'yellow' } },
    label: ' Confirm ',
    content: message,
    tags: true,
  });
  box.ask(message, (err, val) => { box.destroy(); screen.render(); cb(val); });
}

// ─── Message box ──────────────────────────────────────────────────────────────
function message(screen, text, type = 'info', cb) {
  const colors = { info: 'cyan', success: 'green', error: 'red', warn: 'yellow' };
  const icons = { info: 'ℹ', success: '✓', error: '✗', warn: '⚠' };
  const box = blessed.message({
    parent: screen,
    top: 'center',
    left: 'center',
    width: 60,
    height: 'shrink',
    border: { type: 'line' },
    style: { border: { fg: colors[type] || 'cyan' }, label: { fg: colors[type] } },
    label: ` ${icons[type]} `,
    tags: true,
  });
  box.display(text, 0, () => { box.destroy(); screen.render(); if (cb) cb(); });
}

// ─── Scrollable detail view ───────────────────────────────────────────────────
function detailView(screen, title, content, cb) {
  const box = blessed.box({
    parent: screen,
    top: 1,
    left: 0,
    width: '100%',
    height: '100%-2',
    scrollable: true,
    alwaysScroll: true,
    keys: true,
    vi: true,
    border: { type: 'line' },
    style: { border: { fg: 'cyan' }, label: { fg: 'yellow' } },
    label: ` ${title} `,
    content,
    tags: true,
    padding: { left: 1, right: 1, top: 0, bottom: 0 },
  });
  box.focus();
  box.key(['escape', 'q'], () => { box.destroy(); screen.render(); if (cb) cb(); });
  screen.render();
}

module.exports = {
  createScreen,
  createList,
  createStatusBar,
  createHeader,
  createBox,
  prompt,
  multiPrompt,
  confirm,
  message,
  detailView,
};
