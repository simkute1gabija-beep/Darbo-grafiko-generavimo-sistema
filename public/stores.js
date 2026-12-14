const storeForm = document.getElementById("storeForm");
const storeMessage = document.getElementById("storeMessage");
const storeList = document.getElementById("storeList");
const createStoreButton = document.getElementById("createStoreButton");

async function storesRequest(method, data) {
  const token = sessionStorage.getItem("token");

  if (!token) {
    window.location.replace("/login.html");
    throw new Error("Pirmiausia prisijunk.");
  }

  const response = await fetch("/api/stores", {
    method: method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: data ? JSON.stringify(data) : undefined,
  });

  if (response.status === 401) {
    sessionStorage.removeItem("token");
    window.location.replace("/login.html");
    throw new Error("Prisijunk iš naujo.");
  }

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error || "Nepavyko atlikti veiksmo.");
  }

  return result;
}

async function loadStores() {
  const result = await storesRequest("GET");

  storeList.replaceChildren();

  if (result.stores.length === 0) {
    const item = document.createElement("li");
    item.textContent = "Parduotuvių dar nėra.";
    storeList.appendChild(item);
    return;
  }

  for (const store of result.stores) {
    const item = document.createElement("li");
    item.textContent = store.name;
    storeList.appendChild(item);
  }
}

storeForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  storeMessage.textContent = "";
  createStoreButton.disabled = true;

  try {
    const result = await storesRequest("POST", {
      name: document.getElementById("storeName").value,
    });

    storeMessage.textContent = result.message;
    storeForm.reset();

    await loadStores();
    await loadManagers();
  } catch (error) {
    storeMessage.textContent = error.message;
  } finally {
    createStoreButton.disabled = false;
  }
});

loadStores().catch((error) => {
  storeMessage.textContent = error.message;
});