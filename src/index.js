// Serverio nustatymai, užklausų prijungimas ir paleidimas.
require("dotenv").config();
const express = require("express");
const path = require("node:path");

const company = require("./company");
const employees = require("./employees");
const schedule = require("./schedule");
const availability = require("./availability");
const registration = require("./registration");
const login = require("./login");
const managers = require("./managers");
const stores = require("./stores");

const app = express();

app.use(express.json());
app.use(login);
app.use(registration);
app.use(express.static(path.join(__dirname, "../public")));

app.use(company);
app.use(stores);
app.use(managers);
app.use(employees);
app.use(schedule);
app.use(availability);

app.listen(3000, () => {
  console.log("Atidaryk http://localhost:3000");
});
