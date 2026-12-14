const test = require("node:test");

const {
  assert,
  generateSchedule,
  employee,
  day,
  checkCoverage,
} = require("./generatorHelpers.cjs");

test("Neįmanomas poreikis: reikia trijų, yra du – tiksliai rodomas trūkumas", () => {
  const input = day(
    [employee(1), employee(2)],
    {
      intervals: [
        { start: "10:00", end: "14:00", required: 3 },
      ],
    },
  );

  const result = generateSchedule([input]);

  assert.equal(result.shifts.length, 2);

  assert.ok(
    result.schedule.every((part) => part.missingEmployees === 1),
  );

  checkCoverage(result, input);
});
