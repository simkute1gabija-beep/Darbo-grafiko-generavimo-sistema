(() => {
  const calendar = document.getElementById("myScheduleCalendar");
  const monthTitle = document.getElementById("myScheduleMonthTitle");
  const status = document.getElementById("myScheduleStatus");
  const summary = document.getElementById("myScheduleSummary");
  const previousButton = document.getElementById("mySchedulePrevious");
  const nextButton = document.getElementById("myScheduleNext");
  const refreshButton = document.getElementById("myScheduleRefresh");
  const today = new Date();
  let visibleMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  let shifts = [];
  const coverage = [];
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

  async function loadMySchedule() {
    if (busy) return;
    const token = sessionStorage.getItem("token");
    if (!token) {
      window.location.replace("/login.html");
      return;
    }
    busy = true;
    previousButton.disabled = true;
    nextButton.disabled = true;
    refreshButton.disabled = true;
    shifts = [];
    summary.textContent = "";
    renderCalendar();
    status.textContent = "Įkeliamas paskelbtas grafikas…";

    try {
      const month = visibleMonth.getFullYear() + "-" + String(visibleMonth.getMonth() + 1).padStart(2, "0");
      const response = await fetch("/api/my-schedule?month=" + encodeURIComponent(month), {
        headers: { Authorization: "Bearer " + token },
      });
      if (response.status === 401) {
        sessionStorage.removeItem("token");
        window.location.replace("/login.html");
        return;
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Nepavyko gauti grafiko.");
      if (!result.published) {
        status.textContent = "Šio mėnesio grafikas dar nepaskelbtas.";
        return;
      }
      shifts = result.shifts;
      renderCalendar();
      status.textContent = shifts.length
        ? "Rodomos tavo pamainos paskelbtame grafike."
        : "Grafikas paskelbtas, tačiau tau pamainų nepaskirta.";

      if (result.monthlyHours) {
        summary.textContent = "Mėnesio norma: " + formatHours(result.monthlyHours.targetMinutes)
          + ". Paskirta: " + formatHours(result.monthlyHours.assignedMinutes) + ".";
      }
    } catch (error) {
      console.error(error);
      status.textContent = error.message;
    } finally {
      busy = false;
      previousButton.disabled = false;
      nextButton.disabled = false;
      refreshButton.disabled = false;
    }
  }

  function changeMonth(offset) {
    if (busy) return;
    const date = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + offset, 1);
    if (date.getFullYear() < 1000 || date.getFullYear() > 9999) return;
    visibleMonth = date;
    loadMySchedule();
  }
  previousButton.onclick = () => changeMonth(-1);
  nextButton.onclick = () => changeMonth(1);
  refreshButton.onclick = loadMySchedule;
  loadMySchedule();
})();
