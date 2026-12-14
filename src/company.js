const express = require("express");
const db = require("./database");
const { checkLogin } = require("./authentication");

const router = express.Router();

router.get("/api/company", checkLogin, async (req, res) => {
  if (req.user.role !== "COMPANY") {//pirmiausia tikrina checklogin is authentication.js
    return res.status(403).json({
      error: "Šis veiksmas leidžiamas tik įmonės paskyrai.",
    });
  }

  try {
    const [companies] = await db.execute(
      "SELECT id, name FROM companies WHERE id = ?",
      [req.user.company_id],
    );

    if (companies.length === 0) {
      return res.status(404).json({
        error: "Įmonė nerasta.",
      });
    }

    res.json({
      companyName: companies[0].name,
      userName: req.user.name,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      error: "Nepavyko gauti įmonės duomenų.",
    });
  }
});

module.exports = router;