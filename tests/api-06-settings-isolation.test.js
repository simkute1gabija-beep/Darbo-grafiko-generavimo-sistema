const test = require("node:test");

const {
  assert,
  request,
  expectStatus,
  generate,
  withTenants,
} = require("./apiHelpers.cjs");

test("A nustatymo pakeitimas keičia A grafiką, B nustatymai ir rezultatas nekinta", async () => {
  await withTenants(async (a, b) => {


      const beforeA = await generate(a, "10:00", "15:00");
      const beforeB = await generate(b, "10:00", "15:00");

      const changed = await request(
        "PATCH",
        "/api/store-settings",
        a.MANAGER.token,
        {
          openingTime: "11:00",
          closingTime: "16:00",
        },
      );

      expectStatus(changed, 200);

      const bSettings = await request(
        "GET",
        "/api/store-settings",
        b.MANAGER.token,
      );

      expectStatus(bSettings, 200);
      assert.equal(bSettings.body.store.openingTime, "10:00");
      assert.equal(bSettings.body.store.closingTime, "15:00");

      const afterA = await generate(a, "11:00", "16:00");
      const afterB = await generate(b, "10:00", "15:00");

      assert.ok(
        beforeA.shifts.length > 0 &&
        afterA.shifts.length > 0,
      );

      assert.notDeepEqual(beforeA.shifts, afterA.shifts);

      assert.ok(
        afterA.shifts.every((shift) => {
          return shift.start >= "11:00" && shift.end <= "16:00";
        }),
      );

      assert.deepEqual(beforeB.shifts, afterB.shifts);
      assert.deepEqual(beforeB.schedule, afterB.schedule);
    
  });
});
