(() => {
  const calendar = document.getElementById("calendar");
  const monthTitle = document.getElementById("monthTitle");
  const status = document.getElementById("scheduleStatus");
  const monthlyHoursSection = document.getElementById("monthlyHoursSection");
  const monthlyHoursBody = document.getElementById("monthlyHoursBody");
  const generateButton = document.getElementById("generate");
  const publishButton = document.getElementById("publishSchedule");
  const previousButton = document.getElementById("previous");
  const nextButton = document.getElementById("next");
  const intervalsBody = document.getElementById("scheduleIntervalsBody");
  const addIntervalButton = document.getElementById("addScheduleInterval");
  const hoursLabel = document.getElementById("intervalsStoreHours");
  const today = new Date();
  let visibleMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  let shifts = [];
  let coverage = [];
  let savedSchedule = null;
  let store = null;
  let busy = false;

      function renderCalendar() {
        calendar.replaceChildren();

        const year = visibleMonth.getFullYear();
        const month = visibleMonth.getMonth();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const monthText = String(month + 1).padStart(2, "0");

        monthTitle.textContent = visibleMonth.toLocaleDateString("lt-LT", {
          year: "numeric",
          month: "long",
        });

        for (const name of ["Pr", "An", "Tr", "Kt", "Pn", "Št", "Sk"]) {
          const label = document.createElement("div");
          label.className = "weekday";
          label.textContent = name;
          calendar.append(label);
        }

        // getDay() sekmadieniui duoda 0. Ši formulė padeda savaitę pradėti nuo pirmadienio.
        const emptyCells = (visibleMonth.getDay() + 6) % 7;

        for (let i = 0; i < emptyCells; i++) {
          const cell = document.createElement("div");
          cell.className = "day empty";
          calendar.append(cell);
        }

        for (let day = 1; day <= daysInMonth; day++) {
          const dayText = String(day).padStart(2, "0");
          const date = `${year}-${monthText}-${dayText}`;

          const cell = document.createElement("div");
          cell.className = "day";

          const dayNumber = document.createElement("div");
          dayNumber.className = "day-number";
          dayNumber.textContent = day;
          cell.append(dayNumber);

          // Prie langelio pridedame visas pamainas, kurių data sutampa.
          for (const shift of shifts) {
            if (shift.date === date) {
              const item = document.createElement("div");
              item.className = "shift";
              item.textContent = `${shift.start}–${shift.end} ${shift.name}`;
              if (shift.breakStart && shift.breakEnd) {
  item.textContent +=
    ` · Pertrauka ${shift.breakStart}–${shift.breakEnd}`;
}
              cell.append(item);
            }
          }

          for (const interval of coverage) {
            if (interval.date === date && interval.missingEmployees > 0) {
              const item = document.createElement("div");
              item.className = "shift shortage";
              item.textContent = `${interval.start}–${interval.end} · Trūksta ${interval.missingEmployees}`;
              cell.append(item);
            }
          }

          calendar.append(cell);
        }

        // Užpildome likusius paskutinės savaitės langelius.
        const trailingCells = (7 - ((emptyCells + daysInMonth) % 7)) % 7;

        for (let i = 0; i < trailingCells; i++) {
          const cell = document.createElement("div");
          cell.className = "day empty";
          calendar.append(cell);
        }
      }
      function formatHours(minutes) {
        const hours = Math.floor(minutes / 60);
        const rest = minutes % 60;
        return rest ? `${hours} val. ${rest} min.` : `${hours} val.`;
      }

      function renderMonthlyHours(employees) {
        monthlyHoursBody.replaceChildren();

        for (const employee of employees) {
          const difference = employee.differenceMinutes;
          let status = "Atitinka normą";

          if (difference < 0) {
            status = `Trūksta ${formatHours(-difference)}`;
          } else if (difference > 0) {
            status = `Viršija ${formatHours(difference)}`;
          }

          const row = monthlyHoursBody.insertRow();
          for (const value of [
            employee.name,
            employee.employmentFraction.toLocaleString("lt-LT"),
            formatHours(employee.targetMinutes),
            formatHours(employee.assignedMinutes),
            status,
          ]) {
            row.insertCell().textContent = value;
          }
        }

        monthlyHoursSection.hidden = false;
      }




  function monthKey() {
    return visibleMonth.getFullYear() + "-" + String(visibleMonth.getMonth() + 1).padStart(2, "0");
  }

  function updateButtons() {
    const configured = Boolean(store?.openingTime && store?.closingTime);
    generateButton.disabled = busy || !configured;
    previousButton.disabled = busy;
    nextButton.disabled = busy;
    addIntervalButton.disabled = busy || !configured || intervalsBody.children.length >= 24;
    const matchesHours = savedSchedule?.openingTime === store?.openingTime && savedSchedule?.closingTime === store?.closingTime;
    publishButton.disabled = busy || !savedSchedule || savedSchedule.status !== "DRAFT" || !matchesHours;
    for (const input of intervalsBody.querySelectorAll("input")) input.disabled = busy;
    for (const button of intervalsBody.querySelectorAll("button")) button.disabled = busy || intervalsBody.children.length <= 1;
  }

  async function request(url, method = "GET", data) {
    const token = sessionStorage.getItem("token");
    if (!token) {
      window.location.replace("/login.html");
      throw new Error("Pirmiausia prisijunk.");
    }
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: data ? JSON.stringify(data) : undefined,
    });
    if (response.status === 401) {
      sessionStorage.removeItem("token");
      window.location.replace("/login.html");
      throw new Error("Prisijunk iš naujo.");
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Nepavyko atlikti veiksmo.");
    return result;
  }

  function clearSchedule() {
    savedSchedule = null;
    shifts = [];
    coverage = [];
    monthlyHoursSection.hidden = true;
    renderCalendar();
  }

  function changedIntervals() {
    if (busy) return;
    clearSchedule();
    status.textContent = "Intervalai pakeisti. Sugeneruok grafiką iš naujo.";
    updateButtons();
  }

  function addIntervalRow(interval = {}) {
    const row = document.createElement("tr");
    for (const field of ["start", "end", "required"]) {
      const cell = document.createElement("td");
      const input = document.createElement("input");
      input.dataset.field = field;
      input.type = field === "required" ? "number" : "time";
      input.required = true;
      input.setAttribute("aria-label", field === "start" ? "Nuo" : field === "end" ? "Iki" : "Darbuotojų skaičius");
      if (field === "required") {
        input.min = "0";
        input.step = "1";
      } else {
        if (store?.openingTime) input.min = store.openingTime;
        if (store?.closingTime) input.max = store.closingTime;
      }
      input.value = interval[field] ?? "";
      input.addEventListener("input", changedIntervals);
      cell.appendChild(input);
      row.appendChild(cell);
    }
    const cell = document.createElement("td");
    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.textContent = "Pašalinti";
    removeButton.onclick = () => {
      if (busy || intervalsBody.children.length <= 1) return;
      row.remove();
      changedIntervals();
    };
    cell.appendChild(removeButton);
    row.appendChild(cell);
    intervalsBody.appendChild(row);
  }

  function renderIntervals(intervals) {
    intervalsBody.replaceChildren();
    if (intervals.length) {
      for (const interval of intervals) addIntervalRow(interval);
    } else {
      addIntervalRow({ start: store?.openingTime || "", end: store?.closingTime || "" });
    }
    updateButtons();
  }

  function showSchedule(result) {
    savedSchedule = result;
    shifts = result.shifts;
    coverage = result.schedule;
    renderCalendar();
    renderMonthlyHours(result.monthlyHours);
    renderIntervals(result.intervals);
    status.textContent = result.status === "PUBLISHED"
      ? "Grafikas paskelbtas darbuotojams."
      : "Juodraštis išsaugotas. Darbuotojai jį matys tik paskelbus.";
    if (coverage.some((interval) => interval.missingEmployees > 0)) {
      status.textContent += " Kalendoriuje pažymėti nepadengti intervalai.";
    }
    if (result.openingTime !== store.openingTime || result.closingTime !== store.closingTime) {
      status.textContent += " Parduotuvės darbo laikas pasikeitė – prieš generuodamas atnaujink intervalus.";
    }
  }

  async function loadMonth() {
    if (busy) return;
    clearSchedule();
    busy = true;
    updateButtons();
    status.textContent = "Įkeliamas grafikas…";
    try {
      const [settings, result] = await Promise.all([
        request("/api/store-settings"),
        request("/api/schedule?month=" + encodeURIComponent(monthKey())),
      ]);
      store = settings.store;
      hoursLabel.textContent = store.openingTime && store.closingTime
        ? store.name + ": " + store.openingTime + "–" + store.closingTime
        : "Pirmiausia viršuje nustatyk parduotuvės darbo laiką.";
      if (result.found) showSchedule(result);
      else {
        renderIntervals([]);
        status.textContent = "Šiai parduotuvei ir mėnesiui išsaugoto grafiko dar nėra.";
      }
    } catch (error) {
      console.error(error);
      status.textContent = error.message;
    } finally {
      busy = false;
      updateButtons();
    }
  }

  function changeMonth(offset) {
    if (busy) return;
    const date = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + offset, 1);
    if (date.getFullYear() < 1000 || date.getFullYear() > 9999) return;
    visibleMonth = date;
    loadMonth();
  }
  previousButton.onclick = () => changeMonth(-1);
  nextButton.onclick = () => changeMonth(1);

  addIntervalButton.onclick = () => {
    if (busy || intervalsBody.children.length >= 24) return;
    addIntervalRow();
    changedIntervals();
  };

  generateButton.onclick = async () => {
    if (busy) return;
    const intervals = [];
    for (const row of intervalsBody.children) {
      const start = row.querySelector('[data-field="start"]');
      const end = row.querySelector('[data-field="end"]');
      const required = row.querySelector('[data-field="required"]');
      if (!start.reportValidity() || !end.reportValidity() || !required.reportValidity()) return;
      intervals.push({ start: start.value, end: end.value, required: Number(required.value) });
    }
    clearSchedule();
    busy = true;
    updateButtons();
    status.textContent = "Generuojamas ir išsaugomas juodraštis…";
    try {
      showSchedule(await request("/api/schedule/generate", "POST", { month: monthKey(), intervals }));
    } catch (error) {
      console.error(error);
      status.textContent = error.message;
    } finally {
      busy = false;
      updateButtons();
    }
  };

  publishButton.onclick = async () => {
    if (busy || !savedSchedule || savedSchedule.status !== "DRAFT") return;
    busy = true;
    updateButtons();
    status.textContent = "Skelbiamas grafikas…";
    try {
      const result = await request(`/api/schedules/${savedSchedule.scheduleId}/publish`, "POST", {});
      savedSchedule.status = result.status;
      status.textContent = result.message;
    } catch (error) {
      console.error(error);
      status.textContent = error.message;
    } finally {
      busy = false;
      updateButtons();
    }
  };

  window.addEventListener("store-hours-updated", () => {
    if (!busy) loadMonth();
  });
  loadMonth();
})();
