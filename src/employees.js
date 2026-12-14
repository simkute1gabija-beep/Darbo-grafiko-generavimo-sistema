const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("./database");
const { checkLogin } = require("./authentication");
const { getManagerStore } = require("./storeAccess");

const router = express.Router();

function sendError(res, error, message) {
  console.error(error);
  res.status(error.status || 500).json({ error: error.status ? error.message : message });
}

router.get("/api/employees", checkLogin, async (req, res) => {
  try {
    const store = await getManagerStore(db, req.user);
    const [employees] = await db.execute(
      `SELECT e.id, u.name, u.username, e.employment_fraction
       FROM employees e
       JOIN users u ON u.id = e.user_id AND u.company_id = e.company_id
       WHERE e.company_id = ? AND u.store_id = ?
         AND u.role = 'EMPLOYEE' AND u.is_active = 1
       ORDER BY u.name`,
      [req.user.company_id, store.id],
    );
    res.json({ managerName: req.user.name, role: req.user.role, storeName: store.name, employees });
  } catch (error) {
    sendError(res, error, "Nepavyko gauti darbuotojų.");
  }
});

router.post("/api/employees", checkLogin, async (req, res) => {
  let connection;
  try {
    const store = await getManagerStore(db, req.user);
    const { name, username, password, employmentFraction } = req.body ?? {};
    if (typeof name !== "string" || typeof username !== "string" || typeof password !== "string") {
      return res.status(400).json({ error: "Užpildyk vardo ir prisijungimo laukus." });
    }
    const cleanName = name.trim();
    const cleanUsername = username.trim();
    if (cleanName.length === 0 || cleanName.length > 100) {
      return res.status(400).json({ error: "Vardas turi būti nuo 1 iki 100 simbolių." });
    }
    if (!/^[a-zA-Z0-9._-]{3,100}$/.test(cleanUsername)) {
      return res.status(400).json({ error: "Prisijungimo vardas turi būti 3–100 simbolių: lotyniškos raidės, skaičiai, taškas, brūkšnelis arba pabraukimas." });
    }
    if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
      return res.status(400).json({ error: "Slaptažodis turi būti bent 8 simbolių ir neviršyti 72 baitų." });
    }
    if (![0.25, 0.5, 0.75, 1].includes(employmentFraction)) {
      return res.status(400).json({ error: "Pasirink tinkamą etatą." });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    connection = await db.getConnection();
    await connection.beginTransaction();
    const [created] = await connection.execute(
      `INSERT INTO users (company_id, store_id, username, password_hash, name, role)
       VALUES (?, ?, ?, ?, ?, 'EMPLOYEE')`,
      [req.user.company_id, store.id, cleanUsername, passwordHash, cleanName],
    );
    await connection.execute(
      "INSERT INTO employees (company_id, user_id, employment_fraction) VALUES (?, ?, ?)",
      [req.user.company_id, created.insertId, employmentFraction],
    );
    await connection.commit();
    res.status(201).json({ message: "Darbuotojo paskyra sukurta tavo parduotuvėje." });
  } catch (error) {
    if (connection) await connection.rollback().catch(console.error);
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ error: "Toks prisijungimo vardas jau naudojamas." });
    }
    sendError(res, error, "Nepavyko sukurti darbuotojo.");
  } finally {
    if (connection) connection.release();
  }
});
router.patch("/api/employees/:id/employment", checkLogin, async (req, res) => {
  const employeeId = Number(req.params.id);
  const { employmentFraction } = req.body ?? {};

  if (
    !Number.isSafeInteger(employeeId) ||
    employeeId <= 0 ||
    ![0.25, 0.5, 0.75, 1].includes(employmentFraction)
  ) {
    return res.status(400).json({
      error: "Pasirink tinkamą darbuotoją ir etatą.",
    });
  }

  try {
    const store = await getManagerStore(db, req.user);

    await db.execute(
      `UPDATE employees e
       JOIN users u
         ON u.id = e.user_id AND u.company_id = e.company_id
       SET e.employment_fraction = ?
       WHERE e.id = ?
         AND e.company_id = ?
         AND u.store_id = ?
         AND u.role = 'EMPLOYEE'
         AND u.is_active = 1`,
      [
        employmentFraction,
        employeeId,
        req.user.company_id,
        store.id,
      ],
    );

    const [employees] = await db.execute(
      `SELECT e.employment_fraction
       FROM employees e
       JOIN users u
         ON u.id = e.user_id AND u.company_id = e.company_id
       WHERE e.id = ?
         AND e.company_id = ?
         AND u.store_id = ?
         AND u.role = 'EMPLOYEE'
         AND u.is_active = 1`,
      [employeeId, req.user.company_id, store.id],
    );

    if (employees.length === 0) {
      return res.status(404).json({
        error: "Tavo parduotuvės darbuotojas nerastas.",
      });
    }

    res.json({
      message: "Etatas išsaugotas. Sugeneruok grafiką iš naujo.",
      employmentFraction: Number(employees[0].employment_fraction),
    });
  } catch (error) {
    if (!error.status) console.error(error);

    res.status(error.status || 500).json({
      error: error.status
        ? error.message
        : "Nepavyko pakeisti etato.",
    });
  }
});

module.exports = router;
