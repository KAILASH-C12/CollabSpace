import mongoose from "mongoose";
import { Channel } from "../models/Channel.js";
import { Workspace } from "../models/Workspace.js";
import { httpError } from "../utils/httpError.js";
import { requireWorkspace } from "../services/workspaceService.js";

function normalizeChannelName(name) {
  return name?.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-_]/g, "");
}

export async function createChannel(req, res, next) {
  try {
    const { workspaceId, description = "", type = "public" } = req.body || {};
    const name = normalizeChannelName(req.body?.name);
    if (!workspaceId || !mongoose.isObjectIdOrHexString(workspaceId)) {
      throw httpError(400, "INVALID_WORKSPACE", "Invalid workspace ID");
    }
    if (!name || name.length < 2 || name.length > 50) {
      throw httpError(400, "VALIDATION_ERROR", "Channel name must be 2–50 characters");
    }
    if (!["public", "private"].includes(type)) {
      throw httpError(400, "VALIDATION_ERROR", "Invalid channel type");
    }
    if (typeof description !== "string" || description.length > 240) {
      throw httpError(400, "VALIDATION_ERROR", "Description is too long");
    }

    const workspace = await requireWorkspace(workspaceId, req.user._id);
    if (!workspace.owner.equals(req.user._id)) {
      throw httpError(403, "FORBIDDEN", "Only the workspace owner can create channels");
    }

    const channel = await Channel.create({
      name,
      description: description.trim(),
      workspaceId,
      type,
      members: type === "private" ? [req.user._id] : [req.user._id],
    });
    res.status(201).json({ success: true, data: { channel } });
  } catch (error) {
    if (error?.code === 11000) {
      return next(httpError(409, "CHANNEL_EXISTS", "A channel with this name already exists"));
    }
    next(error);
  }
}

export async function listChannels(req, res, next) {
  try {
    await requireWorkspace(req.params.id, req.user._id);
    const channels = await Channel.find({
      workspaceId: req.params.id,
      $or: [
        { type: "public" },
        { type: "private", members: req.user._id },
      ],
    }).sort({ name: 1 }).lean();
    res.json({ success: true, data: { channels } });
  } catch (error) {
    next(error);
  }
}

export async function getChannel(req, res, next) {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) {
      throw httpError(400, "INVALID_CHANNEL", "Invalid channel ID");
    }
    const channel = await Channel.findById(req.params.id);
    if (!channel) {
      throw httpError(404, "CHANNEL_NOT_FOUND", "Channel not found");
    }
    const workspace = await Workspace.findById(channel.workspaceId);
    if (!workspace || !workspace.members.some((member) => member.equals(req.user._id))) {
      throw httpError(403, "FORBIDDEN", "You cannot access this channel");
    }
    if (channel.type === "private" && !channel.members.some((member) => member.equals(req.user._id))) {
      throw httpError(403, "FORBIDDEN", "This channel is private");
    }
    res.json({ success: true, data: { channel } });
  } catch (error) {
    next(error);
  }
}
