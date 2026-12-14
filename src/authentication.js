const jwt = require("jsonwebtoken");
const db = require("./database");

async function checkLogin(req, res, next) {
  const authorization = req.get("Authorization");

  if (!authorization || !authorization.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Pirmiausia prisijunk.",
    });
  }

  const token = authorization.slice(7);
  let tokenData;

  try {
    tokenData = jwt.verify(token, process.env.JWT_SECRET, {
      algorithms: ["HS256"],
    });
  } catch (error) {
    return res.status(401).json({
      error: "Prisijungimas nebegalioja. Prisijunk iš naujo.",
    });
  }

  if (
    typeof tokenData.sub !== "string" ||
    !/^[1-9]\d*$/.test(tokenData.sub)
  ) {
    return res.status(401).json({
      error: "Neteisingas prisijungimo žetonas.",
    });
  }

  try {
    const [users] = await db.execute(
      `SELECT id, company_id, store_id, name, role
       FROM users
       WHERE id = ? AND is_active = 1`,
      [tokenData.sub],
    );

    if (users.length === 0) {
      return res.status(401).json({
        error: "Paskyra nerasta arba išjungta.",
      });
    }

    req.user = users[0];

    next();
  } catch (error) {
    console.error(error);

    res.status(500).json({
      error: "Nepavyko patikrinti prisijungimo.",
    });
  }
}

module.exports = { checkLogin };