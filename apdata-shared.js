/* global chrome */
const ApdataPonto = (() => {
  const LEGACY_LAST_PUNCH = "apdata.lastPunchAt";
  const KEYS = {
    settings: "apdata.settings",
    dayPunches: "apdata.dayPunches",
    lastPunch: "apdata.lastPunch",
  };

  const DEFAULT_SETTINGS = {
    startOfWorkDay: "08:00",
    lunchDuration: "01:00",
    endOfWorkDay: "17:00",
    weekdays: [1, 2, 3, 4, 5],
  };

  const WEEKDAY_LABELS = ["S", "T", "Q", "Q", "S", "S", "D"];
  const INTERJORNADA_MS = 11 * 60 * 60 * 1000;

  function storageGet(area) {
    return new Promise((resolve) => {
      try {
        area.get(null, (items) => resolve(items || {}));
      } catch {
        resolve({});
      }
    });
  }

  function storageSet(area, items) {
    return new Promise((resolve) => {
      try {
        area.set(items, () => resolve(true));
      } catch {
        resolve(false);
      }
    });
  }

  function getStorageArea() {
    return typeof chrome !== "undefined" && chrome.storage ? chrome.storage.local : null;
  }

  function dayKey(timestamp = Date.now()) {
    const date = new Date(timestamp);
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function parseDuration(text) {
    const match = String(text || "").trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return 60 * 60 * 1000;
    return (Number(match[1]) * 60 + Number(match[2])) * 60 * 1000;
  }

  function parseTimeParts(timeText) {
    const match = String(timeText || "")
      .trim()
      .match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (!match) return null;
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    const second = match[3] == null ? 0 : Number(match[3]);
    if (hour > 23 || minute > 59 || second > 59) return null;
    return { hour, minute, second };
  }

  function formatClock(parts, withSeconds) {
    const text = [parts.hour, parts.minute].map((part) => String(part).padStart(2, "0")).join(":");
    return withSeconds ? `${text}:${String(parts.second).padStart(2, "0")}` : text;
  }

  function normalizeClockText(timeText, withSeconds = false) {
    const parts = parseTimeParts(timeText);
    return parts ? formatClock(parts, withSeconds) : null;
  }

  function applyClockInput(input, withSeconds = false) {
    input.type = "text";
    input.lang = "pt-BR";
    input.inputMode = "numeric";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.placeholder = withSeconds ? "HH:MM:SS" : "HH:MM";
    input.maxLength = withSeconds ? 8 : 5;
    input.pattern = withSeconds ? "(?:[01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d" : "(?:[01]\\d|2[0-3]):[0-5]\\d";
    input.title = withSeconds ? "Hora no formato 24h: HH:MM:SS" : "Hora no formato 24h: HH:MM";
  }

  function parseClockOnDay(timeText, timestamp = Date.now()) {
    const parts = parseTimeParts(timeText);
    if (!parts) return null;
    const date = new Date(timestamp);
    date.setHours(parts.hour, parts.minute, 0, 0);
    return date.getTime();
  }

  function msToSignedHm(ms) {
    const sign = ms >= 0 ? "+" : "-";
    const totalMinutes = Math.round(Math.abs(ms) / 60000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${sign}${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }

  function msToHm(ms) {
    const totalMinutes = Math.max(0, Math.round(ms / 60000));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }

  function normalizeSettings(raw) {
    const settings = { ...DEFAULT_SETTINGS, ...(raw || {}) };
    if (!Array.isArray(settings.weekdays)) settings.weekdays = [...DEFAULT_SETTINGS.weekdays];
    settings.weekdays = [...new Set(settings.weekdays.map(Number).filter((n) => n >= 0 && n <= 6))];
    return settings;
  }

  async function migrateLegacy(area) {
    const items = await storageGet(area);
    if (items[KEYS.lastPunch] != null) return items;

    let legacy = null;
    try {
      const raw = localStorage.getItem(LEGACY_LAST_PUNCH);
      if (raw) legacy = Number(raw);
    } catch {
      legacy = null;
    }
    if (!Number.isFinite(legacy)) return items;

    await storageSet(area, { [KEYS.lastPunch]: legacy });
    return { ...items, [KEYS.lastPunch]: legacy };
  }

  async function loadBundle() {
    const area = getStorageArea();
    if (!area) {
      let settings = DEFAULT_SETTINGS;
      try {
        const raw = localStorage.getItem(KEYS.settings);
        if (raw) settings = normalizeSettings(JSON.parse(raw));
      } catch {
        settings = DEFAULT_SETTINGS;
      }
      let lastPunch = null;
      try {
        const raw = localStorage.getItem(LEGACY_LAST_PUNCH);
        if (raw) lastPunch = Number(raw);
      } catch {
        lastPunch = null;
      }
      return { settings, dayPunches: {}, lastPunch: Number.isFinite(lastPunch) ? lastPunch : null };
    }

    const items = await migrateLegacy(area);
    return {
      settings: normalizeSettings(items[KEYS.settings]),
      dayPunches: items[KEYS.dayPunches] && typeof items[KEYS.dayPunches] === "object" ? items[KEYS.dayPunches] : {},
      lastPunch: Number.isFinite(items[KEYS.lastPunch]) ? items[KEYS.lastPunch] : null,
    };
  }

  async function saveSettings(settings) {
    const normalized = normalizeSettings(settings);
    const area = getStorageArea();
    if (!area) {
      try {
        localStorage.setItem(KEYS.settings, JSON.stringify(normalized));
      } catch {
        return false;
      }
      return true;
    }
    return storageSet(area, { [KEYS.settings]: normalized });
  }

  function latestPunch(dayPunches) {
    let last = null;
    for (const punches of Object.values(dayPunches || {})) {
      if (!Array.isArray(punches)) continue;
      for (const ts of punches) {
        if (Number.isFinite(ts) && (last == null || ts > last)) last = ts;
      }
    }
    return last;
  }

  function timeValue(timestamp) {
    const date = new Date(timestamp);
    return [date.getHours(), date.getMinutes(), date.getSeconds()]
      .map((part) => String(part).padStart(2, "0"))
      .join(":");
  }

  function timestampOnDay(timestamp, timeText) {
    const parts = parseTimeParts(timeText);
    if (!parts || !Number.isFinite(timestamp)) return null;
    const date = new Date(timestamp);
    date.setHours(parts.hour, parts.minute, parts.second, 0);
    return date.getTime();
  }

  async function persistPunches(bundle) {
    const payload = {
      [KEYS.dayPunches]: bundle.dayPunches,
      [KEYS.lastPunch]: bundle.lastPunch,
    };
    const area = getStorageArea();
    if (!area) {
      try {
        if (bundle.lastPunch == null) localStorage.removeItem(LEGACY_LAST_PUNCH);
        else localStorage.setItem(LEGACY_LAST_PUNCH, String(bundle.lastPunch));
        localStorage.setItem(KEYS.dayPunches, JSON.stringify(bundle.dayPunches));
      } catch {
        return bundle;
      }
      return bundle;
    }
    await storageSet(area, payload);
    try {
      if (bundle.lastPunch == null) localStorage.removeItem(LEGACY_LAST_PUNCH);
      else localStorage.setItem(LEGACY_LAST_PUNCH, String(bundle.lastPunch));
    } catch {
      /* ignore */
    }
    return bundle;
  }

  async function recordPunch(timestamp = Date.now()) {
    const bundle = await loadBundle();
    const key = dayKey(timestamp);
    const list = Array.isArray(bundle.dayPunches[key]) ? [...bundle.dayPunches[key]] : [];
    list.push(timestamp);
    bundle.dayPunches[key] = list.slice(-24);
    bundle.lastPunch = timestamp;
    return persistPunches(bundle);
  }

  async function setDayPunches(day, timestamps) {
    const bundle = await loadBundle();
    const list = (Array.isArray(timestamps) ? timestamps : [])
      .map(Number)
      .filter((ts) => Number.isFinite(ts))
      .sort((a, b) => a - b)
      .slice(-24);
    if (list.length) bundle.dayPunches[day] = list;
    else delete bundle.dayPunches[day];
    bundle.lastPunch = latestPunch(bundle.dayPunches);
    return persistPunches(bundle);
  }

  function expectedWorkMs(settings, timestamp = Date.now()) {
    const start = parseClockOnDay(settings.startOfWorkDay, timestamp);
    const end = parseClockOnDay(settings.endOfWorkDay, timestamp);
    if (start == null || end == null || end <= start) return null;
    return end - start - parseDuration(settings.lunchDuration);
  }

  function workedMsFromPunches(punches, settings = DEFAULT_SETTINGS) {
    if (!Array.isArray(punches) || punches.length < 2) return null;
    if (punches.length >= 4) {
      const morning = punches[1] - punches[0];
      const afternoon = punches[3] - punches[2];
      if (morning < 0 || afternoon < 0) return null;
      return morning + afternoon;
    }
    if (punches.length === 2) return punches[1] - punches[0];
    if (punches.length === 3) return punches[2] - punches[0] - parseDuration(settings.lunchDuration);
    return null;
  }

  function dayBalance(bundle, timestamp = Date.now()) {
    const settings = bundle.settings;
    const weekday = new Date(timestamp).getDay();
    if (!settings.weekdays.includes(weekday)) return null;

    const expected = expectedWorkMs(settings, timestamp);
    if (expected == null) return null;

    const punches = bundle.dayPunches[dayKey(timestamp)] || [];
    const worked = workedMsFromPunches(punches, settings);
    if (worked == null) return null;

    const now = Date.now();
    const endMs = parseClockOnDay(settings.endOfWorkDay, timestamp);
    const completeDay = punches.length >= 4;
    const afterEnd = endMs != null && now >= endMs;
    if (!completeDay && !afterEnd) return null;

    return worked - expected;
  }

  function interjornadaViolation(bundle, timestamp = Date.now()) {
    const settings = bundle.settings;
    const todayKey = dayKey(timestamp);
    const todayPunches = bundle.dayPunches[todayKey] || [];
    const firstEntrance = todayPunches[0];
    if (!Number.isFinite(firstEntrance)) return false;

    const previousKeys = Object.keys(bundle.dayPunches)
      .filter((key) => key < todayKey)
      .sort();
    const previousKey = previousKeys.at(-1);
    if (!previousKey) return false;

    const previousPunches = bundle.dayPunches[previousKey] || [];
    const lastPrevious = previousPunches.at(-1);
    if (!Number.isFinite(lastPrevious)) return false;

    const endOnPreviousDay = parseClockOnDay(settings.endOfWorkDay, lastPrevious);
    if (endOnPreviousDay == null || lastPrevious <= endOnPreviousDay) return false;

    return firstEntrance - lastPrevious < INTERJORNADA_MS;
  }

  function startOfLocalDay(timestamp) {
    const date = new Date(timestamp);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  }

  function punchStatus(bundle, now = Date.now()) {
    const lastPunch = bundle.lastPunch;
    if (!Number.isFinite(lastPunch)) return { status: null, interjornada: false };

    if (interjornadaViolation(bundle, now)) {
      return { status: "red", interjornada: true };
    }

    const elapsed = now - lastPunch;
    const lunchMs = parseDuration(bundle.settings.lunchDuration);
    const today = startOfLocalDay(now);
    const punchDay = startOfLocalDay(lastPunch);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (punchDay === yesterday.getTime()) {
      return { status: elapsed <= INTERJORNADA_MS ? "red" : "blue", interjornada: false };
    }
    if (punchDay === today) {
      return { status: elapsed < lunchMs ? "red" : "blue", interjornada: false };
    }
    return { status: elapsed <= INTERJORNADA_MS ? "red" : "blue", interjornada: false };
  }

  return {
    KEYS,
    WEEKDAY_LABELS,
    DEFAULT_SETTINGS,
    dayKey,
    parseDuration,
    loadBundle,
    saveSettings,
    recordPunch,
    setDayPunches,
    timeValue,
    timestampOnDay,
    normalizeClockText,
    applyClockInput,
    dayBalance,
    interjornadaViolation,
    punchStatus,
    msToSignedHm,
    msToHm,
    normalizeSettings,
  };
})();

if (typeof module !== "undefined") module.exports = ApdataPonto;