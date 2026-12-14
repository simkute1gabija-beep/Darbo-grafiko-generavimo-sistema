(() => {
  const monthInput = document.getElementById("leadershipMonth");
  const bulkForm = document.getElementById("leadershipBulkForm");
  const dayForm = document.getElementById("leadershipDayForm");
  const message = document.getElementById("leadershipWorkMessage");
  const list = document.getElementById("leadershipWorkList");
  const dayOff = document.getElementById("leadershipDayOff");
  const from = document.getElementById("leadershipDayFrom");
  const to = document.getElementById("leadershipDayTo");
  const today = new Date();
  monthInput.value = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0");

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

  async function loadWork() {
    const result = await request("/api/availability?month=" + encodeURIComponent(monthInput.value));
    document.getElementById("leadershipWorkInfo").textContent =
      result.employeeName + ", etatas: " + Number(result.employmentFraction);
    list.replaceChildren();
    for (const entry of result.entries) {
      const item = document.createElement("li");
      const time = entry.availableFrom && entry.availableTo
        ? entry.availableFrom + "–" + entry.availableTo : "Parduotuvės darbo laikas";
      item.textContent = entry.date + ": " + (Number(entry.dayOff) === 1 ? "Nedirbu" : time);
      list.appendChild(item);
    }
    if (!result.entries.length) {
      const item = document.createElement("li");
      item.textContent = "Įrašų dar nėra. Kol laikas neišsaugotas, tavo fiksuotos pamainos nebus įtrauktos.";
      list.appendChild(item);
    }
  }

  function setBusy(busy) {
    document.getElementById("saveLeadershipMonth").disabled = busy;
    document.getElementById("saveLeadershipDay").disabled = busy;
    monthInput.disabled = busy;
  }

  bulkForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!monthInput.reportValidity()) return;
    setBusy(true);
    message.textContent = "Saugoma…";
    try {
      const result = await request("/api/leadership/availability", "POST", {
        month: monthInput.value,
        from: document.getElementById("leadershipFrom").value,
        to: document.getElementById("leadershipTo").value,
      });
      message.textContent = result.message;
      await loadWork();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      setBusy(false);
    }
  });

  dayOff.addEventListener("change", () => {
    from.disabled = dayOff.checked;
    to.disabled = dayOff.checked;
    from.required = !dayOff.checked;
    to.required = !dayOff.checked;
  });

  dayForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const date = document.getElementById("leadershipDate").value;
    const weekday = new Date(date + "T00:00:00Z").getUTCDay();
    if (weekday === 0 || weekday === 6) {
      message.textContent = "Pagal prototipo taisyklę vadovų fiksuotos pamainos taikomos tik I–V.";
      return;
    }
    setBusy(true);
    message.textContent = "Saugoma…";
    try {
      const result = await request("/api/availability", "POST", {
        date, from: from.value, to: to.value, dayOff: dayOff.checked,
      });
      monthInput.value = date.slice(0, 7);
      message.textContent = result.message;
      await loadWork();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      setBusy(false);
    }
  });
  monthInput.addEventListener("change", () => {
    message.textContent = "";
    loadWork().catch((error) => { message.textContent = error.message; });
  });
  loadWork().catch((error) => { message.textContent = error.message; });
})();
