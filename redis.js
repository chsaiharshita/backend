// redis.js
const Redis = require('redis');
const client = Redis.createClient({
  url: process.env.REDIS_URL || 'redis://localhost:6379'
});

client.on('error', err => console.error('Redis Error:', err));
client.connect();

module.exports = client;
