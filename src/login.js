const express = require("express");//narsykles
const bcrypt = require("bcryptjs");//slaptazodys
const jwt = require("jsonwebtoken");//prisijungimo zetonas
const db = require("./database");//valdyt uzklausas

const router = express.Router();

if (!process.env.JWT_SECRET) {
  throw new Error("Faile .env trūksta JWT_SECRET.");
}

router.post("/api/login", async (req, res) => {
  const { username, password } = req.body ?? {};

  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    username.trim() === "" ||
    password === ""
  ) {
    return res.status(400).json({
      error: "Įvesk prisijungimo vardą ir slaptažodį.",
    });
  }

  try {
    const [users] = await db.execute(
      `SELECT id, username, password_hash, name, role, company_id
       FROM users
       WHERE username = ? AND is_active = 1`,
      [username.trim()],
    );

    const user = users[0];

    if (!user) {
      return res.status(401).json({
        error: "Neteisingas prisijungimo vardas arba slaptažodis.",
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      user.password_hash,
    );

    if (!passwordMatches) {
      return res.status(401).json({
        error: "Neteisingas prisijungimo vardas arba slaptažodis.",
      });
    }

    const token = jwt.sign(
      {},
      process.env.JWT_SECRET,
      {
        subject: String(user.id),
        algorithm: "HS256",
        expiresIn: "2h",
      },
    );

    res.json({
      token: token,
      user: {
        name: user.name,
        role: user.role,
      },
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      error: "Nepavyko prisijungti.",
    });
  }
});

module.exports = router;