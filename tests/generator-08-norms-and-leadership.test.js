const test = require("node:test");

const {
  assert,
  generateSchedule,
  planBreaks,
  getPaidMinutes,
  timeToMinutes,
  buildSchedule,
  validateIntervals,
  employee,
  day,
  checkCoverage,
} = require("./generatorHelpers.cjs");

test("Duomenų paruošimas: normos pagal etatą ir vadovai tik I–V", () => {
  const store = {
    id: 1,
    name: "Testas",
    openingTime: "10:00",
    closingTime: "19:00",
  };

  const rows = [
    {
      id: 1,
      name: "Darbuotojas",
      role: "EMPLOYEE",
      employment_fraction: 0.5,
    },
    {
      id: 2,
      name: "Vadovas",
      role: "MANAGER",
      employment_fraction: 1,
      workDate: "2026-12-04",
      availableFrom: "10:00",
      availableTo: "19:00",
      is_unavailable: 0,
    },
    {
      id: 2,
      name: "Vadovas",
      role: "MANAGER",
      employment_fraction: 1,
      workDate: "2026-12-05",
      availableFrom: "10:00",
      availableTo: "19:00",
      is_unavailable: 0,
    },
  ];

  const result = buildSchedule(
    rows,
    "2026-12",
    [{ start: "10:00", end: "19:00", required: 0 }],
    store,
  );

  assert.equal(result.fullTimeMonthlyHours, 184);

  const employeeSummary = result.monthlyHours.find(
    (person) => person.employeeId === 1,
  );

  assert.equal(employeeSummary.targetMinutes, 92 * 60);

  // Penktadienio pamaina yra, šeštadienio nėra.
  assert.deepEqual(
    result.shifts.map((shift) => shift.date),
    ["2026-12-04"],
  );

  // Tarpas tarp poreikio intervalų neleidžiamas.
  assert.throws(
    () => validateIntervals(
      [
        { start: "10:00", end: "12:00", required: 1 },
        { start: "13:00", end: "19:00", required: 1 },
      ],
      store,
    ),
    (error) => error.status === 400,
  );
});
