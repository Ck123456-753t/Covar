import mongoose from "mongoose";

import { getConfig } from "./env.js";

const state = {
  status: "disconnected"
};

export async function connectDatabase({
  required = getConfig().nodeEnv === "production"
} = {}) {
  const config = getConfig();
  const uri = config.mongodbUri;

  if (!uri) {
    state.status = "unavailable";

    if (required) {
      throw new Error("MONGODB_URI is required");
    }

    console.warn("COVARA DATABASE UNAVAILABLE: MONGODB_URI is not configured");
    return false;
  }

  try {
    await mongoose.connect(uri, {
      dbName: config.mongodbDbName,
      autoIndex: false,
      serverSelectionTimeoutMS: config.mongodbSelectionTimeoutMs
    });

    state.status = "connected";
    console.log("COVARA DATABASE CONNECTED");
    return true;
  } catch (error) {
    state.status = "unavailable";

    if (required) {
      throw error;
    }

    console.warn(`COVARA DATABASE UNAVAILABLE: ${error.message}`);
    return false;
  }
}

export function databaseStatus() {
  if (mongoose.connection.readyState === 1) {
    return "connected";
  }

  return state.status;
}

export function isDatabaseConnected() {
  return databaseStatus() === "connected";
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }

  state.status = "disconnected";
}
