const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("./database");

const router = express.Router();

router.post("/api/register-company", async (req, res) => {
  const { companyName, name, username, password } = req.body ?? {};

  if (
    typeof companyName !== "string" ||
    typeof name !== "string" ||
    typeof username !== "string" ||
    typeof password !== "string"
  ) {
    return res.status(400).json({
      error: "Užpildyk visus laukus.",
    });
  }

  const cleanCompanyName = companyName.trim();
  const cleanName = name.trim();
  const cleanUsername = username.trim();

  if (
    cleanCompanyName.length === 0 ||
    cleanCompanyName.length > 100 ||
    cleanName.length === 0 ||
    cleanName.length > 100
  ) {
    return res.status(400).json({
      error: "Įmonės pavadinimas ir vardas turi būti nuo 1 iki 100 simbolių.",
    });
  }

  if (!/^[a-zA-Z0-9._-]{3,100}$/.test(cleanUsername)) {
    return res.status(400).json({
      error:
        "Prisijungimo vardas turi būti 3–100 simbolių: lotyniškos raidės, skaičiai, taškas, brūkšnelis arba pabraukimas.",
    });
  }

  if (
    password.length < 8 ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    return res.status(400).json({
      error: "Slaptažodis turi būti bent 8 simbolių ir neviršyti 72 baitų.",
    });
  }

  let connection;

  try {
    const passwordHash = await bcrypt.hash(password, 12);

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [companyResult] = await connection.execute(
      "INSERT INTO companies (name) VALUES (?)",
      [cleanCompanyName],
    );

    await connection.execute(
      `INSERT INTO users
       (company_id, username, password_hash, name, role)
       VALUES (?, ?, ?, ?, 'COMPANY')`,
      [
        companyResult.insertId,
        cleanUsername,
        passwordHash,
        cleanName,
      ],
    );

    await connection.commit();

    res.status(201).json({
      message: "Įmonė ir jos paskyra sėkmingai sukurtos.",
    });
  } catch (error) {
    if (connection) {
      await connection.rollback().catch(console.error);
    }

    if (error.code === "ER_DUP_ENTRY") { //pasikartojanti unikali reikšmė
      return res.status(409).json({
        error: "Toks prisijungimo vardas jau naudojamas.",
      });
    }

    console.error(error);

    res.status(500).json({
      error: "Nepavyko užregistruoti įmonės.",
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

module.exports = router;