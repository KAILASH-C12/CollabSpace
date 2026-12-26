import { io } from "socket.io-client";
import { create } from "zustand";
import { api } from "../services/api";

export const useChatStore = create((set, get) => ({
  socket: null,
  messages: [],
  typingUsers: [],
  onlineUsers: [],
  loadingMessages: false,
  sendError: "",
  incomingCall: null,
  activeCall: null,
  callPeer: null,
  pendingIceCandidates: [],
  localStream: null,
  remoteStream: null,
  muted: false,
  cameraEnabled: true,

  connect: (token) => {
    if (!token) return;
    if (get().socket?.connected) return;

    const socketUrl =
      import.meta.env.VITE_SOCKET_URL ||
      (import.meta.env.DEV
        ? `${window.location.protocol}//${window.location.hostname}:5000`
        : window.location.origin);
    const socket = io(socketUrl, {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 10,
    });

    socket.on("connect", () => {
      const channelId = get().activeChannelId;
      if (channelId) {
        socket.emit("channel:join", { channelId }, () => {});
      }
    });

    socket.on("message:new", (message) => {
      const current = get().messages;
      if (!current.some((item) => item.id === message.id)) {
        set({ messages: [...current, message], sendError: "" });
      }
    });
    socket.on("message:updated", (message) => {
      set({
        messages: get().messages.map((item) =>
          item.id === message.id ? message : item,
        ),
      });
    });
    socket.on("message:deleted", ({ id }) => {
      set({ messages: get().messages.filter((item) => item.id !== id) });
    });
    socket.on("typing:update", ({ channelId, userId, name, typing }) => {
      const activeChannelId = get().activeChannelId;
      if (channelId !== activeChannelId) return;
      const typingUsers = get().typingUsers.filter((item) => item.userId !== userId);
      if (typing) typingUsers.push({ userId, name });
      set({ typingUsers });
    });
    socket.on("presence:update", ({ userId, online }) => {
      const onlineUsers = get().onlineUsers.filter((id) => id !== userId);
      if (online) onlineUsers.push(userId);
      set({ onlineUsers });
    });
    socket.on("call:incoming", (call) => {
      if (get().activeCall || get().incomingCall) {
        socket.emit("call:busy", {
          channelId: call.channelId,
          targetUserId: call.fromUserId,
        });
        return;
      }
      set({
        incomingCall: {
          ...call,
          mediaType: call.mediaType === "video" ? "video" : "audio",
        },
      });
    });
    socket.on("call:busy", ({ fromUserId }) => {
      if (String(get().activeCall?.targetUserId) !== String(fromUserId)) return;
      get().endCall(false);
      set({ sendError: "That teammate is already on another call." });
    });
    socket.on("call:answered", async ({ answer }) => {
      const peer = get().callPeer;
      if (peer && peer.signalingState !== "stable") {
        try {
          await peer.setRemoteDescription(answer);
          const pending = get().pendingIceCandidates.filter(
            (item) =>
              String(item.fromUserId) === String(get().activeCall?.targetUserId) &&
              String(item.channelId) === String(get().activeCall?.channelId),
          );
          for (const item of pending) {
            await peer.addIceCandidate(item.candidate);
          }
          set({
            pendingIceCandidates: [],
            activeCall: get().activeCall
              ? { ...get().activeCall, callStatus: "Connecting…" }
              : null,
          });
        } catch {
          get().endCall(true);
          set({ sendError: "The call connection could not be established." });
        }
      }
    });
    socket.on("call:ice", async ({ candidate, fromUserId, channelId }) => {
      const peer = get().callPeer;
      if (candidate) {
        const expectedUserId =
          get().activeCall?.targetUserId || get().incomingCall?.fromUserId;
        const expectedChannelId =
          get().activeCall?.channelId || get().incomingCall?.channelId;
        if (expectedUserId && String(expectedUserId) !== String(fromUserId)) return;
        if (
          expectedChannelId &&
          String(expectedChannelId) !== String(channelId)
        ) return;
        if (!peer || !peer.remoteDescription) {
          set({
            pendingIceCandidates: [
              ...get().pendingIceCandidates,
              { candidate, fromUserId, channelId },
            ].slice(-64),
          });
          return;
        }
        try {
          await peer.addIceCandidate(candidate);
        } catch {
          // Ignore candidates received after the peer closes.
        }
      }
    });
    socket.on("call:ended", () => {
      get().endCall(false);
    });

    set({ socket });
  },

  disconnect: () => {
    get().socket?.disconnect();
    set({ socket: null, messages: [], typingUsers: [] });
  },

  createPeer: (targetUserId, channelId = get().activeChannelId) => {
    const socket = get().socket;
    const peer = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
      ],
    });
    peer.onicecandidate = ({ candidate }) => {
      if (candidate) {
        socket?.emit("call:ice", { channelId, targetUserId, candidate });
      }
    };
    peer.ontrack = (event) => {
      set({ remoteStream: event.streams[0] });
    };
    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "connected" && get().activeCall) {
        set({
          activeCall: { ...get().activeCall, callStatus: "Connected" },
        });
      }
      if (["failed", "disconnected", "closed"].includes(peer.connectionState)) {
        get().endCall(peer.connectionState !== "closed");
      }
    };
    set({ callPeer: peer });
    return peer;
  },

  startCall: async (targetUserId, mediaType = "audio", targetName) => {
    let stream;
    try {
      const socket = get().socket;
      if (!socket?.connected) throw new Error("Reconnect before starting a call.");
      const callType = mediaType === "video" ? "video" : "audio";
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Calling is not supported in this browser.");
      }
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callType === "video",
      });
      set({ pendingIceCandidates: [] });
      const channelId = get().activeChannelId;
      const peer = get().createPeer(targetUserId, channelId);
      stream.getTracks().forEach((track) => peer.addTrack(track, stream));
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      set({
        localStream: stream,
        cameraEnabled: true,
        activeCall: {
          type: "outgoing",
          targetUserId,
          channelId,
          name: targetName || "Calling…",
          mediaType: callType,
          callStatus: "Calling…",
        },
      });
      const response = await new Promise((resolve) => {
        const timeout = setTimeout(
          () => resolve({ ok: false, error: { message: "Call request timed out." } }),
          10000,
        );
        socket.emit(
          "call:offer",
          {
            channelId,
            targetUserId,
            offer,
            mediaType: callType,
          },
          (result) => {
            clearTimeout(timeout);
            resolve(result);
          },
        );
      });
      if (!response?.ok) {
        get().endCall(false);
        set({
          sendError: response?.error?.message || "The call could not be started.",
        });
        return false;
      }
      return true;
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      get().endCall(true);
      set({
        sendError:
          error.message || "Microphone or camera access is unavailable.",
      });
      return false;
    }
  },

  answerCall: async () => {
    const incoming = get().incomingCall;
    if (!incoming) return;
    let stream;
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Calling is not supported in this browser.");
      }
      const mediaType = incoming.mediaType === "video" ? "video" : "audio";
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: mediaType === "video",
      });
      const peer = get().createPeer(incoming.fromUserId, incoming.channelId);
      stream.getTracks().forEach((track) => peer.addTrack(track, stream));
      await peer.setRemoteDescription(incoming.offer);
      const pending = get().pendingIceCandidates.filter(
        (item) =>
          String(item.fromUserId) === String(incoming.fromUserId) &&
          String(item.channelId) === String(incoming.channelId),
      );
      for (const item of pending) {
        await peer.addIceCandidate(item.candidate);
      }
      set({ pendingIceCandidates: [] });
      const answer = await peer.createAnswer();
      await peer.setLocalDescription(answer);
      get().socket?.emit("call:answer", {
        channelId: incoming.channelId,
        targetUserId: incoming.fromUserId,
        answer,
      });
      set({
        localStream: stream,
        activeCall: {
          type: "incoming",
          targetUserId: incoming.fromUserId,
          channelId: incoming.channelId,
          name: incoming.fromName,
          mediaType,
          callStatus: "Connecting…",
        },
        cameraEnabled: true,
        incomingCall: null,
      });
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      get().endCall(true);
      set({
        incomingCall: null,
        sendError: error.message || "Could not answer the call.",
      });
    }
  },

  endCall: (notify = true) => {
    const activeCall = get().activeCall;
    const incoming = get().incomingCall;
    const targetUserId =
      activeCall?.targetUserId || incoming?.fromUserId;
    if (notify && targetUserId) {
      get().socket?.emit("call:end", {
        targetUserId,
        channelId: activeCall?.channelId || incoming?.channelId,
      });
    }
    get().callPeer?.close();
    get().localStream?.getTracks().forEach((track) => track.stop());
    set({
      incomingCall: null,
      activeCall: null,
      callPeer: null,
      pendingIceCandidates: [],
      localStream: null,
      remoteStream: null,
      muted: false,
      cameraEnabled: true,
    });
  },

  toggleMute: () => {
    const muted = !get().muted;
    get().localStream?.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    set({ muted });
  },

  toggleCamera: () => {
    const cameraEnabled = !get().cameraEnabled;
    get().localStream?.getVideoTracks().forEach((track) => {
      track.enabled = cameraEnabled;
    });
    set({ cameraEnabled });
  },

  activeChannelId: null,

  openChannel: async (channel) => {
    if (!channel?._id) return;
    set({
      activeChannelId: channel._id,
      messages: [],
      typingUsers: [],
      loadingMessages: true,
      sendError: "",
    });

    try {
      const { data } = await api.get(`/api/channels/${channel._id}/messages?limit=50`);
      set({ messages: data.data.messages, loadingMessages: false });
      get().socket?.emit("channel:join", { channelId: channel._id }, () => {});
    } catch (error) {
      set({
        loadingMessages: false,
        sendError:
          error.response?.data?.error?.message || "Could not load channel messages.",
      });
    }
  },

  sendMessage: async (content, attachments = []) => {
    const channelId = get().activeChannelId;
    const trimmed = content?.trim();
    if (!channelId || (!trimmed && attachments.length === 0)) return false;
    if (trimmed.length > 2000) {
      set({ sendError: "Message cannot exceed 2000 characters." });
      return false;
    }

    const tempId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`;

    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        set({ sendError: "Message delivery timed out. Please try again." });
        resolve(false);
      }, 10000);

      get().socket?.emit(
        "message:send",
        { channelId, content: trimmed, attachments, tempId },
        (response) => {
          clearTimeout(timeout);
          if (!response?.ok) {
            set({
              sendError: response?.error?.message || "Message could not be sent.",
            });
            resolve(false);
            return;
          }
          const message = response.data.message;
          if (!get().messages.some((item) => item.id === message.id)) {
            set({ messages: [...get().messages, message], sendError: "" });
          }
          resolve(true);
        },
      );

      if (!get().socket?.connected) {
        clearTimeout(timeout);
        set({ sendError: "Connection lost. Reconnecting..." });
        resolve(false);
      }
    });
  },

  editMessage: (messageId, content) =>
    new Promise((resolve) => {
      get().socket?.emit(
        "message:edit",
        { messageId, content },
        (response) => {
          if (!response?.ok) {
            set({ sendError: response?.error?.message || "Could not edit message." });
            resolve(false);
            return;
          }
          resolve(true);
        },
      );
    }),

  deleteMessage: (messageId) =>
    new Promise((resolve) => {
      get().socket?.emit(
        "message:delete",
        { messageId },
        (response) => {
          if (!response?.ok) {
            set({ sendError: response?.error?.message || "Could not delete message." });
            resolve(false);
            return;
          }
          resolve(true);
        },
      );
    }),

  typingStart: () => {
    const channelId = get().activeChannelId;
    if (channelId) get().socket?.emit("typing:start", { channelId });
  },

  typingStop: () => {
    const channelId = get().activeChannelId;
    if (channelId) get().socket?.emit("typing:stop", { channelId });
  },
}));
