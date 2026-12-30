import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../api/auth.js";

const AuthContext = createContext(null);
let refreshRequest = null;

function refreshWithCookie() {
  if (!refreshRequest) {
    refreshRequest = apiRequest("/auth/refresh", { method: "POST" }).finally(() => {
      refreshRequest = null;
    });
  }
  return refreshRequest;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [accessToken, setAccessToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionMessage, setSessionMessage] = useState("");

  const acceptSession = useCallback((session) => {
    setUser(session.user);
    setAccessToken(session.accessToken);
    setSessionMessage("");
  }, []);

  useEffect(() => {
    let active = true;

    refreshWithCookie()
      .then((session) => {
        if (active) {
          acceptSession(session);
        }
      })
      .catch((error) => {
        if (active && error.status !== 401) {
          setSessionMessage(error.message);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [acceptSession]);

  const login = useCallback(
    async (credentials) => acceptSession(await apiRequest("/auth/login", { method: "POST", body: credentials })),
    [acceptSession]
  );
  const register = useCallback(
    async (details) => {
      const result = await apiRequest("/auth/register", { method: "POST", body: details });
      if (result.accessToken) {
        acceptSession(result);
      }
      return result;
    },
    [acceptSession]
  );
  const requestOtp = useCallback(
    (phone) => apiRequest("/auth/otp/send", { method: "POST", body: { phone } }),
    []
  );
  const verifyOtp = useCallback(
    async (details) => acceptSession(await apiRequest("/auth/otp/verify", { method: "POST", body: details })),
    [acceptSession]
  );
  const requestOwnPhoneOtp = useCallback(
    () => apiRequest("/auth/phone/otp/send", { method: "POST", token: accessToken }),
    [accessToken]
  );
  const verifyOwnPhoneOtp = useCallback(
    async (otp) => {
      const result = await apiRequest("/auth/phone/otp/verify", {
        method: "POST",
        body: { otp },
        token: accessToken
      });
      setUser(result.user);
      return result.user;
    },
    [accessToken]
  );
  const logout = useCallback(async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } finally {
      setUser(null);
      setAccessToken(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      accessToken,
      isLoading,
      login,
      logout,
      register,
      requestOtp,
      requestOwnPhoneOtp,
      sessionMessage,
      user,
      verifyOtp,
      verifyOwnPhoneOtp
    }),
    [
      accessToken,
      isLoading,
      login,
      logout,
      register,
      requestOtp,
      requestOwnPhoneOtp,
      sessionMessage,
      user,
      verifyOtp,
      verifyOwnPhoneOtp
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider.");
  }
  return context;
}
