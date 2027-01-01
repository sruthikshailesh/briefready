import { analyze, categories, exportText, mask, samples } from './engine.js';

const byId = (id) => document.getElementById(id);
const message = byId('message');
const analyzeButton = byId('analyze');
const mode = byId('mode-text');
const output = byId('output');
const status = byId('status');
const cloud = byId('cloud');
let result;
let source = '';
let view = 'brief';
let activeRequest;
let returnFocus;
let noticeTimer;
const customExports = new Map();

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function button(label, action, className) {
  const element = node('button', label, className);
  element.type = 'button';
  element.addEventListener('click', () => action(element));
  return element;
}

function notify(text) {
  clearTimeout(noticeTimer);
  status.textContent = text;
  noticeTimer = setTimeout(() => { status.textContent = ''; }, 4800);
}

function showSource(line, trigger) {
  returnFocus = trigger;
  const original = byId('original');
  original.replaceChildren(source.slice(0, line.start), node('mark', source.slice(line.start, line.end)), source.slice(line.end));
  message.hidden = true;
  byId('source-preview').hidden = false;
  const evidence = original.querySelector('mark');
  evidence.tabIndex = -1;
  evidence.focus({ preventScroll: true });
  evidence.scrollIntoView({ block: 'nearest' });
}

function closeSource(restore = false) {
  message.hidden = false;
  byId('source-preview').hidden = true;
  if (restore && returnFocus?.isConnected) returnFocus.focus();
  returnFocus = undefined;
}

function clearResult() {
  activeRequest?.abort();
  activeRequest = undefined;
  result = undefined;
  source = '';
  mode.textContent = 'On-device mode';
  byId('empty').hidden = false;
  byId('results').hidden = true;
  byId('exports').hidden = true;
  byId('review-count').hidden = true;
  byId('items').replaceChildren();
  byId('questions').replaceChildren();
  byId('original').replaceChildren();
  output.value = '';
  customExports.clear();
  closeSource();
}

function updateInput() {
  clearResult();
  byId('count').textContent = `${message.value.length.toLocaleString('en-US')} / 6,000`;
  analyzeButton.textContent = 'Analyze message →';
  analyzeButton.disabled = !message.value.trim();
  byId('clear').disabled = !message.value;
}

function fillSample(sample, run = false) {
  message.value = sample.text;
  updateInput();
  if (run) generate(false);
  else message.focus();
}

function renderExport() {
  const names = { brief: 'brief', checklist: 'checklist', questions: 'questions' };
  output.value = customExports.get(view) ?? exportText(view, result.items, result.questions);
  output.placeholder = 'Accept an item above to include it here.';
  byId('output-label').textContent = `Editable ${names[view]}`;
  byId('copy').textContent = `Copy ${names[view]}`;
  byId('copy').disabled = !output.value.trim();
  document.querySelectorAll('[data-view]').forEach((control) => {
    control.setAttribute('aria-pressed', String(control.dataset.view === view));
  });
}

function renderCount() {
  const reviewed = result.items.filter(({ state }) => state === 'accepted' || state === 'edited').length;
  byId('review-count').textContent = `${reviewed} accepted · ${result.items.length} found`;
}

function renderItem(article, item, focus = false) {
  article.className = `item ${item.state}`;
  const meta = node('div', categories[item.category], 'item-meta');
  const labels = { pending: 'Needs review', accepted: 'Accepted', edited: 'Edited in review', rejected: 'Rejected' };
  meta.append(node('span', labels[item.state], 'item-state'));
  const actions = node('div', undefined, 'item-actions');
  const change = (state) => {
    item.state = state;
    customExports.delete('brief');
    customExports.delete('checklist');
    renderItem(article, item, true);
    renderCount();
    renderExport();
  };
  const evidence = button('Show quote', (trigger) => showSource(item, trigger), 'evidence');
  const edit = button('Edit', () => {
    const editBox = node('textarea');
    editBox.setAttribute('aria-label', 'Edit scope item');
    editBox.value = item.text;
    editBox.maxLength = 600;
    editBox.rows = 2;
    actions.replaceChildren(button('Save edit', () => {
      const text = editBox.value.trim();
      if (!text) { editBox.focus(); return; }
      item.text = text;
      change(text === item.quote ? 'accepted' : 'edited');
    }), button('Cancel', () => renderItem(article, item, true)));
    article.querySelector('p').replaceWith(editBox);
    editBox.focus();
  });
  if (item.state === 'pending') {
    const accept = button('Accept', () => change(item.text === item.quote ? 'accepted' : 'edited'));
    accept.dataset.action = 'accept';
    actions.append(accept, edit, button('Reject', () => change('rejected')));
  } else if (item.state === 'rejected') {
    actions.append(button('Restore', () => change('pending')));
  } else {
    actions.append(edit, button('Reject', () => change('rejected')));
  }
  actions.append(evidence);
  article.replaceChildren(meta, node('p', item.text), actions);
  if (focus) actions.firstElementChild.focus();
}

function renderResult() {
  byId('empty').hidden = true;
  byId('results').hidden = false;
  byId('exports').hidden = false;
  byId('review-count').hidden = false;
  const articles = result.items.map((item) => {
    const article = node('article');
    renderItem(article, item);
    return article;
  });
  byId('items').replaceChildren(...(articles.length ? articles : [node('p', 'No clear commitment was found. Start with the questions below.', 'hint')]));
  byId('questions').replaceChildren(...result.questions.map((question) => {
    const line = node('li');
    line.append(question.text);
    if (question.quote) {
      const actions = node('span', undefined, 'question-actions');
      actions.append(button('Show quote', (trigger) => showSource(question, trigger), 'small evidence'));
      line.append(actions);
    }
    return line;
  }));
  renderCount();
  renderExport();
}

async function generate(useCloud = cloud.checked) {
  if (!message.value.trim() || activeRequest) return;
  source = message.value;
  closeSource();
  const controller = new AbortController();
  activeRequest = controller;
  analyzeButton.disabled = true;
  analyzeButton.textContent = 'Analyzing…';
  let candidates = [];
  let live = false;
  if (useCloud) {
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: mask(source) }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(13500)])
      });
      if (!response.ok) throw new Error('Cloud unavailable');
      const data = await response.json();
      candidates = data.items;
      live = true;
    } catch {
      if (!controller.signal.aborted) notify('DeepSeek was unavailable. Analyzed on this device.');
    }
  }
  if (activeRequest !== controller) return;
  result = analyze(source, candidates);
  customExports.clear();
  activeRequest = undefined;
  analyzeButton.disabled = false;
  analyzeButton.textContent = 'Analyze message →';
  mode.textContent = live ? 'DeepSeek assisted' : 'On-device mode';
  renderResult();
  if (!status.textContent) notify(`${result.items.length} source-backed items to review.`);
}

for (const sample of samples) byId('samples').append(button(sample.label, () => fillSample(sample), 'small'));
byId('demo').addEventListener('click', () => {
  fillSample(samples[0], true);
  byId('review-title').tabIndex = -1;
  byId('review-title').focus();
});
byId('clear').addEventListener('click', () => { message.value = ''; updateInput(); message.focus(); });
byId('back-to-review').addEventListener('click', () => closeSource(true));
byId('source-preview').addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeSource(true);
});
message.addEventListener('input', updateInput);
analyzeButton.addEventListener('click', () => generate());
document.querySelectorAll('[data-view]').forEach((control) => control.addEventListener('click', () => {
  view = control.dataset.view;
  renderExport();
}));
output.addEventListener('input', () => {
  customExports.set(view, output.value);
  byId('copy').disabled = !output.value.trim();
});
byId('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(output.value);
    notify('Copied to clipboard.');
  } catch {
    output.focus();
    output.select();
    notify('Text selected. Press your keyboard’s copy shortcut.');
  }
});
fetch('/api/analyze', { signal: AbortSignal.timeout(3000) })
  .then((response) => response.ok ? response.json() : null)
  .then((data) => { if (data?.available) byId('cloud-opt').hidden = false; })
  .catch(() => {});
updateInput();
