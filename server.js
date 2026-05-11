require('dotenv').config({ path: './server1.env' });
const express = require('express');
const mongoose = require('mongoose');
const axios = require('axios');
const cors = require('cors');
const swaggerUi = require("swagger-ui-express");
const swaggerSpec = require("./swagger");
const dataRoutes = require("./routes/index");
//const { connectRabbitMQ} = require('./routes/addData');
const adminRoutes=require("./routes/admin");
const uploadRoutes = require("./routes/upload");
const Login = require("./models/Login"); // adjust path to your model file

const app = express();
app.use(express.json());
app.use(cors());
/*
connectRabbitMQ()
  .then(() => console.log('RabbitMQ is ready'))
  .catch(err => {
    console.error('Failed to connect RabbitMQ:', err);
    process.exit(1); // stop server if RabbitMQ is required
  });
*/
const client=require("./utils/redis");
// ===== MongoDB Connection =====
mongoose.connect(process.env.MONGO_URI, {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => console.log("✅ Connected to MongoDB"))
.catch(err => {
  console.error("❌ MongoDB connection error:", err);
  process.exit(1);
});

// Define AppError once � at the top of server.js
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}
// ===== Project Secrets =====
const projectSecrets = {
  p0: process.env.P0_SECRET,
  p7: process.env.P7_SECRET,
  p8: process.env.P8_SECRET,
  p9: process.env.P9_SECRET,
};

// ===== Helper =====
function getBaseProject(pname) {
  if (!pname || typeof pname !== 'string') return '';
  pname = pname.toLowerCase();
  if (projectSecrets[pname]) return pname;
  const match = pname.match(/^p\d+/);
  return match ? match[0] : '';
}

// ===== MongoDB Login model =====

// ===== Swagger docs =====
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

// ===== Admin Login Route =====
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password, captcha, captchaId } = req.body;

    // 1️⃣ Validate presence of required fields
    if (!username || !password)
      return res.status(400).json({ error: 'Username or password missing' });

    if (!captchaId || !captcha)
      return res.status(400).json({ message: 'Captcha is required' });

    // 2️⃣ Verify CAPTCHA first
    const storedCaptcha = await client.get(`captcha:${captchaId}`);
    if (!storedCaptcha)
      return res.status(400).json({ message: 'Captcha expired or invalid' });

    await client.del(`captcha:${captchaId}`); // one-time use

    if (storedCaptcha !== captcha)
      return res.status(401).json({ message: 'Invalid CAPTCHA' });

    // 3️⃣ Now verify user credentials
    const user = await Login.findOne({
      username: new RegExp(`^${username}$`, 'i'),
      password
    });

    if (!user)
      return res.status(401).json({ error: 'Invalid credentials' });

    // 4️⃣ Token generation logic
    const baseProject = getBaseProject(user.pname);
    const secret = projectSecrets[baseProject];
    if (!secret) return res.status(400).json({ error: 'Unknown project' });

    const response = await axios.post(`${process.env.SERVER2_URL}/api/auth/generateToken`, {
      pname: user.pname,
      payload: { username: user.username,role:user.role},
      secret
    });

    // ✅ Success response
    res.json({
      message: 'Admin login successful',
      pname: response.data.pname,
      username: user.username,
      role: user.role,      
      token: response.data.token
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});


// ===== Auth/Component Data Routes =====
app.use("/api/auth/nodeAdmin", adminRoutes);
app.use("/api/auth/siteAdmin", uploadRoutes);

app.use("/api", dataRoutes);


// ===== Fallback for unmatched /api routes =====
app.use((req, res, next) => {
  if (req.path.startsWith("/api/")) {
    const pname = req.path.split("/api/")[1]?.toLowerCase();

    // Check if pname looks like a project or component
    if (/^p\d+$/i.test(pname)) {
      return next(new AppError("Invalid project name. Please enter a valid project name.", 400));
    } else if (/^(p\d+c\d+|p\d+ac\d+)$/i.test(pname)) {
      return next(new AppError("Invalid component name. Please enter a valid component name.", 400));
    } else {
      return next(new AppError("Invalid project name format. Please enter a valid project name.", 400));
    }
  }

  // For everything else (non-API routes)
  next();
});

// ===== Global Error Handler =====
app.use((err, req, res, next) => {
  console.error("Global Error:", err);

  if (err instanceof AppError) {
    return res.status(err.statusCode || 400).json({ error: err.message });
  }
    // If an error already has a status, respect it
  if (err.status) {
    return res.status(err.status).json({ error: err.message });
  }

  // Handle specific known errors
  if (err.message?.toLowerCase().includes("token")) {
    return res.status(403).json({ error: "Invalid or expired token" });
  }

   res.status(500).json({ error:"Internal Server Error" });
});

// ===== Start App Server =====
const PORT = process.env.PORT;
app.listen(PORT, () => console.log(`AppServer running on port ${PORT}`));