const { getMonthRange } = require("./dates");

function getMonthWorkCalendar(month) {
  const range = getMonthRange(month);

  if (!range) {
    throw new Error("Neteisingas mėnuo.");
  }

  let workdays = 0;

  for (let day = 1; day <= range.daysInMonth; day++) {
    const date = new Date(
      month + "-" + String(day).padStart(2, "0") + "T00:00:00Z",
    );

    const weekday = date.getUTCDay();

    if (weekday >= 1 && weekday <= 5) {
      workdays++;
    }
  }

  return {
    workdays,
    shortenedDays: 0,
  };
}

function getMonthlyHours(calendar, employmentFraction) {
  if (![0.25, 0.5, 0.75, 1].includes(employmentFraction)) {
    throw new Error("Neteisingas etatas.");
  }

  return calendar.workdays * 8 * employmentFraction;
}

module.exports = {
  getMonthWorkCalendar,
  getMonthlyHours,
};