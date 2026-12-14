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

test("Įprastas: du darbuotojai padengia keturių valandų poreikį", () => {
  const input = day([employee(1), employee(2)]);
  const result = generateSchedule([input]);

  assert.equal(result.shifts.length, 2);

  const employeeIds = result.shifts.map((shift) => shift.employeeId);
  assert.equal(new Set(employeeIds).size, 2);

  assert.ok(
    result.shifts.every((shift) => {
      return shift.start === "10:00" && shift.end === "14:00";
    }),
  );

  assert.ok(
    result.schedule.every((part) => part.missingEmployees === 0),
  );

  checkCoverage(result, input);
});
