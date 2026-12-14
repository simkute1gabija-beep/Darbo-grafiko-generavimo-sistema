const { getMonthRange } = require("./dates");
const { getPaidMinutes } = require("./breakPlanner");
const { timeToMinutes } = require("./time");

async function saveDraft(connection, user, result) {
  const range = getMonthRange(result.month);
  // Saugome trūkumus ir generavimo metu buvusią suvestinę kartu.
  const snapshot = {
    version: 2,
    sourceHash: result.sourceHash,
    intervals: result.intervals,
    storeName: result.storeName,
    openingTime: result.openingTime,
    closingTime: result.closingTime,
    coverage: result.schedule,
    monthlyHours: result.monthlyHours,
    fullTimeMonthlyHours: result.fullTimeMonthlyHours,
  };

  const [created] = await connection.execute(
    `INSERT INTO schedules
     (company_id, store_id, created_by, start_date, end_date, status, warnings_json)
     VALUES (?, ?, ?, ?, ?, 'DRAFT', ?)`,
    [user.company_id, result.storeId, user.id, range.firstDate, range.lastDate, JSON.stringify(snapshot)],
  );

  for (const day of result.days) {
    for (const interval of day.intervals) {
      await connection.execute(
        `INSERT INTO staffing_requirements
         (company_id, schedule_id, work_date, start_time, end_time, required_employee_count)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [user.company_id, created.insertId, day.date, interval.start, interval.end, interval.required],
      );
    }
  }

  for (const shift of result.shifts) {
    const startMinutes = timeToMinutes(shift.start);
const endMinutes = timeToMinutes(shift.end);

const hours = getPaidMinutes(startMinutes, endMinutes) / 60;
    await connection.execute(
  `INSERT INTO shifts
   (company_id, schedule_id, employee_id, work_date,
    start_time, end_time, worked_hours, break_start, break_end)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [
    user.company_id,
    created.insertId,
    shift.employeeId,
    shift.date,
    shift.start,
    shift.end,
    hours.toFixed(2),
    shift.breakStart || null,
    shift.breakEnd || null,
  ],
);
  }

  return created.insertId;
}

async function readSavedSchedule(connection, scheduleId, companyId, storeId, employeeId) {
  const [schedules] = await connection.execute(
    `SELECT id, status, warnings_json,
            DATE_FORMAT(start_date, '%Y-%m-%d') AS startDate,
            DATE_FORMAT(end_date, '%Y-%m-%d') AS endDate,
            DATE_FORMAT(published_at, '%Y-%m-%d %H:%i:%s') AS publishedAt
     FROM schedules WHERE id = ? AND company_id = ? AND store_id = ?`,
    [scheduleId, companyId, storeId],
  );
  if (schedules.length === 0) return null;

  const saved = schedules[0];
  const snapshot = JSON.parse(saved.warnings_json || "{}");
  const params = [scheduleId, companyId];
  let employeeFilter = "";
  if (employeeId !== undefined) {
    employeeFilter = " AND s.employee_id = ?";
    params.push(employeeId);
  }

  const [shifts] = await connection.execute(
    `SELECT s.employee_id AS employeeId, u.name,
            DATE_FORMAT(s.work_date, '%Y-%m-%d') AS date,
            TIME_FORMAT(s.start_time, '%H:%i') AS start,
            TIME_FORMAT(s.end_time, '%H:%i') AS end,
TIME_FORMAT(s.break_start, '%H:%i') AS breakStart,
TIME_FORMAT(s.break_end, '%H:%i') AS breakEnd
     FROM shifts s
     JOIN employees e ON e.id = s.employee_id AND e.company_id = s.company_id
     JOIN users u ON u.id = e.user_id AND u.company_id = e.company_id
     WHERE s.schedule_id = ? AND s.company_id = ?${employeeFilter}
     ORDER BY s.work_date, s.start_time, s.employee_id`,
    params,
  );

  return {
    found: true,
    scheduleId: saved.id,
    status: saved.status,
    month: saved.startDate.slice(0, 7),
    publishedAt: saved.publishedAt,
    shifts,
    schedule: snapshot.coverage || [],
    monthlyHours: snapshot.monthlyHours || [],
    fullTimeMonthlyHours: snapshot.fullTimeMonthlyHours,
    intervals: snapshot.intervals || [],
    storeId,
    storeName: snapshot.storeName,
    openingTime: snapshot.openingTime,
    closingTime: snapshot.closingTime,
  };
}

module.exports = { saveDraft, readSavedSchedule };
