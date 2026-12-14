const test = require("node:test");

const {
  assert,
  request,
  expectStatus,
  generate,
  withTenants,
} = require("./apiHelpers.cjs");

test("Svetimo darbuotojo ID pakeitimas atmetamas, jo etatas nepasikeičia", async () => {
  await withTenants(async (a, b) => {


      const foreign = await request(
        "PATCH",
        "/api/employees/" + b.EMPLOYEE.employeeId + "/employment",
        a.MANAGER.token,
        { employmentFraction: 0.5 },
      );

      expectStatus(foreign, 404);

      const list = await request(
        "GET",
        "/api/employees",
        b.MANAGER.token,
      );

      expectStatus(list, 200);

      assert.equal(
        Number(list.body.employees[0].employment_fraction),
        1,
      );

      // Savo darbuotojo etatą keisti leidžiama.
      const own = await request(
        "PATCH",
        "/api/employees/" + a.EMPLOYEE.employeeId + "/employment",
        a.MANAGER.token,
        { employmentFraction: 0.75 },
      );

      expectStatus(own, 200);
      assert.equal(own.body.employmentFraction, 0.75);
    
  });
});
