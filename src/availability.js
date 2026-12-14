const express = require("express");
const db = require("./database");
const { checkLogin } = require("./authentication");
const { getMonthRange } = require("./dates");
const { getManagerStore } = require("./storeAccess");
const { isLeadershipRole } = require("./leadershipRules");

const router = express.Router();
const timeFormat = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

async function saveAvailability(
  connection,
  companyId,
  employeeId,
  date,
  from,
  to,
  dayOff,
) {
  await connection.execute(
    `INSERT INTO availability
     (company_id, employee_id, work_date,
      available_from, available_to, is_unavailable)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       available_from = VALUES(available_from),
       available_to = VALUES(available_to),
       is_unavailable = VALUES(is_unavailable)`,
    [companyId, employeeId, date, from, to, dayOff ? 1 : 0],
  );
}

async function findEmployee(req, res) {
  if (req.user.role !== "EMPLOYEE" && !isLeadershipRole(req.user.role)) {
    res.status(403).json({ error: "Šis veiksmas leidžiamas tik darbuotojui." });
    return null;
  }
  const [employees] = await db.execute(
    `SELECT e.id, e.employment_fraction, u.store_id AS storeId
     FROM employees e
     JOIN users u ON u.id = e.user_id AND u.company_id = e.company_id
     WHERE u.id = ? AND u.company_id = ?`,
    [req.user.id, req.user.company_id],
  );
  if (employees.length === 0) {
    res.status(404).json({ error: "Darbuotojo darbo duomenys nerasti." });
    return null;
  }
  if (!employees[0].storeId) {
    res
      .status(403)
      .json({ error: "Vadovas pirmiausia turi priskirti tave parduotuvei." });
    return null;
  }
  return employees[0];
}
//menesio irasai
router.get("/api/availability", checkLogin, async (req, res) => {
  const range = getMonthRange(req.query.month);
  if (!range) return res.status(400).json({ error: "Pasirink mėnesį." });

  try {
    const employee = await findEmployee(req, res);
    if (!employee) return;
    const [entries] = await db.execute(
      `SELECT DATE_FORMAT(work_date, '%Y-%m-%d') AS date,
              TIME_FORMAT(available_from, '%H:%i') AS availableFrom,
              TIME_FORMAT(available_to, '%H:%i') AS availableTo,
              is_unavailable AS dayOff
       FROM availability
       WHERE company_id = ? AND employee_id = ? AND work_date BETWEEN ? AND ?
       ORDER BY work_date`,
      [req.user.company_id, employee.id, range.firstDate, range.lastDate],
    );
    res.json({
      employeeName: req.user.name,
      employmentFraction: employee.employment_fraction,
      role: req.user.role,
      entries,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Nepavyko gauti prieinamumo." });
  }
});
//issaugo vienos dienos
router.post("/api/availability", checkLogin, async (req, res) => {
  const { date, from, to, dayOff } = req.body ?? {};
  if (
    typeof date !== "string" ||
    !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date) ||
    typeof dayOff !== "boolean"
  ) {
    return res
      .status(400)
      .json({ error: "Patikrink datą ir laisvos dienos pasirinkimą." });
  }
  const parsedDate = new Date(date + "T00:00:00Z");
  if (
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date
  ) {
    return res.status(400).json({ error: "Neteisinga data." });
  }
  const noTimes = (from === "" || from == null) && (to === "" || to == null);

  if (
    !dayOff &&
    !noTimes &&
    (typeof from !== "string" ||
      typeof to !== "string" ||
      !timeFormat.test(from) ||
      !timeFormat.test(to) ||
      from >= to)
  ) {
    return res
      .status(400)
      .json({
        error: "Įvesk abu laikus. Pabaiga turi būti vėliau už pradžią.",
      });
  }

  try {
    const employee = await findEmployee(req, res);
    if (!employee) return;
    let availableFrom = null;
    let availableTo = null;

    if (!dayOff && !noTimes) {
      availableFrom = from;
      availableTo = to;
    }

    await saveAvailability(
      db,
      req.user.company_id,
      employee.id,
      date,
      availableFrom,
      availableTo,
      dayOff,
    );
    res.json({ message: "Prieinamumas išsaugotas." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Nepavyko išsaugoti prieinamumo." });
  }
});

router.get("/api/manager/availability", checkLogin, async (req, res) => {
  try {
    const store = await getManagerStore(db, req.user);
    const range = getMonthRange(req.query.month);
    if (!range) return res.status(400).json({ error: "Pasirink mėnesį." });

    const [entries] = await db.execute(
      `SELECT e.id AS employeeId, u.name AS employeeName,
              DATE_FORMAT(a.work_date, '%Y-%m-%d') AS date,
              TIME_FORMAT(a.available_from, '%H:%i') AS availableFrom,
              TIME_FORMAT(a.available_to, '%H:%i') AS availableTo,
              a.is_unavailable AS dayOff
       FROM availability a
       JOIN employees e ON e.id = a.employee_id AND e.company_id = a.company_id
       JOIN users u ON u.id = e.user_id AND u.company_id = e.company_id
       WHERE a.company_id = ? AND u.store_id = ?
         AND u.role IN ('EMPLOYEE', 'MANAGER', 'DEPUTY_MANAGER') AND u.is_active = 1
         AND a.work_date BETWEEN ? AND ?
       ORDER BY a.work_date, u.name, e.id`,
      [req.user.company_id, store.id, range.firstDate, range.lastDate],
    );
    res.json({ entries });
  } catch (error) {
    if (!error.status) console.error(error);
    res
      .status(error.status || 500)
      .json({
        error: error.status
          ? error.message
          : "Nepavyko gauti darbuotojų prieinamumo.",
      });
  }
});

// Vadovas arba pavaduotojas savo fiksuotą laiką taiko visoms mėnesio I–V dienoms.
router.post("/api/leadership/availability", checkLogin, async (req, res) => {
  const { month, from, to } = req.body ?? {};
  const range = getMonthRange(month);

  if (!isLeadershipRole(req.user.role)) {
    return res
      .status(403)
      .json({
        error: "Šis veiksmas leidžiamas tik vadovui arba pavaduotojui.",
      });
  }
  if (
    !range ||
    typeof from !== "string" ||
    typeof to !== "string" ||
    !timeFormat.test(from) ||
    !timeFormat.test(to) ||
    from >= to
  ) {
    return res
      .status(400)
      .json({ error: "Pasirink mėnesį ir tinkamą darbo pradžią bei pabaigą." });
  }

  let connection;
  try {
    await getManagerStore(db, req.user);
    const employee = await findEmployee(req, res);
    if (!employee) return;
    connection = await db.getConnection();
    await connection.beginTransaction();
    let updatedDays = 0;
    for (let day = 1; day <= range.daysInMonth; day++) {
      const date = `${month}-${String(day).padStart(2, "0")}`;
      const weekday = new Date(date + "T00:00:00Z").getUTCDay();
      if (weekday === 0 || weekday === 6) continue;
      await saveAvailability(
        connection,
        req.user.company_id,
        employee.id,
        date,
        from,
        to,
        false,
      );
      updatedDays++;
    }
    await connection.commit();
    res.json({
      message: "Fiksuotas laikas išsaugotas mėnesio I–V dienoms.",
      updatedDays,
    });
  } catch (error) {
    if (connection) await connection.rollback().catch(console.error);
    if (!error.status) console.error(error);
    res
      .status(error.status || 500)
      .json({
        error: error.status
          ? error.message
          : "Nepavyko išsaugoti fiksuoto laiko.",
      });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;
