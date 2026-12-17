function classify(row, delta) {
  if (row.threshold == null || row.score == null) return "warmup";
  return row.score < row.threshold + delta ? "alert" : "normal";
}

function monitorMetrics(rows, shift) {
  let tp=0, fp=0, fn=0, count=0;
  const latency=[];
  for (const row of rows) {
    const decision=classify(row, shift);
    if (decision === "warmup") continue;
    if (Number.isFinite(row.latency_ms) && row.latency_ms>=0) latency.push(row.latency_ms);
    if (typeof row.injected !== "boolean") continue;
    count++;
    if (decision === "alert") row.injected ? tp++ : fp++;
    else if (row.injected) fn++;
  }
  latency.sort((a,b)=>a-b);
  return {tp,fp,fn,count,precision:tp+fp?tp/(tp+fp):null,recall:tp+fn?tp/(tp+fn):null,
    p95:latency[Math.ceil(.95*latency.length)-1] ?? null};
}

if (typeof document !== "undefined") {
  const $ = id => document.getElementById(id);
  const source = document.documentElement.dataset.source;
  const replay = source === "sample.json";
  const decimal = (n, digits = 3) => n.toFixed(digits).replace(".", ",");
  const amount = new Intl.NumberFormat("ru-RU", {minimumFractionDigits:2, maximumFractionDigits:2});
  const names = {normal:"Обычная", alert:"Проверка", warmup:"Обучение"};
  let data = [], sample = [], timer, request, paused = false, flagged = false, selected;
  const delta = () => Number($("delta").value) / 1000;
  const status = row => classify(row,delta());

  function chart() {
    const plot = $("plot");
    const width = Math.max(plot.clientWidth,240);
    const y = n => 12 - n * 138;
    const x = i => 49 + (width-58) * (i + .5) / data.length;
    let svg = '<svg aria-hidden="true" height="174" viewBox="0 0 ' + width + ' 174">';
    for (const tick of [0,-.25,-.5,-.75,-1]) {
      svg += '<path d="M47 ' + y(tick) + 'H' + width + '" stroke="#343b41"/>' +
        '<text x="0" y="' + (y(tick)+4) + '" fill="#a9b5be" font-size="12">' + decimal(tick,2) + '</text>';
    }
    const scored = data.map((r,i) => ({r,i})).filter(({r}) => status(r) !== "warmup");
    if (scored.length) {
      const points = scored.map(({r,i}) => x(i) + "," + y(r.threshold + delta()));
      svg += '<polyline points="' + points.join(" ") + '" fill="none" stroke="#ffb088" stroke-dasharray="6 4"/>';
      for (const {r,i} of scored) {
        const pos = 'translate(' + x(i) + ' ' + y(r.score) + ')';
        svg += status(r) === "alert"
          ? '<path transform="' + pos + '" d="M-5 0L0 -5L5 0L0 5Z" fill="#ffb088"/>'
          : '<circle transform="' + pos + '" r="2.8" fill="#95f2c7"/>';
        if (r.id === selected) svg += '<circle transform="' + pos + '" r="8" fill="none" stroke="white"/>';
      }
    } else {
      svg += '<text x="56" y="69" fill="#a9b5be" font-size="13">Ожидание оценок</text>';
    }
    plot.innerHTML = svg + "</svg>";
  }

  function detail(row) {
    const pane = $("detail");
    pane.replaceChildren();
    function line(tag, text, cls="") {
      const el = document.createElement(tag);
      el.textContent = text;
      el.className = cls;
      pane.append(el);
    }
    if (!row) return line("p","Выбери операцию из таблицы.");
    const label = status(row);
    line("small","#" + row.id + " · " + row.location + " · " + names[label],label === "alert" ? "warn" : "accent");
    line("h3",amount.format(row.amount) + " у. е.");
    if (label === "warmup") return line("p","Пока модель обучается, оценка и решение отсутствуют.");
    line("p","Оценка " + decimal(row.score,5) + (label === "alert" ? " ниже порога " : " не ниже порога ") + decimal(row.threshold + delta(),5) + ".");
    line("small","Исходное решение · " + names[classify(row,0)]);
    if (typeof row.injected === "boolean") line("p",row.injected ? "Метка генератора · внесено изменение" : "Метка генератора · без изменения");
    if (Number.isFinite(row.latency_ms)) line("small",(replay ? "Учебная задержка" : "До оценки") + " · " + row.latency_ms + " мс");
    if (delta()) line("p",label !== classify(row,0) ? "При новом пороге решение изменилось." : "При новом пороге решение прежнее.");
  }

  function render() {
    const alerts = data.filter(row => status(row) === "alert");
    const scored = data.filter(row => status(row) !== "warmup");
    const shown = (flagged ? alerts : data).slice().reverse();
    let row = shown.find(r => r.id === selected) || alerts.at(-1) || shown[0];
    selected = row?.id;
    $("range").textContent = data.length ? "#" + data[0].id + " — #" + data.at(-1).id : "Пока нет событий";
    $("total").textContent = data.length;
    $("alerts").textContent = scored.length ? alerts.length : "—";
    const metrics = monitorMetrics(scored,delta());
    for (const key of ["precision","recall"]) $(key).textContent =
      metrics[key] == null ? "—" : decimal(metrics[key]*100,1) + "%";
    $("p95").textContent = metrics.p95 ?? "—";
    $("quality").textContent = metrics.count ? "С меткой " + metrics.count + " · Найдено изменений " +
      metrics.tp + " · Ложных сигналов " + metrics.fp + " · Пропущено " + metrics.fn : "Нет оценённых событий с меткой.";
    $("timing").textContent = "p95 — время от создания до оценки, в которое укладывается 95% оценённых событий с известной задержкой. " +
      (replay ? "Задержки в примере смоделированы." : "Важно синхронизировать часы генератора и детектора. Записи с отрицательным временем исключены.");
    $("rate").textContent = scored.length ? decimal(100 * alerts.length / scored.length,1) + "%" : "—";
    $("offset").textContent = (delta()>0?"+":"") + decimal(delta());
    $("base").textContent = scored.length ? "Порог последней оценки " + decimal(scored.at(-1).threshold + delta()) +
      " · доля среди " + scored.length + " оценённых · сдвиг действует только на экране" : "Ждём первую обученную модель.";
    $("rows").replaceChildren();
    $("empty").hidden = !!shown.length;
    for (const r of shown) {
      const tr = $("rows").insertRow();
      const btn = document.createElement("button");
      btn.textContent = "#" + r.id;
      if (r.id === selected) tr.className = "active";
      tr.insertCell().append(btn);
      tr.insertCell().textContent = r.location;
      tr.insertCell().textContent = amount.format(r.amount);
      tr.insertCell().textContent = r.score == null ? "—" : decimal(r.score);
      const signal = tr.insertCell();
      signal.textContent = names[status(r)];
      if (status(r) === "alert") signal.className = "warn";
      btn.onfocus = () => { if (!paused) pause(true); };
      tr.onclick = () => {
        pause(true);
        selected = r.id;
        for (const item of $("rows").rows) item.className = item === tr ? "active" : "";
        detail(r);
        chart();
      };
    }
    detail(row);
    chart();
  }

  function pause(stop) {
    paused = stop;
    clearTimeout(timer);
    request?.abort();
    $("pause").textContent = stop ? "Продолжить" : "Пауза";
    if (!stop) tick();
  }
  async function tick() {
    if (paused) return;
    if (replay && sample.length && data.length === sample.length) {
      pause(true);
      $("pause").textContent = "Повторить";
      return;
    }
    const current = request = new AbortController();
    const timeout = setTimeout(() => current.abort("timeout"),8000);
    try {
      if (!replay || !sample.length) {
        const response = await fetch(source,{cache:"no-store",signal:current.signal});
        if (!response.ok) throw new Error("HTTP " + response.status);
        const batch = await response.json();
        if (current !== request || paused) return;
        if (!Array.isArray(batch) || (replay && !batch.length)) throw new Error("Missing stream");
        if (replay) sample = batch;
        data = replay ? sample.slice(0,60) : batch;
      } else {
        data = sample.slice(0,data.length + 1);
      }
      $("error").hidden = true;
      $("pause").disabled = false;
      $("finish").disabled = !sample.length || data.length === sample.length;
      $("mode").textContent = replay ? "Повтор 120 учебных операций · оценки Isolation Forest · задержки смоделированы" :
        "Локальный детектор · последние 120 событий · обновление каждые две секунды";
      render();
      timer = setTimeout(tick,replay ? 1000 : 2000);
    } catch (e) {
      if (paused || current !== request) return;
      $("error").hidden = false;
      $("mode").textContent = data.length ? "Сохранён последний снимок" : "Нет данных";
      $("error").textContent = "Не удалось обновить поток. Повтор через пять секунд.";
      timer = setTimeout(tick,5000);
    } finally {
      clearTimeout(timeout);
    }
  }
  $("pause").onclick = () => {
    if (paused && replay && data.length === sample.length) { data = []; selected = undefined; }
    pause(!paused);
  };
  $("restart").hidden = !replay;
  $("finish").hidden = !replay;
  $("finish").onclick = () => {
    pause(true);
    data = sample.slice();
    $("pause").textContent = "Повторить";
    $("finish").disabled = true;
    render();
  };
  $("restart").onclick = () => { data = []; selected = undefined; pause(false); };
  for (const id of ["all","flagged"]) $(id).onclick = () => {
    flagged = id === "flagged";
    $("all").setAttribute("aria-pressed",!flagged);
    $("flagged").setAttribute("aria-pressed",flagged);
    render();
  };
  $("delta").oninput = render;
  $("reset").onclick = () => { $("delta").value = 0; render(); };
  window.addEventListener("resize",chart);
  tick();
}
