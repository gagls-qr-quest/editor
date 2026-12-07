import { loadQuest } from 'https://gagls-qr-quest.github.io/shared/v1/qrq.js';

// Predvolené poschodia a stav editora
let floors = [
  { id: 'p0', name: 'Prízemie', image: 'podorys-p0.svg' },
  { id: 'p1', name: '1. poschodie', image: 'podorys-p1.svg' }
];
let stations = [];
let editingIndex = null;

// Odkazy na prvky v DOM
const questForm = document.getElementById('quest-form');
const btnLoadSample = document.getElementById('btn-load-sample');
const validationErrorsBox = document.getElementById('validation-errors');

const stationForm = document.getElementById('station-form');
const stationFormTitle = document.getElementById('station-form-title');
const stationIdInput = document.getElementById('station-id');
const stationNameInput = document.getElementById('station-name');
const stationFloorSelect = document.getElementById('station-floor');
const stationXInput = document.getElementById('station-x');
const stationYInput = document.getElementById('station-y');
const stationPointsInput = document.getElementById('station-points');

// Prvky pre editor úlohy stanovišťa
const taskTypeSelect = document.getElementById('task-type');
const taskQuestionInput = document.getElementById('task-question');
const taskOptionsGroup = document.getElementById('task-options-group');
const taskOptionsInput = document.getElementById('task-options');
const taskCorrectAnswersInput = document.getElementById('task-correct-answers');
const taskHintInput = document.getElementById('task-hint');
const taskHintCostInput = document.getElementById('task-hint-cost');

const btnSaveStation = document.getElementById('btn-save-station');
const btnCancelEdit = document.getElementById('btn-cancel-edit');

const stationsHeading = document.getElementById('stations-heading');
const stationsList = document.getElementById('stations-list');

// Pomocná funkcia pre názov poschodia
function getFloorName(floorId) {
  const found = floors.find(f => f.id === floorId);
  return found ? found.name : floorId;
}

// Zobrazenie / skrytie poľa pre možnosti pri type "choice"
function updateOptionsVisibility() {
  const isChoice = taskTypeSelect.value === 'choice';
  taskOptionsGroup.hidden = !isChoice;
}

taskTypeSelect.addEventListener('change', updateOptionsVisibility);

// Rozparsovanie zoznamu (čiarka alebo nový riadok) na pole orezaných reťazcov
function parseListInput(rawValue) {
  if (Array.isArray(rawValue)) {
    return rawValue.map(item => String(item).trim()).filter(Boolean);
  }
  if (!rawValue) return [];
  return String(rawValue)
    .split(/[\n,]+/)
    .map(item => item.trim())
    .filter(Boolean);
}

// Normalizácia objektu nápovedy podľa FORMAT.md: { text, cost }
function normalizeHint(rawHint, rawTask = {}) {
  if (rawHint && typeof rawHint === 'object' && !Array.isArray(rawHint)) {
    const text = rawHint.text !== undefined && rawHint.text !== null
      ? String(rawHint.text).trim()
      : '';
    const rawCost = rawHint.cost !== undefined && rawHint.cost !== ''
      ? Number(rawHint.cost)
      : (rawTask.hintCost !== undefined && rawTask.hintCost !== '' ? Number(rawTask.hintCost) : 0);
    return {
      text,
      cost: Number.isFinite(rawCost) ? rawCost : NaN
    };
  }

  const fallbackText = rawHint !== undefined && rawHint !== null && String(rawHint).trim() !== ''
    ? String(rawHint).trim()
    : (rawTask.hint !== undefined && rawTask.hint !== null ? String(rawTask.hint).trim() : '');

  const rawCost = rawTask.hintCost !== undefined && rawTask.hintCost !== ''
    ? Number(rawTask.hintCost)
    : 0;

  return {
    text: fallbackText,
    cost: Number.isFinite(rawCost) ? rawCost : NaN
  };
}

// Normalizácia objektu úlohy podľa FORMAT.md: { type, question, choices?, answers }
function normalizeTask(rawTask = {}) {
  const type = ['text', 'choice', 'number'].includes(rawTask.type) ? rawTask.type : 'text';
  const question = rawTask.question ? String(rawTask.question).trim() : '';

  const rawChoices = Array.isArray(rawTask.choices)
    ? rawTask.choices
    : (Array.isArray(rawTask.options) ? rawTask.options : []);
  const choices = rawChoices.map(o => String(o).trim()).filter(Boolean);

  const rawAnswers = Array.isArray(rawTask.answers)
    ? rawTask.answers
    : (Array.isArray(rawTask.correctAnswers)
        ? rawTask.correctAnswers
        : (rawTask.correctAnswer !== undefined && rawTask.correctAnswer !== null && String(rawTask.correctAnswer).trim() !== ''
            ? [String(rawTask.correctAnswer).trim()]
            : []));
  const answers = rawAnswers.map(a => String(a).trim()).filter(Boolean);

  const normalized = {
    type,
    question,
    answers
  };

  if (type === 'choice') {
    normalized.choices = choices;
  }

  return normalized;
}

// Načítanie hodnôt stanovišťa a úlohy z formulára
function readStationAndTaskFromForm() {
  const type = taskTypeSelect.value;
  const question = taskQuestionInput.value.trim();
  const answers = parseListInput(taskCorrectAnswersInput.value);
  const choices = type === 'choice' ? parseListInput(taskOptionsInput.value) : undefined;

  const hintText = taskHintInput.value.trim();
  const costVal = taskHintCostInput.value === '' ? NaN : Number(taskHintCostInput.value);

  const task = {
    type,
    question,
    answers
  };
  if (type === 'choice') {
    task.choices = choices;
  }

  const hint = {
    text: hintText,
    cost: Number.isFinite(costVal) ? costVal : NaN
  };

  return { task, hint };
}

// Vyplnenie polí úlohy a nápovedy vo formulári pri úprave stanovišťa
function fillTaskForm(stationObj = {}) {
  const t = normalizeTask(stationObj.task || stationObj);
  const h = normalizeHint(stationObj.hint, stationObj.task || {});

  taskTypeSelect.value = t.type;
  taskQuestionInput.value = t.question;
  taskOptionsInput.value = Array.isArray(t.choices) ? t.choices.join('\n') : '';
  taskCorrectAnswersInput.value = t.answers.join(', ');
  taskHintInput.value = h.text;
  taskHintCostInput.value = Number.isFinite(h.cost) ? h.cost : 0;
  updateOptionsVisibility();
}

// Aktualizácia možností v rozbaľovacom zozname poschodí
function renderFloorOptions() {
  stationFloorSelect.innerHTML = '';
  floors.forEach(floor => {
    const opt = document.createElement('option');
    opt.value = floor.id;
    opt.textContent = `${floor.name} (${floor.id})`;
    stationFloorSelect.appendChild(opt);
  });
}

// Vykreslenie zoznamu stanovišť
function renderStations() {
  stationsHeading.textContent = `Stanovištia (${stations.length})`;
  stationsList.innerHTML = '';

  if (stations.length === 0) {
    stationsList.innerHTML = '<p class="stations-empty">Zatiaľ nie sú pridané žiadne stanovištia.</p>';
    return;
  }

  stations.forEach((st, index) => {
    const t = normalizeTask(st.task || {});
    const item = document.createElement('div');
    item.className = 'station-item';

    const info = document.createElement('div');
    info.className = 'station-info';

    const titleLine = document.createElement('div');
    titleLine.className = 'station-title';
    const strong = document.createElement('strong');
    strong.textContent = `${index + 1} · ${st.name}`;
    titleLine.append(strong);

    if (st.isNew) {
      const badge = document.createElement('span');
      badge.className = 'station-badge';
      badge.textContent = 'nové';
      titleLine.append(' ', badge);
    }

    const metaLine = document.createElement('div');
    metaLine.className = 'station-meta';
    const qPreview = t.question ? ` · úloha [${t.type}]: ${t.question}` : ' · bez otázky';
    metaLine.textContent = `${getFloorName(st.floor)} · x ${st.x} · y ${st.y} · ${st.points} b.${qPreview}`;

    info.appendChild(titleLine);
    info.appendChild(metaLine);

    const actions = document.createElement('div');
    actions.className = 'station-item-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'qrq-btn qrq-btn--ghost qrq-btn--sm';
    editBtn.textContent = 'Upraviť';
    editBtn.addEventListener('click', () => startEditStation(index));

    const deleteBtn = document.createElement('button');
    deleteBtn.type = 'button';
    deleteBtn.className = 'qrq-btn qrq-btn--danger qrq-btn--sm';
    deleteBtn.textContent = 'Zmazať';
    deleteBtn.addEventListener('click', () => deleteStation(index));

    actions.appendChild(editBtn);
    actions.appendChild(deleteBtn);

    item.appendChild(info);
    item.appendChild(actions);
    stationsList.appendChild(item);
  });
}

// Začatie úpravy stanovišťa
function startEditStation(index) {
  const st = stations[index];
  editingIndex = index;

  stationIdInput.value = st.id;
  stationNameInput.value = st.name;
  stationFloorSelect.value = st.floor;
  stationXInput.value = st.x;
  stationYInput.value = st.y;
  stationPointsInput.value = st.points;

  fillTaskForm(st);

  stationFormTitle.textContent = `Upraviť stanoviště (${st.name})`;
  btnSaveStation.textContent = 'Uložiť zmeny';
  btnCancelEdit.hidden = false;
  stationForm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// Reset formulára stanovišťa do režimu pridávania
function resetStationForm() {
  editingIndex = null;
  stationForm.reset();
  stationXInput.value = 50;
  stationYInput.value = 50;
  stationPointsInput.value = 10;
  if (floors.length > 0) {
    stationFloorSelect.value = floors[0].id;
  }
  fillTaskForm({
    type: 'text',
    question: '',
    choices: [],
    answers: [],
    hint: { text: '', cost: 0 }
  });
  stationFormTitle.textContent = 'Stanovište';
  btnSaveStation.textContent = 'Pridať stanovište';
  btnCancelEdit.hidden = true;
}

// Zmazanie stanovišťa
function deleteStation(index) {
  if (editingIndex === index) {
    resetStationForm();
  } else if (editingIndex !== null && editingIndex > index) {
    editingIndex--;
  }
  stations.splice(index, 1);
  renderStations();
}

// Odoslanie formulára pre pridanie / uloženie stanovišťa
stationForm.addEventListener('submit', (event) => {
  event.preventDefault();

  const { task, hint } = readStationAndTaskFromForm();

  const updatedFields = {
    id: stationIdInput.value.trim(),
    name: stationNameInput.value.trim(),
    floor: stationFloorSelect.value,
    x: Number(stationXInput.value),
    y: Number(stationYInput.value),
    points: Number(stationPointsInput.value),
    task,
    hint
  };

  if (editingIndex !== null) {
    stations[editingIndex] = {
      ...stations[editingIndex],
      ...updatedFields
    };
  } else {
    stations.push({
      ...updatedFields,
      isNew: true
    });
  }

  resetStationForm();
  renderStations();
});

btnCancelEdit.addEventListener('click', resetStationForm);

// Načítanie ukážkového questu cez loadQuest('ukazka')
btnLoadSample.addEventListener('click', async () => {
  try {
    btnLoadSample.disabled = true;
    btnLoadSample.textContent = 'Načítavam...';

    const quest = await loadQuest('ukazka');

    document.getElementById('quest-id').value = quest.id || 'ukazka';
    document.getElementById('quest-title').value = quest.title || '';
    document.getElementById('quest-intro').value = quest.intro || '';
    document.getElementById('quest-mode').value = quest.mode || 'free';

    if (Array.isArray(quest.floors) && quest.floors.length > 0) {
      floors = quest.floors;
      renderFloorOptions();
    }

    stations = (quest.stations || []).map(st => ({
      ...st,
      task: normalizeTask(st.task || {}),
      hint: normalizeHint(st.hint, st.task || {})
    }));

    clearValidationErrors();
    resetStationForm();
    renderStations();
  } catch (err) {
    console.error('Chyba pri načítaní ukážky:', err);
    alert('Nepodarilo sa načítať ukážkový quest. Skontroluj konzolu (F12).');
  } finally {
    btnLoadSample.disabled = false;
    btnLoadSample.textContent = 'Načítať ukážku';
  }
});

// Validácia všetkých stanovišť pred exportom
function validateStationsBeforeExport(stationList) {
  const errors = [];

  if (!Array.isArray(stationList) || stationList.length === 0) {
    errors.push('Pridaj aspoň jedno stanovište pred exportom.');
    return errors;
  }

  stationList.forEach((st, idx) => {
    const label = `Stanovište #${idx + 1} (${st.name || st.id || 'bez názvu'})`;
    const task = normalizeTask(st.task || {});
    const hint = normalizeHint(st.hint, st.task || {});

    if (!st.id || !String(st.id).trim()) {
      errors.push(`${label}: chýba ID stanovišťa.`);
    }
    if (!st.name || !String(st.name).trim()) {
      errors.push(`${label}: chýba názov stanovišťa.`);
    }
    if (!['text', 'choice', 'number'].includes(task.type)) {
      errors.push(`${label}: neplatný typ úlohy (povolené: text, choice, number).`);
    }
    if (!task.question) {
      errors.push(`${label}: chýba znenie otázky.`);
    }
    if (!Array.isArray(task.answers) || task.answers.length === 0) {
      errors.push(`${label}: zadaj aspoň jednu správnu odpoveď.`);
    }

    if (task.type === 'choice') {
      if (!Array.isArray(task.choices) || task.choices.length < 2) {
        errors.push(`${label}: pri type „výber“ (choice) zadaj aspoň 2 možnosti.`);
      } else {
        const missingInChoices = task.answers.filter(ans => !task.choices.includes(ans));
        if (missingInChoices.length > 0) {
          errors.push(
            `${label}: správna odpoveď (${missingInChoices.join(', ')}) musí byť jednou zo zadaných možností.`
          );
        }
      }
    }

    if (task.type === 'number') {
      const invalidNumbers = task.answers.filter(
        ans => ans === '' || !Number.isFinite(Number(ans))
      );
      if (invalidNumbers.length > 0) {
        errors.push(
          `${label}: pri type „číslo“ (number) musia byť správne odpovede platné čísla (chybné: ${invalidNumbers.join(', ')}).`
        );
      }
    }

    if (!Number.isFinite(hint.cost) || hint.cost < 0) {
      errors.push(`${label}: cena nápovedy musí byť číslo 0 alebo viac.`);
    }
  });

  return errors;
}

function showValidationErrors(errors) {
  validationErrorsBox.innerHTML = '';

  const heading = document.createElement('strong');
  heading.textContent = 'Export bol zablokovaný. Oprav tieto chyby:';

  const list = document.createElement('ul');
  errors.forEach(errText => {
    const li = document.createElement('li');
    li.textContent = errText;
    list.appendChild(li);
  });

  validationErrorsBox.append(heading, list);
  validationErrorsBox.hidden = false;
  validationErrorsBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function clearValidationErrors() {
  validationErrorsBox.innerHTML = '';
  validationErrorsBox.hidden = true;
}

// Export do quest.json podľa FORMAT.md
questForm.addEventListener('submit', (event) => {
  event.preventDefault();

  const errors = validateStationsBeforeExport(stations);
  if (errors.length > 0) {
    showValidationErrors(errors);
    return;
  }

  clearValidationErrors();

  const cleanFloors = floors.map(({ imageUrl, ...rest }) => rest);

  const cleanStations = stations.map(({ isNew, options, correctAnswers, hintCost, ...st }) => {
    const normalizedTask = normalizeTask(st.task || {});
    const normalizedHint = normalizeHint(st.hint, st.task || {});

    const stationOut = {
      id: String(st.id).trim(),
      name: String(st.name).trim(),
      floor: st.floor,
      x: Number(st.x),
      y: Number(st.y),
      points: Number(st.points),
      task: normalizedTask
    };

    if (normalizedHint.text) {
      stationOut.hint = {
        text: normalizedHint.text,
        cost: Number.isFinite(normalizedHint.cost) ? normalizedHint.cost : 0
      };
    }

    return stationOut;
  });

  const questData = {
    format: 'qrq-1',
    id: document.getElementById('quest-id').value.trim(),
    title: document.getElementById('quest-title').value.trim(),
    intro: document.getElementById('quest-intro').value.trim(),
    mode: document.getElementById('quest-mode').value,
    floors: cleanFloors,
    stations: cleanStations
  };

  const jsonString = JSON.stringify(questData, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = 'quest.json';
  document.body.appendChild(link);
  link.click();

  document.body.removeChild(link);
  URL.revokeObjectURL(url);
});

// Počiatočná inicializácia
renderFloorOptions();
updateOptionsVisibility();
renderStations();