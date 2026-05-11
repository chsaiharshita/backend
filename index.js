require('dotenv').config({ path: './server1.env' });
const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");
const { Pool } = require("pg");
const dataRouter = require("./addData");

router.use("/data", dataRouter); // now /api/data points to addData.js

//MongoDB Setup 

const ProjectSchema = new mongoose.Schema({}, { strict: false });
const Project =
  mongoose.models.Project ||
  mongoose.model("Project", ProjectSchema, "projects");

// PostgreSQL Setup 
const pool = new Pool({
  user: process.env.PG_USER,
  host: process.env.PG_HOST,
  database: process.env.PG_DATABASE,
  password: process.env.PG_PASSWORD,
  port: process.env.PG_PORT,
});


// Custom Error 
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
   Error.captureStackTrace(this, this.constructor);
  }
}

// Parse "a" field into array
function parseAField(aField) {
  if (typeof aField === "string" && aField.trim()) {
    const parsedData = [];
    const regex = /(aname|name):(.+?)(?:\|)?\s*avalue:(.+?)(?:\n|$)/gi;
    let match;
    while ((match = regex.exec(aField)) !== null) {
      const aname = match[2].trim();
      let avalue = match[3].trim().replace(/^"(.*)"$/, "$1");
      if (avalue === "null") avalue = null;
      parsedData.push({ aname, avalue });
    }
    return parsedData;
  }
  return aField;
}

// Wrap DB fetches with validation
async function fetchOrThrow(query, type) {
  const data = await query;
  if (
    !data ||
    (Array.isArray(data) && data.length === 0) ||
    (typeof data === "object" && !Array.isArray(data) && Object.keys(data).length === 0)
  ) {
    throw new AppError(`No data found for this ${type}.`, 404);
  }
  return data;
}


//  Routes 

// Add this at the very top of the file
router.use((req, res, next) => {
  // If the URL starts with /auth or /captcha, skip this router
  const skipPaths = ["/auth", "/captcha"];
  if (skipPaths.some(path => req.path.startsWith(path))) {
    return next("route"); // skip to next matching route
  }
  next();
});

// /api/:pname ? project/component
// /api/:pname ? project/component
router.get("/:pname", async (req, res, next) => {
  const { pname } = req.params;
  const lowerName = pname.toLowerCase();

  try {
    if (!lowerName) {
      throw new AppError("No project or component name provided.", 400);
    }

    // Fetch valid projects & components dynamically 
    // Normalize distinct lists to lowercase
const validProjects = (await Project.distinct("pname", { pname: { $regex: /^p\d+$/i } }))
  .map(name => name.toLowerCase());

const validComponents = (await Project.distinct("pname", { pname: { $regex: /^(p\d+c\d+|p\d+ac\d+)$/i }
 }))
  .map(name => name.toLowerCase());

    //  PROJECT HANDLING 
    if (/^p\d+$/i.test(lowerName)) {
      if (!validProjects.includes(lowerName)) {
        throw new AppError("Invalid project name. Please enter a valid project name.", 400);
      }

      const projectDoc = await fetchOrThrow(
    Project.findOne({ pname: new RegExp(`^${lowerName}$`, "i") }).lean(),
     "project"
);
      const parsedData = parseAField(projectDoc.a);

      return res.json({
        pname: projectDoc.pname,
        pdomain: projectDoc.pdomain,
        ptitle: projectDoc.ptitle || null,
        a: parsedData,
      });
    }

    // COMPONENT HANDLING 
    if (/^(p\d+c\d+|p\d+ac\d+)$/i.test(lowerName)) {
     if (!validComponents.includes(lowerName)) {
       throw new AppError("Invalid component name. Please enter a valid component name.", 400);
    }

     

      // MongoDB (p0, p7, p9 components) 
      const doc = await Project.findOne({ pname: new RegExp(`^${lowerName}$`, "i") }).lean();
 
      if (!doc) {
        throw new AppError("Invalid component name. Please enter a valid component name.", 400);
      }

    
      let parsedData = {};
      if (doc.a && (!Array.isArray(doc.a) || doc.a.length > 0)) {
      parsedData = parseAField(doc.a);
      }

      return res.json({
        pname: doc.pname,
        pdomain: doc.pdomain,
        ptitle: doc.ptitle || null,
        a: parsedData,
      });
    }

    
  } catch (err) {
    if (!(err instanceof AppError)) {
      console.error("Unexpected error:", err);
      return next(new AppError("Unexpected server error", 500));
    }
    next(err);
  }
});

// Fallback if no matching pname or invalid pattern
router.use((req, res, next) => {
  const pname = req.params?.pname || req.path.replace(/^\//, "");
  if (!pname) {
    return next(new AppError("Invalid project name format. Please enter a valid pname (e.g., p1, p1c2, p1ac3).", 400));
  }

  if (/^p\d+$/i.test(pname)) {
    return next(new AppError("Invalid project name. Please enter a valid project name.", 400));
  }

  if (/^(p\d+c\d+|p\d+ac\d+)$/i.test(pname)) {
    return next(new AppError("Invalid component name. Please enter a valid component name.", 400));
  }

  return next(new AppError("Invalid project name format. Please enter a valid pname (e.g., p1, p1c2, p1ac3).", 400));
});

module.exports = router;
