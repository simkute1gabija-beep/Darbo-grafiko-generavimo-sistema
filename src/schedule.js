const express = require("express");
const db = require("./database");
const { checkLogin } = require("./authentication");
const { getMonthRange } = require("./dates");
const {
  readScheduleRows,
  readPreviousShifts,
  hashScheduleRows,
  buildSchedule,
} = require("./scheduleData");
const { saveDraft, readSavedSchedule } = require("./scheduleStorage");
const { getManagerStore } = require("./storeAccess");

const router = express.Router();
function sendError(res, error, message) {
  if (!error.status) {
    console.error(error);
  }

  const status = error.status || 500;
  let errorMessage = message;

  if (error.status) {
    errorMessage = error.message;
  }

  res.status(status).json({
    error: errorMessage,
  });
}

async function requireManagerStore(req, res, next) {
  try {
    req.store = await getManagerStore(db, req.user);
    next();
  } catch (error) {
    sendError(res, error, "Nepavyko patikrinti parduotuvės.");
  }
}

// Generavimas iš karto išsaugo juodraštį, jo poreikius ir pamainas.
router.post(
  "/api/schedule/generate",
  checkLogin,
  requireManagerStore,
  async (req, res) => {
    const { month, intervals } = req.body ?? {};

    if (!getMonthRange(month)) {
      return res.status(400).json({ error: "Pasirink mėnesį." });
    }

    let connection;
    try {
      connection = await db.getConnection();
      await connection.beginTransaction();
      const rows = await readScheduleRows(
        connection,
        req.user.company_id,
        month,
        req.store.id,
      );
      const previousShifts = await readPreviousShifts(
        connection,
        req.user.company_id,
        month,
        req.store.id,
      );

      const result = buildSchedule(
        rows,
        month,
        intervals,
        req.store,
        previousShifts,
      );
      const scheduleId = await saveDraft(connection, req.user, result);
      const saved = await readSavedSchedule(
        connection,
        scheduleId,
        req.user.company_id,
        req.store.id,
      );
      await connection.commit();
      res.status(201).json(saved);
    } catch (error) {
      if (connection) {
        await connection.rollback().catch(console.error);
      }

      sendError(res, error, "Nepavyko sugeneruoti ir išsaugoti grafiko.");
    } finally {
      if (connection) {
        connection.release();
      }
    }
  },
);

// Vadovui grąžinamas paskutinis išsaugotas pasirinkto mėnesio grafikas.
router.get(
  "/api/schedule",
  checkLogin,
  requireManagerStore,
  async (req, res) => {
    const range = getMonthRange(req.query.month);
    if (!range) return res.status(400).json({ error: "Pasirink mėnesį." });

    try {
      const [schedules] = await db.execute(
        `SELECT id FROM schedules
       WHERE company_id = ? AND store_id = ? AND start_date = ? AND end_date = ?
       ORDER BY id DESC LIMIT 1`,
        [req.user.company_id, req.store.id, range.firstDate, range.lastDate],
      );
      if (schedules.length === 0) return res.json({ found: false });
      res.json(
        await readSavedSchedule(
          db,
          schedules[0].id,
          req.user.company_id,
          req.store.id,
        ),
      );
    } catch (error) {
      sendError(res, error, "Nepavyko gauti išsaugoto grafiko.");
    }
  },
);

// Skelbiamas tik DB išsaugotas grafikas. Naršyklė perduoda tik jo ID.
router.post(
  "/api/schedules/:id/publish",
  checkLogin,
  requireManagerStore,
  async (req, res) => {
    const scheduleId = Number(req.params.id);
    if (!Number.isSafeInteger(scheduleId) || scheduleId <= 0) {
      return res.status(400).json({ error: "Neteisingas grafiko ID." });
    }

    let connection;
    try {
      connection = await db.getConnection();
      await connection.beginTransaction();
      // Vienos parduotuvės paskelbimai vykdomi paeiliui.
      await connection.execute(
        "SELECT id FROM stores WHERE id = ? AND company_id = ? FOR UPDATE",
        [req.store.id, req.user.company_id],
      );
      const currentStore = await getManagerStore(connection, req.user);
      if (currentStore.id !== req.store.id) {
        await connection.rollback();
        return res.status(409).json({
          error: "Parduotuvės priskyrimas pasikeitė. Atnaujink puslapį.",
        });
      }

      const [schedules] = await connection.execute(
        `SELECT id, status, warnings_json,
              DATE_FORMAT(start_date, '%Y-%m-%d') AS startDate,
              DATE_FORMAT(end_date, '%Y-%m-%d') AS endDate
       FROM schedules WHERE id = ? AND company_id = ? AND store_id = ? FOR UPDATE`,
        [scheduleId, req.user.company_id, req.store.id],
      );

      if (schedules.length === 0) {
        await connection.rollback();
        return res.status(404).json({ error: "Grafikas nerastas." });
      }

      const saved = schedules[0];
      if (saved.status === "PUBLISHED") {
        await connection.commit();
        return res.json({
          message: "Šis grafikas jau paskelbtas.",
          scheduleId,
          status: "PUBLISHED",
        });
      }

      const snapshot = JSON.parse(saved.warnings_json || "{}");
      const rows = await readScheduleRows(
        connection,
        req.user.company_id,
        saved.startDate.slice(0, 7),
        currentStore.id,
      );
      const previousShifts = await readPreviousShifts(
        connection,
        req.user.company_id,
        saved.startDate.slice(0, 7),
        currentStore.id,
      );
      if (
        !snapshot.sourceHash ||
        snapshot.sourceHash !==
          hashScheduleRows(rows, currentStore, previousShifts)
      ) {
        await connection.rollback();
        return res.status(409).json({
          error:
            "Parduotuvės darbo laikas, darbuotojų duomenys arba prieinamumas pasikeitė. Sugeneruok grafiką iš naujo.",
        });
      }

      // Pakeičiamas tik tos pačios parduotuvės ir mėnesio paskelbimas.
      await connection.execute(
        `UPDATE schedules SET status = 'DRAFT'
       WHERE company_id = ? AND store_id = ? AND start_date = ? AND end_date = ?
         AND status = 'PUBLISHED' AND id <> ?`,
        [
          req.user.company_id,
          req.store.id,
          saved.startDate,
          saved.endDate,
          scheduleId,
        ],
      );
      await connection.execute(
        `UPDATE schedules SET status = 'PUBLISHED', published_at = CURRENT_TIMESTAMP
       WHERE id = ? AND company_id = ? AND store_id = ?`,
        [scheduleId, req.user.company_id, req.store.id],
      );
      await connection.commit();
      res.json({
        message: "Grafikas paskelbtas darbuotojams.",
        scheduleId,
        status: "PUBLISHED",
      });
    } catch (error) {
      if (connection) {
        await connection.rollback().catch(console.error);
      }

      sendError(res, error, "Nepavyko paskelbti grafiko.");
    } finally {
      if (connection) {
        connection.release();
      }
    }
  },
);

// Darbuotojas gauna tik savo pamainas paskelbtame savo įmonės grafike.
router.get("/api/my-schedule", checkLogin, async (req, res) => {
  if (!["EMPLOYEE", "MANAGER", "DEPUTY_MANAGER"].includes(req.user.role)) {
    return res
      .status(403)
      .json({ error: "Šis veiksmas leidžiamas tik darbuotojų paskyroms." });
  }
  const range = getMonthRange(req.query.month);
  if (!range) return res.status(400).json({ error: "Pasirink mėnesį." });

  try {
    const [employees] = await db.execute(
      `SELECT e.id, u.store_id AS storeId
       FROM employees e
       JOIN users u ON u.id = e.user_id AND u.company_id = e.company_id
       WHERE u.id = ? AND u.company_id = ? AND u.store_id IS NOT NULL`,
      [req.user.id, req.user.company_id],
    );
    if (employees.length === 0)
      return res.status(404).json({ error: "Darbuotojo duomenys nerasti." });

    const [schedules] = await db.execute(
      `SELECT id FROM schedules
       WHERE company_id = ? AND store_id = ? AND start_date = ? AND end_date = ? AND status = 'PUBLISHED'
       ORDER BY published_at DESC, id DESC LIMIT 1`,
      [
        req.user.company_id,
        employees[0].storeId,
        range.firstDate,
        range.lastDate,
      ],
    );
    if (schedules.length === 0)
      return res.json({ published: false, shifts: [] });

    const employeeId = employees[0].id;
    const saved = await readSavedSchedule(
      db,
      schedules[0].id,
      req.user.company_id,
      employees[0].storeId,
      employeeId,
    );
    if (!saved || saved.status !== "PUBLISHED")
      return res.json({ published: false, shifts: [] });

    res.json({
      published: true,
      month: saved.month,
      scheduleId: saved.scheduleId,
      publishedAt: saved.publishedAt,
      shifts: saved.shifts,
      monthlyHours:
        saved.monthlyHours.find(
          (employee) => employee.employeeId === employeeId,
        ) || null,
    });
  } catch (error) {
    sendError(res, error, "Nepavyko gauti paskelbto grafiko.");
  }
});

module.exports = router;
