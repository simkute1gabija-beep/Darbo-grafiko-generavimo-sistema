const { timeToMinutes, minutesToTime } = require("./time");

function getPaidMinutes(start, end) {
  const duration = end - start;
  return duration > 240 ? duration - 60 : duration;
}

function planBreaks(shifts, intervals) {
  const required = new Array(1440).fill(0);
  const working = new Array(1440).fill(0);

  for (const interval of intervals) {
    for (
      let minute = timeToMinutes(interval.start);
      minute < timeToMinutes(interval.end);
      minute++
    ) {
      required[minute] = interval.required;
    }
  }

  const people = shifts.map((shift) => {
    delete shift.breakStart;
    delete shift.breakEnd;

    const person = {
      shift,
      start: timeToMinutes(shift.start),
      end: timeToMinutes(shift.end),
    };

    for (let minute = person.start; minute < person.end; minute++) {
      working[minute]++;
    }

    return person;
  });

  const longShifts = people.filter((person) => person.end - person.start > 240);

  const initialWorking = working.slice();
  let attempts = 0;

  function apply(person, start, direction) {
    for (let minute = start; minute < start + 60; minute++) {
      working[minute] += direction;
    }

    if (direction === -1) {
      person.shift.breakStart = minutesToTime(start);
      person.shift.breakEnd = minutesToTime(start + 60);
    } else {
      delete person.shift.breakStart;
      delete person.shift.breakEnd;
    }
  }

  function options(person, strict) {
    const prefix = [0];

    for (let minute = 0; minute < 1440; minute++) {
      let penalty = 0;

      if (strict) {
        // Jei vienas išeitų, žmonių nepakaktų.
        if (working[minute] <= required[minute]) {
          penalty = 1;
        }
      } else {
        // Kiek žmonių liktų vienam išėjus pertraukos
        const remainingWorkers = working[minute] - 1;

        // Kiek tada trūktų
        const missingWorkers = required[minute] - remainingWorkers;

        if (missingWorkers > 0) {
          penalty = missingWorkers;
        }
      }
      prefix.push(prefix[minute] + penalty);
    }

    const choices = [];
    const middle = (person.start + person.end - 60) / 2;

    for (let start = person.start + 1; start <= person.end - 61; start++) {
      const penalty = prefix[start + 60] - prefix[start];

      if (!strict || penalty === 0) {
        choices.push({
          start,
          penalty,
          distance: Math.abs(start - middle),
        });
      }
    }

    choices.sort(
      (a, b) =>
        a.penalty - b.penalty || a.distance - b.distance || a.start - b.start,
    );

    return choices;
  }

  function search(remaining) {
    if (remaining.length === 0) return true;
    if (++attempts > 3000) return false;

    let selected;
    let selectedOptions;

    for (const person of remaining) {
      const choices = options(person, true);

      if (!choices.length) return false;

      if (!selected || choices.length < selectedOptions.length) {
        selected = person;
        selectedOptions = choices;
      }
    }

    const next = remaining.filter((person) => person !== selected);

    for (const choice of selectedOptions) {
      apply(selected, choice.start, -1);

      if (search(next)) return true;

      apply(selected, choice.start, 1);

      if (attempts > 3000) break;
    }

    return false;
  }

  if (!search(longShifts)) {
    // Jei padengimo suderinti nepavyko, pertraukos vis tiek skiriamos,
    // o tikras darbuotojų trūkumas grąžinamas rezultatui.
    for (let minute = 0; minute < 1440; minute++) {
      working[minute] = initialWorking[minute];
    }

    for (const person of longShifts) {
      delete person.shift.breakStart;
      delete person.shift.breakEnd;
    }

    longShifts.sort((a, b) => a.end - a.start - (b.end - b.start));

    for (const person of longShifts) {
      apply(person, options(person, false)[0].start, -1);
    }
  }

  return required.map((count, minute) => Math.max(0, count - working[minute]));
}

module.exports = { getPaidMinutes, planBreaks };
