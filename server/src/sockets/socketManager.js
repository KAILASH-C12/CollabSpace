import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { Message } from "../models/Message.js";
import { User } from "../models/User.js";
import { Workspace } from "../models/Workspace.js";
import { normalizeAttachments, publicAttachments } from "../services/attachmentService.js";
import { requireChannel } from "../services/workspaceService.js";

function payloadMessage(message) {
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

export function registerSockets(io) {
  const activeSockets = new Map();
  const sentMessages = new Map();
  const typingTimers = new Map();

  function trackSocket(userId, socketId) {
    const key = userId.toString();
    if (!activeSockets.has(key)) activeSockets.set(key, new Set());
    activeSockets.get(key).add(socketId);
  }

  function untrackSocket(userId, socketId) {
    const key = userId.toString();
    const sockets = activeSockets.get(key);
    if (!sockets) return false;
    sockets.delete(socketId);
    if (sockets.size === 0) activeSockets.delete(key);
    return sockets.size === 0;
  }

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token || !env.jwtSecret) {
        return next(new Error("Authentication required"));
      }
      const payload = jwt.verify(token, env.jwtSecret);
      const user = await User.findById(payload.sub);
      if (!user) return next(new Error("User no longer exists"));
      socket.user = user;
      next();
    } catch {
      next(new Error("Invalid or expired session"));
    }
  });

  io.on("connection", (socket) => {
    const userId = socket.user._id;
    trackSocket(userId, socket.id);
    socket.join(`user:${userId}`);
    let workspaces = [];

    void (async () => {
      workspaces = await Workspace.find({ members: userId }).select("_id");
      for (const workspace of workspaces) {
        await socket.join(`workspace:${workspace._id}`);
      }

      for (const workspace of workspaces) {
        io.to(`workspace:${workspace._id}`).emit("presence:update", {
          userId,
          online: true,
        });
      }
    })();

    socket.on("channel:join", async (payload = {}, respond) => {
      try {
        const channelId = payload.channelId;
        await requireChannel(channelId, userId);
        await socket.join(`channel:${channelId}`);
        if (typeof respond === "function") {
          respond({ ok: true, data: { channelId } });
        }
      } catch (error) {
        if (typeof respond === "function") {
          respond({ ok: false, error: { message: error.message } });
        }
      }
    });

    socket.on("channel:leave", async (payload = {}) => {
      if (typeof payload.channelId === "string") {
        await socket.leave(`channel:${payload.channelId}`);
      }
    });

    socket.on("message:send", async (payload = {}, respond) => {
      try {
        const content =
          typeof payload.content === "string" ? payload.content.trim() : "";
        await requireChannel(payload.channelId, userId);
        const attachments = await normalizeAttachments(payload.attachments, {
          userId,
          channelId: payload.channelId,
        });
        if (!content && attachments.length === 0) throw new Error("Message cannot be empty");
        if (content.length > 2000) throw new Error("Message cannot exceed 2000 characters");

        const dedupeKey = `${userId}:${payload.channelId}:${payload.tempId || ""}`;
        if (payload.tempId && sentMessages.has(dedupeKey)) {
          const existing = await Message.findById(sentMessages.get(dedupeKey)).populate(
            "sender",
            "name email avatar",
          );
          return typeof respond === "function"
            ? respond({ ok: true, data: { message: payloadMessage(existing) } })
            : null;
        }

        const message = await Message.create({
          sender: userId,
          channelId: payload.channelId,
          content: content || "",
          attachments,
        });
        await message.populate("sender", "name email avatar");
        const publicMessage = payloadMessage(message);

        if (payload.tempId) {
          sentMessages.set(dedupeKey, message._id);
          if (sentMessages.size > 2000) {
            sentMessages.delete(sentMessages.keys().next().value);
          }
        }

        io.to(`channel:${payload.channelId}`).emit("message:new", publicMessage);
        if (typeof respond === "function") {
          respond({ ok: true, data: { message: publicMessage } });
        }
      } catch (error) {
        if (typeof respond === "function") {
          respond({ ok: false, error: { message: error.message } });
        }
      }
    });

    socket.on("message:edit", async (payload = {}, respond) => {
      try {
        const content = payload.content?.trim();
        if (!content) throw new Error("Message cannot be empty");
        if (content.length > 2000) throw new Error("Message cannot exceed 2000 characters");
        const message = await Message.findById(payload.messageId);
        if (!message) throw new Error("Message not found");
        if (!message.sender.equals(userId)) throw new Error("You can only edit your own messages");
        await requireChannel(message.channelId, userId);
        message.content = content;
        await message.save();
        await message.populate("sender", "name email avatar");
        const publicMessage = payloadMessage(message);
        io.to(`channel:${message.channelId}`).emit("message:updated", publicMessage);
        if (typeof respond === "function") respond({ ok: true, data: { message: publicMessage } });
      } catch (error) {
        if (typeof respond === "function") respond({ ok: false, error: { message: error.message } });
      }
    });

    socket.on("message:delete", async (payload = {}, respond) => {
      try {
        const message = await Message.findById(payload.messageId);
        if (!message) throw new Error("Message not found");
        if (!message.sender.equals(userId)) throw new Error("You can only delete your own messages");
        await requireChannel(message.channelId, userId);
        const channelId = message.channelId;
        await message.deleteOne();
        io.to(`channel:${channelId}`).emit("message:deleted", { id: message._id });
        if (typeof respond === "function") respond({ ok: true, data: { id: message._id } });
      } catch (error) {
        if (typeof respond === "function") respond({ ok: false, error: { message: error.message } });
      }
    });

    socket.on("typing:start", async (payload = {}) => {
      try {
        await requireChannel(payload.channelId, userId);
        socket.to(`channel:${payload.channelId}`).emit("typing:update", {
          channelId: payload.channelId,
          userId,
          name: socket.user.name,
          typing: true,
        });

        const timerKey = `${socket.id}:${payload.channelId}`;
        clearTimeout(typingTimers.get(timerKey));
        typingTimers.set(
          timerKey,
          setTimeout(() => {
            socket.to(`channel:${payload.channelId}`).emit("typing:update", {
              channelId: payload.channelId,
              userId,
              name: socket.user.name,
              typing: false,
            });
            typingTimers.delete(timerKey);
          }, 3000),
        );
      } catch {
        // Authorized events are silently ignored; client receives no private channel data.
      }
    });

    socket.on("typing:stop", async (payload = {}) => {
      const timerKey = `${socket.id}:${payload.channelId}`;
      clearTimeout(typingTimers.get(timerKey));
      typingTimers.delete(timerKey);
      socket.to(`channel:${payload.channelId}`).emit("typing:update", {
        channelId: payload.channelId,
        userId,
        name: socket.user.name,
        typing: false,
      });
    });

    socket.on("call:offer", async (payload = {}, respond) => {
      try {
        await requireChannel(payload.channelId, userId);
        await requireChannel(payload.channelId, payload.targetUserId);
        io.to(`user:${payload.targetUserId}`).emit("call:incoming", {
          fromUserId: userId,
          fromName: socket.user.name,
          channelId: payload.channelId,
          mediaType: payload.mediaType === "video" ? "video" : "audio",
          offer: payload.offer,
        });
        if (typeof respond === "function") respond({ ok: true });
      } catch (error) {
        if (typeof respond === "function") {
          respond({ ok: false, error: { message: error.message } });
        }
      }
    });

    socket.on("call:busy", async (payload = {}) => {
      try {
        await requireChannel(payload.channelId, userId);
        await requireChannel(payload.channelId, payload.targetUserId);
        io.to(`user:${payload.targetUserId}`).emit("call:busy", {
          fromUserId: userId,
        });
      } catch {
        // Ignore unauthorized call status events.
      }
    });

    socket.on("call:answer", async (payload = {}) => {
      try {
        await requireChannel(payload.channelId, userId);
        await requireChannel(payload.channelId, payload.targetUserId);
        io.to(`user:${payload.targetUserId}`).emit("call:answered", {
          fromUserId: userId,
          answer: payload.answer,
        });
      } catch {
        // Ignore unauthorized signaling.
      }
    });

    socket.on("call:ice", async (payload = {}) => {
      try {
        await requireChannel(payload.channelId, userId);
        await requireChannel(payload.channelId, payload.targetUserId);
        io.to(`user:${payload.targetUserId}`).emit("call:ice", {
          fromUserId: userId,
          candidate: payload.candidate,
        });
      } catch {
        // Ignore unauthorized signaling.
      }
    });

    socket.on("call:end", async (payload = {}) => {
      try {
        await requireChannel(payload.channelId, userId);
        await requireChannel(payload.channelId, payload.targetUserId);
        io.to(`user:${payload.targetUserId}`).emit("call:ended", {
          fromUserId: userId,
        });
      } catch {
        // Ignore unauthorized call control events.
      }
    });

    socket.on("disconnect", () => {
      for (const timerEntry of [...typingTimers.entries()].filter(([key]) => key.startsWith(`${socket.id}:`))) {
        clearTimeout(timerEntry[1]);
        typingTimers.delete(timerEntry[0]);
      }

      const finalSocket = untrackSocket(userId, socket.id);
      if (finalSocket) {
        for (const workspace of workspaces) {
          io.to(`workspace:${workspace._id}`).emit("presence:update", {
            userId,
            online: false,
          });
        }
      }
    });
  });
}
