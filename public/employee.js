const message = document.getElementById("message");
const saveMessage = document.getElementById("saveMessage");
const monthInput = document.getElementById("month");
const dateInput = document.getElementById("date");
const dayOffInput = document.getElementById("dayOff");
const fromInput = document.getElementById("from");
const toInput = document.getElementById("to");
const form = document.getElementById("availabilityForm");
const button = document.getElementById("saveButton");

const today = new Date();

monthInput.value =
  today.getFullYear() +
  "-" +
  String(today.getMonth() + 1).padStart(2, "0");

function logout() {
  sessionStorage.removeItem("token");
  window.location.replace("/login.html");
}

document.getElementById("logoutButton").addEventListener("click", logout);

async function availabilityRequest(method, data) {
  const token = sessionStorage.getItem("token");

  if (!token) {
    logout();
    throw new Error("Pirmiausia prisijunk.");
  }

  let url = "/api/availability";

  if (method === "GET") {
    url += "?month=" + encodeURIComponent(monthInput.value);
  }

  const response = await fetch(url, {
    method: method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: data ? JSON.stringify(data) : undefined,
  });

  if (response.status === 401) {
    logout();
    throw new Error("Prisijunk iš naujo.");
  }

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error || "Nepavyko atlikti veiksmo.");
  }

  return result;
}

async function loadAvailability() {
  const result = await availabilityRequest("GET");

  document.getElementById("employeeInfo").textContent =
    result.employeeName +
    ", etatas: " +
    Number(result.employmentFraction);

  const list = document.getElementById("availabilityList");
  list.replaceChildren();

  if (result.entries.length === 0) {
    const item = document.createElement("li");
    item.textContent = "Šį mėnesį įrašų dar nėra.";
    list.appendChild(item);
  }

  for (const entry of result.entries) {
    const item = document.createElement("li");

    let description;

    if (Number(entry.dayOff) === 1) {
      description = "Negaliu dirbti";
    } else if (!entry.availableFrom && !entry.availableTo) {
      description = "Galiu dirbti visą darbo dieną";
    } else {
      description = entry.availableFrom + "–" + entry.availableTo;
    }

    item.textContent = entry.date + ": " + description;
    list.appendChild(item);
  }

  document.getElementById("employeeContent").hidden = false;
}

dayOffInput.addEventListener("change", () => {
  fromInput.disabled = dayOffInput.checked;
  toInput.disabled = dayOffInput.checked;
});

monthInput.addEventListener("change", async () => {
  message.textContent = "";

  try {
    await loadAvailability();
  } catch (error) {
    message.textContent = error.message;
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  saveMessage.textContent = "";
  button.disabled = true;

  try {
    const result = await availabilityRequest("POST", {
      date: dateInput.value,
      from: fromInput.value,
      to: toInput.value,
      dayOff: dayOffInput.checked,
    });

    saveMessage.textContent = result.message;

    monthInput.value = dateInput.value.slice(0, 7);

    await loadAvailability();
  } catch (error) {
    saveMessage.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

loadAvailability().catch((error) => {
  message.textContent = error.message;
});