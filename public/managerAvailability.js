const availabilityMonthInput =
  document.getElementById("availabilityMonth");

const teamAvailabilityMessage =
  document.getElementById("teamAvailabilityMessage");

const teamAvailabilityBody =
  document.getElementById("teamAvailabilityBody");

const refreshAvailabilityButton =
  document.getElementById("refreshAvailabilityButton");

const availabilityToday = new Date();

availabilityMonthInput.value =
  availabilityToday.getFullYear() +
  "-" +
  String(availabilityToday.getMonth() + 1).padStart(2, "0");

async function loadTeamAvailability() {
  teamAvailabilityMessage.textContent = "";
  teamAvailabilityBody.replaceChildren();

  if (!availabilityMonthInput.value) {
    teamAvailabilityMessage.textContent = "Pasirink mėnesį.";
    return;
  }

  const token = sessionStorage.getItem("token");

  if (!token) {
    window.location.replace("/login.html");
    return;
  }

  refreshAvailabilityButton.disabled = true;

  try {
    const response = await fetch(
      "/api/manager/availability?month=" +
        encodeURIComponent(availabilityMonthInput.value),
      {
        headers: {
          Authorization: "Bearer " + token,
        },
      },
    );

    if (response.status === 401) {
      sessionStorage.removeItem("token");
      window.location.replace("/login.html");
      return;
    }

    const result = await response.json();

    if (!response.ok) {
      teamAvailabilityMessage.textContent = result.error;
      return;
    }

    if (result.entries.length === 0) {
      teamAvailabilityMessage.textContent =
        "Šį mėnesį darbuotojų išsaugotų įrašų nėra.";
      return;
    }

    for (const entry of result.entries) {
      const row = document.createElement("tr");

      const dateCell = document.createElement("td");
      dateCell.textContent = entry.date;

      const nameCell = document.createElement("td");
      nameCell.textContent = entry.employeeName;

      const availabilityCell = document.createElement("td");

      if (Number(entry.dayOff) === 1) {
        availabilityCell.textContent = "Negali dirbti";
      } else if (!entry.availableFrom && !entry.availableTo) {
        availabilityCell.textContent = "Gali dirbti visą darbo dieną";
      } else {
        availabilityCell.textContent =
          entry.availableFrom + "–" + entry.availableTo;
      }

      row.appendChild(dateCell);
      row.appendChild(nameCell);
      row.appendChild(availabilityCell);

      teamAvailabilityBody.appendChild(row);
    }
  } catch (error) {
    console.error(error);

    teamAvailabilityMessage.textContent =
      "Nepavyko gauti prieinamumo. Patikrink serverį.";
  } finally {
    refreshAvailabilityButton.disabled = false;
  }
}

availabilityMonthInput.addEventListener(
  "change",
  loadTeamAvailability,
);

refreshAvailabilityButton.addEventListener(
  "click",
  loadTeamAvailability,
);

loadTeamAvailability();