require('dotenv').config({ path: './server1.env' });
const express = require('express');
const jwt = require('jsonwebtoken');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// /generateToken
app.post("/api/auth/generateToken", (req, res) => {
  const { pname, payload, secret } = req.body;
  if (!pname || !payload || !secret)
    return res.status(400).json({ error: "Missing pname, payload, or secret" });

  try {
    const baseProject = pname.toLowerCase().match(/^p\d+/)?.[0];

    const tokenPayload = {
      username: payload.username,
       role: payload.role,     // ? ADD THIS
      pname: baseProject
    };

    const token = jwt.sign(tokenPayload, secret, { expiresIn: "1h" });

    res.json({ pname: baseProject, token });
  } catch (err) {
    console.error("Token generation failed:", err);
    res.status(500).json({ error: "Failed to generate token" });
  }
});

app.post("/api/auth/validateToken", (req, res) => {
  const { pname, token, secret } = req.body;
  if (!pname || !token || !secret)
    return res.status(400).json({ error: "Missing pname, token, or secret" });

  try {
    const decoded = jwt.verify(token, secret); // just verify signature and expiration
    res.json({ pname, valid: true, payload: decoded });
  } catch (err) {
    res.json({
      pname,
      valid: false,
      error: err.name === "TokenExpiredError" ? "Token expired" : "Invalid token"
    });
  }
});


// ===== Start Token Server =====
app.listen(6000, () => console.log(' TokenServer running on port 6000'));
