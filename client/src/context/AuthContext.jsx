
import {
  createContext,
  useContext,
  useEffect,
  useState
} from "react";

import { apiRequest } from "../services/api";

import {
  connectSocket,
  disconnectSocket,
  getSocket
} from "../services/socket";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore existing login session
  useEffect(() => {
    let active = true;

    const restoreSession = async () => {
      const token = sessionStorage.getItem("hx_token");

      if (!token) {
        if (active) setLoading(false);
        return;
      }

      try {
        const data = await apiRequest("/auth/me");

        if (!active) return;

        setUser(data.user);
        connectSocket();
      } catch (error) {
        if (!active) return;

        sessionStorage.removeItem("hx_token");
        disconnectSocket();
        setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    restoreSession();

    return () => {
      active = false;
    };
  }, []);

  // Reconnect socket when internet or tab becomes active
  useEffect(() => {
    const reconnectSocket = () => {
      if (document.visibilityState !== "visible") return;
      if (!navigator.onLine) return;

      const token = sessionStorage.getItem("hx_token");
      if (!token) return;

      const socket = getSocket();

      if (!socket || !socket.connected) {
        connectSocket();
      }
    };

    document.addEventListener("visibilitychange", reconnectSocket);
    window.addEventListener("online", reconnectSocket);

    return () => {
      document.removeEventListener("visibilitychange", reconnectSocket);
      window.removeEventListener("online", reconnectSocket);
    };
  }, []);

  const login = async (identifier, password) => {
    const data = await apiRequest("/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier, password })
    });

    sessionStorage.setItem("hx_token", data.token);
    setUser(data.user);
    connectSocket();

    return data;
  };

  const register = async (formData) => {
    const data = await apiRequest("/auth/register", {
      method: "POST",
      body: JSON.stringify(formData)
    });

    sessionStorage.setItem("hx_token", data.token);
    setUser(data.user);
    connectSocket();

    return data;
  };

  const logout = () => {
    disconnectSocket();
    sessionStorage.removeItem("hx_token");
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
