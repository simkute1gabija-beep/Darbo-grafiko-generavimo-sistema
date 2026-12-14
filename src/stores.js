const express = require("express");
const db = require("./database");
const { checkLogin } = require("./authentication");

const router = express.Router();

function checkCompany(req, res, next) {
  if (req.user.role !== "COMPANY") {
    return res.status(403).json({ error: "Šis veiksmas leidžiamas tik įmonės paskyrai." });
  }
  next();
}

router.get("/api/stores", checkLogin, checkCompany, async (req, res) => {
  try {
    const [stores] = await db.execute(
      "SELECT id, name FROM stores WHERE company_id = ? ORDER BY name",
      [req.user.company_id],
    );
    res.json({ stores });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Nepavyko gauti parduotuvių." });
  }
});

router.post("/api/stores", checkLogin, checkCompany, async (req, res) => {
  const { name } = req.body ?? {};
  if (typeof name !== "string" || name.trim().length === 0 || name.trim().length > 100) {
    return res.status(400).json({ error: "Parduotuvės pavadinimas turi būti nuo 1 iki 100 simbolių." });
  }
  try {
    await db.execute("INSERT INTO stores (company_id, name) VALUES (?, ?)", [req.user.company_id, name.trim()]);
    res.status(201).json({ message: "Parduotuvė sukurta." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Nepavyko sukurti parduotuvės." });
  }
});

function checkManager(req, res, next) {
  if (!["MANAGER", "DEPUTY_MANAGER"].includes(req.user.role)) {
    return res.status(403).json({ error: "Parduotuvės nustatymai leidžiami tik vadovui arba pavaduotojui." });
  }
  next();
}

// Parduotuvę nustatome iš DB esančio paskyros priskyrimo.
async function findManagerStore(user) {
  const [stores] = await db.execute(
    `SELECT s.id, s.name,
            TIME_FORMAT(s.opening_time, '%H:%i') AS openingTime,
            TIME_FORMAT(s.closing_time, '%H:%i') AS closingTime
     FROM stores s
     JOIN users u ON u.store_id = s.id AND u.company_id = s.company_id
     WHERE u.id = ? AND u.company_id = ? AND u.is_active = 1
       AND u.role IN ('MANAGER', 'DEPUTY_MANAGER')`,
    [user.id, user.company_id],
  );
  return stores[0] || null;
}

router.get("/api/store-settings", checkLogin, checkManager, async (req, res) => {
  try {
    const store = await findManagerStore(req.user);
    if (!store) {
      return res.status(404).json({ error: "Tau dar nepriskirta parduotuvė. Įmonės paskyroje priskirk vadovą parduotuvei." });
    }
    res.json({ store });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Nepavyko gauti parduotuvės nustatymų." });
  }
});

router.patch("/api/store-settings", checkLogin, checkManager, async (req, res) => {
  const { openingTime, closingTime } = req.body ?? {};
  const timeFormat = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

  if (
    typeof openingTime !== "string" || typeof closingTime !== "string" ||
    !timeFormat.test(openingTime) || !timeFormat.test(closingTime) ||
    openingTime >= closingTime
  ) {
    return res.status(400).json({ error: "Įvesk abu laikus. Darbo pabaiga turi būti vėliau už pradžią tą pačią dieną." });
  }

  try {
    // Viena SQL užklausa atnaujina tik tuo metu paskyrai priklausančią parduotuvę.
    await db.execute(
      `UPDATE stores s
       JOIN users u ON u.store_id = s.id AND u.company_id = s.company_id
       SET s.opening_time = ?, s.closing_time = ?
       WHERE u.id = ? AND u.company_id = ? AND u.is_active = 1
         AND u.role IN ('MANAGER', 'DEPUTY_MANAGER')`,
      [openingTime, closingTime, req.user.id, req.user.company_id],
    );
    const store = await findManagerStore(req.user);
    if (!store) {
      return res.status(404).json({ error: "Tau nepriskirta parduotuvė." });
    }
    res.json({ message: "Parduotuvės darbo laikas išsaugotas.", store });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Nepavyko išsaugoti parduotuvės darbo laiko." });
  }
});

module.exports = router;
