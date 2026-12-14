// Puslapio elementai.
const message = document.getElementById("message");
const managerMessage = document.getElementById("managerMessage");
const managerForm = document.getElementById("managerForm");
const managerList = document.getElementById("managerList");
const managerStore = document.getElementById("managerStore");
const createManagerButton = document.getElementById("createManagerButton");

// Atsijungimas.
document.getElementById("logoutButton").onclick = logout;

function logout() {
  sessionStorage.removeItem("token");
  window.location.replace("/login.html");
}

async function managersRequest(method, data, requestUrl = "/api/managers") {
  const token = sessionStorage.getItem("token");

  if (!token) {
    logout();
    throw new Error("Pirmiausia prisijunk.");
  }

  const response = await fetch(requestUrl, {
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

function fillStoreOptions(select, stores, selectedId) {
  select.replaceChildren();
  select.add(new Option("Pasirink parduotuvę", ""));

  for (const store of stores) {
    select.add(new Option(store.name, store.id));
  }

  if (selectedId != null) {
    select.value = String(selectedId);
  }
}

// Sukuria vieno vadovo arba pavaduotojo eilutę.
function createManagerItem(manager, stores) {
  const item = document.createElement("li");//li - saraso punktas
  const description = document.createElement("p");//p-teksto pastraipa

  let roleName = "Vadovas";

  if (manager.role === "DEPUTY_MANAGER") {
    roleName = "Pavaduotojas";
  }

  const storeName = manager.storeName || "nepriskirta";

  description.textContent =
    manager.name + " – " + manager.username +
    " (" + roleName + "). Parduotuvė: " + storeName;

  item.appendChild(description);

  // Parduotuvės pasirinkimas
  const storeSelect = document.createElement("select");
  storeSelect.setAttribute("aria-label", manager.name + " parduotuvė");

  fillStoreOptions(storeSelect, stores, manager.store_id);

  const storeButton = document.createElement("button");
  storeButton.type = "button";
  storeButton.textContent = "Priskirti parduotuvę";
  storeButton.disabled = stores.length === 0;

  storeButton.onclick = async () => {
    if (storeSelect.value === "") {
      managerMessage.textContent = "Pasirink parduotuvę.";
      return;
    }

    const data = {
      storeId: Number(storeSelect.value),
    };

    await updateManager(
      "/api/managers/" + manager.id + "/store",
      data,
      storeButton,
    );
  };

  item.append(storeSelect, storeButton);

  // Etato pasirinkimas.
  const fractionSelect = document.createElement("select");
  fractionSelect.setAttribute("aria-label", manager.name + " etatas");

  for (const value of [1, 0.75, 0.5, 0.25]) {
    const label = String(value).replace(".", ",");
    fractionSelect.add(new Option(label, value));
  }

  fractionSelect.value = String(
    Number(manager.employmentFraction ?? 1),
  );

  const fractionButton = document.createElement("button");
  fractionButton.type = "button";
  fractionButton.textContent = "Išsaugoti etatą";

  fractionButton.onclick = async () => {
    const data = {
      employmentFraction: Number(fractionSelect.value),
    };

    await updateManager(
      "/api/managers/" + manager.id + "/employment",
      data,
      fractionButton,
    );
  };

  item.append(" Etatas: ", fractionSelect, fractionButton);

  return item;
}

// Išsaugo vadovo parduotuvės arba etato pakeitimą.
async function updateManager(url, data, button) {
  button.disabled = true;
  managerMessage.textContent = "";

  try {
    const result = await managersRequest("PATCH", data, url);

    managerMessage.textContent = result.message;
    await loadManagers();
  } catch (error) {
    managerMessage.textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

// Gauna ir parodo vadovų sąrašą.
async function loadManagers() {
  try {
    const [storesResult, managersResult] = await Promise.all([
      managersRequest("GET", undefined, "/api/stores"),
      managersRequest("GET"),
    ]);

    const stores = storesResult.stores;
    const managers = managersResult.managers;

    // Išsaugome ankstesnį parduotuvės pasirinkimą formoje
    const selectedStore = managerStore.value;
    fillStoreOptions(managerStore, stores, selectedStore);

    managerList.replaceChildren();

    if (managers.length === 0) {
      const item = document.createElement("li");
      item.textContent = "Vadovų ir pavaduotojų dar nėra.";
      managerList.appendChild(item);
      return;
    }

    for (const manager of managers) {
      const item = createManagerItem(manager, stores);
      managerList.appendChild(item);
    }
  } catch (error) {
    managerMessage.textContent = error.message;
  }
}

// Naujos vadovo arba pavaduotojo paskyros kūrimas.
managerForm.addEventListener("submit", createManager);

async function createManager(event) {
  event.preventDefault();

  createManagerButton.disabled = true;
  managerMessage.textContent = "";

  const data = {
    name: document.getElementById("managerName").value,
    username: document.getElementById("managerUsername").value,
    password: document.getElementById("managerPassword").value,
    storeId: Number(managerStore.value),
    role: document.getElementById("managerRole").value,
    employmentFraction: Number(
      document.getElementById("managerFraction").value,
    ),
  };

  try {
    const result = await managersRequest("POST", data);

    managerMessage.textContent = result.message;
    managerForm.reset();

    await loadManagers();
  } catch (error) {
    managerMessage.textContent = error.message;
  } finally {
    createManagerButton.disabled = false;
  }
}

// Gauna įmonės duomenis ir parodo puslapio turinį.
async function loadCompany() {
  try {
    const result = await managersRequest(
      "GET",
      undefined,
      "/api/company",
    );

    document.getElementById("companyName").textContent =
      result.companyName;

    document.getElementById("userName").textContent =
      "Atsakingas asmuo: " + result.userName;

    document.getElementById("companyContent").hidden = false;

    await loadManagers();
  } catch (error) {
    message.textContent = error.message;
  }
}

// Atidarius puslapį, pradedame nuo įmonės duomenų.
loadCompany();