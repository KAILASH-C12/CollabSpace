import { useEffect, useState } from "react";
import { api } from "../services/api";

export function UserAvatar({ user, className = "", label }) {
  const [imageUrl, setImageUrl] = useState("");

  useEffect(() => {
    if (!user?.avatar?.startsWith("/api/uploads/avatar/")) {
      setImageUrl("");
      return undefined;
    }

    let active = true;
    let objectUrl = "";
    api
      .get(user.avatar, { responseType: "blob" })
      .then(({ data }) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(data);
        setImageUrl(objectUrl);
      })
      .catch(() => {
        if (active) setImageUrl("");
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [user?.avatar]);

  const initials = user?.name?.trim().slice(0, 2).toUpperCase() || "?";

  return (
    <span className={`user-avatar ${className}`} role="img" aria-label={label || user?.name || "User"}>
      {imageUrl ? <img src={imageUrl} alt="" /> : initials}
    </span>
  );
}
