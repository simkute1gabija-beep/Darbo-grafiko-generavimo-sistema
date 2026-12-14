const { getPaidMinutes, planBreaks } = require("./breakPlanner");
const { timeToMinutes, minutesToTime } = require("./time");

function getEndForPaidMinutes(start, paidMinutes, minimum, latestEnd) {
  for (const duration of [paidMinutes, paidMinutes + 60]) {
    const end = start + duration;

    if (
      duration >= minimum &&
      end <= latestEnd &&
      getPaidMinutes(start, end) === paidMinutes
    ) {
      return end;
    }
  }

  return null;
}

function findBestShift(
  day,
  missing,
  assignedEmployeeIds,
  hoursByEmployee,
  minimum,
  maximum,
) {
  let bestShift = null;

  for (const employee of day.employees) {
    if (employee.dayOff === true || assignedEmployeeIds.has(employee.id)) {
      continue;
    }

    const assignedHours =
      hoursByEmployee.get(employee.id) ?? employee.assignedHours ?? 0;

    let remainingMinutes = Infinity;
    if (employee.monthlyHours !== undefined) {
      remainingMinutes = Math.round(
        (employee.monthlyHours - assignedHours) * 60,
      );
    }

    // Tuščias prieinamumas reiškia, kad tinka visas darbo laikas.
    const availableStart = timeToMinutes(employee.availableFrom || day.open);
    const availableEnd = timeToMinutes(employee.availableTo || day.close);
    const firstStart = Math.max(availableStart, timeToMinutes(day.open));
    const lastEnd = Math.min(availableEnd, timeToMinutes(day.close));

    // 360 min. = 6 val., 480 min. = 8 val.
    let regularMaximum;

    if (employee.employmentFraction < 1) {
      regularMaximum = 420; // 6 darbo valandos + 1 val. pertrauka.
    } else {
      regularMaximum = 540; // 8 darbo valandos + 1 val. pertrauka.
    }

    let shiftMaximum;

    if (maximum === Infinity) {
      shiftMaximum = regularMaximum;
    } else {
      shiftMaximum = maximum;
    }

    for (let start = firstStart; start + minimum <= lastEnd; start++) {
      let latestEnd = Math.min(lastEnd, start + shiftMaximum);

      if (Number.isFinite(remainingMinutes)) {
        latestEnd = Math.min(latestEnd, start + remainingMinutes + 60);

        if (latestEnd - start <= 240) {
          latestEnd = Math.min(latestEnd, start + remainingMinutes);
        }
      }
      if (latestEnd < start + minimum) {
        continue;
      }

      let coveredMinutes = 0;
      let end = start + minimum;

      for (let minute = start; minute < latestEnd; minute++) {
        if (missing[minute] > 0) {
          coveredMinutes++;
          // Pamaina trunka bent minimumą ir gali tęstis iki paskutinės
          // minutės, kurią darbuotoja dar padeda padengti.
          end = Math.max(end, minute + 1);
        }
      }
      if (
        getPaidMinutes(start, end) > remainingMinutes &&
        end - start <= 240 &&
        latestEnd - start > 240
      ) {
        end = Math.max(end, start + 241);
      }

      if (getPaidMinutes(start, end) > remainingMinutes || end > latestEnd) {
        continue;
      }

      const leftAfterShift = remainingMinutes - getPaidMinutes(start, end);

      // Nepaliekame mažesnio nei 3 valandų likučio,
      // kurio vėliau nebebūtų galima paskirti.
      if (
        Number.isFinite(remainingMinutes) &&
        leftAfterShift > 0 &&
        leftAfterShift < 180
      ) {
        const fullEnd = getEndForPaidMinutes(
          start,
          remainingMinutes,
          minimum,
          latestEnd,
        );

        const balancedEnd = getEndForPaidMinutes(
          start,
          remainingMinutes - 180,
          minimum,
          latestEnd,
        );

        if (fullEnd !== null) {
          end = fullEnd;
        } else if (balancedEnd !== null) {
          end = balancedEnd;
        } else {
          continue;
        }

        coveredMinutes = 0;

        for (let minute = start; minute < end; minute++) {
          if (missing[minute] > 0) {
            coveredMinutes++;
          }
        }
      }
      if (coveredMinutes === 0) {
        continue;
      }

      const availability = lastEnd - firstStart;
      const coversMore =
        bestShift === null || coveredMinutes > bestShift.coveredMinutes;

      let winsTie = false;

      if (bestShift !== null && coveredMinutes === bestShift.coveredMinutes) {
        if (remainingMinutes > bestShift.remainingMinutes) {
          winsTie = true;
        } else if (remainingMinutes === bestShift.remainingMinutes) {
          winsTie = availability < bestShift.availability;
        }
      }
      if (coversMore || winsTie) {
        bestShift = {
          employee,
          start,
          end,
          coveredMinutes,
          availability,
          remainingMinutes,
          assignedHours,
        };
      }
    }
  }

  return bestShift;
}
function hasWorkedPreviousFiveDays(employeeId, date, shifts) {
  const previousDay = new Date(date + "T00:00:00Z");

  for (let i = 0; i < 5; i++) {
    previousDay.setUTCDate(previousDay.getUTCDate() - 1);
    const previousDate = previousDay.toISOString().slice(0, 10);

    const worked = shifts.some((shift) => {
      return shift.employeeId === employeeId && shift.date === previousDate;
    });

    if (!worked) {
      return false;
    }
  }
  return true;
}

function reduceStaffingShortage(missing, start, end) {
  for (let minute = start; minute < end; minute++) {
    missing[minute] = Math.max(0, missing[minute] - 1);
  }
}

function generateSchedule(days, previousShifts = []) {
  const schedule = [];
  const shifts = [];
  const hoursByEmployee = new Map();

  const sortedDays = days.slice().sort((first, second) => {
    return first.date.localeCompare(second.date);
  });

  for (const day of sortedDays) {
    if (day.intervals.length === 0) {
      continue;
    }

    const intervals = day.intervals.slice();
    intervals.sort((first, second) => first.start.localeCompare(second.start));

    // Jei demo duomenyse nėra atskirų darbo valandų, naudojame poreikio ribas.
    const firstInterval = intervals[0];
    const lastInterval = intervals[intervals.length - 1];
    const shiftHistory = previousShifts.concat(shifts);

    const eligibleEmployees = day.employees.filter((employee) => {
      return !hasWorkedPreviousFiveDays(employee.id, day.date, shiftHistory);
    });
    const workDay = {
      ...day,
      employees: eligibleEmployees,
      open: day.open || firstInterval.start,
      close: day.close || lastInterval.end,
    };

    const missing = new Array(1440).fill(0);
    const assignedEmployeeIds = new Set();

    for (const interval of intervals) {
      const start = timeToMinutes(interval.start);
      const end = timeToMinutes(interval.end);

      for (let minute = start; minute < end; minute++) {
        missing[minute] = interval.required;
      }
    }

    const dayStartIndex = shifts.length;
    const fixedShifts = day.fixedShifts ?? [];

    for (const fixedShift of fixedShifts) {
      const start = timeToMinutes(fixedShift.start);
      const end = timeToMinutes(fixedShift.end);

      shifts.push({
        date: day.date,
        employeeId: fixedShift.employeeId,
        name: fixedShift.name,
        start: fixedShift.start,
        end: fixedShift.end,
      });

      assignedEmployeeIds.add(fixedShift.employeeId);

      const previousHours =
        hoursByEmployee.get(fixedShift.employeeId) ??
        fixedShift.assignedHours ??
        0;
      const workedMinutes = getPaidMinutes(start, end);

      hoursByEmployee.set(
        fixedShift.employeeId,
        previousHours + workedMinutes / 60,
      );
    }

    const shiftAssignmentStages = [
      { minimum: 240, maximum: Infinity }, // Įprastos pamainos iki 6 arba 8 val.
      { minimum: 240, maximum: 540 }, // Jei lieka trūkumas, galima iki 8 val.
      { minimum: 180, maximum: 239 }, // 3 val. išimtis, jei vis dar trūksta.
    ];

    for (const stage of shiftAssignmentStages) {
      while (true) {
        const shift = findBestShift(
          workDay,
          missing,
          assignedEmployeeIds,
          hoursByEmployee,
          stage.minimum,
          stage.maximum,
        );

        if (shift === null) {
          break;
        }

        const employee = shift.employee;
        assignedEmployeeIds.add(employee.id);

        shifts.push({
          date: day.date,
          employeeId: employee.id,
          name: employee.name,
          start: minutesToTime(shift.start),
          end: minutesToTime(shift.end),
        });

        const shiftHours = getPaidMinutes(shift.start, shift.end) / 60;
        hoursByEmployee.set(employee.id, shift.assignedHours + shiftHours);

        reduceStaffingShortage(missing, shift.start, shift.end);
      }
    }
    let finalMissing = planBreaks(shifts.slice(dayStartIndex), intervals);

    // Jei po pertraukų trūksta žmonių, ieškome papildomo darbuotojo.
    while (finalMissing.some((count) => count > 0)) {
      let extraShift = null;

      for (const stage of shiftAssignmentStages) {
        extraShift = findBestShift(
          workDay,
          finalMissing,
          assignedEmployeeIds,
          hoursByEmployee,
          stage.minimum,
          stage.maximum,
        );

        if (extraShift) break;
      }

      if (!extraShift) break;

      const employee = extraShift.employee;
      assignedEmployeeIds.add(employee.id);

      shifts.push({
        date: day.date,
        employeeId: employee.id,
        name: employee.name,
        start: minutesToTime(extraShift.start),
        end: minutesToTime(extraShift.end),
      });

      hoursByEmployee.set(
        employee.id,
        extraShift.assignedHours +
          getPaidMinutes(extraShift.start, extraShift.end) / 60,
      );

      finalMissing = planBreaks(shifts.slice(dayStartIndex), intervals);
    }

    // Jei trūkumas pasikeičia viduryje intervalo, išveda atskiras jo dalis.
    for (const interval of intervals) {
      let start = timeToMinutes(interval.start);
      const end = timeToMinutes(interval.end);

      for (let minute = start + 1; minute <= end; minute++) {
        if (minute === end || finalMissing[minute] !== finalMissing[start]) {
          schedule.push({
            date: day.date,
            start: minutesToTime(start),
            end: minutesToTime(minute),
            missingEmployees: finalMissing[start],
          });

          start = minute;
        }
      }
    }
  }

  return { schedule, shifts, hoursByEmployee };
}

module.exports = { generateSchedule };
