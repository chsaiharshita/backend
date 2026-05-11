require("dotenv").config({ path: "./server1.env" });
const { v4: uuidv4 } = require("uuid");
const client = require("../utils/redis");
const express = require("express");
const router = express.Router();
const mongoose = require("mongoose");
const axios = require("axios");
const generateCaptcha = require("../utils/canvas.generate.utils");
const generateRandomText = require("../utils/randomText.generate");
// ? IMPORTANT: Load Login model
require("../models/Login");

// ===== Dynamic MongoDB model =====
const projectSchema = new mongoose.Schema({}, { strict: false });
const Project = mongoose.models.Projects || mongoose.model("Projects", projectSchema, "projects");

// ===== Project secrets =====
const projectSecrets = {
  p0: process.env.P0_SECRET,
  p7: process.env.P7_SECRET,
  p8: process.env.P8_SECRET,
  p9: process.env.P9_SECRET,
};

// ===== Helper: extract project prefix =====
function getBaseProject(pname) {
  if (!pname || typeof pname !== "string") return "";
  const match = pname.toLowerCase().match(/^p\d+/);
  return match ? match[0] : "";
}

// ===== Helper: verify token remotely =====
async function verifyToken(pname, token) {
  const baseProject = getBaseProject(pname);
  const secret = projectSecrets[baseProject];
  if (!secret) throw new Error(`Unknown project: ${pname}`);

  const response = await axios.post(`${process.env.SERVER2_URL}/api/auth/validateToken`, {
    pname,
    token,
    secret,
  });

  if (!response.data.valid) throw new Error("Invalid token");
  return response.data.payload; // includes username, role, etc.
}

// ===== Middleware: Token Validation =====
async function checkToken(req, res, next) {
  try {
    const tokenHeader = req.headers["authorization"];
    const pname = String(req.headers["x-pname"] || "").trim().toLowerCase();

    if (!tokenHeader)
      return res.status(401).json({ error: "No token provided" });
    if (!pname)
      return res.status(400).json({ error: "Project name (x-pname) required" });

    const token = tokenHeader.replace(/^Bearer\s+/i, "").trim();

    // ?? Validate token (calls SERVER2)
    const payload = await verifyToken(pname, token);
    if (!payload || !payload.username) {
      return res.status(401).json({ error: "Invalid token payload" });
    }

    // ?? Fetch latest user record
    const Login = mongoose.model("Login");
    const user = await Login.findOne({ username: new RegExp(`^${payload.username}$`, "i") }).lean();
    if (!user) {
      return res.status(401).json({ error: "User not found" });
    }

    // ?? Optional: check project match
    const baseProjectFromPname = getBaseProject(user.pname);
    if (baseProjectFromPname !== getBaseProject(pname)) {
      return res.status(403).json({ error: "User project mismatch" });
    }

    // ?? Attach user details for next middleware
    req.user = payload;
    req.userRole = payload.role || user.role; // ? add role here
    req.pname = pname;

    next();
  } catch (err) {
    console.error("? Token verification failed:", err.message);
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

// ===== Middleware: Role Check =====
function checkRole(allowedRoles = []) {
  return (req, res, next) => {
    try {
      const userRole = req.userRole || req.headers["x-role"];
      console.log("?? checkRole():", { userRole, allowedRoles });

      if (!userRole)
        return res.status(403).json({ error: "Access denied: role missing" });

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

// ===== CAPTCHA Route =====
router.get("/captcha", async (req, res) => {
  try {
    const captchaText = generateRandomText(true, 5, true);
    const captchaId = uuidv4();

    await client.setEx(`captcha:${captchaId}`, 120, captchaText);

    const type = req.query.type || "image";
    if (type === "base64") {
      const imageBase64 = generateCaptcha(captchaText, "base64");
      return res.json({
        success: true,
        captchaId,
        image: imageBase64,
      });
    } else {
      const canvas = generateCaptcha(captchaText, "image");
      res.setHeader("Content-Type", "image/png");
      canvas.createPNGStream().pipe(res);
    }
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: "Failed to generate CAPTCHA" });
  }
});

// ===== GET project items =====
router.get("/", checkToken, checkRole(["nodeadmin"]), async (req, res) => {
  const { pname } = req.query;
  if (!pname) return res.status(400).json({ error: "pname is required" });

  try {
    const projectPrefix = pname.match(/^p\d+/)?.[0];
    const authComponents = await Project.find(
      { pname: { $regex: `${projectPrefix}ac\\d+$`, $ne: `${projectPrefix}ac050` } },
      { pname: 1, ptitle: 1, _id: 1, a: 1 }
    );
    res.json(authComponents);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || "Failed to fetch data" });
  }
});

// ===== POST new item =====
router.post("/:pname", checkToken, checkRole(["nodeadmin"]), async (req, res) => {
  const { pname } = req.params;
  try {
    const { aname, avalue, title } = req.body;
    const TITLE_MAX = 100;
    const ANAME_MAX = 500;

    if (title && title.length > TITLE_MAX)
      return res.status(400).json({ error: `Title cannot exceed ${TITLE_MAX} characters` });
    if (!aname)
      return res.status(400).json({ error: "aname is required" });
    if (aname.length > ANAME_MAX)
      return res.status(400).json({ error: `aname cannot exceed ${ANAME_MAX} characters` });

    let project = await Project.findOne({ pname });
    const newItem = { _id: new mongoose.Types.ObjectId(), aname, avalue: avalue ?? null };

    if (!project) {
      project = new Project({
        pname,
        pdomain: getBaseProject(pname),
        ptitle: title || pname,
        a: [newItem],
      });
    } else {
      if (!Array.isArray(project.a)) project.a = [];
      project.a.push(newItem);
      if (title) project.ptitle = title;
    }

    project.markModified("a");
    await project.save();

    res.status(200).json({
      message: "Item added successfully",
      item: newItem,
      title: project.ptitle,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || "Failed to add item" });
  }
});

// ===== PUT update single item =====
router.put("/:pname/:id", checkToken, checkRole(["nodeadmin"]), async (req, res) => {
  const { pname, id } = req.params;
  try {
    const project = await Project.findOne({ pname });
    if (!project) return res.status(404).json({ error: "Project not found" });

    if (!Array.isArray(project.a)) project.a = [];

    const index = project.a.findIndex((item) => item._id.toString() === id);
    if (index === -1) return res.status(404).json({ error: "Item not found" });

    if (req.body.aname !== undefined) project.a[index].aname = req.body.aname;
    if (req.body.avalue !== undefined) project.a[index].avalue = req.body.avalue;

    project.markModified("a");
    await project.save();

    res.status(200).json(project.a[index]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || "Failed to update item" });
  }
});

// ===== DELETE single subdocument =====
router.delete("/:pname/:id", checkToken, checkRole(["nodeadmin"]), async (req, res) => {
  const { pname, id } = req.params;
  try {
    if (!mongoose.Types.ObjectId.isValid(id))
      return res.status(400).json({ error: "Invalid subdocument ID" });

    const updatedProject = await Project.findOneAndUpdate(
      { pname },
      { $pull: { a: { _id: new mongoose.Types.ObjectId(id) } } },
      { new: true }
    );

    if (!updatedProject)
      return res.status(404).json({ error: "Subdocument not found" });

    res.json({ message: "Item deleted successfully", project: updatedProject.a });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || "Failed to delete item" });
  }
});

// ===== DELETE whole project =====
router.delete("/:pname", checkToken, checkRole(["nodeadmin"]), async (req, res) => {
  const { pname } = req.params;
  try {
    await Project.findOneAndDelete({ pname });
    res.json({ message: `Project ${pname} deleted` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || "Failed to delete project" });
  }
});

module.exports = router;
