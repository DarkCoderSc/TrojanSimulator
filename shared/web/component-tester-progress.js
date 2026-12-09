import {el} from './dom.js';

const defaults = {min: 0, max: 100, step: 10, interval: 100};
const maxTimerDelay = 2147483647;

function invalidSetting({min, max, step, interval}) {
  if (!Number.isSafeInteger(min)) return ['min', 'Enter a whole number for the minimum.'];
  if (!Number.isSafeInteger(max) || max <= min) return ['max', 'Enter a whole number greater than the minimum.'];
  if (!Number.isSafeInteger(max - min)) return ['max', 'Choose a smaller range.'];
  if (!Number.isSafeInteger(step) || step < 1) return ['step', 'Enter a positive whole number for the increment.'];
  if (!Number.isInteger(interval) || interval < 1 || interval > maxTimerDelay) {
    return ['interval', 'Enter an interval from 1 to 2147483647 milliseconds.'];
  }
}

export function createProgressTest({isSuspended, changed}) {
  const inputs = {};
  function field(key, label) {
    const input = el('input', {id: 'component-tester-progress-' + key, type: 'number', step: '1',
      value: String(defaults[key]), 'aria-label': label});
    if (key === 'step' || key === 'interval') input.min = '1';
    if (key === 'interval') input.max = String(maxTimerDelay);
    inputs[key] = input;
    return el('label', {class: 'component-tester-field'}, el('span', {text: label}), input);
  }

  const fields = el('div', {class: 'component-tester-progress-fields'}, field('min', 'Minimum'),
    field('max', 'Maximum'), field('step', 'Increment'), field('interval', 'Interval (ms)'));
  const fill = el('span');
  const meter = el('div', {class: 'component-tester-meter', role: 'progressbar', 'aria-label': 'Test progress'}, fill);
  const valueLabel = el('span', {class: 'component-tester-value'});
  const toggle = el('button', {class: 'xp-button', type: 'button', onclick: toggleRun});
  const error = el('div', {id: 'component-tester-progress-error', class: 'component-tester-error', role: 'alert', hidden: true});
  const node = el('fieldset', {class: 'component-tester-progress'}, el('legend', {text: 'Progress bar'}),
    fields, error, meter, el('div', {class: 'component-tester-action'}, valueLabel, toggle));
  let state = {...defaults, value: defaults.min, remainingMs: defaults.interval, running: false};
  let startedAt = null, timer;

  // Sample elapsed intervals so a delayed paint can catch up in one operation.
  // The checkpoint stores the fraction of the interval left until the next step.
  function snapshot() {
    if (startedAt === null) return {...state};
    const elapsedAfterFirstStep = performance.now() - startedAt - state.remainingMs;
    if (elapsedAfterFirstStep < 0) return {...state, remainingMs: -elapsedAfterFirstStep};
    const steps = 1 + Math.floor(elapsedAfterFirstStep / state.interval);
    const value = Math.min(state.max, state.value + steps * state.step);
    return {...state, value, running: value < state.max,
      remainingMs: state.interval - elapsedAfterFirstStep % state.interval};
  }

  function paint(current) {
    meter.setAttribute('aria-valuemin', current.min);
    meter.setAttribute('aria-valuemax', current.max);
    meter.setAttribute('aria-valuenow', current.value);
    fill.style.width = (100 * (current.value - current.min) / (current.max - current.min)) + '%';
    valueLabel.textContent = current.value + ' / ' + current.max;
    const caption = current.running ? 'Stop' : 'Start';
    if (toggle.textContent !== caption) toggle.textContent = caption;
    for (const input of Object.values(inputs)) input.disabled = current.running;
  }

  function tick() {
    const current = snapshot();
    paint(current);
    if (current.running) {
      timer = setTimeout(tick, Math.max(16, Math.ceil(current.remainingMs)));
    } else {
      startedAt = null;
      state = current;
      changed();
    }
  }

  function suspend() {
    clearTimeout(timer);
    state = snapshot();
    startedAt = null;
    paint(state);
  }

  function resume() {
    if (state.running && startedAt === null && !isSuspended()) {
      startedAt = performance.now();
      tick();
    }
  }

  function toggleRun() {
    if (state.running) {
      suspend();
      state.running = false;
    } else {
      const settings = Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, input.valueAsNumber]));
      const invalid = invalidSetting(settings);
      if (invalid) {
        const [key, message] = invalid;
        error.hidden = false;
        error.textContent = message;
        inputs[key].setAttribute('aria-invalid', 'true');
        inputs[key].setAttribute('aria-describedby', error.id);
        inputs[key].focus();
        return;
      }
      state = {...settings, value: settings.min, remainingMs: settings.interval, running: true};
    }
    paint(state);
    resume();
    changed();
  }

  fields.addEventListener('input', () => {
    error.hidden = true;
    for (const input of Object.values(inputs)) {
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    }
  });

  function restore(saved) {
    if (!saved || invalidSetting(saved) || !Number.isSafeInteger(saved.value) ||
        saved.value < saved.min || saved.value > saved.max) return;
    clearTimeout(timer);
    startedAt = null;
    const {min, max, step, interval, value} = saved;
    const remainingMs = Number.isFinite(saved.remainingMs) ? Math.min(interval, Math.max(0, saved.remainingMs)) : interval;
    state = {min, max, step, interval, value, remainingMs, running: saved.running === true && value < max};
    if (state.running) {
      for (const [key, input] of Object.entries(inputs)) input.value = String(state[key]);
    }
    paint(state);
    resume();
  }

  paint(state);
  return {node, snapshot, restore, suspend, resume, dispose: () => clearTimeout(timer)};
}
