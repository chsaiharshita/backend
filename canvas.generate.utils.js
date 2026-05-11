const { createCanvas } = require("canvas");

// Core function to generate CAPTCHA canvas
const generateCoreCaptcha = (text) => {
  const canvas = createCanvas(200, 100);
  const ctx = canvas.getContext("2d");

  // Background
  ctx.fillStyle = "#f0f0f0";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Draw each character with rotation and random y-offset
  ctx.font = "30px Arial";
  ctx.fillStyle = "#000";
  const xStart = 20;
  const yStart = 50;
  for (let i = 0; i < text.length; i++) {
    const char = text.charAt(i);
    ctx.save();
    const x = xStart + i * 30;
    const y = yStart + (Math.random() * 10 - 5); // random y-offset
    ctx.translate(x, y);
    ctx.rotate(Math.random() * 0.4 - 0.2); // random rotation
    ctx.fillText(char, 0, 0);
    ctx.restore();
  }

  // Draw noise lines
  for (let i = 0; i < 8; i++) {
    ctx.strokeStyle = "#" + ((Math.random() * 0xffffff) << 0).toString(16).padStart(6, "0");
    ctx.beginPath();
    ctx.moveTo(Math.random() * canvas.width, Math.random() * canvas.height);
    ctx.lineTo(Math.random() * canvas.width, Math.random() * canvas.height);
    ctx.stroke();
  }

  // Draw random dots
  for (let i = 0; i < 100; i++) {
    ctx.fillStyle = "#" + ((Math.random() * 0xffffff) << 0).toString(16).padStart(6, "0");
    ctx.beginPath();
    ctx.arc(Math.random() * canvas.width, Math.random() * canvas.height, 1, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
};

// Main function: returns canvas or base64 image
const generateCaptcha = (text, convert) => {
  const canvas = generateCoreCaptcha(text);
  if (convert === "base64") return canvas.toDataURL(); // return base64 image
  return canvas; // return canvas object
};

module.exports = generateCaptcha;
