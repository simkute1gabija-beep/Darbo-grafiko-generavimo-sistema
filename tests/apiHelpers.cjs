require("dotenv").config();

const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const bcrypt = require("bcryptjs");
const db = require("../src/database");

const baseUrl =
  process.env.TEST_API_URL || "http://127.0.0.1:3000";

const password = "Test-only-Password-123!";
const runId = randomUUID().replaceAll("-", "");
const companyIds = [];

// Siunčia tikrą HTTP užklausą.
// Kiekvienai apsaugotai užklausai JWT perduodamas iš naujo.
async function request(method, url, token, data) {
  const headers = {
    "Content-Type": "application/json",
  };

  if (token) {
    headers.Authorization = "Bearer " + token;
  }

  const response = await fetch(baseUrl + url, {
    method,
    headers,
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: AbortSignal.timeout(30000),
  });

  return {
    status: response.status,
    body: await response.json(),
  };
}

// Klaidos atveju parodo ir serverio atsakymą.
function expectStatus(result, status) {
  assert.equal(
    result.status,
    status,
    JSON.stringify(result.body),
  );
}

// Sukuria atskirą testinę įmonę ir keturių rolių paskyras.
async function createTenant(label, passwordHash) {
  const companyName = "TEST_" + label + "_" + runId;

  const [company] = await db.execute(
    "INSERT INTO companies (name) VALUES (?)",
    [companyName],
  );

  const companyId = company.insertId;
  companyIds.push(companyId);

  const [store] = await db.execute(
    `INSERT INTO stores
     (company_id, name, opening_time, closing_time)
     VALUES (?, ?, '10:00', '15:00')`,
    [companyId, companyName],
  );

  const people = {};

  for (const role of [
    "COMPANY",
    "MANAGER",
    "DEPUTY_MANAGER",
    "EMPLOYEE",
  ]) {
    const username =
      "test_" + label + "_" + role + "_" + runId;

    const [user] = await db.execute(
      `INSERT INTO users
       (company_id, store_id, username, password_hash, name, role)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        role === "COMPANY" ? null : store.insertId,
        username,
        passwordHash,
        role,
        role,
      ],
    );

    let employeeId = null;

    if (role !== "COMPANY") {
      const [employee] = await db.execute(
        `INSERT INTO employees
         (company_id, user_id, employment_fraction)
         VALUES (?, ?, 1)`,
        [companyId, user.insertId],
      );

      employeeId = employee.insertId;
    }

    // Prisijungiama per tikrą login API.
    const login = await request(
      "POST",
      "/api/login",
      null,
      { username, password },
    );

    expectStatus(login, 200);
    assert.ok(login.body.token);

    people[role] = {
      userId: user.insertId,
      employeeId,
      username,
      token: login.body.token,
    };
  }

  // Įsitikiname, kad serveris ir testai naudoja tą pačią DB.
  const identity = await request(
    "GET",
    "/api/company",
    people.COMPANY.token,
  );

  expectStatus(identity, 200);
  assert.equal(identity.body.companyName, companyName);

  return {
    companyId,
    storeId: store.insertId,
    ...people,
  };
}

// Pašalina tik šio bandymo sukurtų įmonių duomenis.
async function cleanup() {
  for (const companyId of companyIds) {
    // Pirma trinamos priklausomos eilutės.
    const tables = [
      "shifts",
      "staffing_requirements",
      "schedules",
      "availability",
      "employees",
      "users",
      "store_working_hours",
      "stores",
    ];

    for (const table of tables) {
      await db.execute(
        "DELETE FROM " + table + " WHERE company_id = ?",
        [companyId],
      );
    }

    await db.execute(
      "DELETE FROM companies WHERE id = ?",
      [companyId],
    );
  }
}

async function generate(tenant, start, end) {
  const result = await request(
    "POST",
    "/api/schedule/generate",
    tenant.MANAGER.token,
    {
      month: "2026-12",
      intervals: [{ start, end, required: 1 }],
    },
  );

  expectStatus(result, 201);
  return result.body;
}


async function withTenants(run) {
  try {
    const passwordHash = await bcrypt.hash(password, 10);

    const a = await createTenant("A", passwordHash);
    const b = await createTenant("B", passwordHash);

    await run(a, b);
  } finally {
    try {
      await cleanup();
    } finally {
      await db.end();
    }
  }
}

module.exports = {
  assert,
  request,
  expectStatus,
  generate,
  withTenants,
};
