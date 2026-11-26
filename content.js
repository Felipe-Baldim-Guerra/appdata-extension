const WIDGET_ATTR = "data-apdata-ponto-elapsed";

let bundleCache = null;
let bundlePromise = null;

function formatElapsed(milliseconds) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

function formatStamp(timestamp) {
  return new Date(timestamp).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    hourCycle: "h23",
  });
}

async function refreshBundle() {
  bundleCache = await ApdataPonto.loadBundle();
  return bundleCache;
}

function getBundle() {
  if (bundleCache) return Promise.resolve(bundleCache);
  if (!bundlePromise) bundlePromise = refreshBundle().finally(() => (bundlePromise = null));
  return bundlePromise;
}

function isPunchDialog(node) {
  if (!(node instanceof HTMLElement) || node.getAttribute("role") !== "dialog") {
    return false;
  }
  const title = node.querySelector("h2, .MuiDialogTitle-root");
  return Boolean(title && /marca[cç][aã]o de ponto/i.test(title.textContent || ""));
}

function findClock(dialog) {
  const paragraphs = dialog.querySelectorAll("p");
  for (const paragraph of paragraphs) {
    if (paragraph.closest(`[${WIDGET_ATTR}]`)) continue;
    const next = paragraph.nextElementSibling;
    if (next && !next.closest(`[${WIDGET_ATTR}]`) && /rel[oó]gio de ponto/i.test(next.textContent || "")) {
      return paragraph;
    }
  }
  for (const paragraph of paragraphs) {
    if (paragraph.closest(`[${WIDGET_ATTR}]`)) continue;
    if (
      paragraph.classList.contains("MuiTypography-headingLg") &&
      /^\d{1,2}:\d{2}:\d{2}$/.test((paragraph.textContent || "").trim())
    ) {
      return paragraph;
    }
  }
  return null;
}

function buildWidget() {
  const widget = document.createElement("div");
  widget.setAttribute(WIDGET_ATTR, "");
  widget.className = "apdata-ponto-elapsed";

  const time = document.createElement("p");
  time.className = "apdata-ponto-elapsed__time";

  const clock = document.createElement("span");
  clock.className = "apdata-ponto-elapsed__clock";

  const dot = document.createElement("span");
  dot.className = "apdata-ponto-elapsed__dot";
  dot.setAttribute("aria-hidden", "true");

  const digits = document.createElement("span");
  digits.className = "apdata-ponto-elapsed__digits";
  digits.textContent = "—";

  const balance = document.createElement("span");
  balance.className = "apdata-ponto-elapsed__balance";
  balance.hidden = true;

  clock.append(dot, digits, balance);
  time.append(clock);

  const info = document.createElement("button");
  info.type = "button";
  info.className = "apdata-ponto-elapsed__info";
  info.setAttribute("aria-label", "Marcações de hoje");
  info.setAttribute("aria-expanded", "false");
  info.title = "Marcações de hoje";
  info.innerHTML =
    '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="1.6"></circle><path d="M10 9v5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"></path><circle cx="10" cy="6.2" r="0.9" fill="currentColor"></circle></svg>';

  const history = document.createElement("div");
  history.className = "apdata-ponto-elapsed__history";
  history.hidden = true;

  info.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    history.hidden = !history.hidden;
    info.setAttribute("aria-expanded", history.hidden ? "false" : "true");
  });

  const row = document.createElement("div");
  row.className = "apdata-ponto-elapsed__row";
  row.append(time, info);

  const label = document.createElement("p");
  label.className = "apdata-ponto-elapsed__label";
  label.textContent = "Tempo desde a última marcação";

  const warning = document.createElement("p");
  warning.className = "apdata-ponto-elapsed__warning";
  warning.hidden = true;
  warning.textContent = "Interjornada inferior à 11 horas!";

  widget.append(row, label, warning, history);
  return widget;
}

function applyTheme(widget, clock) {
  const time = widget.querySelector(".apdata-ponto-elapsed__time");
  const label = widget.querySelector(".apdata-ponto-elapsed__label");
  const caption = clock.nextElementSibling;

  if (time) {
    time.className = `${clock.className} apdata-ponto-elapsed__time`.trim();
    const style = clock.getAttribute("style");
    if (style) time.setAttribute("style", style);
  }

  if (label && caption instanceof HTMLElement && /rel[oó]gio de ponto/i.test(caption.textContent || "")) {
    label.className = `${caption.className} apdata-ponto-elapsed__label`.trim();
    const style = caption.getAttribute("style");
    if (style) label.setAttribute("style", style);
  }
}

function renderHistory(widget, bundle) {
  const panel = widget.querySelector(".apdata-ponto-elapsed__history");
  if (!panel || panel.contains(document.activeElement)) return;

  const now = Date.now();
  const key = ApdataPonto.dayKey(now);
  const punches = (bundle.dayPunches[key] || []).filter((ts) => Number.isFinite(ts));
  const signature = punches.join(",");
  if (panel.dataset.sig === signature) return;
  panel.dataset.sig = signature;
  panel.replaceChildren();

  const title = document.createElement("p");
  title.className = "apdata-ponto-elapsed__history-title";
  title.textContent = "Marcações de hoje";
  panel.append(title);

  const savePunches = (updated) => {
    ApdataPonto.setDayPunches(key, updated).then((nextBundle) => {
      bundleCache = nextBundle;
      if (panel.contains(document.activeElement)) document.activeElement.blur();
      panel.dataset.sig = "";
      scan();
    });
  };

  if (!punches.length) {
    const empty = document.createElement("p");
    empty.className = "apdata-ponto-elapsed__history-empty";
    empty.textContent = "Nenhuma marcação hoje";
    panel.append(empty);
  } else {
    const list = document.createElement("ul");
    list.className = "apdata-ponto-elapsed__history-list";
    punches.forEach((ts, index) => {
      const item = document.createElement("li");
      const indexLabel = document.createElement("span");
      indexLabel.textContent = String(index + 1);

      const input = document.createElement("input");
      ApdataPonto.applyClockInput(input, true);
      input.value = ApdataPonto.timeValue(ts);
      input.setAttribute("aria-label", `Marcação ${index + 1}`);
      input.addEventListener("click", (event) => event.stopPropagation());
      input.addEventListener("change", () => {
        const next = ApdataPonto.timestampOnDay(ts, input.value);
        if (!Number.isFinite(next)) {
          input.value = ApdataPonto.timeValue(ts);
          return;
        }
        savePunches(punches.map((value, itemIndex) => (itemIndex === index ? next : value)));
      });

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "apdata-ponto-elapsed__history-remove";
      remove.textContent = "Excluir";
      remove.setAttribute("aria-label", `Excluir marcação ${index + 1}`);
      remove.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        savePunches(punches.filter((_, itemIndex) => itemIndex !== index));
      });

      item.append(indexLabel, input, remove);
      list.append(item);
    });
    panel.append(list);
  }

  const addRow = document.createElement("div");
  addRow.className = "apdata-ponto-elapsed__history-add";
  const addInput = document.createElement("input");
  ApdataPonto.applyClockInput(addInput, true);
  addInput.value = ApdataPonto.timeValue(now);
  addInput.setAttribute("aria-label", "Nova marcação");
  addInput.addEventListener("click", (event) => event.stopPropagation());

  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.className = "apdata-ponto-elapsed__history-add-button";
  addButton.textContent = "Adicionar";
  addButton.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    const next = ApdataPonto.timestampOnDay(now, addInput.value);
    if (!Number.isFinite(next)) return;
    savePunches([...punches, next]);
  });

  addRow.append(addInput, addButton);
  panel.append(addRow);
}

function render(widget, bundle) {
  const digits = widget.querySelector(".apdata-ponto-elapsed__digits");
  const dot = widget.querySelector(".apdata-ponto-elapsed__dot");
  const balance = widget.querySelector(".apdata-ponto-elapsed__balance");
  const warning = widget.querySelector(".apdata-ponto-elapsed__warning");
  if (!digits || !dot || !balance || !warning) return;

  renderHistory(widget, bundle);

  const lastPunch = bundle.lastPunch;
  const now = Date.now();
  const { status, interjornada } = ApdataPonto.punchStatus(bundle, now);
  const balanceMs = ApdataPonto.dayBalance(bundle, now);

  if (!Number.isFinite(lastPunch)) {
    digits.textContent = "—";
    dot.removeAttribute("data-status");
    balance.hidden = true;
    warning.hidden = true;
    widget.title = "Nenhuma marcação salva neste navegador";
    return;
  }

  digits.textContent = formatElapsed(now - lastPunch);
  if (status) dot.dataset.status = status;
  else dot.removeAttribute("data-status");

  warning.hidden = !interjornada;

  if (balanceMs == null) {
    balance.hidden = true;
    balance.textContent = "";
    balance.classList.remove("is-positive", "is-negative");
  } else {
    balance.hidden = false;
    balance.textContent = ApdataPonto.msToSignedHm(balanceMs);
    balance.classList.toggle("is-positive", balanceMs >= 0);
    balance.classList.toggle("is-negative", balanceMs < 0);
  }

  const punchesToday = (bundle.dayPunches[ApdataPonto.dayKey(now)] || []).length;
  widget.title = [
    `Última marcação: ${formatStamp(lastPunch)}`,
    `Marcações hoje: ${punchesToday}`,
    interjornada ? "Interjornada inferior à 11 horas!" : null,
    balanceMs != null ? `Saldo do dia: ${ApdataPonto.msToSignedHm(balanceMs)}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

async function ensureWidget(dialog) {
  const clock = findClock(dialog);
  if (!clock || !clock.parentElement) return;

  const bundle = await getBundle();
  let widget = dialog.querySelector(`[${WIDGET_ATTR}]`);
  if (!widget) widget = buildWidget();

  if (widget.parentElement !== clock.parentElement || widget.nextElementSibling !== clock) {
    clock.parentElement.insertBefore(widget, clock);
  }
  applyTheme(widget, clock);
  render(widget, bundle);
}

function dialogMessage(dialog) {
  const content = dialog.querySelector(".MuiDialogContent-root") || dialog;
  return [...content.querySelectorAll("p")]
    .filter((paragraph) => !paragraph.closest(`[${WIDGET_ATTR}]`))
    .map((paragraph) => (paragraph.textContent || "").replace(/\s+/g, " ").trim())
    .filter((text) => text && !/rel[oó]gio de ponto/i.test(text) && !/tempo desde a [uú]ltima marca/i.test(text))
    .join(" ");
}

function isResultDialog(dialog) {
  if (!(dialog instanceof HTMLElement) || dialog.getAttribute("role") !== "dialog") return false;
  if (!isPunchDialog(dialog)) return false;
  if ([...dialog.querySelectorAll("button")].some((button) => /^marcar ponto$/i.test((button.innerText || button.textContent || "").replace(/\s+/g, " ").trim()))) {
    return false;
  }
  return !findClock(dialog);
}

function isErrorResult(dialog, message) {
  if (dialog.querySelector('[data-testid="ErrorIcon"], .MuiSvgIcon-colorError')) return true;
  return /n[aã]o permitido|\berro\b|falha|inv[aá]lid|negad|bloquead|indispon[ií]vel|tente novamente|sem conex[aã]o/i.test(message);
}

let pendingPunchAt = null;
let resultsAtClick = new Map();

function visibleResultDialogs() {
  return [...document.querySelectorAll('[role="dialog"]')].filter((dialog) => {
    if (!isResultDialog(dialog)) return false;
    const style = getComputedStyle(dialog);
    return style.display !== "none" && style.visibility !== "hidden" && dialog.getClientRects().length > 0;
  });
}

function consumeResults() {
  if (!Number.isFinite(pendingPunchAt)) return;
  if (Date.now() - pendingPunchAt > 60000) {
    pendingPunchAt = null;
    return;
  }

  for (const dialog of visibleResultDialogs()) {
    const message = dialogMessage(dialog);
    if (!message || resultsAtClick.get(dialog) === message) continue;
    resultsAtClick.set(dialog, message);
    const clickedAt = pendingPunchAt;
    pendingPunchAt = null;
    if (isErrorResult(dialog, message)) return;
    ApdataPonto.recordPunch(clickedAt).then((bundle) => {
      bundleCache = bundle;
      scan();
    });
    return;
  }
}

async function scan() {
  consumeResults();
  const dialogs = [...document.querySelectorAll('[role="dialog"]')].filter(isPunchDialog);
  await Promise.all(dialogs.map((dialog) => ensureWidget(dialog)));
}

function punchButton(target) {
  const button = target instanceof Element ? target.closest("button") : null;
  if (!button) return null;
  const dialog = button.closest('[role="dialog"]');
  if (!dialog || !isPunchDialog(dialog)) return null;
  const label = (button.innerText || button.textContent || "").replace(/\s+/g, " ").trim();
  return /^marcar ponto$/i.test(label) ? button : null;
}

document.addEventListener(
  "click",
  (event) => {
    if (!punchButton(event.target)) return;
    pendingPunchAt = Date.now();
    resultsAtClick = new Map(visibleResultDialogs().map((dialog) => [dialog, dialogMessage(dialog)]));
  },
  true
);

if (chrome?.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes[ApdataPonto.KEYS.settings] || changes[ApdataPonto.KEYS.dayPunches] || changes[ApdataPonto.KEYS.lastPunch]) {
      refreshBundle().then(() => scan());
    }
  });
}

window.addEventListener("storage", () => {
  refreshBundle().then(() => scan());
});

let scheduled = false;
function scheduleScan() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    scan();
  });
}

const observer = new MutationObserver(scheduleScan);
observer.observe(document.documentElement, { childList: true, subtree: true });

refreshBundle().then(() => scan());
setInterval(() => {
  if (!bundleCache) {
    refreshBundle().then(() => scan());
    return;
  }
  scan();
}, 1000);