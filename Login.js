const mongoose = require("mongoose");

const loginSchema = new mongoose.Schema({
  username: String,
  password: String,
  role: String,
  pname: String,
});

module.exports = mongoose.model("Login", loginSchema,'projects');
