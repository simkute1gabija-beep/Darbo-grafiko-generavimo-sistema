// Pasirinkto mėnesio dienų skaičius, pirma ir paskutinė datos.
function getMonthRange(month) {
  if (
    typeof month !== "string" ||
    !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month)
  ) {
    return null;
  }

  const [year, monthNumber] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();

  return {
    daysInMonth,
    firstDate: `${month}-01`,
    lastDate: `${month}-${daysInMonth}`,
  };
}

module.exports = { getMonthRange };
