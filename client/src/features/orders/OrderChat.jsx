import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { io } from "socket.io-client";
import { apiRequest } from "../../api/auth.js";
import { useAuth } from "../../context/AuthContext.jsx";

function OrderChat({ orderId }) {
  const { accessToken, user } = useAuth();
  const queryClient = useQueryClient();
  const socketRef = useRef(null);
  const [text, setText] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [connection, setConnection] = useState("connecting");
  const messagesQuery = useQuery({
    queryKey: ["chat", accessToken, orderId],
    queryFn: () => apiRequest(`/chat/orders/${orderId}/messages`, { token: accessToken }),
    refetchInterval: 30_000
  });

  useEffect(() => {
    const socket = io({ path: "/socket.io", auth: { token: accessToken }, reconnection: true });
    socketRef.current = socket;
    socket.on("connect", () => {
      setConnection("connected");
      socket.emit("chat:subscribe", { orderId }, (result) => {
        if (!result?.ok) {
          setErrorMessage(result?.message || "We couldn't join this conversation.");
        }
      });
    });
    socket.on("disconnect", () => setConnection("offline"));
    socket.on("connect_error", () => setConnection("offline"));
    socket.on("chat:message", (message) => {
      queryClient.setQueryData(["chat", accessToken, orderId], (current) => {
        if (!current || current.messages.some((item) => item.id === message.id)) {
          return current;
        }
        return { messages: [...current.messages, message] };
      });
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [accessToken, orderId, queryClient]);

  async function sendMessage(event) {
    event.preventDefault();
    const messageText = text.trim();
    if (!messageText) {
      return;
    }
    setErrorMessage("");
    const socket = socketRef.current;
    if (socket?.connected) {
      socket.emit("chat:send", { orderId, text: messageText }, (result) => {
        if (!result?.ok) {
          setErrorMessage(result?.message || "We couldn't send that message.");
          return;
        }
        queryClient.setQueryData(["chat", accessToken, orderId], (current) => ({
          messages: [
            ...(current?.messages || []).filter((item) => item.id !== result.message.id),
            result.message
          ]
        }));
        setText("");
      });
      return;
    }
    try {
      const { message } = await apiRequest(`/chat/orders/${orderId}/messages`, {
        method: "POST",
        body: { text: messageText },
        token: accessToken
      });
      queryClient.setQueryData(["chat", accessToken, orderId], (current) => ({
        messages: [...(current?.messages || []), message]
      }));
      setText("");
    } catch (error) {
      setErrorMessage(error.message);
    }
  }

  return (
    <section className="mt-4 rounded-xl border border-sutra-line bg-sutra-paper p-4" aria-label="Order chat">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold text-sutra-ink">Order chat</h3>
        <span className="text-xs text-sutra-muted">{connection === "connected" ? "Live" : "Checking connection…"}</span>
      </div>
      {messagesQuery.isPending ? (
        <div className="mt-3 h-24 animate-pulse rounded-lg bg-white/80" />
      ) : messagesQuery.isError ? (
        <p role="alert" className="mt-3 text-sm text-red-700">{messagesQuery.error.message}</p>
      ) : (
        <ol className="mt-3 max-h-56 space-y-3 overflow-y-auto" aria-live="polite">
          {messagesQuery.data.messages.length === 0 ? (
            <li className="rounded-lg bg-white p-3 text-sm text-sutra-muted">No messages yet. Send a note to the other business.</li>
          ) : messagesQuery.data.messages.map((message) => (
            <li key={message.id} className={`max-w-[90%] rounded-xl bg-white p-3 text-sm ${message.sender.id === user.id ? "ml-auto" : ""}`}>
              <p className="font-semibold text-sutra-ink">{message.sender.id === user.id ? "You" : message.sender.fullName} · {message.senderBusiness}</p>
              <p className="mt-1 whitespace-pre-wrap break-words leading-5 text-sutra-ink">{message.text}</p>
            </li>
          ))}
        </ol>
      )}
      <form className="mt-3 flex gap-2" onSubmit={sendMessage}>
        <label className="sr-only" htmlFor={`chat-${orderId}`}>Write a message</label>
        <input
          id={`chat-${orderId}`}
          className="min-h-11 min-w-0 flex-1 rounded-xl border border-sutra-line bg-white px-3 text-base"
          value={text}
          maxLength={1000}
          onChange={(event) => setText(event.target.value)}
          placeholder="Write a message"
        />
        <button className="min-h-11 rounded-xl bg-sutra-leaf px-4 text-sm font-semibold text-white disabled:opacity-50" type="submit" disabled={!text.trim()}>
          Send
        </button>
      </form>
      {errorMessage ? <p role="alert" className="mt-2 text-sm text-red-700">{errorMessage}</p> : null}
    </section>
  );
}

export default OrderChat;
