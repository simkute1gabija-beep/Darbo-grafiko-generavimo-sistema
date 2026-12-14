const test = require("node:test");

const {
  assert,
  request,
  expectStatus,
  generate,
  withTenants,
} = require("./apiHelpers.cjs");

test("Rolės: įmonė valdo vadovus, vadovas ir pavaduotojas – darbuotojus", async () => {
  await withTenants(async (a, b) => {


      expectStatus(
        await request("GET", "/api/managers", a.COMPANY.token),
        200,
      );

      expectStatus(
        await request("GET", "/api/managers", a.MANAGER.token),
        403,
      );

      expectStatus(
        await request("GET", "/api/employees", a.MANAGER.token),
        200,
      );

      expectStatus(
        await request(
          "GET",
          "/api/employees",
          a.DEPUTY_MANAGER.token,
        ),
        200,
      );

      expectStatus(
        await request("GET", "/api/employees", a.EMPLOYEE.token),
        403,
      );
    
  });
});
