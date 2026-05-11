const express = require("express");
const router = express.Router();
const { Pool } = require("pg");
const mongoose = require("mongoose");

// ?? PostgreSQL Pool
const pool = new Pool({
  user: process.env.PG_USER,
  host: process.env.PG_HOST,
  database: process.env.PG_DATABASE,
  password: process.env.PG_PASSWORD,
  port: process.env.PG_PORT,
});

// ?? Mongoose Schema
const ProjectSchema = new mongoose.Schema({
  pname: { type: String, required: true },
  cno: { type: String, required: true },
  data: { type: mongoose.Schema.Types.Mixed, required: true },
});

const Project =
  mongoose.models.Project || mongoose.model("Project", ProjectSchema);

// ========================================================
// ?? POST /api/data
// Inserts into BOTH MongoDB + PostgreSQL
// ========================================================
router.post("/", async (req, res, next) => {
  const { pname, cno, data } = req.body;

  if (!pname || !cno || !data)
    return res
      .status(400)
      .json({ message: "pname, cno, and data are required" });

  try {
    // --------------------------
    // 1?? Insert into MongoDB
    // --------------------------
    const newProject = new Project({ pname, cno, data });
    const mongodbResult = await newProject.save();

    // --------------------------
    // 2?? Insert into PostgreSQL
    // --------------------------
    const postgresQuery = `
        INSERT INTO data (pname, cno, data)
        VALUES ($1, $2, $3)
        RETURNING *
    `;

    const postgresResult = await pool.query(postgresQuery, [
      pname,
      cno,
      data,
    ]);

    // --------------------------
    // 3?? Return Success Response
    // --------------------------
    res.status(201).json({
      message: "Inserted into MongoDB and PostgreSQL",
      mongodb: mongodbResult,
      postgres: postgresResult.rows[0],
    });
  } catch (err) {
    console.error("? Insert Error:", err);
    next(err);
  }
});

module.exports = router;
