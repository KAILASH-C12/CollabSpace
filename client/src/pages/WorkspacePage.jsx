import { useEffect, useRef, useState } from "react";
import { useAuthStore } from "../store/authStore";
import { useWorkspaceStore } from "../store/workspaceStore";
import { useChatStore } from "../store/chatStore";
import { api } from "../services/api";
import { ProtectedAttachment } from "../components/ProtectedAttachment";
import { Icon } from "../components/Icon";
import { emojiCategories } from "../utils/emojiCatalog";
import { UserAvatar } from "../components/UserAvatar";

const RECORDING_WAVE_BARS = 32;

function Modal({ title, onClose, children }) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="modal-header">
          <h2>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close dialog">
            <Icon name="close" size={17} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}

function formatMessageTime(value) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatRecordingTime(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const remainder = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainder}`;
}

function stickerCharacter(url) {
  try {
    return decodeURIComponent(url.replace("emoji://", ""));
  } catch {
    return "✨";
  }
}

export function WorkspacePage() {
  const { user, logout } = useAuthStore();
  const {
    workspaces,
    workspace,
    channels,
    activeChannel,
    loading,
    error,
    load,
    openWorkspace,
    createWorkspace,
    createChannel,
    addMember,
    setActiveChannel,
  } = useWorkspaceStore();
  const [dialog, setDialog] = useState(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [channelType, setChannelType] = useState("public");
  const [email, setEmail] = useState("");
  const [mobileNav, setMobileNav] = useState(false);
  const [mobileDirectory, setMobileDirectory] = useState(false);
  const [directory, setDirectory] = useState("channels");
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [profileError, setProfileError] = useState("");
  const [composer, setComposer] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editingContent, setEditingContent] = useState("");
  const [richMenu, setRichMenu] = useState(null);
  const [emojiCategory, setEmojiCategory] = useState("Smileys");
  const [emojiSearch, setEmojiSearch] = useState("");
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [uploadingRecording, setUploadingRecording] = useState(false);
  const [pendingRecording, setPendingRecording] = useState(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [recordError, setRecordError] = useState("");
  const [shareNotice, setShareNotice] = useState("");
  const [drawingOpen, setDrawingOpen] = useState(false);
  const [callPicker, setCallPicker] = useState(null);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [messageSearchOpen, setMessageSearchOpen] = useState(false);
  const [messageSearch, setMessageSearch] = useState("");
  const [callError, setCallError] = useState("");
  const mediaRecorderRef = useRef(null);
  const drawingCanvasRef = useRef(null);
  const drawingRef = useRef(false);
  const composerRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const recordingStartedRef = useRef(0);
  const discardRecordingRef = useRef(false);
  const typingTimer = useRef(null);
  const {
    socket,
    messages,
    typingUsers,
    onlineUsers,
    loadingMessages,
    sendError,
    connect,
    disconnect,
    openChannel,
    sendMessage,
    editMessage,
    deleteMessage,
    typingStart,
    typingStop,
    incomingCall,
    activeCall,
    localStream,
    remoteStream,
    muted,
    cameraEnabled,
    startCall,
    answerCall,
    endCall,
    toggleMute,
    toggleCamera,
  } = useChatStore();
  const token = useAuthStore((state) => state.token);
  const uploadAvatar = useAuthStore((state) => state.uploadAvatar);
  const [shareOrigin, setShareOrigin] = useState(window.location.origin);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    api.get("/api/health").then(({ data }) => {
      const isLocalHost = ["localhost", "127.0.0.1", "[::1]"].includes(
        window.location.hostname,
      );
      const lanUrl = data.data.localNetworkUrls?.[0];
      if (isLocalHost && lanUrl) setShareOrigin(lanUrl);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!recording) return undefined;
    const timer = window.setInterval(() => {
      setRecordingSeconds(
        Math.floor((Date.now() - recordingStartedRef.current) / 1000),
      );
    }, 250);
    return () => window.clearInterval(timer);
  }, [recording]);

  useEffect(() => {
    const objectUrl = pendingRecording?.url;
    if (!objectUrl) return undefined;
    return () => URL.revokeObjectURL(objectUrl);
  }, [pendingRecording?.url]);

  useEffect(() => {
    connect(token);
    return () => disconnect();
  }, [token, connect, disconnect]);

  useEffect(() => {
    setComposer("");
    if (activeChannel) openChannel(activeChannel);
  }, [activeChannel?._id, openChannel]);

  useEffect(() => {
    if (!remoteStream) return;
    if (activeCall?.mediaType === "video") {
      const video = remoteVideoRef.current;
      if (!video) return undefined;
      video.srcObject = remoteStream;
      return () => {
        video.srcObject = null;
      };
    }
    const audio = new Audio();
    audio.srcObject = remoteStream;
    audio.autoplay = true;
    audio.play().catch(() => {});
    return () => {
      audio.pause();
      audio.srcObject = null;
    };
  }, [remoteStream, activeCall?.mediaType]);

  useEffect(() => {
    if (!localVideoRef.current) return undefined;
    localVideoRef.current.srcObject = localStream;
    return () => {
      if (localVideoRef.current) localVideoRef.current.srcObject = null;
    };
  }, [localStream, activeCall?.mediaType]);

  async function submitWorkspace(event) {
    event.preventDefault();
    if (await createWorkspace(name)) {
      setDialog(null);
      setName("");
    }
  }

  async function submitChannel(event) {
    event.preventDefault();
    if (await createChannel({ name, description, type: channelType })) {
      setDialog(null);
      setName("");
      setDescription("");
      setChannelType("public");
    }
  }

  async function submitMember(event) {
    event.preventDefault();
    if (await addMember(email)) {
      setDialog(null);
      setEmail("");
    }
  }

  async function submitMessage(event) {
    event.preventDefault();
    if (await sendMessage(composer)) {
      setComposer("");
      typingStop();
    }
  }

  function updateComposer(event) {
    setComposer(event.target.value);
    typingStart();
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(typingStop, 1500);
  }

  function beginEdit(message) {
    setEditingId(message.id);
    setEditingContent(message.content);
  }

  async function submitEdit(event) {
    event.preventDefault();
    if (await editMessage(editingId, editingContent)) {
      setEditingId(null);
      setEditingContent("");
    }
  }

  async function confirmDelete(messageId) {
    if (window.confirm("Delete this message?")) {
      await deleteMessage(messageId);
    }
  }

  async function copyText(text, message) {
    try {
      await navigator.clipboard.writeText(text);
      setShareNotice(message);
      setTimeout(() => setShareNotice(""), 2200);
    } catch {
      setShareNotice("Copy failed. Select the link manually.");
    }
  }

  function getInviteUrl() {
    if (!workspace?.inviteToken) return shareOrigin;
    return `${shareOrigin}/invite/${workspace.inviteToken}`;
  }

  async function uploadFile(file, kind = "image") {
    if (!file || !activeChannel || uploadingFile) return false;
    const form = new FormData();
    form.append("file", file);
    form.append("channelId", activeChannel._id);
    form.append("kind", kind);
    setUploadingFile(true);
    setUploadProgress(0);
    try {
      const { data } = await api.post("/api/uploads", form, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (event) => {
          if (event.total) {
            setUploadProgress(Math.round((event.loaded / event.total) * 100));
          }
        },
      });
      const sent = await sendMessage("", [data.data.attachment]);
      if (!sent) {
        const message = "The upload completed, but the message was not sent. Try again.";
        setShareNotice(message);
        if (kind === "recording") setRecordError(message);
        return false;
      }
      setRichMenu(null);
      return true;
    } catch (error) {
      const message = error.response?.data?.error?.message || "Upload failed.";
      if (kind === "recording") setRecordError(message);
      else setShareNotice(message);
      return false;
    } finally {
      setUploadingFile(false);
      setUploadProgress(0);
    }
  }

  function sendEmoji(emoji) {
    const textarea = composerRef.current;
    const start = textarea?.selectionStart ?? composer.length;
    const end = textarea?.selectionEnd ?? composer.length;
    const updated = `${composer.slice(0, start)}${emoji}${composer.slice(end)}`;
    setComposer(updated);
    setRichMenu(null);
    requestAnimationFrame(() => {
      textarea?.focus();
      textarea?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  }

  async function sendSticker(sticker) {
    await sendMessage("", [{
      kind: "sticker",
      url: `emoji://${encodeURIComponent(sticker)}`,
      name: "Sticker",
      mimeType: "text/sticker",
      size: 0,
    }]);
    setRichMenu(null);
  }

  async function retryPendingRecording() {
    if (!pendingRecording || uploadingRecording || uploadingFile) return;
    setRecordError("");
    setUploadingRecording(true);
    try {
      if (await uploadFile(pendingRecording.file, "recording")) {
        setPendingRecording(null);
      }
    } finally {
      setUploadingRecording(false);
    }
  }

  async function startRecording() {
    setRecordError("");
    let stream;
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        throw new Error("Recording is not supported in this browser.");
      }
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/ogg;codecs=opus",
        "audio/mp4",
      ].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      const chunks = [];
      discardRecordingRef.current = false;
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        if (discardRecordingRef.current) {
          discardRecordingRef.current = false;
          setUploadingRecording(false);
          setRecording(false);
          mediaRecorderRef.current = null;
          return;
        }
        const recordedType = (recorder.mimeType || chunks[0]?.type || "audio/webm")
          .split(";")[0];
        const extension = {
          "audio/ogg": "ogg",
          "audio/mp4": "m4a",
        }[recordedType] || "webm";
        const blob = new Blob(chunks, { type: recordedType });
        try {
          if (!blob.size) throw new Error("No audio was captured.");
          const file = new File([blob], `voice-note-${Date.now()}.${extension}`, {
            type: recordedType,
          });
          setPendingRecording({ file, url: URL.createObjectURL(blob) });
          setUploadingRecording(true);
          if (await uploadFile(file, "recording")) setPendingRecording(null);
        } catch {
          setRecordError("The recording could not be prepared. Please record again.");
        } finally {
          setUploadingRecording(false);
          setRecording(false);
          mediaRecorderRef.current = null;
        }
      };
      recorder.onerror = () => {
        setRecordError("Recording stopped unexpectedly. Please try again.");
        if (recorder.state === "recording") recorder.stop();
      };
      mediaRecorderRef.current = recorder;
      recorder.start(250);
      recordingStartedRef.current = Date.now();
      setRecordingSeconds(0);
      setRecording(true);
      setRichMenu(null);
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop());
      setRecordError(
        error.name === "NotAllowedError"
          ? "Allow microphone access to record a voice message."
          : error.message || "Microphone recording is unavailable.",
      );
      setRecording(false);
    }
  }

  function stopRecording() {
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  }

  function discardRecording() {
    discardRecordingRef.current = true;
    if (mediaRecorderRef.current?.state === "recording") {
      mediaRecorderRef.current.stop();
      return;
    }
    setRecording(false);
    setUploadingRecording(false);
  }

  function discardPendingRecording() {
    setPendingRecording(null);
    setRecordError("");
  }

  function beginDrawing(event) {
    drawingRef.current = true;
    const canvas = drawingCanvasRef.current;
    const context = canvas.getContext("2d");
    const rect = canvas.getBoundingClientRect();
    context.beginPath();
    context.moveTo(
      (event.clientX - rect.left) * (canvas.width / rect.width),
      (event.clientY - rect.top) * (canvas.height / rect.height),
    );
  }

  function draw(event) {
    if (!drawingRef.current) return;
    const canvas = drawingCanvasRef.current;
    const context = canvas.getContext("2d");
    const rect = canvas.getBoundingClientRect();
    context.lineWidth = 4;
    context.lineCap = "round";
    context.strokeStyle = "#111827";
    context.lineTo(
      (event.clientX - rect.left) * (canvas.width / rect.width),
      (event.clientY - rect.top) * (canvas.height / rect.height),
    );
    context.stroke();
  }

  function clearDrawing() {
    const canvas = drawingCanvasRef.current;
    canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
  }

  async function sendDrawing() {
    const canvas = drawingCanvasRef.current;
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    const file = new File([blob], `drawing-${Date.now()}.png`, { type: "image/png" });
    setDrawingOpen(false);
    await uploadFile(file, "drawing");
  }

  const visibleEmojiCategories = emojiSearch.trim()
    ? emojiCategories
        .map((category) => ({
          ...category,
          items: category.items.filter(([emoji, label]) =>
            `${emoji} ${label}`.toLowerCase().includes(emojiSearch.trim().toLowerCase()),
          ),
        }))
        .filter((category) => category.items.length > 0)
    : emojiCategories.filter((category) => category.name === emojiCategory);

  const recordingLabel = uploadingRecording
    ? "Sending voice message..."
    : "Recording voice message";
  const callMediaType =
    activeCall?.mediaType || incomingCall?.mediaType || "audio";
  const filteredChannels = channels.filter((channel) =>
    `${channel.name} ${channel.description || ""}`
      .toLowerCase()
      .includes(directoryQuery.trim().toLowerCase()),
  );
  const filteredMembers = (workspace?.members || []).filter((member) =>
    `${member.name} ${member.email}`
      .toLowerCase()
      .includes(directoryQuery.trim().toLowerCase()),
  );
  const callTargets = (workspace?.members || []).filter((member) => {
    const memberId = String(member._id || member.id);
    const inPrivateChannel =
      activeChannel?.type !== "private" ||
      activeChannel.members?.some((id) => String(id?._id || id) === memberId);
    return (
      memberId !== String(user?.id) &&
      onlineUsers.includes(memberId) &&
      inPrivateChannel
    );
  });
  const query = messageSearch.trim().toLowerCase();
  const visibleMessages = query
    ? messages.filter((message) =>
        [
          message.content,
          message.sender?.name,
          ...(message.attachments || []).map((attachment) => attachment.name),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query),
      )
    : messages;

  async function callMember(member, mediaType) {
    setCallError("");
    setCallPicker(null);
    const started = await startCall(member._id || member.id, mediaType, member.name);
    if (!started) setCallError(useChatStore.getState().sendError);
  }

  async function handleAvatarChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setProfileError("");
    if (!file.type.startsWith("image/")) {
      setProfileError("Choose an image file.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileError("Avatar images must be 5 MB or smaller.");
      return;
    }
    const success = await uploadAvatar(file);
    if (success) {
      setDialog(null);
    } else {
      setProfileError(useAuthStore.getState().error);
    }
    event.target.value = "";
  }

  if (!workspace && loading) {
    return (
      <main className="workspace-loading">
        <span className="spinner" />
        Loading your workspaces
      </main>
    );
  }

  return (
    <main className={`collaboration-shell ${workspace ? "has-workspace" : ""}`}>
      <aside className={`workspace-sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <header className="sidebar-brand">
          <div className="brand-lockup">
            <span className="brand-mark" aria-hidden="true">
              <span /><span /><span />
            </span>
            <strong>CollabSpace</strong>
          </div>
          <button
            type="button"
            className="sidebar-close"
            onClick={() => setMobileNav(false)}
            aria-label="Close navigation"
          >
            <Icon name="close" size={17} />
          </button>
        </header>

        {workspace ? (
          <>
            <button
              type="button"
              className="workspace-selector"
              onClick={() => setDialog("switch")}
              aria-label="Switch workspace"
            >
              <span className="workspace-avatar">{workspace.name.slice(0, 1).toUpperCase()}</span>
              <span>
                <strong>{workspace.name}</strong>
                <small>{workspace.members?.length || 1} members</small>
              </span>
              <span className="selector-chevron">⌄</span>
            </button>

            <nav className="primary-nav" aria-label="Workspace navigation">
              <button
                type="button"
                className={directory === "channels" ? "active" : ""}
                onClick={() => {
                  setDirectory("channels");
                  setMobileNav(false);
                  setMobileDirectory(true);
                }}
              >
                <Icon name="grid" size={17} /> Messages
              </button>
              <button
                type="button"
                className={directory === "members" ? "active" : ""}
                onClick={() => {
                  setDirectory("members");
                  setMobileNav(false);
                  setMobileDirectory(true);
                }}
              >
                <Icon name="users" size={17} /> Members
              </button>
              {String(workspace.owner) === String(user?.id) && (
                <button type="button" onClick={() => setDialog("member")}>
                  <Icon name="userPlus" size={17} /> Invite people
                </button>
              )}
            </nav>

            <button type="button" className="sidebar-profile" onClick={() => setDialog("profile")}>
              <UserAvatar user={user} className="profile-avatar" />
              <span>
                <strong>{user?.name}</strong>
                <small><span className="online-dot" />Available · profile</small>
              </span>
            </button>
          </>
        ) : (
          <div className="sidebar-empty">
            <p>No workspace yet</p>
            <button type="button" className="sidebar-create" onClick={() => setDialog("workspace")}>
              Create workspace
            </button>
          </div>
        )}
      </aside>

      {mobileNav && (
        <button
          type="button"
          className="mobile-overlay"
          onClick={() => setMobileNav(false)}
          aria-label="Close navigation"
        />
      )}

      {workspace && (
        <aside className={`directory-panel ${mobileDirectory ? "directory-open" : ""}`}>
          <header className="directory-header">
            <div>
              <p>{workspace.name}</p>
              <h2>{directory === "channels" ? "Messages" : "People"}</h2>
            </div>
            <button
              type="button"
              className="directory-mobile-close"
              onClick={() => setMobileDirectory(false)}
              aria-label="Close conversations"
            >
              <Icon name="close" size={17} />
            </button>
            {directory === "channels" &&
              String(workspace.owner) === String(user?.id) && (
                <button
                  type="button"
                  onClick={() => setDialog("channel")}
                  aria-label="Create channel"
                  title="Create channel"
                >
                  <Icon name="plus" size={17} />
                </button>
              )}
          </header>
          <label className="directory-search">
            <Icon name="search" size={16} />
            <input
              value={directoryQuery}
              onChange={(event) => setDirectoryQuery(event.target.value)}
              placeholder={directory === "channels" ? "Search channels" : "Search people"}
              aria-label={directory === "channels" ? "Search channels" : "Search members"}
            />
          </label>
          {directory === "channels" ? (
            <div className="directory-list" aria-label="Channel conversations">
              <p className="directory-section-title">CHANNELS <span>{filteredChannels.length}</span></p>
              {filteredChannels.map((channel) => (
                <button
                  type="button"
                  className={`directory-channel ${activeChannel?._id === channel._id ? "active" : ""}`}
                  key={channel._id}
                  onClick={() => {
                    setActiveChannel(channel);
                    setMobileNav(false);
                    setMobileDirectory(false);
                  }}
                >
                  <span className="directory-channel-icon">
                    {channel.type === "private" ? "◆" : "#"}
                  </span>
                  <span className="directory-channel-copy">
                    <strong>{channel.name}</strong>
                    <small>{channel.description || "Team conversation"}</small>
                  </span>
                </button>
              ))}
              {filteredChannels.length === 0 && (
                <p className="directory-empty">
                  {channels.length ? "No channels match your search." : "No channels yet."}
                </p>
              )}
            </div>
          ) : (
            <div className="directory-list" aria-label="Workspace members">
              <p className="directory-section-title">WORKSPACE MEMBERS <span>{filteredMembers.length}</span></p>
              {filteredMembers.map((member) => {
                const isOnline = onlineUsers.includes(String(member._id));
                return (
                  <div className="directory-person" key={member._id}>
                    <UserAvatar user={member} className="directory-avatar" />
                    <span className="directory-person-copy">
                      <strong>{member.name}</strong>
                      <small><span className={`directory-presence ${isOnline ? "online" : ""}`} />
                        {isOnline ? "Online" : "Offline"}
                      </small>
                    </span>
                    {isOnline && String(member._id) !== String(user?.id) && (
                      <button
                        type="button"
                        className="directory-call"
                        onClick={() => callMember(member, "audio")}
                        aria-label={`Call ${member.name}`}
                        title={`Call ${member.name}`}
                      >
                        <Icon name="phone" size={16} />
                      </button>
                    )}
                  </div>
                );
              })}
              {filteredMembers.length === 0 && (
                <p className="directory-empty">No members match your search.</p>
              )}
            </div>
          )}
        </aside>
      )}

      {mobileDirectory && (
        <button
          type="button"
          className="directory-overlay"
          onClick={() => setMobileDirectory(false)}
          aria-label="Close conversations"
        />
      )}

      <section className="conversation-area">
        <header className="conversation-header">
          <button type="button" className="mobile-menu" onClick={() => setMobileNav(true)} aria-label="Open navigation">
            <Icon name="menu" />
          </button>
          <button type="button" className="directory-mobile-menu" onClick={() => setMobileDirectory(true)} aria-label="Open messages and members">
            <Icon name="panel" />
          </button>
          {activeChannel ? (
            <>
              <div className="conversation-title">
                <h1>{activeChannel.type === "private" ? "◆" : "#"} {activeChannel.name}</h1>
                <p>{activeChannel.description || "Channel conversations"}</p>
              </div>
              <div className="conversation-toolbar">
                {messageSearchOpen && (
                  <label className="message-search">
                    <Icon name="search" size={16} />
                    <input
                      autoFocus
                      value={messageSearch}
                      onChange={(event) => setMessageSearch(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          setMessageSearch("");
                          setMessageSearchOpen(false);
                        }
                      }}
                      placeholder="Search recent messages"
                      aria-label="Search recent messages"
                    />
                    <button
                      type="button"
                      aria-label="Close message search"
                      onClick={() => {
                        setMessageSearch("");
                        setMessageSearchOpen(false);
                      }}
                    >
                      <Icon name="close" size={15} />
                    </button>
                  </label>
                )}
                <div className="header-tool-wrap">
                  <button
                    type="button"
                    className="conversation-icon-button"
                    aria-label="Start video call"
                    title="Video call"
                    disabled={Boolean(activeCall || incomingCall)}
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      setCallPicker(callPicker === "video" ? null : "video");
                    }}
                  >
                    <Icon name="video" />
                  </button>
                  {callPicker === "video" && (
                    <div className="header-popover call-picker" role="dialog" aria-label="Start a video call">
                      <strong>Start a video call</strong>
                      {callTargets.length ? callTargets.map((member) => (
                        <button
                          type="button"
                          className="call-picker-member"
                          key={member._id || member.id}
                          onClick={() => callMember(member, "video")}
                        >
                          <UserAvatar user={member} className="call-picker-avatar" />
                          <span>{member.name}</span>
                          <Icon name="video" size={16} />
                        </button>
                      )) : (
                        <p>No other teammates are online in this channel.</p>
                      )}
                    </div>
                  )}
                </div>
                <div className="header-tool-wrap">
                  <button
                    type="button"
                    className="conversation-icon-button"
                    aria-label="Start voice call"
                    title="Voice call"
                    disabled={Boolean(activeCall || incomingCall)}
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      setCallPicker(callPicker === "audio" ? null : "audio");
                    }}
                  >
                    <Icon name="phone" />
                  </button>
                  {callPicker === "audio" && (
                    <div className="header-popover call-picker" role="dialog" aria-label="Start a voice call">
                      <strong>Start a voice call</strong>
                      {callTargets.length ? callTargets.map((member) => (
                        <button
                          type="button"
                          className="call-picker-member"
                          key={member._id || member.id}
                          onClick={() => callMember(member, "audio")}
                        >
                          <UserAvatar user={member} className="call-picker-avatar" />
                          <span>{member.name}</span>
                          <Icon name="phone" size={16} />
                        </button>
                      )) : (
                        <p>No other teammates are online in this channel.</p>
                      )}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className={`conversation-icon-button ${messageSearchOpen ? "active" : ""}`}
                  aria-label="Search messages"
                  aria-expanded={messageSearchOpen}
                  title="Search messages"
                  onClick={() => {
                    setMessageSearchOpen((open) => !open);
                    setCallPicker(null);
                    setHeaderMenuOpen(false);
                    if (messageSearchOpen) setMessageSearch("");
                  }}
                >
                  <Icon name="search" />
                </button>
                <div className="header-tool-wrap">
                  <button
                    type="button"
                    className="conversation-icon-button"
                    aria-label="More conversation actions"
                    aria-expanded={headerMenuOpen}
                    title="More actions"
                    onClick={() => {
                      setHeaderMenuOpen((open) => !open);
                      setCallPicker(null);
                    }}
                  >
                    <Icon name="more" />
                  </button>
                  {headerMenuOpen && (
                    <div className="header-popover header-menu" role="menu">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setHeaderMenuOpen(false);
                          copyText(getInviteUrl(), "Invite link copied");
                        }}
                      >
                        Copy invite link
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setHeaderMenuOpen(false);
                          copyText(shareOrigin, "App link copied");
                        }}
                      >
                        Copy app link
                      </button>
                      {String(workspace.owner) === String(user?.id) && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setHeaderMenuOpen(false);
                            setDialog("member");
                          }}
                        >
                          Invite teammates
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="conversation-icon-button"
                  aria-label={directory === "members" ? "Show channels" : "Show members"}
                  title={directory === "members" ? "Show channels" : "Show members"}
                  onClick={() => {
                    setDirectory((current) => current === "members" ? "channels" : "members");
                    if (window.matchMedia("(max-width: 860px)").matches) {
                      setMobileDirectory(true);
                    }
                  }}
                >
                  <Icon name="panel" />
                </button>
              </div>
            </>
          ) : (
            <div className="conversation-title">
              <h1>Workspace</h1>
              <p>Create a workspace to begin collaborating</p>
            </div>
          )}
        </header>

        {(error || callError) && (
          <div className="workspace-alert" role="alert">
            {callError || error}
          </div>
        )}

        <div className="conversation-content">
          {workspace && activeChannel ? (
            loadingMessages ? (
              <div className="messages-loading">
                <span className="spinner" />
                Loading messages
              </div>
            ) : messages.length === 0 ? (
              <div className="channel-empty">
                <div className="channel-empty-symbol">#</div>
                <h2>Welcome to #{activeChannel.name}</h2>
                <p>This is the beginning of the channel. Send the first message to get the conversation started.</p>
              </div>
            ) : visibleMessages.length === 0 ? (
              <div className="channel-empty search-empty">
                <div className="channel-empty-symbol"><Icon name="search" /></div>
                <h2>No matching messages</h2>
                <p>Try another search term or clear the message search.</p>
              </div>
            ) : (
              <div className="message-list" role="log" aria-live="polite">
                {visibleMessages.map((message) => {
                  const senderId = message.sender?.id || message.sender?._id || message.sender;
                  const senderName = message.sender?.name || "Unknown member";
                  const ownMessage = String(senderId) === String(user?.id);
                  return (
                    <article
                      className={`message-row ${ownMessage ? "own-message" : ""}`}
                      key={message.id}
                    >
                      <UserAvatar
                        user={{
                          name: senderName,
                          avatar: message.sender?.avatar,
                        }}
                        className="message-avatar"
                      />
                      <div className="message-body">
                        <header>
                          <strong>{senderName}</strong>
                          <time dateTime={message.createdAt}>{formatMessageTime(message.createdAt)}</time>
                        </header>
                        {editingId === message.id ? (
                          <form className="edit-message-form" onSubmit={submitEdit}>
                            <input
                              value={editingContent}
                              onChange={(event) => setEditingContent(event.target.value)}
                              maxLength={2000}
                              autoFocus
                              required
                            />
                            <button type="submit">Save</button>
                            <button type="button" onClick={() => setEditingId(null)}>Cancel</button>
                          </form>
                        ) : (
                          <>
                            {message.content && <p>{message.content}</p>}
                            {message.attachments?.map((attachment, index) => {
                              if (attachment.kind === "sticker") {
                                return (
                                  <span className="chat-sticker" key={`${attachment.url}-${index}`}>
                                    {stickerCharacter(attachment.url)}
                                  </span>
                                );
                              }
                              return (
                                <ProtectedAttachment
                                  attachment={attachment}
                                  key={`${attachment.url}-${index}`}
                                />
                              );
                            })}
                          </>
                        )}
                        {ownMessage && editingId !== message.id && (
                          <div className="message-actions" role="group" aria-label="Message actions">
                            <button type="button" onClick={() => beginEdit(message)}>
                              <Icon name="edit" size={14} /> <span>Edit</span>
                            </button>
                            <button type="button" onClick={() => confirmDelete(message.id)}>
                              <Icon name="trash" size={14} /> <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : (
            <div className="channel-empty">
              <div className="channel-empty-symbol">CS</div>
              <h2>Create your team space</h2>
              <p>Set up a workspace and invite teammates to start collaborating.</p>
              <button type="button" className="primary-button compact" onClick={() => setDialog("workspace")}>
                Create workspace
              </button>
            </div>
          )}
        </div>

        {workspace && activeChannel && (
          <footer className="message-composer">
            {typingUsers.length > 0 && (
              <span className="typing-status">
                {typingUsers.map((item) => item.name).join(", ")} typing...
              </span>
            )}
            {sendError && <span className="composer-error" role="alert">{sendError}</span>}
            <form onSubmit={submitMessage}>
              <div className="composer-tools">
                <button
                  type="button"
                  onClick={() => setRichMenu((current) => current === "emoji" ? null : "emoji")}
                  aria-label="Add emoji"
                  title="Add emoji"
                >
                  <Icon name="smile" />
                </button>
                <button
                  type="button"
                  onClick={() => setRichMenu((current) => current === "attach" ? null : "attach")}
                  aria-label="Attach file"
                  title="Attach file"
                >
                  <Icon name="paperclip" />
                </button>
                {recording ? (
                  <button
                    type="button"
                    className="recording-active"
                    onClick={stopRecording}
                    aria-label="Stop recording"
                    title="Stop recording"
                  >
                    <Icon name="stop" size={16} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startRecording}
                    aria-label="Record voice note"
                    title="Record voice note"
                  >
                    <Icon name="mic" />
                  </button>
                )}
              </div>
              <textarea
                ref={composerRef}
                aria-label={`Message #${activeChannel.name}`}
                placeholder={`Message #${activeChannel.name}`}
                rows={1}
                value={composer}
                onChange={updateComposer}
                onBlur={typingStop}
                maxLength={2000}
              />
              <button
                type="submit"
                disabled={(!composer.trim() && !richMenu) || !socket?.connected}
                aria-label="Send message"
                title="Send message"
              >
                <Icon name="send" size={17} />
              </button>
            </form>
            {pendingRecording && (
              <div className="recording-pending" role="group" aria-label="Unsent voice recording">
                <div className="recording-pending-heading">
                  <strong>{uploadingRecording ? "Sending voice message" : "Recording not sent"}</strong>
                  <span>
                    {uploadingRecording
                      ? `Uploading · ${uploadProgress}%`
                      : "Preview it, retry, or discard"}
                  </span>
                </div>
                <audio controls preload="metadata" src={pendingRecording.url} />
                {recordError && <p role="alert">{recordError}</p>}
                <div className="recording-pending-actions">
                  <button
                    type="button"
                    onClick={discardPendingRecording}
                    disabled={uploadingRecording}
                  >
                    Discard
                  </button>
                  <button
                    type="button"
                    className="recording-pending-retry"
                    onClick={retryPendingRecording}
                    disabled={uploadingRecording}
                  >
                    {uploadingRecording ? "Sending…" : "Retry send"}
                  </button>
                </div>
              </div>
            )}
            {recordError && !pendingRecording && (
              <span className="composer-error" role="alert">{recordError}</span>
            )}
            {richMenu === "emoji" && (
              <div className="rich-popover emoji-picker" role="dialog" aria-label="Emoji picker">
                <label className="emoji-search">
                  <Icon name="search" size={16} />
                  <input
                    value={emojiSearch}
                    onChange={(event) => setEmojiSearch(event.target.value)}
                    placeholder="Search emoji"
                    aria-label="Search emoji"
                  />
                  {emojiSearch && (
                    <button type="button" onClick={() => setEmojiSearch("")} aria-label="Clear search">
                      <Icon name="close" size={14} />
                    </button>
                  )}
                </label>
                {!emojiSearch && (
                  <div className="emoji-categories" role="tablist" aria-label="Emoji categories">
                    {emojiCategories.map((category) => (
                      <button
                        type="button"
                        role="tab"
                        aria-selected={emojiCategory === category.name}
                        className={emojiCategory === category.name ? "active" : ""}
                        key={category.name}
                        onClick={() => setEmojiCategory(category.name)}
                        aria-label={category.name}
                      >
                        {category.icon}
                      </button>
                    ))}
                  </div>
                )}
                <div className="emoji-category-label">
                  {emojiSearch ? "Search results" : emojiCategory}
                </div>
                <div className="emoji-grid">
                  {visibleEmojiCategories.flatMap((category) => category.items).map(([emoji, label], index) => (
                    <button
                      type="button"
                      key={`${emoji}-${label}-${index}`}
                      onClick={() => sendEmoji(emoji)}
                      title={label}
                      aria-label={`${label} emoji`}
                    >
                      {emoji}
                    </button>
                  ))}
                  {visibleEmojiCategories.length === 0 && (
                    <p className="emoji-no-results">No matching emoji</p>
                  )}
                </div>
              </div>
            )}
            {richMenu === "attach" && (
              <div className="rich-popover attach-popover" role="dialog" aria-label="Message attachments">
                <div className="attach-picker-heading">
                  <strong>Share something</strong>
                  <span>Choose a type to attach</span>
                </div>
                <label className="attach-option">
                  <Icon name="image" size={19} />
                  <span><strong>Image</strong><small>PNG, JPEG, GIF, WebP</small></span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/gif,image/webp"
                    disabled={uploadingFile}
                    onChange={(event) => {
                      void uploadFile(event.target.files?.[0], "image");
                      event.target.value = "";
                    }}
                  />
                </label>
                <label className="attach-option">
                  <Icon name="video" size={19} />
                  <span><strong>Video</strong><small>MP4, WebM, QuickTime</small></span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    disabled={uploadingFile}
                    onChange={(event) => {
                      void uploadFile(event.target.files?.[0], "video");
                      event.target.value = "";
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="attach-option"
                  onClick={() => {
                    setRichMenu(null);
                    setDrawingOpen(true);
                  }}
                >
                  <Icon name="drawing" size={19} />
                  <span><strong>Drawing</strong><small>Make a quick sketch</small></span>
                </button>
                <button
                  type="button"
                  className="attach-option"
                  onClick={() => setRichMenu("stickers")}
                >
                  <Icon name="sticker" size={19} />
                  <span><strong>Stickers</strong><small>Send a fun reaction</small></span>
                </button>
                <label className="attach-option">
                  <Icon name="file" size={19} />
                  <span><strong>File</strong><small>PDF or image</small></span>
                  <input
                    type="file"
                    accept=".pdf,image/jpeg,image/png,image/gif,image/webp"
                    disabled={uploadingFile}
                    onChange={(event) => {
                      void uploadFile(event.target.files?.[0], "file");
                      event.target.value = "";
                    }}
                  />
                </label>
                {uploadingFile && (
                  <div className="attach-upload-status" role="status" aria-live="polite">
                    <span>Uploading attachment</span>
                    <strong>{uploadProgress}%</strong>
                    <div><span style={{ width: `${uploadProgress}%` }} /></div>
                  </div>
                )}
              </div>
            )}
            {richMenu === "stickers" && (
              <div className="rich-popover sticker-popover" role="dialog" aria-label="Sticker picker">
                {["🚀","✨","🎯","💡","🙌","✅","🌈","🧠","🔥","🎉","💯","⭐","❤️","🥳","👏","🤝","☕","🌻","🐱","🍕","💎","🦄","🌙","🪄"].map((sticker) => (
                  <button type="button" key={sticker} onClick={() => sendSticker(sticker)}>{sticker}</button>
                ))}
              </div>
            )}
          </footer>
        )}
      </section>

      {recording && (
        <div className="recording-overlay" role="dialog" aria-label={recordingLabel}>
          <section className="recording-card">
            <div className="recording-orb" aria-hidden="true"><span /></div>
            <p className="recording-kicker">{recordingLabel}</p>
            <div className="recording-clock" aria-live="off">
              {uploadingRecording ? `${uploadProgress}%` : formatRecordingTime(recordingSeconds)}
            </div>
            <div className="recording-wave" aria-hidden="true">
              {Array.from({ length: RECORDING_WAVE_BARS }).map((_, index) => (
                <span key={index} style={{ "--bar": index }} />
              ))}
            </div>
            <p className="recording-hint">
              {uploadingRecording
                ? `Uploading securely · ${uploadProgress}%`
                : "Tap stop when you are done"}
            </p>
            {!uploadingRecording && (
              <div className="recording-actions">
                <button type="button" className="recording-cancel" onClick={discardRecording}>
                  Discard
                </button>
                <button type="button" className="recording-stop" onClick={stopRecording}>
                  <Icon name="stop" size={15} /> Stop & send
                </button>
              </div>
            )}
          </section>
        </div>
      )}

      {shareNotice && (
        <div className="share-toast" role="status" aria-live="polite">
          {shareNotice}
        </div>
      )}

      {(incomingCall || activeCall) && (
        <div className="call-overlay" role="dialog" aria-label={`${callMediaType} call`}>
          <section className={`call-card ${callMediaType === "video" ? "video-call-card" : ""}`}>
            {callMediaType === "video" ? (
              <div className="call-video-stage">
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  aria-label="Teammate video"
                />
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  aria-label="Your video"
                />
                {!remoteStream && (
                  <span className="call-video-wait">
                    {incomingCall ? "Accept to join the video" : "Waiting for teammate…"}
                  </span>
                )}
              </div>
            ) : (
              <span className="call-avatar">
                {(incomingCall?.fromName || activeCall?.name || "Call")
                  .slice(0, 2)
                  .toUpperCase()}
              </span>
            )}
            <h2>
              {incomingCall
                ? `${incomingCall.fromName} is calling`
                : activeCall?.name || `${callMediaType === "video" ? "Video" : "Voice"} call`}
            </h2>
            <p>
              {incomingCall
                ? `Incoming ${callMediaType} call`
                : activeCall?.callStatus || "Connecting…"}
            </p>
            <div className="call-actions">
              {incomingCall ? (
                <>
                  <button type="button" className="call-answer" onClick={answerCall}>
                    <Icon name="phone" size={17} /> Answer
                  </button>
                  <button type="button" className="call-end" onClick={() => endCall(true)}>
                    <Icon name="phone" size={17} /> Decline
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className={muted ? "call-mute active" : "call-mute"}
                    onClick={toggleMute}
                    aria-label={muted ? "Unmute microphone" : "Mute microphone"}
                    title={muted ? "Unmute microphone" : "Mute microphone"}
                  >
                    <Icon name={muted ? "micOff" : "mic"} size={18} />
                  </button>
                  {callMediaType === "video" && (
                    <button
                      type="button"
                      className={cameraEnabled ? "call-mute" : "call-mute active"}
                      onClick={toggleCamera}
                      aria-label={cameraEnabled ? "Turn camera off" : "Turn camera on"}
                      title={cameraEnabled ? "Turn camera off" : "Turn camera on"}
                    >
                      <Icon name={cameraEnabled ? "camera" : "cameraOff"} size={18} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="call-end"
                    onClick={() => endCall(true)}
                    aria-label="End call"
                    title="End call"
                  >
                    <Icon name="phone" size={18} />
                  </button>
                </>
              )}
            </div>
          </section>
        </div>
      )}

      {drawingOpen && (
        <Modal title="Draw a note" onClose={() => setDrawingOpen(false)}>
          <canvas
            ref={drawingCanvasRef}
            className="drawing-canvas"
            width={520}
            height={260}
            onPointerDown={beginDrawing}
            onPointerMove={draw}
            onPointerUp={() => { drawingRef.current = false; }}
            onPointerLeave={() => { drawingRef.current = false; }}
          />
          <div className="drawing-actions">
            <button type="button" onClick={clearDrawing}>Clear</button>
            <button type="button" className="primary-button" onClick={sendDrawing}>Send drawing</button>
          </div>
        </Modal>
      )}

      {dialog === "workspace" && (
        <Modal title="Create a workspace" onClose={() => setDialog(null)}>
          <form onSubmit={submitWorkspace} className="modal-form">
            <label className="field">
              <span>Workspace name</span>
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Acme Studio" minLength={2} maxLength={80} required />
            </label>
            <button type="submit" className="primary-button" disabled={loading}>
              {loading ? "Creating..." : "Create workspace"}
            </button>
          </form>
        </Modal>
      )}

      {dialog === "channel" && (
        <Modal title="Create a channel" onClose={() => setDialog(null)}>
          <form onSubmit={submitChannel} className="modal-form">
            <label className="field">
              <span>Channel name</span>
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder="project-alpha" minLength={2} maxLength={50} required />
            </label>
            <label className="field">
              <span>Description</span>
              <input value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What is this channel for?" maxLength={240} />
            </label>
            <label className="field">
              <span>Channel type</span>
              <select value={channelType} onChange={(event) => setChannelType(event.target.value)}>
                <option value="public">Public — workspace members</option>
                <option value="private">Private — owner and invited members</option>
              </select>
            </label>
            <button type="submit" className="primary-button" disabled={loading}>
              {loading ? "Creating..." : "Create channel"}
            </button>
          </form>
        </Modal>
      )}

      {dialog === "member" && (
        <Modal title="Invite a member" onClose={() => setDialog(null)}>
          <form onSubmit={submitMember} className="modal-form">
            <label className="field">
              <span>Email address (for an account already registered)</span>
              <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="teammate@company.com" />
            </label>
            <button type="submit" className="primary-button" disabled={loading || !email.trim()}>
              {loading ? "Adding..." : "Add member"}
            </button>
            <div className="invite-share">
              <span>Or share this workspace link</span>
              <button
                type="button"
                onClick={() => copyText(getInviteUrl(), "Workspace invite copied")}
              >
                Copy invite link
              </button>
            </div>
          </form>
        </Modal>
      )}

      {dialog === "profile" && (
        <Modal title="Your profile" onClose={() => setDialog(null)}>
          <div className="profile-dialog">
            <UserAvatar user={user} className="profile-dialog-avatar" />
            <div>
              <strong>{user?.name}</strong>
              <span>{user?.email}</span>
            </div>
          </div>
          {profileError && <div className="form-alert" role="alert">{profileError}</div>}
          <label className="avatar-upload-button">
            Change profile photo
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarChange}
            />
          </label>
          <button type="button" className="profile-signout" onClick={logout}>
            Sign out
          </button>
        </Modal>
      )}

      {dialog === "switch" && (
        <Modal title="Switch workspace" onClose={() => setDialog(null)}>
          <div className="workspace-list">
            {workspaces.map((item) => (
              <button
                type="button"
                key={item._id}
                className={workspace?._id === item._id ? "active" : ""}
                onClick={async () => {
                  await openWorkspace(item._id);
                  setDialog(null);
                }}
              >
                <span className="workspace-avatar">{item.name.slice(0, 1).toUpperCase()}</span>
                <strong>{item.name}</strong>
              </button>
            ))}
            <button type="button" className="create-workspace-row" onClick={() => setDialog("workspace")}>+ Create workspace</button>
          </div>
        </Modal>
      )}
    </main>
  );
}
