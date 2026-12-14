function isLeadershipRole(role) {
  return role === "MANAGER" || role === "DEPUTY_MANAGER";
}

module.exports = { isLeadershipRole };