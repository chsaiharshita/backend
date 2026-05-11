const express = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const axios = require("axios");

const router = express.Router();


// ===== Helper: get base project =====
function getBaseProject(pname) {
  if (!pname || typeof pname !== "string") return "";
  const match = pname.toLowerCase().match(/^p\d+/);
  return match ? match[0] : "";
}

// ===== Multer setup (shared storage) =====
if (!fs.existsSync("uploads")) fs.mkdirSync("uploads");

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/"),
  filename: (req, file, cb) => cb(null, Date.now() + "-" + file.originalname),
});

// === Specific filters ===
const jsonFileFilter = (req, file, cb) => {
  if (file.mimetype === "application/json") cb(null, true);
  else cb(new Error("INVALID_JSON_TYPE"));
};

const imageFileFilter = (req, file, cb) => {
  if (file.mimetype.startsWith("image/")) cb(null, true);
  else cb(new Error("INVALID_IMAGE_TYPE"));
};

const uploadJson = multer({ storage, fileFilter: jsonFileFilter });
const uploadImages = multer({ storage, fileFilter: imageFileFilter });

// ===== Project Secrets =====
const projectSecrets = {
  p0: process.env.P0_SECRET,
  p7: process.env.P7_SECRET,
  p8: process.env.P8_SECRET,
  p9: process.env.P9_SECRET,
};

// ===== Helper to verify token =====
async function verifyToken(pname, token) {
  const baseProject = getBaseProject(pname);
  const secret = projectSecrets[baseProject];
  if (!secret) throw new Error(`Unknown project: ${pname}`);

  const response = await axios.post(`${process.env.SERVER2_URL}/api/auth/validateToken`, {
    pname: baseProject,
    token,
    secret,
  });

  if (!response.data.valid) throw new Error("Invalid token");
  return response.data.payload;
}

// ===== Middleware: Token Validation + Role Verification =====
async function checkToken(req, res, next) {
  try {
    const tokenHeader = req.headers["authorization"];
    const pnameHeader = String(req.headers["x-pname"] || "").trim().toLowerCase();

    if (!tokenHeader) return res.status(401).json({ error: "No token provided" });
    if (!pnameHeader) return res.status(400).json({ error: "Project name (x-pname) required" });

    const token = tokenHeader.replace(/^Bearer\s+/i, "").trim();

    const payload = await verifyToken(pnameHeader, token); // this now returns DB role
    console.log("Decoded token:", payload);

    req.user = {
      username: payload.username,
      role: payload.role, // always latest role from DB
      pname: payload.pname
    };
    req.pname = pnameHeader;

    next();
  } catch (err) {
    console.error("Token verification failed:", err.message);
    res.status(401).json({ error: "Invalid or expired token" });
  }
}


// ===== Role-checking middleware (DB-driven) =====
function checkRole(allowedRoles = []) {
  return (req, res, next) => {
    try {
      // Use the role set by checkToken
      const userRole = req.user && req.user.role;

      console.log("?? checkRole():", { userRole, allowedRoles });

      if (!userRole) return res.status(403).json({ error: "Access denied: role missing" });

      if (!allowedRoles.map(r => r.toLowerCase()).includes(userRole.toLowerCase())) {
        return res.status(403).json({ error: "Access denied: insufficient role" });
      }

      next();
    } catch (err) {
      console.error("Role check error:", err);
      return res.status(500).json({ error: "Role verification failed" });
    }
  };
}

// ===== JSON Upload Route =====
router.post("/json", checkToken,checkRole(["siteadmin"]), (req, res, next) => {
  uploadJson.single("jsonFile")(req, res, (err) => {
    if (err) {
      if (err.message === "INVALID_JSON_TYPE") {
        return res.status(400).json({
          error: "Invalid file type. Only JSON files are allowed."
        });
      }
      return res.status(400).json({ error: "Error uploading JSON file." });
    }
    next();
  });
}, async (req, res) => {
  try {
    const pname = req.pname;
    const jsonFile = req.file;
    if (!jsonFile) return res.status(400).json({ error: "No JSON file provided." });

    // ?? Extract filename (without timestamp or extension)
    const originalName = jsonFile.originalname;
    const baseName = path.basename(originalName, path.extname(originalName)).toLowerCase(); 
    // e.g. p7_sitedata.json ? baseName = "p7_sitedata"

    const jsonPath = path.join(__dirname, "..", jsonFile.path);

    let jsonData;
    try {
      const jsonText = fs.readFileSync(jsonPath, "utf-8");
      jsonData = JSON.parse(jsonText);
    } catch (err) {
      fs.unlinkSync(jsonPath);
      return res.status(400).json({ error: "Invalid JSON file format." });
    }

    const FileSchema = new mongoose.Schema({}, { strict: false });
    const Site = mongoose.models.projects || mongoose.model("projects", FileSchema, "projects");

    if (!Array.isArray(jsonData)) jsonData = [jsonData];

    // ?? Delete only old data with same filename
    const deleteResult = await Site.deleteMany({ filename: baseName });

    // ?? Add metadata to each document
    const dataWithMeta = jsonData.map(item => ({
      ...item,
      filename: baseName,
      uploadedAt: new Date()
    }));

    const insertedDocs = await Site.insertMany(dataWithMeta);
    fs.unlinkSync(jsonPath);

    res.json({
 insertedDocs
           });

  } catch (err) {
    console.error("? JSON upload error:", err);
    res.status(500).json({ error: "Failed to process JSON upload." });
  }
});


// ===== Image Upload Route =====
router.post("/image", checkToken, checkRole(["siteadmin"]),(req, res, next) => {
  uploadImages.array("images", 10)(req, res, (err) => {
    if (err) {
      if (err.message === "INVALID_IMAGE_TYPE") {
        return res.status(400).json({ error: "Invalid image type. Only JPG, PNG, or GIF allowed." });
      }
      return res.status(400).json({ error: "Error uploading image(s)." });
    }
    next();
  });
}, async (req, res) => {
  const pname = req.pname;
  if (!pname) return res.status(400).json({ error: "Missing pname" });

  try {
    if (!req.files || req.files.length === 0)
      return res.status(400).json({ error: "No images provided." });

    const FileSchema = new mongoose.Schema({}, { strict: false });
    const Site = mongoose.models.projects || mongoose.model("projects", FileSchema, "projects");

    const imageDocs = [];
    for (const img of req.files) {
      const imgPath = img.path;
      //const imgData = fs.readFileSync(imgPath);
      imageDocs.push({
        type: "image",
        filename: img.originalname,
        contentType: img.mimetype,
      //  data: imgData,
	path: img.path,  
        uploadedAt: new Date(),
      });
          }

  const savedImages = await Site.insertMany(imageDocs);
    res.json(savedImages);
  } catch (err) {
    console.error("❌ Image upload error:", err);
    res.status(500).json({ error: "Failed to process image upload." });
  }
});

module.exports = router;
