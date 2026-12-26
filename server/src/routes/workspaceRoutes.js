import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import {
  addMember,
  createWorkspace,
  getWorkspace,
  listWorkspaces,
  joinWorkspace,
  rotateInvite,
} from "../controllers/workspaceController.js";
import { listChannels } from "../controllers/channelController.js";

export const workspaceRoutes = Router();

workspaceRoutes.use(requireAuth);
workspaceRoutes.post("/", createWorkspace);
workspaceRoutes.post("/join/:token", joinWorkspace);
workspaceRoutes.get("/", listWorkspaces);
workspaceRoutes.get("/:id/channels", listChannels);
workspaceRoutes.get("/:id", getWorkspace);
workspaceRoutes.post("/:id/members", addMember);
workspaceRoutes.post("/:id/invite/rotate", rotateInvite);
