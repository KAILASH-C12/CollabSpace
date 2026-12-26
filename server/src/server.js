import http from "node:http";
import { Server } from "socket.io";
import { createApp } from "./app.js";
import { connectDatabase } from "./config/db.js";
import {
  env,
  isAllowedClientOrigin,
  isCloudinaryConfigured,
  validateEnvironment,
} from "./config/env.js";
import { registerSockets } from "./sockets/socketManager.js";

async function start() {
  validateEnvironment();
  if (env.nodeEnv === "production" && !isCloudinaryConfigured) {
    console.warn(
      "Cloudinary is not configured; uploaded media will use server disk and may not survive redeploys.",
    );
  }
  const app = createApp();
  const httpServer = http.createServer(app);

  const io = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (isAllowedClientOrigin(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error("Origin is not allowed"));
      },
      credentials: true,
    },
    maxHttpBufferSize: 32 * 1024,
  });
  registerSockets(io);

  await connectDatabase(env.mongoUri);
  httpServer.listen(env.port, "0.0.0.0", () => {
    console.log(`CollabSpace server listening on 0.0.0.0:${env.port}`);
  });
}

start().catch((error) => {
  console.error("Unable to start CollabSpace:", error.message);
  process.exit(1);
});
