const test = require("node:test");

const {
  assert,
  request,
  expectStatus,
  generate,
  withTenants,
} = require("./apiHelpers.cjs");

test("Pasikeitus prieinamumui, seno juodraščio paskelbimas atmetamas", async () => {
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

      const changed = await request(
        "POST",
        "/api/availability",
        a.EMPLOYEE.token,
        {
          date: "2026-12-01",
          from: "",
          to: "",
          dayOff: true,
        },
      );

      expectStatus(changed, 200);

      const published = await request(
        "POST",
        "/api/schedules/" + draft.scheduleId + "/publish",
        a.MANAGER.token,
      );

      expectStatus(published, 409);
    
  });
});
