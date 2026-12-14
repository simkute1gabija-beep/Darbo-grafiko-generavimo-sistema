const { createHash } = require("node:crypto");
const { getMonthRange } = require("./dates");
const {
  getMonthWorkCalendar,
  getMonthlyHours,
} = require("./workCalendar");
const { validateIntervals } = require("./scheduleIntervals");
const { generateSchedule } = require("./scheduleGenerator");

async function readScheduleRows(connection, companyId, month, storeId) {
  const range = getMonthRange(month);

  const [rows] = await connection.execute(
    `SELECT
       e.id,
       u.name,
       u.role,
       e.employment_fraction,
       DATE_FORMAT(a.work_date, '%Y-%m-%d') AS workDate,
       TIME_FORMAT(a.available_from, '%H:%i') AS availableFrom,
       TIME_FORMAT(a.available_to, '%H:%i') AS availableTo,
       a.is_unavailable
     FROM users u
     LEFT JOIN employees e
       ON e.user_id = u.id
       AND e.company_id = u.company_id
     LEFT JOIN availability a
       ON a.employee_id = e.id
       AND a.company_id = e.company_id
       AND a.work_date BETWEEN ? AND ?
     WHERE u.company_id = ?
       AND u.store_id = ?
       AND u.is_active = 1
       AND u.role IN ('EMPLOYEE', 'MANAGER', 'DEPUTY_MANAGER')
     ORDER BY u.id, a.work_date`,
    [
      range.firstDate,
      range.lastDate,
      companyId,
      storeId,
    ],
  );

  return rows;
}
async function readPreviousShifts(
  connection,
  companyId,
  month,
  storeId,
) {
  const range = getMonthRange(month);
  const firstDay = new Date(range.firstDate + "T00:00:00Z");

  const historyStart = new Date(firstDay);
  historyStart.setUTCDate(historyStart.getUTCDate() - 5);

  const historyEnd = new Date(firstDay);
  historyEnd.setUTCDate(historyEnd.getUTCDate() - 1);

  const [shifts] = await connection.execute(
    `SELECT DISTINCT
       sh.employee_id AS employeeId,
       DATE_FORMAT(sh.work_date, '%Y-%m-%d') AS date
     FROM shifts sh
     JOIN schedules sc
       ON sc.id = sh.schedule_id
       AND sc.company_id = sh.company_id
     WHERE sh.company_id = ?
       AND sc.store_id = ?
       AND sc.status = 'PUBLISHED'
       AND sh.work_date BETWEEN ? AND ?
     ORDER BY date, employeeId`,
    [
      companyId,
      storeId,
      historyStart.toISOString().slice(0, 10),
      historyEnd.toISOString().slice(0, 10),
    ],
  );

  return shifts;
}

function hashScheduleRows(rows, store, previousShifts = []) {
  const source = {
  breakPolicy: 1,
  previousShifts,
  rows,
  storeId: store.id,
  openingTime: store.openingTime,
  closingTime: store.closingTime,
};

  return createHash("sha256")
    .update(JSON.stringify(source))
    .digest("hex");
}

function buildSchedule(
  rows,
  month,
  inputIntervals,
  store,
  previousShifts = [],
) {
  const intervals = validateIntervals(inputIntervals, store);

  if (rows.length === 0) {
    const error = new Error("Parduotuvėje nėra aktyvių darbuotojų.");
    error.status = 400;
    throw error;
  }

  const range = getMonthRange(month);
  const workCalendar = getMonthWorkCalendar(month);

  const employeesById = new Map();
  const availabilityByDay = new Map();

  for (const row of rows) {
    if (row.id == null || row.employment_fraction == null) {
      const error = new Error(
        row.name +
          ": paskyra yra, bet trūksta darbuotojo darbo profilio. " +
          "Paleisk anksčiau pateiktą 01-leadership.sql.",
      );

      error.status = 400;
      throw error;
    }

    const fraction = Number(row.employment_fraction);

    employeesById.set(row.id, {
      id: row.id,
      name: row.name,
      role: row.role,
      employmentFraction: fraction,
      monthlyHours: getMonthlyHours(workCalendar, fraction),
    });

    if (row.workDate) {
      availabilityByDay.set(
        `${row.id}:${row.workDate}`,
        row,
      );
    }
  }

  const days = [];

  for (let dayNumber = 1; dayNumber <= range.daysInMonth; dayNumber++) {
    const date =
      `${month}-${String(dayNumber).padStart(2, "0")}`;

    const employees = [];
    const fixedShifts = [];
    const weekday = new Date(date + "T00:00:00Z").getUTCDay();

    for (const employee of employeesById.values()) {
      const availability = availabilityByDay.get(
        `${employee.id}:${date}`,
      );

      // Ta pati vadovų ir pavaduotojų šaka kaip prototipe.
      if (
        employee.role === "MANAGER" ||
        employee.role === "DEPUTY_MANAGER"
      ) {
        const worksOnWeekday = weekday >= 1 && weekday <= 5;

        if (
          worksOnWeekday &&
          availability &&
          Number(availability.is_unavailable) !== 1
        ) {
          fixedShifts.push({
  employeeId: employee.id,
  name: employee.name,
  start: availability.availableFrom ?? store.openingTime,
  end: availability.availableTo ?? store.closingTime,
});
        }

        continue;
      }

      employees.push({
        ...employee,
        availableFrom:
          availability?.availableFrom ?? store.openingTime,
        availableTo:
          availability?.availableTo ?? store.closingTime,
        dayOff: Number(availability?.is_unavailable) === 1,
      });
    }

    days.push({
      date,
      open: store.openingTime,
      close: store.closingTime,
      intervals,
      employees,
      fixedShifts,
    });
  }

  const result = generateSchedule(days, previousShifts);

  const monthlyHours = Array.from(
    employeesById.values(),
    (employee) => {
      const targetMinutes = Math.round(employee.monthlyHours * 60);

      const assignedMinutes = Math.round(
        (result.hoursByEmployee.get(employee.id) ?? 0) * 60,
      );

      return {
        employeeId: employee.id,
        name: employee.name,
        role: employee.role,
        employmentFraction: employee.employmentFraction,
        targetMinutes,
        assignedMinutes,
        differenceMinutes: assignedMinutes - targetMinutes,
      };
    },
  );

  return {
    month,
    days,
    intervals,
    storeId: store.id,
    storeName: store.name,
    openingTime: store.openingTime,
    closingTime: store.closingTime,
    shifts: result.shifts,
    schedule: result.schedule,
    monthlyHours,
    fullTimeMonthlyHours: getMonthlyHours(workCalendar, 1),
    sourceHash: hashScheduleRows(rows, store, previousShifts),
  };
}

module.exports = {
  readScheduleRows,
  readPreviousShifts,
  hashScheduleRows,
  buildSchedule,
};