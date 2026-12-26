import { useEffect, useState } from "react";
import { api } from "../services/api";

export function ProtectedAttachment({ attachment }) {
  const [objectUrl, setObjectUrl] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    let createdUrl = "";
    const url = attachment.url.startsWith("/uploads/")
      ? attachment.url.replace("/uploads/", "/api/uploads/")
      : attachment.url;

    api
      .get(url, { responseType: "blob" })
      .then(({ data }) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(data);
        setObjectUrl(createdUrl);
      })
      .catch(() => {
        if (active) setError("Attachment unavailable");
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [attachment.url]);

  if (error) return <span className="chat-file-error">{error}</span>;
  if (!objectUrl) return <span className="chat-attachment-loading">Loading attachment…</span>;

  if (attachment.kind === "image" || attachment.kind === "drawing") {
    return (
      <img
        className="chat-image"
        src={objectUrl}
        alt={attachment.name || "Shared image"}
      />
    );
  }
  if (attachment.kind === "audio" || attachment.kind === "recording") {
    return <audio className="chat-audio" controls src={objectUrl} />;
  }
  if (attachment.kind === "video") {
    return (
      <video
        className="chat-video"
        controls
        preload="metadata"
        src={objectUrl}
      />
    );
  }
  return (
    <a className="chat-file" href={objectUrl} download={attachment.name || "attachment"}>
      {attachment.name || "Download file"}
    </a>
  );
}
