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

test("Vadovo, pavaduotojo ir darbuotojo pertraukos suderinamos be trūkumo", () => {
  const input = day(
    [employee(3)],
    {
      close: "19:00",
      intervals: [
        { start: "10:00", end: "19:00", required: 2 },
      ],
      fixedShifts: [
        {
          employeeId: 1,
          name: "Vadovas",
          start: "10:00",
          end: "19:00",
        },
        {
          employeeId: 2,
          name: "Pavaduotojas",
          start: "10:00",
          end: "19:00",
        },
      ],
    },
  );

  const result = generateSchedule([input]);

  assert.equal(result.shifts.length, 3);

  for (const shift of result.shifts) {
    assert.equal(
      timeToMinutes(shift.breakEnd) - timeToMinutes(shift.breakStart),
      60,
    );

    assert.ok(
      shift.breakStart > shift.start &&
      shift.breakEnd < shift.end,
    );
  }

  assert.ok(
    result.schedule.every((part) => part.missingEmployees === 0),
  );

  checkCoverage(result, input);
});
