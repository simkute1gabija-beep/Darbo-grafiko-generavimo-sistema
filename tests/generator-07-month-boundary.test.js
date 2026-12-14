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

test("Mėnesio riba: po ankstesnių penkių darbo dienų skiriamas poilsis", () => {
  const history = [26, 27, 28, 29, 30].map((number) => {
    return {
      employeeId: 1,
      date: "2026-11-" + number,
    };
  });

  const result = generateSchedule(
    [
      day([employee(1)]),
      day([employee(1)], { date: "2026-12-02" }),
    ],
    history,
  );

  assert.equal(result.shifts.length, 1);
  assert.equal(result.shifts[0].date, "2026-12-02");

  // Ankstesnio mėnesio valandos nepridedamos.
  assert.equal(result.hoursByEmployee.get(1), 4);
});
