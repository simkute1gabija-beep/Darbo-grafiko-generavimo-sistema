(() => {
  const storeName = document.getElementById("managerStoreName");
  const message = document.getElementById("storeHoursMessage");
  const form = document.getElementById("storeHoursForm");
  const openingInput = document.getElementById("storeOpeningTime");
  const closingInput = document.getElementById("storeClosingTime");
  const saveButton = document.getElementById("saveStoreHours");

  async function storeRequest(method, data) {
    const token = sessionStorage.getItem("token");
    if (!token) {
      window.location.replace("/login.html");
      throw new Error("Pirmiausia prisijunk.");
    }
    const response = await fetch("/api/store-settings", {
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

  function showStore(store) {
    storeName.textContent = "Parduotuvė: " + store.name;
    openingInput.value = store.openingTime || "";
    closingInput.value = store.closingTime || "";
    form.hidden = false;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    if (openingInput.value >= closingInput.value) {
      message.textContent = "Darbo pabaiga turi būti vėliau už pradžią.";
      return;
    }
    saveButton.disabled = true;
    message.textContent = "Saugoma…";
    try {
      const result = await storeRequest("PATCH", {
        openingTime: openingInput.value,
        closingTime: closingInput.value,
      });
      showStore(result.store);
      message.textContent = result.message;
      window.dispatchEvent(new CustomEvent("store-hours-updated", { detail: result.store }));
    } catch (error) {
      console.error(error);
      message.textContent = error.message;
    } finally {
      saveButton.disabled = false;
    }
  });

  async function loadStore() {
    message.textContent = "Įkeliama parduotuvė…";
    try {
      const result = await storeRequest("GET");
      showStore(result.store);
      message.textContent = result.store.openingTime && result.store.closingTime
        ? ""
        : "Nustatyk parduotuvės darbo pradžią ir pabaigą.";
    } catch (error) {
      console.error(error);
      message.textContent = error.message;
    }
  }
  loadStore();
})();
