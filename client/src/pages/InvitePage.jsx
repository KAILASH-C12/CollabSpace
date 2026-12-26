import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useWorkspaceStore } from "../store/workspaceStore";

export function InvitePage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const joinWorkspace = useWorkspaceStore((state) => state.joinWorkspace);
  const [status, setStatus] = useState("Joining...");

  useEffect(() => {
    let active = true;
    joinWorkspace(token).then((workspace) => {
      if (!active) return;
      if (workspace) {
        navigate("/workspace", { replace: true });
      } else {
        setStatus("This invite is invalid or has expired.");
      }
    });
    return () => {
      active = false;
    };
  }, [token, joinWorkspace, navigate]);

  return (
    <main className="workspace-loading" role="status" aria-live="polite">
      {status === "Joining..." && <span className="spinner" />}
      {status}
    </main>
  );
}
