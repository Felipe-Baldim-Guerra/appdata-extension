const SETTINGS = {
  startOfWorkDay: "08:00",
  lunchDuration: "01:00",
  endOfWorkDay: "17:00",
  weekdays: [1, 2, 3, 4, 5, 6],
};

function formatElapsed(milliseconds) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

function buildWidget(clockParagraph, captionParagraph) {
  const widget = document.createElement("div");
  widget.setAttribute("data-apdata-ponto-elapsed", "");
  widget.className = "apdata-ponto-elapsed";

  const time = document.createElement("p");
  const clock = document.createElement("span");
  clock.className = "apdata-ponto-elapsed__clock";
  const dot = document.createElement("span");
  dot.className = "apdata-ponto-elapsed__dot";
  dot.setAttribute("aria-hidden", "true");
  const digits = document.createElement("span");
  digits.className = "apdata-ponto-elapsed__digits";
  const balance = document.createElement("span");
  balance.className = "apdata-ponto-elapsed__balance";
  balance.hidden = true;

  clock.append(dot, digits, balance);
  time.className = `${clockParagraph.className} apdata-ponto-elapsed__time`;
  time.append(clock);

  const label = document.createElement("p");
  label.className = `${captionParagraph.className} apdata-ponto-elapsed__label`;
  label.textContent = "Tempo desde a última marcação";

  const warning = document.createElement("p");
  warning.className = "apdata-ponto-elapsed__warning";
  warning.hidden = true;
  warning.textContent = "Interjornada inferior à 11 horas!";

  widget.append(time, label, warning);
  return { widget, digits, dot, balance, warning };
}

function renderWidget(parts, bundle, now) {
  const { digits, dot, balance, warning, widget } = parts;
  const lastPunch = bundle.lastPunch;
  const { status, interjornada } = ApdataPonto.punchStatus(bundle, now);
  const balanceMs = ApdataPonto.dayBalance(bundle, now);

  if (!Number.isFinite(lastPunch)) {
    digits.textContent = "—";
    dot.removeAttribute("data-status");
    balance.hidden = true;
    warning.hidden = true;
    return widget;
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

  return widget;
}

function at(year, month, day, hour, minute, second = 0) {
  return new Date(year, month, day, hour, minute, second).getTime();
}

function punchesSameDay(now, times) {
  const date = new Date(now);
  const y = date.getFullYear();
  const m = date.getMonth();
  const d = date.getDate();
  return times.map(([h, min, sec]) => at(y, m, d, h, min, sec));
}

function scenarios() {
  const tuesday1700 = at(2026, 10, 24, 17, 0, 0);
  const key = ApdataPonto.dayKey(tuesday1700);

  const fullDayPunches = punchesSameDay(tuesday1700, [
    [8, 0, 0],
    [12, 0, 0],
    [13, 0, 0],
    [17, 15, 0],
  ]);

  const shortDayPunches = punchesSameDay(tuesday1700, [
    [8, 0, 0],
    [12, 0, 0],
    [13, 0, 0],
    [16, 0, 0],
  ]);

  const yesterdayLate = at(2026, 10, 23, 18, 30, 0);
  const todayEarly = at(2026, 10, 24, 6, 30, 0);
  const yesterdayVeryLate = at(2026, 10, 23, 19, 0, 0);
  const todayLateEnough = at(2026, 10, 24, 7, 0, 0);

  return [
    {
      title: "Sem marcação",
      description: "Primeira vez no navegador — ainda não há última marcação salva.",
      now: tuesday1700,
      bundle: { settings: SETTINGS, dayPunches: {}, lastPunch: null },
    },
    {
      title: "Vermelho (mesmo dia)",
      description: "Última marcação há 35 min; abaixo da duração do almoço (01:00).",
      now: at(2026, 10, 24, 12, 35, 0),
      bundle: {
        settings: SETTINGS,
        dayPunches: { [ApdataPonto.dayKey(at(2026, 10, 24, 12, 0, 0))]: [at(2026, 10, 24, 12, 0, 0)] },
        lastPunch: at(2026, 10, 24, 12, 0, 0),
      },
    },
    {
      title: "Azul (mesmo dia)",
      description: "Última marcação há 1h30; acima da duração do almoço.",
      now: at(2026, 10, 24, 14, 30, 0),
      bundle: {
        settings: SETTINGS,
        dayPunches: { [ApdataPonto.dayKey(at(2026, 10, 24, 13, 0, 0))]: [at(2026, 10, 24, 13, 0, 0)] },
        lastPunch: at(2026, 10, 24, 13, 0, 0),
      },
    },
    {
      title: "Vermelho (marcação de ontem)",
      description: "Última batida ontem; intervalo de 9h até agora (≤ 11h).",
      now: at(2026, 10, 24, 8, 0, 0),
      bundle: {
        settings: SETTINGS,
        dayPunches: { "2026-11-23": [at(2026, 10, 23, 17, 0, 0)] },
        lastPunch: at(2026, 10, 23, 17, 0, 0),
      },
    },
    {
      title: "Azul (marcação de ontem)",
      description: "Última batida ontem; intervalo de 12h (> 11h).",
      now: at(2026, 10, 24, 8, 0, 0),
      bundle: {
        settings: SETTINGS,
        dayPunches: { "2026-11-23": [at(2026, 10, 22, 20, 0, 0)] },
        lastPunch: at(2026, 10, 22, 20, 0, 0),
      },
    },
    {
      title: "Interjornada irregular",
      description: "Saída após horário (18:30) ontem; entrada hoje 06:30 (< 11h).",
      now: todayEarly,
      bundle: {
        settings: SETTINGS,
        dayPunches: {
          "2026-11-23": [yesterdayLate],
          [ApdataPonto.dayKey(todayEarly)]: [todayEarly],
        },
        lastPunch: todayEarly,
      },
    },
    {
      title: "Interjornada OK",
      description: "Saída após horário ontem 19:00; entrada hoje 07:00 (≥ 11h). Sem alerta.",
      now: todayLateEnough,
      bundle: {
        settings: SETTINGS,
        dayPunches: {
          "2026-11-23": [yesterdayVeryLate],
          [ApdataPonto.dayKey(todayLateEnough)]: [todayLateEnough],
        },
        lastPunch: todayLateEnough,
      },
    },
    {
      title: "Saldo positivo",
      description: "Quatro marcações; 15 min a mais que a jornada líquida esperada.",
      now: tuesday1700,
      bundle: {
        settings: SETTINGS,
        dayPunches: { [key]: fullDayPunches },
        lastPunch: fullDayPunches[3],
      },
    },
    {
      title: "Saldo negativo",
      description: "Quatro marcações; saída às 16:00 — 1h abaixo da meta do dia.",
      now: at(2026, 10, 24, 16, 5, 0),
      bundle: {
        settings: SETTINGS,
        dayPunches: { [key]: shortDayPunches },
        lastPunch: shortDayPunches[3],
      },
    },
    {
      title: "Interjornada + saldo",
      description: "Saída tarde ontem, entrada hoje 05:30, quatro batidas e saldo negativo.",
      now: at(2026, 10, 24, 14, 5, 0),
      bundle: (() => {
        const punches = punchesSameDay(at(2026, 10, 24, 14, 5, 0), [
          [5, 30, 0],
          [8, 0, 0],
          [9, 0, 0],
          [14, 0, 0],
        ]);
        return {
          settings: SETTINGS,
          dayPunches: {
            "2026-11-23": [yesterdayVeryLate],
            [key]: punches,
          },
          lastPunch: punches[3],
        };
      })(),
    },
  ];
}

function buildDialog(bundle, now) {
  const paper = document.createElement("article");
  paper.className = "dialog-paper";
  paper.setAttribute("role", "dialog");

  const title = document.createElement("h2");
  title.textContent = "Marcação de ponto";

  const clockBlock = document.createElement("div");
  clockBlock.className = "clock-block";

  const serverClock = document.createElement("p");
  serverClock.className =
    "MuiTypography-root MuiTypography-headingLg MuiTypography-alignCenter ApText";
  const serverDate = new Date(now);
  serverClock.textContent = [
    serverDate.getHours(),
    serverDate.getMinutes(),
    serverDate.getSeconds(),
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");

  const serverLabel = document.createElement("p");
  serverLabel.className = "MuiTypography-root MuiTypography-bodySm MuiTypography-alignCenter ApText";
  serverLabel.textContent = "Horário do relógio de ponto";

  const parts = buildWidget(serverClock, serverLabel);
  renderWidget(parts, bundle, now);
  clockBlock.append(parts.widget, serverClock, serverLabel);

  const fieldLabel = document.createElement("p");
  fieldLabel.className = "field-label";
  fieldLabel.textContent = "Selecione um relógio ou fuso";

  const select = document.createElement("div");
  select.className = "select";
  select.textContent = "Horário do relógio de ponto";

  const button = document.createElement("button");
  button.type = "button";
  button.className = "punch-btn";
  button.textContent = "Marcar ponto";

  paper.append(title, clockBlock, fieldLabel, select, button);
  return paper;
}

function mount() {
  const grid = document.getElementById("sim-grid");
  for (const scenario of scenarios()) {
    const wrap = document.createElement("section");

    const heading = document.createElement("h2");
    heading.className = "sim-item__title";
    heading.textContent = scenario.title;

    const desc = document.createElement("p");
    desc.className = "sim-item__desc";
    desc.textContent = scenario.description;

    wrap.append(heading, desc, buildDialog(scenario.bundle, scenario.now));
    grid.append(wrap);
  }
}

mount();