import mongoose from "mongoose";
import { Channel } from "../models/Channel.js";
import { User } from "../models/User.js";
import { Workspace } from "../models/Workspace.js";
import { httpError } from "../utils/httpError.js";

export function isWorkspaceMember(workspace, userId) {
  return workspace.members.some((member) =>
    member._id
      ? member._id.equals(userId)
      : member.equals(userId),
  );
}

export async function requireWorkspace(workspaceId, userId) {
  if (!mongoose.isObjectIdOrHexString(workspaceId)) {
    throw httpError(400, "INVALID_WORKSPACE", "Invalid workspace ID");
  }

  const workspace = await Workspace.findById(workspaceId).populate(
    "members",
    "name email avatar",
  );

  if (!workspace) {
    throw httpError(404, "WORKSPACE_NOT_FOUND", "Workspace not found");
  }
  if (!isWorkspaceMember(workspace, userId)) {
    throw httpError(403, "FORBIDDEN", "You are not a workspace member");
  }
  return workspace;
}

export async function requireChannel(channelId, userId) {
  if (!mongoose.isObjectIdOrHexString(channelId)) {
    throw httpError(400, "INVALID_CHANNEL", "Invalid channel ID");
  }

  const channel = await Channel.findById(channelId);
  if (!channel) {
    throw httpError(404, "CHANNEL_NOT_FOUND", "Channel not found");
  }

  const workspace = await Workspace.findById(channel.workspaceId);
  if (!workspace || !isWorkspaceMember(workspace, userId)) {
    throw httpError(403, "FORBIDDEN", "You cannot access this channel");
  }
  if (
    channel.type === "private" &&
    !channel.members.some((member) => member.equals(userId))
  ) {
    throw httpError(403, "FORBIDDEN", "This channel is private");
  }
  return { channel, workspace };
}
