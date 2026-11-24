const form = document.getElementById("settings-form");
const status = document.getElementById("status");
const weekdaysRoot = document.getElementById("weekdays");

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

async function init() {
  const bundle = await ApdataPonto.loadBundle();
  fillForm(bundle.settings);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const settings = ApdataPonto.normalizeSettings({
    startOfWorkDay: form.startOfWorkDay.value,
    lunchDuration: form.lunchDuration.value,
    endOfWorkDay: form.endOfWorkDay.value,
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