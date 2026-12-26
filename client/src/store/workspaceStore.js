import { create } from "zustand";
import { api } from "../services/api";

export const useWorkspaceStore = create((set, get) => ({
  workspaces: [],
  workspace: null,
  channels: [],
  activeChannel: null,
  loading: false,
  error: "",

  clearError: () => set({ error: "" }),

  load: async () => {
    set({ loading: true, error: "" });
    try {
      const { data } = await api.get("/api/workspaces");
      const workspaces = data.data.workspaces;
      set({ workspaces, loading: false });

      if (workspaces.length && !get().workspace) {
        await get().openWorkspace(workspaces[0]._id);
      } else if (!workspaces.length) {
        set({ workspace: null, channels: [], activeChannel: null });
      }
    } catch (error) {
      set({
        loading: false,
        error: error.response?.data?.error?.message || "Could not load workspaces.",
      });
    }
  },

  openWorkspace: async (id) => {
    set({ loading: true, error: "", activeChannel: null });
    try {
      const [workspaceResult, channelResult] = await Promise.all([
        api.get(`/api/workspaces/${id}`),
        api.get(`/api/workspaces/${id}/channels`),
      ]);
      const workspace = workspaceResult.data.data.workspace;
      const channels = channelResult.data.data.channels;
      set({
        workspace,
        channels,
        activeChannel: channels[0] || null,
        loading: false,
      });
    } catch (error) {
      set({
        loading: false,
        error: error.response?.data?.error?.message || "Could not open workspace.",
      });
    }
  },

  createWorkspace: async (name) => {
    set({ loading: true, error: "" });
    try {
      const { data } = await api.post("/api/workspaces", { name });
      await get().load();
      await get().openWorkspace(data.data.workspace._id);
      return true;
    } catch (error) {
      set({
        loading: false,
        error: error.response?.data?.error?.message || "Could not create workspace.",
      });
      return false;
    }
  },

  createChannel: async (values) => {
    set({ loading: true, error: "" });
    try {
      await api.post("/api/channels", {
        ...values,
        workspaceId: get().workspace._id,
      });
      await get().openWorkspace(get().workspace._id);
      return true;
    } catch (error) {
      set({
        loading: false,
        error: error.response?.data?.error?.message || "Could not create channel.",
      });
      return false;
    }
  },

  addMember: async (email) => {
    set({ loading: true, error: "" });
    try {
      await api.post(`/api/workspaces/${get().workspace._id}/members`, { email });
      await get().openWorkspace(get().workspace._id);
      return true;
    } catch (error) {
      set({
        loading: false,
        error: error.response?.data?.error?.message || "Could not add member.",
      });
      return false;
    }
  },

  joinWorkspace: async (token) => {
    set({ loading: true, error: "" });
    try {
      const { data } = await api.post(`/api/workspaces/join/${token}`);
      await get().openWorkspace(data.data.workspace._id);
      return data.data.workspace;
    } catch (error) {
      set({
        loading: false,
        error: error.response?.data?.error?.message || "Could not join workspace.",
      });
      return null;
    }
  },

  setActiveChannel: (channel) => set({ activeChannel: channel }),
}));
