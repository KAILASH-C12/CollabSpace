import mongoose from "mongoose";
import { Message } from "../models/Message.js";
import { normalizeAttachments, publicAttachments } from "../services/attachmentService.js";
import { httpError } from "../utils/httpError.js";
import { requireChannel } from "../services/workspaceService.js";

function publicMessage(message) {
  return {
    id: message._id,
    sender: message.sender,
    channelId: message.channelId,
    content: message.content,
    createdAt: message.createdAt,
    updatedAt: message.updatedAt,
    attachments: publicAttachments(message.attachments || []),
  };
}

export async function listMessages(req, res, next) {
  try {
    await requireChannel(req.params.id, req.user._id);
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);

    const query = { channelId: req.params.id };
    if (req.query.before) {
      if (!mongoose.isObjectIdOrHexString(req.query.before)) {
        throw httpError(400, "INVALID_CURSOR", "Invalid message cursor");
      }
      const cursor = await Message.findById(req.query.before).select("createdAt");
      if (cursor) query.createdAt = { $lt: cursor.createdAt };
    }

    const messages = await Message.find(query)
      .populate("sender", "name email avatar")
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    res.json({
      success: true,
      data: { messages: messages.reverse().map(publicMessage) },
    });
  } catch (error) {
    next(error);
  }
}

export async function createMessage(req, res, next) {
  try {
    const channelId = req.body?.channelId;
    const content =
      typeof req.body?.content === "string" ? req.body.content.trim() : "";
    if (!mongoose.isObjectIdOrHexString(channelId)) {
      throw httpError(400, "INVALID_CHANNEL", "Invalid channel ID");
    }
    await requireChannel(channelId, req.user._id);
    const attachments = await normalizeAttachments(req.body?.attachments, {
      userId: req.user._id,
      channelId,
    });
    if (!content && attachments.length === 0) {
      throw httpError(400, "EMPTY_MESSAGE", "Message cannot be empty");
    }
    if (content.length > 2000) {
      throw httpError(400, "MESSAGE_TOO_LONG", "Message cannot exceed 2000 characters");
    }

    const message = await Message.create({
      sender: req.user._id,
      channelId,
      content: content || "",
      attachments,
    });
    await message.populate("sender", "name email avatar");
    res.status(201).json({ success: true, data: { message: publicMessage(message) } });
  } catch (error) {
    next(error);
  }
}

export async function editMessage(req, res, next) {
  try {
    const content = req.body?.content?.trim();
    if (!content) {
      throw httpError(400, "EMPTY_MESSAGE", "Message cannot be empty");
    }
    if (content.length > 2000) {
      throw httpError(400, "MESSAGE_TOO_LONG", "Message cannot exceed 2000 characters");
    }

    const message = await Message.findById(req.params.id);
    if (!message) {
      throw httpError(404, "MESSAGE_NOT_FOUND", "Message not found");
    }
    if (!message.sender.equals(req.user._id)) {
      throw httpError(403, "FORBIDDEN", "You can only edit your own messages");
    }
    await requireChannel(message.channelId, req.user._id);

    message.content = content;
    await message.save();
    await message.populate("sender", "name email avatar");
    res.json({ success: true, data: { message: publicMessage(message) } });
  } catch (error) {
    next(error);
  }
}

export async function deleteMessage(req, res, next) {
  try {
    const message = await Message.findById(req.params.id);
    if (!message) {
      throw httpError(404, "MESSAGE_NOT_FOUND", "Message not found");
    }
    if (!message.sender.equals(req.user._id)) {
      throw httpError(403, "FORBIDDEN", "You can only delete your own messages");
    }
    await requireChannel(message.channelId, req.user._id);
    await message.deleteOne();
    res.json({ success: true, data: { id: message._id } });
  } catch (error) {
    next(error);
  }
}
