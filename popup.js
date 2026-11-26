const form = document.getElementById("settings-form");
const status = document.getElementById("status");
const weekdaysRoot = document.getElementById("weekdays");
const todayList = document.getElementById("today-list");
const todayEmpty = document.getElementById("today-empty");
const todayAddTime = document.getElementById("today-add-time");
const todayAdd = document.getElementById("today-add");

const weekdayValues = [1, 2, 3, 4, 5, 6, 0];
const weekdayNames = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];

function setStatus(message, kind = "") {
  status.textContent = message;
  status.className = `popup__status${kind ? ` is-${kind}` : ""}`;
}

function buildWeekdays(selected) {
  weekdaysRoot.replaceChildren();
  ApdataPonto.WEEKDAY_LABELS.forEach((label, index) => {
    const dayValue = weekdayValues[index];
    const labelEl = document.createElement("label");
    labelEl.className = `weekday${dayValue === 0 ? " weekday--sunday" : ""}`;

    const input = document.createElement("input");
    input.type = "checkbox";
    input.name = "weekdays";
    input.value = String(dayValue);
    input.checked = selected.includes(dayValue);

    const text = document.createElement("span");
    text.textContent = label;
    text.title = weekdayNames[index];

    labelEl.append(input, text);
    weekdaysRoot.append(labelEl);
  });
}

function readWeekdays() {
  return [...form.querySelectorAll('input[name="weekdays"]:checked')].map((el) => Number(el.value));
}

function fillForm(settings) {
  form.startOfWorkDay.value = settings.startOfWorkDay;
  form.lunchDuration.value = settings.lunchDuration;
  form.endOfWorkDay.value = settings.endOfWorkDay;
  buildWeekdays(settings.weekdays);
}

function renderToday(bundle) {
  const key = ApdataPonto.dayKey();
  const punches = (bundle.dayPunches[key] || []).filter((ts) => Number.isFinite(ts));
  todayList.replaceChildren();
  todayEmpty.hidden = punches.length > 0;

  punches.forEach((ts, index) => {
    const item = document.createElement("li");
    const indexLabel = document.createElement("span");
    indexLabel.textContent = String(index + 1);

    const input = document.createElement("input");
    ApdataPonto.applyClockInput(input, true);
    input.value = ApdataPonto.timeValue(ts);
    input.setAttribute("aria-label", `Marcação ${index + 1}`);
    input.addEventListener("change", async () => {
      const next = ApdataPonto.timestampOnDay(ts, input.value);
      if (!Number.isFinite(next)) {
        input.value = ApdataPonto.timeValue(ts);
        return;
      }
      const updated = punches.map((value, itemIndex) => (itemIndex === index ? next : value));
      renderToday(await ApdataPonto.setDayPunches(key, updated));
    });

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "today__remove";
    remove.textContent = "Excluir";
    remove.setAttribute("aria-label", `Excluir marcação ${index + 1}`);
    remove.addEventListener("click", async () => {
      const updated = punches.filter((_, itemIndex) => itemIndex !== index);
      renderToday(await ApdataPonto.setDayPunches(key, updated));
    });

    item.append(indexLabel, input, remove);
    todayList.append(item);
  });
}

todayAdd.addEventListener("click", async () => {
  const bundle = await ApdataPonto.loadBundle();
  const key = ApdataPonto.dayKey();
  const punches = (bundle.dayPunches[key] || []).filter((ts) => Number.isFinite(ts));
  const next = ApdataPonto.timestampOnDay(Date.now(), todayAddTime.value);
  if (!Number.isFinite(next)) return;
  renderToday(await ApdataPonto.setDayPunches(key, [...punches, next]));
});

function readScheduleField(input) {
  const value = ApdataPonto.normalizeClockText(input.value, false);
  if (value) input.value = value;
  return value;
}

async function init() {
  ApdataPonto.applyClockInput(todayAddTime, true);
  ApdataPonto.applyClockInput(form.startOfWorkDay, false);
  ApdataPonto.applyClockInput(form.lunchDuration, false);
  ApdataPonto.applyClockInput(form.endOfWorkDay, false);
  const bundle = await ApdataPonto.loadBundle();
  fillForm(bundle.settings);
  todayAddTime.value = ApdataPonto.timeValue(Date.now());
  renderToday(bundle);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const startOfWorkDay = readScheduleField(form.startOfWorkDay);
  const lunchDuration = readScheduleField(form.lunchDuration);
  const endOfWorkDay = readScheduleField(form.endOfWorkDay);
  if (!startOfWorkDay || !lunchDuration || !endOfWorkDay) {
    setStatus("Use o formato 24h, HH:MM.", "error");
    return;
  }

  const settings = ApdataPonto.normalizeSettings({
    startOfWorkDay,
    lunchDuration,
    endOfWorkDay,
    weekdays: readWeekdays(),
  });

  const ok = await ApdataPonto.saveSettings(settings);
  if (!ok) {
    setStatus("Não foi possível salvar.", "error");
    return;
  }
  setStatus("Configuração salva.", "ok");
});

init().catch(() => setStatus("Não foi possível carregar.", "error"));