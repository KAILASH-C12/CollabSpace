import mongoose from "mongoose";
import { env } from "../src/config/env.js";

if (!env.mongoUri) {
  console.error("MONGO_URI is missing. Copy .env.example to .env and add your MongoDB Atlas URI.");
  process.exit(1);
}

try {
  await mongoose.connect(env.mongoUri, {
    serverSelectionTimeoutMS: 10000,
  });
  await mongoose.connection.db.admin().ping();
  console.log(`MongoDB connection verified: ${mongoose.connection.host}/${mongoose.connection.name}`);
} catch (error) {
  console.error("MongoDB connection failed:");
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
