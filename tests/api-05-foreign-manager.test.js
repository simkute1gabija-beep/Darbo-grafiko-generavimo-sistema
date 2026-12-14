const test = require("node:test");

const {
  assert,
  request,
  expectStatus,
  generate,
  withTenants,
} = require("./apiHelpers.cjs");

test("Įmonė negali perkelti svetimo vadovo į savo parduotuvę", async () => {
  await withTenants(async (a, b) => {


      const result = await request(
        "PATCH",
        "/api/managers/" + b.MANAGER.userId + "/store",
        a.COMPANY.token,
        { storeId: a.storeId },
      );

      expectStatus(result, 404);

      const list = await request(
        "GET",
        "/api/managers",
        b.COMPANY.token,
      );

      expectStatus(list, 200);

      const manager = list.body.managers.find(
        (person) => person.id === b.MANAGER.userId,
      );

      assert.equal(manager.store_id, b.storeId);
    
  });
});
