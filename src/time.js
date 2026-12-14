function timeToMinutes(time) {
  // Pvz., '13:30' padalijame į '13' ir '30'.
  const parts = time.split(":");

  // Tekstą paverčiame skaičiais.
  const hours = Number(parts[0]);
  const minutes = Number(parts[1]);

  // 13 * 60 + 30 = 810 minučių nuo vidurnakčio.
  return hours * 60 + minutes;
}

function minutesToTime(minutes) {
  const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
  const minutesText = String(minutes % 60).padStart(2, "0");
  return `${hours}:${minutesText}`;
}

module.exports = { timeToMinutes, minutesToTime };
