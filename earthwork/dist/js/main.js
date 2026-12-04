import { Simulation } from './simulation.js';
import { EngineSound } from './audio.js';
import { BUCKET_CAPACITY } from './excavator.js';
import { TRUCK_CAPACITY } from './truck.js';
import { MAX_FORK_HEIGHT } from './forklift.js';
import { MAX_HOOK_HEIGHT } from './crane.js';
import {
  captureSite, restoreSite, readSiteSave, writeSiteSave, siteChangeKey, SiteSaveError,
} from './site-save.js';

const $ = (id) => document.getElementById(id),
  canvas = $('scene'),
  dialog = $('dialog'),
  sound = new EngineSound();
const svg = (id) => `<svg class="icon" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const setIcon = (id, name) =>
  $(id)
    .querySelector('use')
    .setAttribute('href', '#i-' + name);
let toastTimer = 0,
  lastLayout = '',
  lastHeading = '',
  hudSignature = '',
  lastTime,
  wasReady = false;
let savedAt = null,
  autosavedAt = null,
  saveBusy = false,
  saveError = '';
const autosavePreference = 'earthwork.autosave';
const autosaveIntervalMs = 60_000;
let autosaveEnabled = readAutosavePreference(),
  autosaveElapsed = 0,
  lastAutosaveKey = null,
  autosaveWrite = null,
  autosaveError = '';
function notice(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2750);
}
export let game;
const touchInput = matchMedia('(pointer: coarse)').matches;
const controls = {
  excavator: [
    [
      'Draaien',
      [
        ['A', 'KeyA', 'Draai links'],
        ['D', 'KeyD', 'Draai rechts'],
      ],
    ],
    [
      'Giek',
      [
        ['W', 'KeyW', 'Giek omhoog'],
        ['S', 'KeyS', 'Giek omlaag'],
      ],
    ],
    [
      'Bereik',
      [
        ['↑', 'ArrowUp', 'Steel uitschuiven'],
        ['↓', 'ArrowDown', 'Steel intrekken'],
      ],
    ],
    [
      'Bak',
      [
        ['Q', 'KeyQ', 'Bak inkantelen'],
        ['E', 'KeyE', 'Bak openen'],
      ],
    ],
  ],
  truck: [
    [
      'Vooruit / achteruit',
      [
        ['W', 'KeyW', 'Vooruit rijden'],
        ['S', 'KeyS', 'Achteruit'],
      ],
    ],
    [
      'Sturen',
      [
        ['A', 'KeyA', 'Stuur links'],
        ['D', 'KeyD', 'Stuur rechts'],
      ],
    ],
    ['Beeld recht', [['C', 'KeyC', 'Beeld recht zetten']]],
    ['Andere machine', [['V', 'KeyV', 'Wissel van machine']]],
  ],
};
controls.forklift = [
  controls.truck[0],
  controls.truck[1],
  [
    'Vorkhoogte',
    [
      ['↑', 'ArrowUp', 'Vorken omhoog'],
      ['↓', 'ArrowDown', 'Vorken omlaag'],
    ],
  ],
  [
    'Vorkafstand',
    [
      ['Q', 'KeyQ', 'Vorken dichter bij elkaar'],
      ['E', 'KeyE', 'Vorken verder uit elkaar'],
    ],
  ],
];
controls.crane = [
  ['Giek draaien', [['A', 'KeyA', 'Draai links'], ['D', 'KeyD', 'Draai rechts']]],
  ['Loopkat', [['W', 'KeyW', 'Loopkat naar buiten'], ['S', 'KeyS', 'Loopkat naar binnen']]],
  ['Hijsen', [['↑', 'ArrowUp', 'Haak omhoog'], ['↓', 'ArrowDown', 'Haak omlaag']]],
  controls.truck[2],
];
const trackControls = [
  controls.truck[0],
  [
    'Rupsen draaien',
    [
      ['A', 'KeyA', 'Rupsen links draaien'],
      ['D', 'KeyD', 'Rupsen rechts draaien'],
    ],
  ],
  [
    'Cabine draaien',
    [
      ['Q', 'KeyQ', 'Cabine links draaien'],
      ['E', 'KeyE', 'Cabine rechts draaien'],
    ],
  ],
  ['Recht op rupsen', [['C', 'KeyC', 'Cabine recht op de rupsen']]],
];
controls.bulldozer = [trackControls[0], trackControls[1], controls.truck[2], controls.truck[3]];
const vehicleOrder = Object.keys(controls);
function controlDeck(vehicle, drivingTracks) {
  const list = $('control-groups');
  clearHeld();
  list.replaceChildren();
  for (const [name, keys] of drivingTracks ? trackControls : controls[vehicle]) {
    const g = document.createElement('div');
    g.className = 'control-group';
    const pair = document.createElement('div');
    pair.className = 'key-pair';
    for (const [text, code, label] of keys) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'keycap';
      b.dataset.key = code;
      b.textContent = text;
      b.title = label;
      b.setAttribute('aria-label', label);
      pair.append(b);
    }
    const l = document.createElement('span');
    l.className = 'control-label';
    l.textContent = name;
    g.append(pair, l);
    list.append(g);
  }
}
function selectVehicle(name) {
  if (!game || game.paused || !wasReady) return;
  if (name !== game.vehicle) sound.setReversing(false);
  game.switchTo(name);
  canvas.focus({ preventScroll: true });
  sync();
}
function compass() {
  const heading = game.heading(),
    center = Math.round(heading / 5) * 5;
  const signature = center + ':' + Math.round(heading * 2);
  if (signature === lastHeading) return;
  lastHeading = signature;
  const root = $('bearings'),
    width = $('bearings').clientWidth;
  const labels = ['N', 'NO', 'O', 'ZO', 'Z', 'ZW', 'W', 'NW'];
  let html = '';
  for (let a = center - 30; a <= center + 30; a += 5) {
    const angle = ((a % 360) + 360) % 360;
    const major = angle % 15 === 0,
      cardinal = angle % 45 === 0;
    const x = width / 2 + ((a - heading) * width) / 53;
    html += `<span aria-hidden="true" class="bearing ${major ? '' : 'minor'} ${cardinal ? 'cardinal' : ''}" style="left:${x.toFixed(1)}px">${cardinal ? labels[angle / 45] : major ? String(angle).padStart(3, '0') : ''}</span>`;
  }
  root.innerHTML = html;
  root.parentElement.setAttribute(
    'aria-label',
    'Koers ' + (Math.round(heading) % 360) + ' graden'
  );
}
function sync() {
  if (!game) return;
  const { excavator, truck, forklift, crane, bulldozer, vehicle } = game;
  const digging = vehicle === 'excavator',
    lifting = vehicle === 'forklift',
    craning = vehicle === 'crane',
    dozing = vehicle === 'bulldozer';
  const drivingTracks = digging && game.travelMode;
  const showDepth = digging && !drivingTracks;
  const layout = drivingTracks ? 'tracks' : vehicle;
  const instrument = digging ? 'bucket' : vehicle;
  if (lastLayout !== layout) {
    lastLayout = layout;
    controlDeck(vehicle, drivingTracks);
    $('excavator-modes').hidden = !digging;
    $('dig-mode').setAttribute('aria-pressed', String(!drivingTracks));
    $('drive-mode').setAttribute('aria-pressed', String(drivingTracks));
    for (const name of vehicleOrder)
      $('choose-' + name).setAttribute('aria-pressed', String(name === vehicle));
    $('load-label').textContent = {
      excavator: 'Baklading', forklift: 'Vorkhoogte', truck: 'Laadbak', crane: 'Haakhoogte', bulldozer: 'Schuifblad',
    }[vehicle];
    document.querySelector('.progress-row').hidden = dozing;
    $('secondary-label').textContent = craning ? 'Loopkatafstand' : showDepth ? 'Graafdiepte' : 'Snelheid';
    $('secondary-note').textContent = craning ? 'VANAF MAST' : showDepth ? 'ONDER MAAIVELD' : 'RIJSNELHEID';
    $('load-ticks').hidden = lifting;
    $('fork-spacing').hidden = !lifting;
    setIcon('load-icon', instrument);
    setIcon('action-icon', instrument);
    setIcon('secondary-icon', craning ? 'target' : showDepth ? 'depth' : 'gauge');
    $('hint').innerHTML =
      svg('mouse') +
      (digging
        ? `<span>Sleep om te kijken <b>·</b> ${touchInput ? 'Tik' : 'Klik'} om te richten</span>`
        : '<span>Sleep om rond te kijken</span>');
  }
  const loaded = excavator.load > 0.001,
    aim = game.aimedTruck;
  const job = game.loaded < 1.999 ? 0 : game.hauled < 1.999 ? 1 : 2;
  let title = ['Eerste vracht', 'Breng de lading weg', 'Vrij graven'][job];
  let description = [
    'Laad 2,0 m³ grond in de kiepwagen.',
    'Kiep 2,0 m³ uit de kiepwagen en maak een gronddepot.',
    'Blijf graven en rijden om de HABO-werf vorm te geven.',
  ][job];
  let progress = Math.min(
    100,
    Math.round((job === 0 ? game.loaded : job === 1 ? game.hauled : 2) * 50)
  );
  let progressText = progress + '%';
  if (dozing) {
    title = 'Duw een grondwal';
    description = 'Rijd vooruit met het schuifblad omlaag en duw de grond op een wal. Zet het blad omhoog om te rijden.';
  }
  if (lifting || craning) {
    const count = game.palletsDelivered,
      total = game.freightCount,
      held = game.machines[vehicle].held;
    title = count === total ? 'Palletvak gevuld' : 'Bevoorrading';
    description =
      count === total
        ? 'Alle volle pallets staan in het gestreepte vak.'
        : held
          ? `Breng de ${held.home.label.toLowerCase()} naar het gestreepte palletvak.`
          : craning
            ? 'Laat de haak zakken boven een volle pallet en haak hem vast.'
            : 'Zet de drie volle pallets in het gestreepte vak.';
    progress = Math.round((count / total) * 100);
    progressText = `${count} / ${total}`;
  }
  let fraction, load, unit;
  if (digging) {
    fraction = excavator.load / BUCKET_CAPACITY;
    load = Math.round(fraction * 100);
    unit = '%';
  } else if (vehicle === 'truck') {
    fraction = truck.fill / TRUCK_CAPACITY;
    load = truck.fill.toFixed(1);
    unit = 'm³';
  } else if (dozing) {
    fraction = bulldozer.bladeLift;
    load = fraction === 0 ? 'Omlaag' : fraction === 1 ? 'Omhoog' : Math.round(fraction * 100);
    unit = typeof load === 'number' ? '%' : '';
  } else {
    const height = craning ? crane.hookHeight : forklift.height;
    fraction = height / (craning ? MAX_HOOK_HEIGHT : MAX_FORK_HEIGHT);
    load = height.toFixed(1);
    unit = 'm';
  }
  const p = excavator.point();
  const secondary = craning ? crane.radius.toFixed(1) : showDepth
    ? game.terrain.depth(p.x, p.z).toFixed(1)
    : String(Math.round(Math.abs(game.machines[vehicle].speed) * 3.6));
  let action,
    disabled = false;
  if (lifting) {
    disabled = forklift.target !== null;
    action = disabled
      ? forklift.target < forklift.height
        ? 'Neerzetten…'
        : 'Optillen…'
      : forklift.held
        ? 'Pallet neerzetten'
        : 'Pallet oppakken';
  } else if (craning) action = crane.held ? 'Pallet loshaken' : 'Pallet vasthaken';
  else if (dozing) action = bulldozer.bladeRaised ? 'Blad omlaag' : 'Blad omhoog';
  else if (!digging) action = truck.tipping ? 'Bak omlaag' : 'Bak kiepen';
  else if (game.anim) {
    action = { aim: 'Richten…', scoop: 'Scheppen…', dump: 'Legen…' }[game.anim.name];
    disabled = true;
  } else
    action = loaded ? (truck.insideBed(p.x, p.z, 0.05) ? 'Wagen laden' : 'Grond storten') : 'Grond scheppen';
  const ticks = Math.round(fraction * 10);
  const spacing = lifting ? Math.round(forklift.spacing * 100) : null;
  const trackHeading = drivingTracks
    ? ((Math.round((-excavator.chassis.rotation.y * 180) / Math.PI) % 360) + 360) % 360
    : null;
  const signature = [
    layout,
    load,
    secondary,
    ticks,
    spacing,
    trackHeading,
    title,
    description,
    progressText,
    action,
    disabled,
    loaded,
    aim,
  ].join('|');
  if (signature !== hudSignature) {
    hudSignature = signature;
    $('task-title').textContent = title;
    $('task-description').textContent = description;
    $('task-progress').style.width = progress + '%';
    $('task-percent').textContent = progressText;
    document.querySelector('.progress-track').setAttribute('aria-valuenow', String(progress));
    $('load-value').innerHTML = String(load).replace('.', ',') + `<span>${unit}</span>`;
    $('secondary-value').innerHTML = String(secondary).replace('.', ',') + `<span>${showDepth || craning ? 'm' : 'km/u'}</span>`;
    if (drivingTracks)
      $('secondary-note').textContent = `RUPSEN ${String(trackHeading).padStart(3, '0')}°`;
    if (lifting) $('fork-spacing').textContent = `AFSTAND ${spacing} cm`;
    [...$('load-ticks').children].forEach((el, i) => el.classList.toggle('on', i < ticks));
    $('action-label').textContent = action;
    $('action').disabled = disabled;
    $('action').title = action + ' (spatie)';
    const assist = $('aim-assist');
    assist.hidden = !digging || !!game.anim || (!loaded && !aim);
    assist.querySelector('span').textContent = loaded ? 'Richt op de laadbak' : 'Terug naar het graafvak';
  }
  compass();
}
// Each finger and physical key owns its press until that input ends.
const heldInputs = new Map();
function clearHeld() {
  heldInputs.clear();
  game?.clearInput();
  document.querySelectorAll('.held').forEach((b) => b.classList.remove('held'));
}
const guide = `<p>Klik op de grond of op de kiepwagen om de bak te richten. Sleep het beeld om rond te kijken vanuit de cabine.</p><h3>Graafmachine</h3><p>Kies Graven of Rijden, of druk op T om te wisselen. Tijdens het rijden houden de rupsen hun richting als je de cabine draait. Druk op C om weer recht over de rupsen te kijken.</p><dl><div><dt>Vooruit / achteruit</dt><dd>W / S</dd></div><div><dt>Rupsen links / rechts draaien</dt><dd>A / D</dd></div><div><dt>Cabine draaien tijdens het rijden</dt><dd>Q / E</dd></div></dl><h3>Graven</h3><dl><div><dt>Draai links / rechts</dt><dd>A / D</dd></div><div><dt>Giek omhoog / omlaag</dt><dd>W / S</dd></div><div><dt>Steel uitschuiven / intrekken</dt><dd>↑ / ↓</dd></div><div><dt>Bak inkantelen / openen</dt><dd>Q / E</dd></div><div><dt>Grond scheppen of storten</dt><dd>Spatie</dd></div></dl><h3>Kiepwagen</h3><dl><div><dt>Vooruit / achteruit</dt><dd>W / S</dd></div><div><dt>Stuur links / rechts</dt><dd>A / D</dd></div><div><dt>Bak kiepen / omlaag (stilstaand)</dt><dd>Spatie</dd></div></dl><h3>Heftruck</h3><p>Rij vanaf een van de vier kanten naar de pallet. Zet de vorken net zo ver uit elkaar als de openingen en rij met lage vorken recht naar binnen. De afstandsmeter meet tussen het midden van de twee vorken. Rij eerst een stukje achteruit van de pallet als je de vorken helemaal wilt verstellen. Til de pallet op, breng hem naar het gestreepte vak en zet hem op de grond.</p><dl><div><dt>Vooruit / achteruit</dt><dd>W / S</dd></div><div><dt>Stuur links / rechts</dt><dd>A / D</dd></div><div><dt>Vorken omhoog / omlaag</dt><dd>↑ / ↓</dd></div><div><dt>Vorken smaller / breder</dt><dd>Q / E</dd></div><div><dt>Oppakken / neerzetten (stilstaand)</dt><dd>Spatie</dd></div></dl><h3>Torenkraan</h3><p>De haak begint boven de zakken cement. Haak de pallet vast, til hem op en draai hem boven het gestreepte vak. Laat hem zakken tot op de grond en haak hem los, dan telt de levering mee.</p><dl><div><dt>Draai links / rechts</dt><dd>A / D</dd></div><div><dt>Loopkat naar buiten / binnen</dt><dd>W / S</dd></div><div><dt>Haak omhoog / omlaag</dt><dd>↑ / ↓</dd></div><div><dt>Pallet vasthaken / loshaken</dt><dd>Spatie</dd></div></dl><h3>Bulldozer</h3><p>Je begint met het schuifblad omlaag. Rij de zandhoop voor je in. Het blad schraapt een pad en duwt de losse grond op een wal. Zet het blad omhoog of rij achteruit om de wal te laten liggen.</p><dl><div><dt>Vooruit / achteruit</dt><dd>W / S</dd></div><div><dt>Rupsen links / rechts draaien</dt><dd>A / D</dd></div><div><dt>Schuifblad omhoog / omlaag</dt><dd>Spatie</dd></div></dl><h3>Alle machines</h3><dl><div><dt>Andere machine</dt><dd>V</dd></div><div><dt>Volledig scherm</dt><dd>F</dd></div><div><dt>Beeld recht zetten</dt><dd>C</dd></div><div><dt>Pauze</dt><dd>P / Esc</dd></div></dl>`;
function savedTime(time) {
  return new Date(time).toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' });
}
async function loadSavedSite(continueLatest = false) {
  const [manual, automatic] = await Promise.all([readSiteSave(), readSiteSave('autosave')]);
  savedAt = manual?.savedAt ?? null;
  autosavedAt = automatic?.savedAt ?? null;
  const newestIsAuto = automatic !== undefined && (manual === undefined || autosavedAt > savedAt);
  const candidates = continueLatest && newestIsAuto ? [automatic, manual] : [manual, automatic];
  let loadError;
  for (const state of candidates) {
    if (state === undefined) continue;
    try {
      restoreSite(game, state);
    } catch (error) {
      if (!continueLatest) throw error;
      loadError ??= error;
      if (state === automatic) autosavedAt = null;
      else savedAt = null;
      continue;
    }
    autosaveElapsed = 0;
    lastAutosaveKey = state === automatic ? siteChangeKey(game) : null;
    const kind = state === automatic ? 'automatische opslag' : 'opgeslagen bouwplaats';
    return `Je ${kind} van ${savedTime(state.savedAt)} is geladen.`;
  }
  if (loadError) throw loadError;
  return null;
}
function saveProblem(error, action) {
  if (error instanceof SiteSaveError) return error.message;
  if (error?.name === 'QuotaExceededError')
    return 'De opslag van de browser is vol. Maak ruimte vrij en probeer het opnieuw.';
  return `De bouwplaats kon niet worden ${{ save: 'opgeslagen', load: 'geladen', autosave: 'automatisch opgeslagen' }[action] || 'verwerkt'}. Controleer of deze browser opslag toestaat en probeer het opnieuw.`;
}
function readAutosavePreference() {
  try {
    return localStorage.getItem(autosavePreference) !== 'false';
  } catch {
    return false;
  }
}
function showAutosaveSetting() {
  $('autosave').checked = autosaveEnabled;
  const detail = autosavedAt === null
    ? 'Bewaart tijdens het spelen een apart controlepunt.'
    : 'Laatst automatisch opgeslagen · ' + savedTime(autosavedAt);
  $('autosave-detail').textContent = autosaveError || detail;
  const load = $('load-site');
  if (load && !saveBusy) load.disabled = savedAt === null && autosavedAt === null;
}
function setAutosaveEnabled(enabled) {
  autosaveEnabled = enabled;
  autosaveElapsed = 0;
  lastAutosaveKey = null;
  autosaveError = '';
  showAutosaveSetting();
}
$('autosave').addEventListener('change', (event) => {
  const enabled = event.target.checked;
  try {
    localStorage.setItem(autosavePreference, String(enabled));
    setAutosaveEnabled(enabled);
  } catch {
    autosaveError = 'De instelling voor automatisch opslaan kon niet in deze browser worden bewaard.';
    showAutosaveSetting();
  }
});
window.addEventListener('storage', (event) => {
  if (event.key !== autosavePreference && event.key !== null) return;
  setAutosaveEnabled(readAutosavePreference());
  // An idle tab should only write over another tab's checkpoint after its own yard changes.
  if (autosaveEnabled && wasReady) lastAutosaveKey = siteChangeKey(game);
});
async function saveAutomatically() {
  try {
    const key = siteChangeKey(game);
    if (key === lastAutosaveKey) return;
    const state = captureSite(game);
    await writeSiteSave(state, 'autosave');
    autosavedAt = state.savedAt;
    lastAutosaveKey = key;
    autosaveError = '';
  } catch (error) {
    const message = saveProblem(error, 'autosave');
    if (message !== autosaveError && !dialog.open) notice(message);
    autosaveError = message;
  }
  showAutosaveSetting();
}
function advanceAutosave(elapsedMs) {
  if (!autosaveEnabled) return;
  autosaveElapsed += elapsedMs;
  if (autosaveElapsed < autosaveIntervalMs) return;
  autosaveElapsed %= autosaveIntervalMs;
  if (!autosaveWrite) {
    autosaveWrite = saveAutomatically().finally(() => {
      autosaveWrite = null;
    });
  }
}
async function useSave(action) {
  if (saveBusy) return;
  saveBusy = true;
  const dialogControls = dialog.querySelectorAll('button, input');
  const focused = document.activeElement;
  for (const control of dialogControls) control.disabled = true;
  $('save-status').textContent = action === 'save' ? 'Bouwplaats opslaan…' : 'Bouwplaats laden…';
  let message;
  try {
    await autosaveWrite;
    if (action === 'save') {
      const state = captureSite(game);
      await writeSiteSave(state);
      savedAt = state.savedAt;
      message = 'Bouwplaats opgeslagen in deze browser · ' + savedTime(savedAt);
    } else {
      message = await loadSavedSite();
      if (message) {
        sync();
        game.render();
      } else message = 'Er is nog geen opgeslagen bouwplaats in deze browser.';
    }
    saveError = '';
  } catch (error) {
    saveError = saveProblem(error, action);
    message = saveError;
  } finally {
    saveBusy = false;
    for (const control of dialogControls) control.disabled = false;
    showAutosaveSetting();
    $('save-status').textContent = message;
    focused?.focus({ preventScroll: true });
  }
}
function setPanel(next, message) {
  if (!wasReady || saveBusy) return;
  game.paused = true;
  clearHeld();
  pointer = null;
  canvas.classList.remove('dragging');
  sound.pause(true);
  $('dialog-tag').textContent = next === 'guide' ? 'HANDLEIDING' : 'HABO GWW';
  $('dialog-heading').textContent =
    next === 'guide'
      ? 'Machinistengids'
      : next === 'reset'
        ? 'Bouwplaats opnieuw beginnen?'
        : 'Simulatie gepauzeerd';
  $('dialog-body').innerHTML =
    next === 'guide'
      ? guide
      : next === 'reset'
        ? '<p>Opnieuw beginnen wist het graafwerk, alle ladingen, de plekken van de pallets en de voortgang.</p>' +
          (savedAt ? '<p>Via het pauzemenu kun je terug naar je laatste opgeslagen bouwplaats.</p>' : '')
        : '<p id="save-status" role="status"></p>';
  $('autosave-setting').hidden = next !== 'pause';
  if (next === 'pause') {
    const slot = savedAt === null
      ? 'Met Bouwplaats opslaan maak je een eigen controlepunt in deze browser.'
      : 'Laatst zelf opgeslagen · ' + savedTime(savedAt);
    $('save-status').textContent = message || saveError || slot;
  }
  $('dialog-actions').replaceChildren();
  const make = (label, fn, primary = false) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.classList.toggle('primary', primary);
    b.addEventListener('click', fn);
    $('dialog-actions').append(b);
    return b;
  };
  if (next === 'reset') {
    make('Verder spelen', closePanel, true);
    make('Opnieuw beginnen', () => {
      game.reset();
      autosaveElapsed = 0;
      hudSignature = '';
      lastLayout = '';
      closePanel();
      sync();
      notice('De HABO-werf begint opnieuw.');
    });
  } else {
    make(next === 'guide' ? 'Terug naar de cabine' : 'Verder', closePanel, true);
    if (next === 'pause') {
      make('Opnieuw beginnen', () => setPanel('reset'));
      make('Bouwplaats opslaan', () => useSave('save'));
      const load = make('Bouwplaats laden', () => useSave('load'));
      load.id = 'load-site';
      showAutosaveSetting();
    }
  }
  if (!dialog.open) dialog.showModal();
}
function closePanel() {
  if (saveBusy) return;
  if (dialog.open) dialog.close();
  if (game) game.paused = false;
  sound.pause(false);
  clearHeld();
  canvas.focus({ preventScroll: true });
  lastTime = undefined;
}
async function toggleSound() {
  try {
    const on = await sound.toggle();
    setIcon('sound', on ? 'sound' : 'mute');
    $('sound').setAttribute('aria-pressed', String(on));
    const label = on ? 'Geluid uit' : 'Geluid aan';
    $('sound').title = label + ' (M)';
    $('sound').setAttribute('aria-label', label);
  } catch {
    notice('Geluid werkt niet in deze browser.');
  }
}
let expandedInWindow = false,
  changingScreen = false;
const nativeFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
function syncFullscreen() {
  const active = nativeFullscreen() || expandedInWindow;
  document.documentElement.classList.toggle('immersive', active);
  const button = $('fullscreen');
  const label = expandedInWindow
    ? 'Vergroot beeld sluiten'
    : active
      ? 'Volledig scherm sluiten'
      : 'Volledig scherm';
  button.setAttribute('aria-pressed', String(active));
  button.setAttribute('aria-label', label);
  button.title = label + ' (F)';
  setIcon('fullscreen', active ? 'exit-fullscreen' : 'fullscreen');
}
async function toggleFullscreen() {
  if (changingScreen) return;
  changingScreen = true;
  const root = document.documentElement;
  try {
    if (nativeFullscreen()) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      await exit.call(document);
    } else if (expandedInWindow) {
      expandedInWindow = false;
    } else {
      const enter = root.requestFullscreen || root.webkitRequestFullscreen;
      const enabled = document.fullscreenEnabled ?? document.webkitFullscreenEnabled;
      if (enter && enabled !== false) {
        try {
          await enter.call(root);
        } catch {
          expandedInWindow = true;
        }
      } else expandedInWindow = true;
      if (expandedInWindow) notice('Het spel vult nu het hele venster.');
    }
  } catch {
    if (nativeFullscreen()) notice('Gebruik de knop voor volledig scherm van je browser om terug te gaan.');
  } finally {
    changingScreen = false;
    syncFullscreen();
    if (!dialog.open) canvas.focus({ preventScroll: true });
  }
}
document.addEventListener('fullscreenchange', syncFullscreen);
document.addEventListener('webkitfullscreenchange', syncFullscreen);
$('fullscreen').onclick = toggleFullscreen;
syncFullscreen();
function unlockSound() {
  if (sound.enabled && !sound.paused && sound.ctx?.state !== 'running') {
    sound.unlock().catch(() => {});
  }
}
// Browsers require a player gesture before the engine and reverse alarm can play.
document.addEventListener(
  'pointerup',
  (event) => {
    if (wasReady && !dialog.open && !event.target.closest?.('#sound, #help, #pause')) unlockSound();
  },
  true
);
$('load-ticks').innerHTML = '<i></i>'.repeat(10);
for (const name of vehicleOrder) $('choose-' + name).onclick = () => selectVehicle(name);
for (const [id, drive] of [
  ['dig-mode', false],
  ['drive-mode', true],
]) {
  $(id).onclick = () => {
    if (!wasReady) return;
    game.setTravelMode(drive);
    canvas.focus({ preventScroll: true });
  };
}
$('action').onclick = () => {
  if (wasReady) game.action();
};
$('aim-assist').onclick = () => game.aimPreset();
$('sound').onclick = toggleSound;
$('pause').onclick = () => setPanel('pause');
$('help').onclick = () => setPanel('guide');
$('close-dialog').onclick = closePanel;
dialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  closePanel();
});
dialog.addEventListener('click', (e) => {
  if (e.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
    closePanel();
});
const movement = new Set(['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown']);
function press(code, source = code) {
  if (!wasReady || game.paused) return;
  if (code === 'KeyC') {
    game.centerView();
    return;
  }
  if (code === 'KeyT') {
    game.setTravelMode(!game.travelMode);
    return;
  }
  if (code === 'KeyV') {
    selectVehicle(vehicleOrder[(vehicleOrder.indexOf(game.vehicle) + 1) % vehicleOrder.length]);
    return;
  }
  if (!movement.has(code)) return;
  if (
    game.vehicle === 'truck' &&
    (code === 'KeyW' || code === 'KeyS') &&
    (game.truck.tipping || game.truck.tip > 0.02)
  )
    notice('Zet de laadbak omlaag om te rijden.');
  heldInputs.set(source, { code, startedAt: performance.now() });
  game.keys.add(code);
  document.querySelector(`[data-key="${code}"]`)?.classList.add('held');
}
function release(source, allowTapStep = false) {
  const input = heldInputs.get(source);
  if (!input) return;
  heldInputs.delete(source);
  const { code, startedAt } = input;
  for (const other of heldInputs.values()) {
    if (other.code === code) return;
  }
  // A quick tap can land entirely between simulation frames.
  if (allowTapStep && performance.now() - startedAt < 80 && !game.anim && !game.paused)
    game.tick(0.065);
  game.keys.delete(code);
  document.querySelector(`[data-key="${code}"]`)?.classList.remove('held');
}
window.addEventListener('keydown', (e) => {
  if (!wasReady || e.ctrlKey || e.metaKey || e.altKey) return;
  const code = e.code;
  if (
    code === 'KeyF' ||
    (code === 'Escape' && !dialog.open && (nativeFullscreen() || expandedInWindow))
  ) {
    e.preventDefault();
    if (!e.repeat) toggleFullscreen();
    return;
  }
  if (dialog.open) {
    if (code === 'KeyP' || code === 'KeyH') {
      e.preventDefault();
      closePanel();
    }
    return;
  }
  if (
    code === 'Space' &&
    e.target instanceof HTMLButtonElement &&
    !e.target.classList.contains('keycap') &&
    e.target !== $('action')
  )
    return;
  if (
    !movement.has(code) &&
    !['Space', 'KeyV', 'KeyC', 'KeyT', 'KeyP', 'KeyH', 'KeyM', 'Escape'].includes(code)
  )
    return;
  e.preventDefault();
  if (e.repeat) return;
  if (movement.has(code) || ['Space', 'KeyV', 'KeyC'].includes(code)) unlockSound();
  if (code === 'KeyP' || code === 'Escape') setPanel('pause');
  else if (code === 'KeyH') setPanel('guide');
  else if (code === 'KeyM') toggleSound();
  else if (code === 'Space') game.action();
  else press(code);
});
window.addEventListener('keyup', (e) => release(e.code));
window.addEventListener('blur', clearHeld);
window.addEventListener('pagehide', clearHeld);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearHeld();
  sound.pause(document.hidden || !!game?.paused);
  lastTime = undefined;
});
$('control-groups').addEventListener('pointerdown', (e) => {
  const b = e.target.closest('button');
  if (!b || e.button !== 0) return;
  e.preventDefault();
  b.setPointerCapture(e.pointerId);
  press(b.dataset.key, e.pointerId);
});
window.addEventListener('pointerup', (e) => release(e.pointerId, true), true);
window.addEventListener('pointercancel', (e) => release(e.pointerId), true);
window.addEventListener('lostpointercapture', (e) => release(e.pointerId), true);
$('control-groups').addEventListener('click', (e) => {
  if (e.detail !== 0 || !wasReady) return;
  const b = e.target.closest('button');
  if (!b) return;
  press(b.dataset.key, b);
  if (movement.has(b.dataset.key)) game.tick(0.1);
  release(b);
});
let pointer = null;
canvas.addEventListener('pointerdown', (e) => {
  if (!wasReady || game.paused || e.button > 0) return;
  canvas.focus({ preventScroll: true });
  canvas.setPointerCapture(e.pointerId);
  pointer = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    lastX: e.clientX,
    lastY: e.clientY,
    drag: false,
  };
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointer || e.pointerId !== pointer.id) return;
  if (!pointer.drag && Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) > 4) {
    pointer.drag = true;
    canvas.classList.add('dragging');
  }
  if (pointer.drag) game.look(e.clientX - pointer.lastX, e.clientY - pointer.lastY);
  pointer.lastX = e.clientX;
  pointer.lastY = e.clientY;
});
canvas.addEventListener('pointerup', (e) => {
  if (!pointer || e.pointerId !== pointer.id) return;
  if (!pointer.drag) game.pick(e.clientX, e.clientY);
  pointer = null;
  canvas.classList.remove('dragging');
});
canvas.addEventListener('pointercancel', () => {
  pointer = null;
  canvas.classList.remove('dragging');
});
try {
  game = new Simulation(canvas, { notice, changed: sync, sound: (kind) => sound.effect(kind) });
  new ResizeObserver(() => {
    game.resize();
    lastHeading = '';
    if (wasReady && game.paused) game.render();
  }).observe(canvas);
  await game.ready;
  let restored;
  try {
    restored = await loadSavedSite(true);
  } catch (error) {
    saveError = saveProblem(error, 'load');
    lastAutosaveKey = siteChangeKey(game);
    notice(saveError);
  }
  game.render();
  wasReady = true;
  sync();
  $('loading').classList.add('done');
  if (restored) setPanel('pause', restored);
  let hudTime = 0;
  const frame = (time) => {
    const elapsedMs = lastTime === undefined ? 0 : Math.max(0, time - lastTime);
    lastTime = time;
    if (!document.hidden && !game.paused) {
      const dt = Math.min(0.12, elapsedMs / 1000);
      game.tick(dt);
      advanceAutosave(elapsedMs);
      hudTime += dt;
      if (hudTime > 0.055) {
        hudTime = 0;
        sync();
        sound.update(
          game.vehicle,
          game.vehicle === 'truck' || game.vehicle === 'forklift'
            ? Math.min(1, Math.abs(game.machines[game.vehicle].speed) / 5)
            : game.anim || game.keys.size
              ? 0.72
              : 0,
          game.machines[game.vehicle].speed || 0
        );
      }
      game.render();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
} catch (error) {
  console.error(error);
  $('loading').innerHTML =
    '<span>De HABO-werf heeft WebGL 2 nodig. Zet hardwareversnelling aan en laad de pagina opnieuw.</span>';
}
