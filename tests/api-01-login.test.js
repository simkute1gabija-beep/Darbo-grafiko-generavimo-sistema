const test = require("node:test");

const {
  assert,
  request,
  expectStatus,
  generate,
  withTenants,
} = require("./apiHelpers.cjs");

test("Be JWT arba su pakeistu JWT duomenys negrąžinami", async () => {
  await withTenants(async (a, b) => {


      expectStatus(
        await request("GET", "/api/employees"),
        401,
      );

      expectStatus(
        await request(
          "GET",
          "/api/employees",
          a.MANAGER.token + "x",
        ),
        401,
      );

      const wrong = await request(
        "POST",
        "/api/login",
        null,
        {
          username: a.MANAGER.username,
          password: "wrong-password",
        },
      );

      expectStatus(wrong, 401);
    
  });
});
