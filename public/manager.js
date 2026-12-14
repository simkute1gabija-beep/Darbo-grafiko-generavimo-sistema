const message = document.getElementById("message");
const employeeMessage = document.getElementById("employeeMessage");
const employeeForm = document.getElementById("employeeForm");
const button = document.getElementById("createEmployeeButton");

function logout() {
  sessionStorage.removeItem("token");
  window.location.replace("/login.html");
}
document.getElementById("logoutButton").addEventListener("click", logout);

async function employeesRequest(
  method,
  data,
  requestUrl = "/api/employees",
) {
  const token = sessionStorage.getItem("token");
  if (!token) { logout(); throw new Error("Pirmiausia prisijunk."); }
  const response = await fetch(requestUrl, {
    method,
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
    body: data ? JSON.stringify(data) : undefined,
  });
  if (response.status === 401) { logout(); throw new Error("Prisijunk iš naujo."); }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Nepavyko atlikti veiksmo.");
  return result;
}

async function loadEmployees() {
  const result = await employeesRequest("GET");
  const deputy = result.role === "DEPUTY_MANAGER";
  document.querySelector("h1").textContent = deputy ? "Pavaduotojo puslapis" : "Vadovo puslapis";
  document.title = deputy ? "Pavaduotojo puslapis" : "Vadovo puslapis";
  document.getElementById("managerName").textContent = (deputy ? "Pavaduotojas: " : "Vadovas: ") + result.managerName;

  const list = document.getElementById("employeeList");
  list.replaceChildren();
  if (!result.employees.length) {
    const item = document.createElement("li");
    item.textContent = "Darbuotojų dar nėra.";
    list.appendChild(item);
  }
  for (const employee of result.employees) {
  const item = document.createElement("li");

  const name = document.createElement("span");
  name.textContent =
    employee.name + " – " + employee.username + ". Etatas: ";

  const select = document.createElement("select");
  select.setAttribute("aria-label", employee.name + " etatas");

  for (const fraction of [1, 0.75, 0.5, 0.25]) {
    select.add(
      new Option(
        fraction.toLocaleString("lt-LT"),
        String(fraction),
      ),
    );
  }

  select.value = String(Number(employee.employment_fraction));

  const saveButton = document.createElement("button");
  saveButton.type = "button";
  saveButton.textContent = "Išsaugoti";

  const resultMessage = document.createElement("span");
  resultMessage.setAttribute("role", "status");

  saveButton.addEventListener("click", async () => {
    saveButton.disabled = true;
    select.disabled = true;
    resultMessage.textContent = " Saugoma…";

    try {
      const saved = await employeesRequest(
        "PATCH",
        {
          employmentFraction: Number(select.value),
        },
        "/api/employees/" + employee.id + "/employment",
      );

      select.value = String(saved.employmentFraction);
      resultMessage.textContent = " " + saved.message;
    } catch (error) {
      resultMessage.textContent = " " + error.message;
    } finally {
      saveButton.disabled = false;
      select.disabled = false;
    }
  });

  item.append(name, select, " ", saveButton, resultMessage);
  list.appendChild(item);
}
  document.getElementById("managerContent").hidden = false;
}

employeeForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  employeeMessage.textContent = "";
  button.disabled = true;
  try {
    const result = await employeesRequest("POST", {
      name: document.getElementById("employeeName").value,
      username: document.getElementById("employeeUsername").value,
      password: document.getElementById("employeePassword").value,
      employmentFraction: Number(document.getElementById("employmentFraction").value),
    });
    employeeMessage.textContent = result.message;
    employeeForm.reset();
    await loadEmployees();
  } catch (error) {
    employeeMessage.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

loadEmployees().catch((error) => { message.textContent = error.message; });
