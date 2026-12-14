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

test("Ribinis: lieka 4 darbo valandos, norma neviršijama ir pertrauka neapmokama", () => {
  const input = day(
    [
      employee(1, {
        assignedHours: 80,
        monthlyHours: 84,
      }),
    ],
    {
      close: "16:00",
      intervals: [
        { start: "10:00", end: "16:00", required: 1 },
      ],
    },
  );

  const result = generateSchedule([input]);

  assert.equal(result.shifts.length, 1);

  const shift = result.shifts[0];

  const paid = getPaidMinutes(
    timeToMinutes(shift.start),
    timeToMinutes(shift.end),
  );

  assert.equal(paid, 240);
  assert.equal(result.hoursByEmployee.get(1), 84);

  assert.equal(
    timeToMinutes(shift.breakEnd) - timeToMinutes(shift.breakStart),
    60,
  );

  checkCoverage(result, input);
});
