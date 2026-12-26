import cors from "cors";
import express from "express";
import helmet from "helmet";
import mongoose from "mongoose";
import os from "node:os";
import { env, isAllowedClientOrigin } from "./config/env.js";
import { authRoutes } from "./routes/authRoutes.js";
import { workspaceRoutes } from "./routes/workspaceRoutes.js";
import { channelRoutes } from "./routes/channelRoutes.js";
import { messageRoutes } from "./routes/messageRoutes.js";
import { ZodError } from "zod";
import { uploadRoutes } from "./routes/uploadRoutes.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (isAllowedClientOrigin(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error("Origin is not allowed"));
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "32kb" }));
  app.use(express.urlencoded({ extended: false, limit: "32kb" }));

  app.get("/api/health", (_req, res) => {
    const localNetworkUrls = Object.entries(os.networkInterfaces())
      .filter(([name]) => !/vEthernet|WSL|VMware|VirtualBox|Hyper-V/i.test(name))
      .flatMap(([, addresses]) => addresses || [])
      .filter(
        (address) =>
          address.family === "IPv4" &&
          !address.internal &&
          (/^10\./.test(address.address) ||
            /^172\.(1[6-9]|2\d|3[01])\./.test(address.address) ||
            /^192\.168\./.test(address.address)),
      )
      .sort((left, right) => {
        const leftPriority = left.address.startsWith("192.168.") ? 0 : 1;
        const rightPriority = right.address.startsWith("192.168.") ? 0 : 1;
        return leftPriority - rightPriority;
      })
      .map((address) => `http://${address.address}:5173`);

    res.json({
      success: true,
      data: {
        status: "ok",
        database:
          mongoose.connection.readyState === 1 ? "connected" : "disconnected",
        localNetworkUrls,
      },
    });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/workspaces", workspaceRoutes);
  app.use("/api/channels", channelRoutes);
  app.use("/api", messageRoutes);
  app.use("/api/uploads", uploadRoutes);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: "NOT_FOUND", message: "Route not found" },
    });
  });

  app.use((error, _req, res, _next) => {
    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: error.issues[0]?.message || "Invalid request",
          fields: error.flatten(),
        },
      });
    }

    if (env.nodeEnv !== "production") {
      console.error(error);
    }
    res.status(error.statusCode || 500).json({
      success: false,
      error: {
        code: error.code || "INTERNAL_ERROR",
        message:
          env.nodeEnv === "production"
            ? "Internal server error"
            : error.message,
      },
    });
  });

  return app;
}
