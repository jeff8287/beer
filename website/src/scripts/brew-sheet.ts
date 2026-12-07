// Brew day sheet. Keeps what the brewer enters on this phone, logs gravity readings during fermentation, and
// turns the measurements into YAML that replaces the matching keys in the recipe's frontmatter.

interface Reading {
  day: number;
  date: string;
  sg: number;
  note?: string;
}

interface Packaging {
  dry_hop_date?: string;
  cold_crash?: { planned_start_date?: string; duration_days?: number; temp_celsius?: number | null };
  planned_bottle_date?: string;
  priming?: {
    target_co2_volumes: number;
    reference_temp_celsius?: number;
    warmest_beer_temp_celsius?: number | null;
    bottled_liters?: number | null;
    sugar_g?: number | null;
  };
}

// The recipe as it is now, so the YAML keeps every value the sheet does not ask for.
interface SheetData {
  stateKey: string;
  recipe: {
    brewDate: string | null;
    bottleDate: string | null;
    status: string;
    og: number | null;
    fg: number | null;
    abv: number | null;
    targets: { og: number; fg: number; abv: number } | null;
    bottles: number | null;
    bottleSizeMl: number | null;
    fermentation: { temp_celsius: number | null; room_temp_celsius?: number; duration_days: number | null } | null;
    packaging: Packaging | null;
    gravityReadings: Reading[];
  };
}

// One gravity reading taken during fermentation, as typed.
interface LogEntry {
  date: string;
  sg: string;
  note: string;
}

interface SavedState {
  fields: Record<string, string | boolean>;
  log: LogEntry[];
}

const statusOrder = ['planned', 'fermenting', 'conditioning', 'ready', 'archived'];

function loadState(key: string): SavedState {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    return { fields: saved?.fields ?? {}, log: saved?.log ?? [] };
  } catch {
    return { fields: {}, log: [] };
  }
}

function saveState(key: string, state: SavedState) {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Browser storage is optional. The sheet keeps working without it.
  }
}

function today(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function isoDate(text: string | null): string | null {
  return text && /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

// A typed number such as "20", "20 L" or "5,3". Null when nothing usable was typed.
function toNumber(text: string): number | null {
  const cleaned = text.replace(',', '.').replace(/[^\d.-]/g, '');
  const value = Number(cleaned);
  return cleaned === '' || Number.isNaN(value) ? null : value;
}

// A specific gravity such as "1.072", or "1072" typed without the point.
function toGravity(text: string): number | null {
  const value = toNumber(text);
  if (value === null) return null;
  if (value >= 990 && value < 1200) return value / 1000;
  return value > 0.98 && value < 1.2 ? value : null;
}

function scalar(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'object') return flow(value as Record<string, unknown>);
  return String(value);
}

// A one-line YAML mapping. Keys with an undefined value are left out.
function flow(object: Record<string, unknown>): string {
  const entries = Object.entries(object).filter(([, value]) => value !== undefined);
  return '{ ' + entries.map(([key, value]) => key + ': ' + scalar(value)).join(', ') + ' }';
}

function gravityText(sg: number | null): string {
  return sg === null ? 'null' : sg.toFixed(3);
}

function readingLine(reading: Reading): string {
  const note = reading.note ? ', note: ' + JSON.stringify(reading.note) : '';
  return '  - { day: ' + reading.day + ', date: ' + JSON.stringify(reading.date) + ', sg: ' + gravityText(reading.sg) + note + ' }';
}

// "65°C" or "pH 5.3" for one measurement, or null when it was not taken.
function part(value: number | null, before: string, after: string): string | null {
  return value === null ? null : before + value + after;
}

function sameReading(a: { date: string; sg: number }, b: { date: string; sg: number }): boolean {
  return a.date === b.date && Math.abs(a.sg - b.sg) < 0.0005;
}

function buildYaml(data: SheetData, log: LogEntry[]): string {
  const recipe = data.recipe;
  const text = (key: string) => (document.querySelector<HTMLInputElement>('[data-record="' + key + '"]')?.value ?? '').trim();
  const number = (key: string) => toNumber(text(key));
  const gravity = (key: string) => toGravity(text(key));

  const brewDate = isoDate(text('brew-date')) ?? recipe.brewDate ?? today();
  const bottleDate = isoDate(text('bottle-date')) ?? recipe.bottleDate;
  const measuredOg = gravity('fermenter-og') ?? gravity('postboil-sg');
  const measuredFg = gravity('final-sg');
  const measured = measuredOg !== null || measuredFg !== null;
  // Before brew day og, fg and abv hold the targets. Once anything is measured they hold measurements, and a
  // recipe without brew_day.targets needs them moved there first.
  const og = measured ? (measuredOg ?? (recipe.targets ? recipe.og : null)) : recipe.og;
  const fg = measured ? (measuredFg ?? (recipe.targets ? recipe.fg : null)) : recipe.fg;
  const measuredAbv = og !== null && fg !== null ? Number(((og - fg) * 131.25).toFixed(1)) : null;
  const abv = measured ? measuredAbv : recipe.abv;

  const bottled = bottleDate !== null || number('bottled-liters') !== null || number('bottle-count') !== null;
  const reached = bottled ? 'conditioning' : measuredOg !== null ? 'fermenting' : 'planned';
  const status = statusOrder.indexOf(reached) > statusOrder.indexOf(recipe.status) ? reached : recipe.status;

  // Brew day readings in the order they are taken. A stage measured without a gravity reading is noted on the
  // next reading that has one, and two stages with the same gravity share one reading.
  const stages = [
    { label: '매싱', sg: gravity('mash-sg'), details: [part(number('mash-temp'), '', '°C'), part(number('mash-ph'), 'pH ', '')] },
    { label: '보일 전', sg: gravity('preboil-sg'), details: [part(number('preboil-liters'), '', ' L'), part(number('preboil-brix'), '', ' °Bx')] },
    { label: '냉각 후', sg: gravity('postboil-sg'), details: [part(number('postboil-liters'), '', ' L'), part(number('postboil-brix'), '', ' °Bx')] },
    { label: '발효조 투입 · OG', sg: gravity('fermenter-og'), details: [part(number('fermenter-liters'), '', ' L'), part(number('pitch-temp'), '접종 ', '°C')] },
  ];
  const brewDayReadings: Reading[] = [];
  let carried: string[] = [];
  for (const stage of stages) {
    const details = stage.details.filter((detail): detail is string => detail !== null);
    if (stage.sg === null) {
      if (details.length > 0) carried.push(stage.label + ' ' + details.join(', '));
      continue;
    }
    const note = [...carried, [stage.label, ...details].join(' · ')].join(' · ');
    carried = [];
    const previous = brewDayReadings.at(-1);
    if (previous && Math.abs(previous.sg - stage.sg) < 0.0005) previous.note += ' · ' + note;
    else brewDayReadings.push({ day: 0, date: brewDate, sg: stage.sg, note });
  }

  const logReadings: Reading[] = log.flatMap((entry) => {
    const sg = toGravity(entry.sg);
    const date = isoDate(entry.date);
    return sg !== null && date !== null ? [{ day: daysBetween(brewDate, date), date, sg, note: entry.note.trim() || undefined }] : [];
  });
  const fgReadings: Reading[] = measuredFg !== null && bottleDate !== null
    ? [{ day: daysBetween(brewDate, bottleDate), date: bottleDate, sg: measuredFg, note: '병입 · FG' }]
    : [];
  // Readings already in the recipe stay as they are. A new reading with the same date and gravity is the same one.
  const readings = [...recipe.gravityReadings];
  for (const reading of [...brewDayReadings, ...logReadings, ...fgReadings]) {
    if (!readings.some((known) => sameReading(known, reading))) readings.push(reading);
  }
  readings.sort((a, b) => a.day - b.day);

  const lines: string[] = [];
  if (measured && !recipe.targets && recipe.og !== null && recipe.fg !== null && recipe.abv !== null) {
    lines.push('# Add under brew_day to keep the targets:', '#   targets: ' + flow({ og: recipe.og, fg: recipe.fg, abv: recipe.abv }));
  }
  if (carried.length > 0) lines.push('# Taken without a gravity reading: ' + carried.join(' · '));
  lines.push('brew_date: ' + scalar(brewDate));
  if (bottleDate !== null) lines.push('bottle_date: ' + scalar(bottleDate));
  lines.push('status: ' + status, 'og: ' + gravityText(og), 'fg: ' + gravityText(fg), 'abv: ' + scalar(abv));

  const bottles = number('bottle-count');
  const bottleSize = number('bottle-ml');
  if (bottles !== null && bottles > 0) lines.push('bottles: ' + Math.round(bottles));
  if (bottleSize !== null && bottleSize > 0) lines.push('bottle_size_ml: ' + bottleSize);

  const roomTemp = number('room-temp') ?? recipe.fermentation?.room_temp_celsius ?? null;
  if (recipe.fermentation || roomTemp !== null) {
    lines.push('fermentation:', '  temp_celsius: ' + scalar(recipe.fermentation?.temp_celsius ?? null));
    if (roomTemp !== null) lines.push('  room_temp_celsius: ' + roomTemp);
    lines.push('  duration_days: ' + scalar(recipe.fermentation?.duration_days ?? null));
  }

  if (recipe.packaging) {
    const packaging: Packaging = structuredClone(recipe.packaging);
    if (packaging.cold_crash) {
      packaging.cold_crash.duration_days = number('cold-crash-days') ?? packaging.cold_crash.duration_days;
      packaging.cold_crash.temp_celsius = number('cold-crash-temp') ?? packaging.cold_crash.temp_celsius;
    }
    if (packaging.priming) {
      packaging.priming.warmest_beer_temp_celsius = number('priming-beer-temp') ?? packaging.priming.warmest_beer_temp_celsius;
      packaging.priming.bottled_liters = number('bottled-liters') ?? packaging.priming.bottled_liters;
      packaging.priming.sugar_g = number('priming-sugar') ?? packaging.priming.sugar_g;
    }
    lines.push('packaging:');
    for (const [key, value] of Object.entries(packaging)) lines.push('  ' + key + ': ' + scalar(value));
  }

  lines.push(readings.length > 0 ? 'gravity_readings:' : 'gravity_readings: []', ...readings.map(readingLine));
  return lines.join('\n');
}

export function startBrewSheet() {
  const data: SheetData = JSON.parse(document.querySelector('#brew-sheet-data')!.textContent!);
  const state = loadState(data.stateKey);
  const output = document.querySelector<HTMLElement>('#recipe-yaml')!;
  const copyStatus = document.querySelector<HTMLElement>('#copy-status')!;
  const logRows = document.querySelector<HTMLOListElement>('[data-log-rows]')!;

  const refresh = () => {
    saveState(data.stateKey, state);
    output.textContent = buildYaml(data, state.log);
  };

  for (const field of document.querySelectorAll<HTMLInputElement>('[data-record]')) {
    const key = field.dataset.record!;
    const saved = state.fields[key];
    if (field.type === 'checkbox') field.checked = saved === true;
    else if (typeof saved === 'string') field.value = saved;
    field.addEventListener('input', () => {
      state.fields[key] = field.type === 'checkbox' ? field.checked : field.value;
      refresh();
    });
  }

  const input = (entry: LogEntry, name: keyof LogEntry, label: string, type: string) => {
    const wrapper = document.createElement('label');
    wrapper.className = 'log-' + name;
    const caption = document.createElement('span');
    caption.textContent = label;
    const field = document.createElement('input');
    field.type = type;
    field.value = entry[name];
    if (name === 'sg') field.inputMode = 'decimal';
    field.addEventListener('input', () => {
      entry[name] = field.value;
      refresh();
    });
    wrapper.append(caption, field);
    return wrapper;
  };

  const renderLog = () => {
    logRows.replaceChildren(...state.log.map((entry, index) => {
      const row = document.createElement('li');
      row.className = 'log-row';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'log-remove';
      remove.textContent = 'Remove';
      remove.addEventListener('click', () => {
        state.log.splice(index, 1);
        renderLog();
        refresh();
      });
      row.append(input(entry, 'date', 'Date', 'date'), input(entry, 'sg', 'SG', 'text'), remove, input(entry, 'note', 'Note', 'text'));
      return row;
    }));
  };

  document.querySelector('#add-reading')!.addEventListener('click', () => {
    state.log.push({ date: today(), sg: '', note: '' });
    renderLog();
    refresh();
    logRows.querySelector<HTMLInputElement>('.log-row:last-child .log-sg input')?.focus();
  });

  document.querySelector('#copy-yaml')!.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(output.textContent ?? '');
      copyStatus.textContent = 'Copied.';
    } catch {
      window.getSelection()?.selectAllChildren(output);
      copyStatus.textContent = 'Copying is blocked here. The YAML is selected, so copy it from the menu.';
    }
  });

  document.querySelector('#print-sheet')!.addEventListener('click', () => window.print());

  renderLog();
  refresh();
}
