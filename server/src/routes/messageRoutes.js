import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import {
  createMessage,
  deleteMessage,
  editMessage,
  listMessages,
} from "../controllers/messageController.js";

export const messageRoutes = Router();

messageRoutes.use(requireAuth);
messageRoutes.get("/channels/:id/messages", listMessages);
messageRoutes.post("/messages", createMessage);
messageRoutes.patch("/messages/:id", editMessage);
messageRoutes.delete("/messages/:id", deleteMessage);
