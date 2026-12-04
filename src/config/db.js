const mongoose = require('mongoose');

let isMongoConnected = false;
let lastMongoError = '';

const connectDB = async () => {
  if (process.env.VERCEL && !process.env.MONGODB_URI) {
    isMongoConnected = false;
    lastMongoError = 'MONGODB_URI environment variable is not set on Vercel';
    console.warn(`[DATABASE WARNING] ${lastMongoError}`);
    return false;
  }

  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/boostbev', {
      serverSelectionTimeoutMS: 5000 // 5 seconds timeout
    });
    isMongoConnected = true;
    lastMongoError = '';
    console.log(`[DATABASE] MongoDB Connected: ${conn.connection.host}`);
    return true;
  } catch (error) {
    isMongoConnected = false;
    lastMongoError = String(error.message || 'Connection failed').replace(/mongodb(\+srv)?:\/\/\S+/gi, '[redacted-uri]');
    console.warn(`\n[DATABASE WARNING] MongoDB connection failed: ${lastMongoError}`);
    console.warn(`[DATABASE WARNING] Falling back to Local JSON Database persistence.\n`);
    return false;
  }
};

const getMongoStatus = () => isMongoConnected && mongoose.connection.readyState === 1;
const getMongoError = () => lastMongoError;

module.exports = { connectDB, getMongoStatus, getMongoError };
