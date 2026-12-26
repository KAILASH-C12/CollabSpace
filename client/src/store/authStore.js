import { create } from "zustand";
import { persist } from "zustand/middleware";
import { api } from "../services/api";

export const useAuthStore = create(
  persist(
    (set) => ({
      user: null,
      token: null,
      status: "idle",
      error: "",

      clearError: () => set({ error: "" }),

      register: async (values) => {
        set({ status: "loading", error: "" });
        try {
          const { data } = await api.post("/api/auth/register", values);
          set({
            status: "authenticated",
            user: data.data.user,
            token: data.data.token,
            error: "",
          });
          return true;
        } catch (error) {
          set({
            status: "idle",
            error:
              error.response?.data?.error?.message ||
              "Registration failed. Check your connection.",
          });
          return false;
        }
      },

      login: async (values) => {
        set({ status: "loading", error: "" });
        try {
          const { data } = await api.post("/api/auth/login", values);
          set({
            status: "authenticated",
            user: data.data.user,
            token: data.data.token,
            error: "",
          });
          return true;
        } catch (error) {
          set({
            status: "idle",
            error:
              error.response?.data?.error?.message ||
              "Sign-in failed. Check your connection.",
          });
          return false;
        }
      },

      restore: async () => {
        const stored = localStorage.getItem("collabspace-auth");
        if (!stored) {
          set({ status: "idle", user: null, token: null });
          return;
        }

        set({ status: "loading" });
        try {
          const { data } = await api.get("/api/auth/me");
          set({ status: "authenticated", user: data.data.user });
        } catch {
          set({ status: "idle", user: null, token: null, error: "" });
        }
      },

      uploadAvatar: async (file) => {
        const form = new FormData();
        form.append("file", file);
        try {
          const { data } = await api.post("/api/uploads/avatar", form, {
            headers: { "Content-Type": "multipart/form-data" },
          });
          set({ user: data.data.user });
          return true;
        } catch (error) {
          set({
            error:
              error.response?.data?.error?.message ||
              "Avatar upload failed. Try a smaller image.",
          });
          return false;
        }
      },

      logout: () => {
        set({ status: "idle", user: null, token: null, error: "" });
      },
    }),
    {
      name: "collabspace-auth",
      partialize: (state) => ({ user: state.user, token: state.token }),
    },
  ),
);
