import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { Channel } from "../models/Channel.js";
import { Workspace } from "../models/Workspace.js";
import { User } from "../models/User.js";
import { httpError } from "../utils/httpError.js";
import {
  isWorkspaceMember,
  requireWorkspace,
} from "../services/workspaceService.js";

function normalizeName(value) {
  return value?.trim();
}

export async function createWorkspace(req, res, next) {
  try {
    const name = normalizeName(req.body?.name);
    if (!name || name.length < 2 || name.length > 80) {
      throw httpError(400, "VALIDATION_ERROR", "Workspace name must be 2–80 characters");
    }

    const workspace = await Workspace.create({
      name,
      owner: req.user._id,
      members: [req.user._id],
      inviteToken: randomUUID(),
    });
    await Channel.create({
      name: "general",
      description: "General team conversations",
      workspaceId: workspace._id,
      type: "public",
      members: [req.user._id],
    });

    res.status(201).json({ success: true, data: { workspace } });
  } catch (error) {
    next(error);
  }
}

export async function listWorkspaces(req, res, next) {
  try {
    const workspaces = await Workspace.find({ members: req.user._id })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: { workspaces } });
  } catch (error) {
    next(error);
  }
}

export async function getWorkspace(req, res, next) {
  try {
    const workspace = await requireWorkspace(req.params.id, req.user._id);
    res.json({ success: true, data: { workspace } });
  } catch (error) {
    next(error);
  }
}

export async function addMember(req, res, next) {
  try {
    const workspace = await requireWorkspace(req.params.id, req.user._id);
    if (!workspace.owner.equals(req.user._id)) {
      throw httpError(403, "FORBIDDEN", "Only the workspace owner can add members");
    }

    const email = req.body?.email?.trim().toLowerCase();
    if (!email) {
      throw httpError(400, "VALIDATION_ERROR", "Email is required");
    }
    const user = await User.findOne({ email });
    if (!user) {
      throw httpError(404, "USER_NOT_FOUND", "No account uses this email");
    }
    if (isWorkspaceMember(workspace, user._id)) {
      throw httpError(409, "ALREADY_MEMBER", "User is already a workspace member");
    }

    workspace.members.push(user._id);
    await workspace.save();
    res.json({
      success: true,
      data: { member: { id: user._id, name: user.name, email: user.email, avatar: user.avatar } },
    });
  } catch (error) {
    next(error);
  }
}

export async function joinWorkspace(req, res, next) {
  try {
    const workspace = await Workspace.findOne({ inviteToken: req.params.token });
    if (!workspace) {
      throw httpError(404, "INVITE_NOT_FOUND", "This workspace invite is invalid or expired");
    }
    if (!isWorkspaceMember(workspace, req.user._id)) {
      workspace.members.push(req.user._id);
      await workspace.save();
    }
    res.json({ success: true, data: { workspace } });
  } catch (error) {
    next(error);
  }
}

export async function rotateInvite(req, res, next) {
  try {
    const workspace = await requireWorkspace(req.params.id, req.user._id);
    if (!workspace.owner.equals(req.user._id)) {
      throw httpError(403, "FORBIDDEN", "Only the workspace owner can manage invites");
    }
    workspace.inviteToken = randomUUID();
    await workspace.save();
    res.json({ success: true, data: { inviteToken: workspace.inviteToken } });
  } catch (error) {
    next(error);
  }
}
