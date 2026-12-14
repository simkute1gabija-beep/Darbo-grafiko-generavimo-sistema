async function getManagerStore(connection, user) {
  if (!["MANAGER", "DEPUTY_MANAGER"].includes(user.role)) {
    const error = new Error("Šis veiksmas leidžiamas tik vadovui arba pavaduotojui.");
    error.status = 403;
    throw error;
  }

  const [stores] = await connection.execute(
    `SELECT s.id, s.name,
            TIME_FORMAT(s.opening_time, '%H:%i') AS openingTime,
            TIME_FORMAT(s.closing_time, '%H:%i') AS closingTime
     FROM stores s
     JOIN users u ON u.store_id = s.id AND u.company_id = s.company_id
     WHERE u.id = ? AND u.company_id = ? AND u.is_active = 1
       AND u.role IN ('MANAGER', 'DEPUTY_MANAGER')`,
    [user.id, user.company_id],
  );

  if (stores.length === 0) {
    const error = new Error("Tau nepriskirta parduotuvė. Priskirk ją įmonės paskyroje.");
    error.status = 403;
    throw error;
  }

  return stores[0];
}

module.exports = { getManagerStore };
