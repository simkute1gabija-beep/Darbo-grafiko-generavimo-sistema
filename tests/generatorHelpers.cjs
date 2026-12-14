
const test = require("node:test");
const assert = require("node:assert/strict");

const { generateSchedule } = require("../src/scheduleGenerator");
const { planBreaks, getPaidMinutes } = require("../src/breakPlanner");
const { timeToMinutes } = require("../src/time");
const { buildSchedule } = require("../src/scheduleData");
const { validateIntervals } = require("../src/scheduleIntervals");

// Paruošia testinį darbuotoją.
// changes leidžia konkrečiame teste pakeisti jo duomenis.
function employee(id, changes = {}) {
  return {
    id,
    name: "Testas " + id,
    employmentFraction: 1,
    monthlyHours: 184,
    ...changes,
  };
}

// Paruošia vieną testinę dieną.
function day(employees, changes = {}) {
  return {
    date: "2026-12-01",
    open: "10:00",
    close: "14:00",
    employees,
    intervals: [
      { start: "10:00", end: "14:00", required: 2 },
    ],
    fixedShifts: [],
    ...changes,
  };
}

// Nepriklausomai perskaičiuoja žmonių skaičių kiekvieną minutę.
// Taip patikriname, ar generatorius teisingai praneša apie trūkumą.
function checkCoverage(result, inputDay) {
  for (const interval of inputDay.intervals) {
    for (
      let minute = timeToMinutes(interval.start);
      minute < timeToMinutes(interval.end);
      minute++
    ) {
      const working = result.shifts.filter((shift) => {
        const inside =
          shift.date === inputDay.date &&
          minute >= timeToMinutes(shift.start) &&
          minute < timeToMinutes(shift.end);

        const onBreak =
          shift.breakStart &&
          minute >= timeToMinutes(shift.breakStart) &&
          minute < timeToMinutes(shift.breakEnd);

        return inside && !onBreak;
      }).length;

      const reported = result.schedule.filter((part) => {
        return (
          part.date === inputDay.date &&
          minute >= timeToMinutes(part.start) &&
          minute < timeToMinutes(part.end)
        );
      });

      assert.equal(reported.length, 1);

      assert.equal(
        reported[0].missingEmployees,
        Math.max(0, interval.required - working),
      );
    }
  }
}


module.exports = {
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
};
