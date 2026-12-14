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

test("Laisva diena ir ribotas prieinamumas nėra pažeidžiami", () => {
  const input = day(
    [
      employee(1, { dayOff: true }),
      employee(2, {
        availableFrom: "12:00",
        availableTo: "16:00",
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
  assert.equal(result.shifts[0].employeeId, 2);
  assert.equal(result.shifts[0].start, "12:00");
  assert.equal(result.shifts[0].end, "16:00");

  checkCoverage(result, input);
});
