import { t } from '../i18n/index.js';
const defaultMinutes = 15;

function clock(milliseconds, round = Math.floor) {
  const seconds = round(Math.max(0, milliseconds) / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map(unit => String(unit).padStart(2, '0')).join(':');
}

function csvCell(value) {
  const text = String(value);
  // Treat labels as text when opened in spreadsheet software.
  const safe = /^\s*[=+\-@\t\r]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function downloadReport(report) {
  const seconds = milliseconds => (milliseconds / 1000).toFixed(1);
  const rows = [
    [t('Stop'), t('Title'), t('Visits'), t('Seconds'), t('Planned minutes')],
    [t('Total'), t('Rehearsal total'), report.entries.reduce((sum, entry) => sum + entry.visits, 0), seconds(report.total), report.minutes],
    ...report.entries.map(({ index, label, visits, duration }) => [index < 0 ? t('Overview') : index + 1, label, visits, seconds(duration), '']),
  ];
  const url = URL.createObjectURL(new Blob(['\ufeff', rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n'],
    { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'orbit-rehearsal.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function setupPace({ panel, elapsed }) {
  const pace = document.createElement('section');
  pace.id = 'pace-panel';
  pace.setAttribute('aria-labelledby', 'pace-heading');
  pace.innerHTML = `
    <div class="pace-heading">
      <h3 id="pace-heading">${t('Rehearsal pace')}</h3>
      <label class="pace-plan" for="pace-minutes">${t('Plan')}
        <input id="pace-minutes" type="number" inputmode="numeric" min="1" max="1440" step="1" value="${defaultMinutes}" aria-label="${t('Planned minutes')}">
        <span aria-hidden="true">min</span>
      </label>
    </div>
    <div class="pace-clock">
      <div class="pace-clock-reading">
        <span id="pace-remaining-label">${t('Time left')}</span>
        <time id="pace-remaining" datetime="PT15M" aria-describedby="pace-remaining-label">15:00</time>
      </div>
      <div class="pace-actions">
        <button id="pace-pause" type="button">${t('Pause')}</button>
        <button id="pace-restart" type="button">${t('Restart')}</button>
      </div>
    </div>
    <progress id="pace-progress" aria-label="${t('Talk budget used')}" value="0" max="900"></progress>
    <span id="pace-announcement" role="status" aria-atomic="true"></span>
    <details id="pace-report">
      <summary>${t('Timing by stop')}</summary>
      <div id="pace-runs" class="pace-runs" role="group" aria-label="${t('Rehearsal run')}" hidden>
        <button id="pace-current" type="button" aria-pressed="true">${t('Current run')}</button>
        <button id="pace-last" type="button" aria-pressed="false">${t('Last run')}</button>
      </div>
      <div class="pace-report-toolbar">
        <span id="pace-report-total"></span>
        <button id="pace-export" type="button">${t('Export CSV')}</button>
      </div>
      <ol id="pace-stop-list" aria-label="${t('Stop timings')}"></ol>
    </details>`;
  panel.querySelector('.speaker-heading')?.after(pace);
  if (!pace.parentElement) panel.prepend(pace);
  elapsed.setAttribute('aria-label', t('Elapsed rehearsal time'));
  const get = id => pace.querySelector('#pace-' + id);
  const input = get('minutes');
  const remaining = get('remaining');
  const remainingLabel = get('remaining-label');
  const progress = get('progress');
  const pause = get('pause');
  const details = get('report');
  const list = get('stop-list');
  const runChooser = get('runs');
  const reportTotal = get('report-total');
  const currentButton = get('current');
  const lastButton = get('last');
  const announcement = get('announcement');
  const reportRows = new Map();

  let minutes = defaultMinutes;
  let labels = [], entries = new Map(), index = null;
  let sessionActive = false, runningSince = null, timer;
  let elapsedTime = 0, lastReport = null, showLast = false;

  function entry(at) {
    if (!entries.has(at)) entries.set(at, { visits: 0, duration: 0 });
    return entries.get(at);
  }
  function pending(now) {
    return runningSince == null ? 0 : Math.max(0, now - runningSince);
  }
  function commit(now) {
    if (runningSince == null) return;
    const duration = pending(now);
    elapsedTime += duration;
    if (index != null) entry(index).duration += duration;
    runningSince = now;
  }
  function snapshot(now) {
    const activeTime = pending(now);
    const indices = Array.from({ length: labels.length }, (_, i) => i);
    if (entries.has(-1)) indices.unshift(-1);
    return {
      labels: [...labels],
      total: elapsedTime + activeTime,
      minutes,
      entries: indices.map(at => {
        const { duration = 0, visits = 0 } = entries.get(at) ?? {};
        return { index: at, label: at < 0 ? t('Overview') : labels[at],
          visits, duration: duration + (at === index ? activeTime : 0) };
      }),
    };
  }
  function remember(now) {
    if (elapsedTime + pending(now) > 0 || entries.size) lastReport = snapshot(now);
  }
  function lastAvailable() {
    return lastReport?.labels.length === labels.length &&
      lastReport.labels.every((label, i) => label === labels[i]);
  }
  function syncReportChoice() {
    const available = lastAvailable();
    if (!available) showLast = false;
    runChooser.hidden = !available;
    currentButton.setAttribute('aria-pressed', String(!showLast));
    lastButton.setAttribute('aria-pressed', String(showLast));
  }
  function paintTime(element, milliseconds, round = Math.floor) {
    const text = clock(milliseconds, round);
    if (element.textContent !== text) element.textContent = text;
    const datetime = 'PT' + round(Math.max(0, milliseconds) / 1000) + 'S';
    if (element.dateTime !== datetime) element.dateTime = datetime;
  }
  function paintReportTotal(total) {
    const text = clock(total) + ' total';
    if (reportTotal.textContent !== text) reportTotal.textContent = text;
  }
  function paintClock() {
    const now = performance.now();
    const activeTime = pending(now);
    const total = elapsedTime + activeTime;
    const target = minutes * 60 * 1000;
    const budget = target - total;
    const overtime = budget <= -1000;
    paintTime(elapsed, total);
    pace.dataset.paceStatus = overtime ? 'over' : runningSince == null ? 'paused' : 'running';
    const status = overtime ? t('Over time') : t('Time left');
    if (remainingLabel.textContent !== status) remainingLabel.textContent = status;
    paintTime(remaining, Math.abs(budget), budget > 0 ? Math.ceil : Math.floor);
    progress.max = target / 1000;
    progress.value = Math.min(total, target) / 1000;
    if (details.open && !showLast) {
      paintReportTotal(total);
      const time = reportRows.get(index);
      if (time) paintTime(time, entry(index).duration + activeTime);
    }
  }
  function renderReport() {
    syncReportChoice();
    if (!details.open) return;
    const report = showLast ? lastReport : snapshot(performance.now());
    const scrollPosition = list.scrollTop;
    reportRows.clear();
    list.replaceChildren(...report.entries.map(({ index: at, label, visits, duration }) => {
      const row = document.createElement('li');
      row.dataset.paceStop = at;
      if (!showLast && at === index) row.setAttribute('aria-current', 'step');
      const number = document.createElement('span');
      number.className = 'pace-stop-number';
      number.textContent = at < 0 ? '—' : String(at + 1).padStart(2, '0');
      number.setAttribute('aria-hidden', 'true');
      const name = document.createElement('strong');
      name.textContent = label;
      const count = document.createElement('small');
      count.textContent = visits ? visits + (visits === 1 ? ' visit' : ' visits') : t('Unvisited');
      const time = document.createElement('time');
      time.className = 'pace-stop-time';
      paintTime(time, duration);
      const description = document.createElement('div');
      description.append(name, count);
      row.append(number, description, time);
      if (!showLast) reportRows.set(at, time);
      return row;
    }));
    list.scrollTop = scrollPosition;
    paintReportTotal(report.total);
  }
  function startTicking() {
    clearInterval(timer);
    timer = setInterval(paintClock, 250);
  }
  function resetRun(at, now) {
    elapsedTime = 0;
    entries = new Map();
    index = at;
    if (index != null) entry(index).visits = 1;
    runningSince = now;
    showLast = false;
    pause.textContent = t('Pause');
    paintClock();
    renderReport();
    startTicking();
  }
  function begin(stopTitles) {
    if (sessionActive) end();
    labels = Array.from(stopTitles, (label, i) => String(label || (t('Stop') + ' ') + (i + 1)));
    sessionActive = true;
    input.value = minutes;
    announcement.textContent = '';
    resetRun(null, performance.now());
  }
  function visit(next) {
    if (!sessionActive || !Number.isInteger(next) || next < -1 || next >= labels.length) return;
    commit(performance.now());
    index = next;
    entry(index).visits++;
    paintClock();
    renderReport();
  }
  function end() {
    if (!sessionActive) return;
    const now = performance.now();
    remember(now);
    commit(now);
    runningSince = null;
    sessionActive = false;
    clearInterval(timer);
    paintClock();
    renderReport();
  }

  input.addEventListener('input', () => {
    if (input.value && input.validity.valid) {
      minutes = input.valueAsNumber;
      paintClock();
    }
  });
  input.addEventListener('blur', () => { input.value = minutes; });
  pause.onclick = () => {
    if (!sessionActive) return;
    const now = performance.now();
    if (runningSince == null) {
      runningSince = now;
      pause.textContent = t('Pause');
      announcement.textContent = t('Rehearsal resumed.');
      startTicking();
    } else {
      commit(now);
      runningSince = null;
      pause.textContent = t('Resume');
      announcement.textContent = t('Rehearsal paused.');
      clearInterval(timer);
    }
    paintClock();
  };
  get('restart').onclick = () => {
    if (!sessionActive) return;
    const now = performance.now();
    remember(now);
    resetRun(index, now);
    announcement.textContent = t('New rehearsal started.');
  };
  get('export').onclick = () => downloadReport(showLast ? lastReport : snapshot(performance.now()));
  currentButton.onclick = () => { showLast = false; renderReport(); };
  lastButton.onclick = () => { showLast = true; renderReport(); };
  details.addEventListener('toggle', renderReport);
  pace.addEventListener('keydown', event => event.stopPropagation());
  document.addEventListener('visibilitychange', () => { if (sessionActive) paintClock(); });
  return { begin, visit, end };
}
