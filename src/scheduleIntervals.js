function invalid(message) {
  const error = new Error(message);
  error.status = 400;
  throw error;
}

function validateIntervals(input, store) {
  const timeFormat = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  if (!store.openingTime || !store.closingTime) {
    invalid("Pirmiausia nustatyk parduotuvės darbo pradžią ir pabaigą.");
  }
  if (!Array.isArray(input) || input.length === 0 || input.length > 24) {
    invalid("Pridėk nuo 1 iki 24 darbuotojų poreikio intervalų.");
  }

  const intervals = input.map((interval) => {
    if (
      !interval || typeof interval.start !== "string" || typeof interval.end !== "string" ||
      !timeFormat.test(interval.start) || !timeFormat.test(interval.end) ||
      interval.start >= interval.end
    ) invalid("Kiekviename intervale įvesk pradžią ir vėlesnę pabaigą tą pačią dieną.");

    if (!Number.isSafeInteger(interval.required) || interval.required < 0) {
      invalid("Darbuotojų skaičius turi būti sveikas skaičius nuo 0.");
    }
    if (interval.start < store.openingTime || interval.end > store.closingTime) {
      invalid("Intervalai turi tilpti į parduotuvės darbo laiką.");
    }
    return { start: interval.start, end: interval.end, required: interval.required };
  });
  intervals.sort((first, second) => first.start.localeCompare(second.start));

  if (intervals[0].start !== store.openingTime || intervals.at(-1).end !== store.closingTime) {
    invalid("Intervalai turi apimti visą parduotuvės darbo laiką.");
  }
  for (let i = 1; i < intervals.length; i++) {
    if (intervals[i - 1].end !== intervals[i].start) {
      invalid("Intervalai negali persidengti ar turėti tarpų. Jei darbuotojų nereikia, nurodyk 0.");
    }
  }
  return intervals;
}

module.exports = { validateIntervals };
