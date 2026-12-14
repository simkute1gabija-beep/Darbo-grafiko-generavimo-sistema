const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("./database");
const { checkLogin } = require("./authentication");
const { isLeadershipRole } = require("./leadershipRules");

const router = express.Router();

function checkCompany(req, res, next) {
  if (req.user.role !== "COMPANY") {
    return res
      .status(403)
      .json({ error: "Šis veiksmas leidžiamas tik įmonės paskyrai." });
  }
  next();
}

//gauti vadovus ir pavaduotojus
router.get("/api/managers", checkLogin, checkCompany, async (req, res) => {
  try {
    const [managers] = await db.execute(
      `SELECT u.id, u.name, u.username, u.role, u.store_id,
              s.name AS storeName, e.employment_fraction AS employmentFraction
       FROM users u
       LEFT JOIN stores s ON s.id = u.store_id AND s.company_id = u.company_id
       LEFT JOIN employees e ON e.user_id = u.id AND e.company_id = u.company_id
       WHERE u.company_id = ? AND u.role IN ('MANAGER', 'DEPUTY_MANAGER')
       ORDER BY u.name`,
      [req.user.company_id],
    );
    res.json({ managers });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Nepavyko gauti vadovų ir pavaduotojų." });
  }
});
//sukurti nauja vadovo arba pavaduotojo paskyra
router.post("/api/managers", checkLogin, checkCompany, async (req, res) => {
  const { name, username, password, storeId } = req.body ?? {};
  const role = req.body?.role ?? "MANAGER";
  const fraction = req.body?.employmentFraction ?? 1;

  if (
    typeof name !== "string" ||
    typeof username !== "string" ||
    typeof password !== "string"
  ) {
    return res
      .status(400)
      .json({ error: "Užpildyk vardo ir prisijungimo laukus." });
  }
  const cleanName = name.trim();
  const cleanUsername = username.trim();
  if (!cleanName || cleanName.length > 100) {
    return res
      .status(400)
      .json({ error: "Vardas turi būti nuo 1 iki 100 simbolių." });
  }
  if (!/^[a-zA-Z0-9._-]{3,100}$/.test(cleanUsername)) {
    return res
      .status(400)
      .json({
        error:
          "Prisijungimo vardas turi būti 3–100 simbolių: lotyniškos raidės, skaičiai, taškas, brūkšnelis arba pabraukimas.",
      });
  }
  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    return res
      .status(400)
      .json({
        error: "Slaptažodis turi būti bent 8 simbolių ir neviršyti 72 baitų.",
      });
  }
  if (!isLeadershipRole(role) || ![0.25, 0.5, 0.75, 1].includes(fraction)) {
    return res
      .status(400)
      .json({
        error: "Pasirink vadovo arba pavaduotojo rolę ir tinkamą etatą.",
      });
  }
  if (!Number.isSafeInteger(storeId) || storeId <= 0) {
    return res.status(400).json({ error: "Pasirink parduotuvę." });
  }

  let connection;
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    connection = await db.getConnection();
    await connection.beginTransaction();
    const [stores] = await connection.execute(
      "SELECT id FROM stores WHERE id = ? AND company_id = ?",
      [storeId, req.user.company_id],
    );
    if (!stores.length) {
      await connection.rollback();
      return res.status(404).json({ error: "Tavo įmonės parduotuvė nerasta." });
    }
    const [created] = await connection.execute(
      `INSERT INTO users (company_id, store_id, username, password_hash, name, role)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        req.user.company_id,
        storeId,
        cleanUsername,
        passwordHash,
        cleanName,
        role,
      ],
    );
    await connection.execute(
      "INSERT INTO employees (company_id, user_id, employment_fraction) VALUES (?, ?, ?)",
      [req.user.company_id, created.insertId, fraction],
    );
    await connection.commit();
    res
      .status(201)
      .json({
        message:
          role === "MANAGER"
            ? "Vadovo paskyra sukurta."
            : "Pavaduotojo paskyra sukurta.",
      });
  } catch (error) {
    if (connection) await connection.rollback().catch(console.error);
    if (error.code === "ER_DUP_ENTRY") { //unikali reiksme egzistuoja
      return res
        .status(409)
        .json({ error: "Toks prisijungimo vardas jau naudojamas." });
    }
    console.error(error);
    res.status(500).json({ error: "Nepavyko sukurti paskyros." });
  } finally {
    if (connection) connection.release();
  }
});

router.patch(
  "/api/managers/:id/store",
  checkLogin,
  checkCompany,
  async (req, res) => {
    const managerId = Number(req.params.id);
    const { storeId } = req.body ?? {};
    if (
      !Number.isSafeInteger(managerId) ||
      managerId <= 0 ||
      !Number.isSafeInteger(storeId) ||
      storeId <= 0
    ) {
      return res
        .status(400)
        .json({ error: "Pasirink tinkamą vadovą ir parduotuvę." });
    }
    try {
      const [managers] = await db.execute(
        `SELECT u.id FROM users u
       JOIN stores s ON s.company_id = u.company_id
       WHERE u.id = ? AND u.company_id = ?
         AND u.role IN ('MANAGER', 'DEPUTY_MANAGER') AND s.id = ?`,
        [managerId, req.user.company_id, storeId],
      );
      if (!managers.length)
        return res
          .status(404)
          .json({ error: "Tavo įmonės paskyra arba parduotuvė nerastos." });
      await db.execute(
        `UPDATE users SET store_id = ? WHERE id = ? AND company_id = ?
       AND role IN ('MANAGER', 'DEPUTY_MANAGER')`,
        [storeId, managerId, req.user.company_id],
      );
      res.json({ message: "Paskyra priskirta parduotuvei." });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Nepavyko priskirti parduotuvės." });
    }
  },
);

router.patch(
  "/api/managers/:id/employment",
  checkLogin,
  checkCompany,
  async (req, res) => {
    const managerId = Number(req.params.id);
    const { employmentFraction } = req.body ?? {};
    if (
      !Number.isSafeInteger(managerId) ||
      managerId <= 0 ||
      ![0.25, 0.5, 0.75, 1].includes(employmentFraction)
    ) {
      return res
        .status(400)
        .json({ error: "Pasirink tinkamą paskyrą ir etatą." });
    }
    try {
      const [employees] = await db.execute(
        `SELECT e.id FROM employees e
       JOIN users u ON u.id = e.user_id AND u.company_id = e.company_id
       WHERE u.id = ? AND u.company_id = ? AND u.role IN ('MANAGER', 'DEPUTY_MANAGER')`,
        [managerId, req.user.company_id],
      );
      if (!employees.length)
        return res
          .status(404)
          .json({
            error:
              "Paskyros darbo duomenys nerasti. Patikrink, ar paleistas atnaujinimo SQL.",
          });
      await db.execute(
        "UPDATE employees SET employment_fraction = ? WHERE id = ? AND company_id = ?",
        [employmentFraction, employees[0].id, req.user.company_id],
      );
      res.json({ message: "Etatas išsaugotas." });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Nepavyko pakeisti etato." });
    }
  },
);

module.exports = router;
