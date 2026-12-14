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

test("Pertraukos riba: 4 valandoms nėra, 4 val. 1 min. jau yra", () => {
  const shifts = [
    {
      start: "10:00",
      end: "14:00",
      breakStart: "11:00",
      breakEnd: "12:00",
    },
    {
      start: "10:00",
      end: "14:01",
    },
  ];

  planBreaks(shifts, [
    { start: "10:00", end: "14:01", required: 0 },
  ]);

  // Sutrumpintai pamainai sena pertrauka pašalinama.
  assert.equal(shifts[0].breakStart, undefined);
  assert.equal(shifts[0].breakEnd, undefined);

  assert.equal(
    timeToMinutes(shifts[1].breakEnd) -
      timeToMinutes(shifts[1].breakStart),
    60,
  );

  assert.equal(getPaidMinutes(600, 840), 240);
  assert.equal(getPaidMinutes(600, 841), 181);
});
