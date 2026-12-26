import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import {
  createChannel,
  getChannel,
  listChannels,
} from "../controllers/channelController.js";

export const channelRoutes = Router();

channelRoutes.use(requireAuth);
channelRoutes.post("/", createChannel);
channelRoutes.get("/:id", getChannel);
