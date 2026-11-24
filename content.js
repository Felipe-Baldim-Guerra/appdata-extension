const STORAGE_KEY = "apdata.lastPunchAt";
const WIDGET_ATTR = "data-apdata-ponto-elapsed";
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

function readLastPunch() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const timestamp = Number(raw);
    return Number.isFinite(timestamp) ? timestamp : null;
  } catch {
    return null;
  }
}

function writeLastPunch(timestamp) {
  try {
    localStorage.setItem(STORAGE_KEY, String(timestamp));
    return true;
  } catch {
    return false;
  }
}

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
  });
}

function startOfLocalDay(timestamp) {
  const date = new Date(timestamp);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function punchStatus(lastPunch, now = Date.now()) {
  const elapsed = now - lastPunch;
  const today = startOfLocalDay(now);
  const punchDay = startOfLocalDay(lastPunch);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  if (punchDay === yesterday.getTime()) {
    return elapsed <= 11 * HOUR_MS ? "red" : "blue";
  }
  if (punchDay === today) {
    return elapsed < 60 * MINUTE_MS ? "red" : "blue";
  }
  return elapsed <= 11 * HOUR_MS ? "red" : "blue";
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

  clock.append(dot, digits);
  time.append(clock);

  const label = document.createElement("p");
  label.className = "apdata-ponto-elapsed__label";
  label.textContent = "Tempo desde a última marcação";

  widget.append(time, label);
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

function render(widget) {
  const digits = widget.querySelector(".apdata-ponto-elapsed__digits");
  const dot = widget.querySelector(".apdata-ponto-elapsed__dot");
  if (!digits || !dot) return;

  const lastPunch = readLastPunch();
  if (lastPunch == null) {
    digits.textContent = "—";
    dot.removeAttribute("data-status");
    widget.title = "Nenhuma marcação salva neste navegador";
    return;
  }

  const status = punchStatus(lastPunch);
  digits.textContent = formatElapsed(Date.now() - lastPunch);
  dot.dataset.status = status;
  widget.title = `Última marcação: ${formatStamp(lastPunch)}`;
}

function ensureWidget(dialog) {
  const clock = findClock(dialog);
  if (!clock || !clock.parentElement) return;

  let widget = dialog.querySelector(`[${WIDGET_ATTR}]`);
  if (!widget) widget = buildWidget();

  if (widget.parentElement !== clock.parentElement || widget.nextElementSibling !== clock) {
    clock.parentElement.insertBefore(widget, clock);
  }
  applyTheme(widget, clock);
  render(widget);
}

function scan() {
  for (const dialog of document.querySelectorAll('[role="dialog"]')) {
    if (isPunchDialog(dialog)) ensureWidget(dialog);
  }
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
    writeLastPunch(Date.now());
    scan();
  },
  true
);

window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY) scan();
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

scan();
setInterval(scan, 1000);
