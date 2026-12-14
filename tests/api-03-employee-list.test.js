const test = require("node:test");

const {
  assert,
  request,
  expectStatus,
  generate,
  withTenants,
} = require("./apiHelpers.cjs");

test("Kiekvienas vadovas gauna tik savo parduotuvės darbuotojus", async () => {
  await withTenants(async (a, b) => {


      for (const tenant of [a, b]) {
        const result = await request(
          "GET",
          "/api/employees",
          tenant.MANAGER.token,
        );

        expectStatus(result, 200);

        assert.deepEqual(
          result.body.employees.map((person) => person.id),
          [tenant.EMPLOYEE.employeeId],
        );
      }
    
  });
});
