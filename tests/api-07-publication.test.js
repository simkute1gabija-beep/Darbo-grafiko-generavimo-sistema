const test = require("node:test");

const {
  assert,
  request,
  expectStatus,
  generate,
  withTenants,
} = require("./apiHelpers.cjs");

test("Juodraštis nematomas darbuotojui; svetimo grafiko skelbti negalima", async () => {
  await withTenants(async (a, b) => {

    const settings = await request(
      "PATCH",
      "/api/store-settings",
      a.MANAGER.token,
      {
        openingTime: "11:00",
        closingTime: "16:00",
      },
    );

    expectStatus(settings, 200);


      const draft = await generate(a, "11:00", "16:00");

      const hidden = await request(
        "GET",
        "/api/my-schedule?month=2026-12",
        a.EMPLOYEE.token,
      );

      expectStatus(hidden, 200);
      assert.equal(hidden.body.published, false);

      const url =
        "/api/schedules/" + draft.scheduleId + "/publish";

      // Kitos įmonės vadovui draudžiama.
      expectStatus(
        await request("POST", url, b.MANAGER.token),
        404,
      );

      // Paprastam darbuotojui draudžiama.
      expectStatus(
        await request("POST", url, a.EMPLOYEE.token),
        403,
      );

      // Savo parduotuvės vadovui leidžiama.
      expectStatus(
        await request("POST", url, a.MANAGER.token),
        200,
      );

      const own = await request(
        "GET",
        "/api/my-schedule?month=2026-12",
        a.EMPLOYEE.token,
      );

      expectStatus(own, 200);
      assert.equal(own.body.published, true);
      assert.ok(own.body.shifts.length > 0);

      assert.ok(
        own.body.shifts.every((shift) => {
          return shift.employeeId === a.EMPLOYEE.employeeId;
        }),
      );

      // Pertraukos išsaugotos ir grąžinamos darbuotojui.
      assert.ok(
        own.body.shifts.some((shift) => {
          return shift.breakStart && shift.breakEnd;
        }),
      );
    
  });
});
