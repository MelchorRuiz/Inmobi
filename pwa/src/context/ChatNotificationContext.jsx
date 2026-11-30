import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";
import { UserContext } from "./UserContext.jsx";
import { getChatsApi } from "../services/chatService";

export const ChatNotificationContext = createContext({
  totalUnread: 0,
  unreadByChat: {},
  toast: null,
  dismissToast: () => {},
  refreshUnreadNow: async () => {},
});

export function ChatNotificationProvider({ children }) {
  const { user } = useContext(UserContext);
  const [totalUnread, setTotalUnread] = useState(0);
  const [unreadByChat, setUnreadByChat] = useState({});
  const [toast, setToast] = useState(null);

  const prevUnreadByChatRef = useRef(new Map());
  const prevLastMsgByChatRef = useRef(new Map());
  const initializedRef = useRef(false);
  const timerRef = useRef(null);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const showToast = useCallback((sender, text, chatId, propertyTitle = "") => {
    setToast({ sender, text, chatId, propertyTitle });
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setToast(null);
    }, 5000);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const pollChats = useCallback(async () => {
    if (!user?.token) {
      setTotalUnread(0);
      setUnreadByChat({});
      setToast(null);
      initializedRef.current = false;
      prevUnreadByChatRef.current.clear();
      prevLastMsgByChatRef.current.clear();
      return;
    }

    try {
      const chats = await getChatsApi(user.token);
      if (!Array.isArray(chats)) return;

      let unreadSum = 0;
      const nextUnreadObj = {};

      for (const c of chats) {
        const cid = String(c.chat_id ?? c.id ?? "");
        if (!cid) continue;

        const unread = Number(c.unread_count ?? 0) || 0;
        unreadSum += unread;
        nextUnreadObj[cid] = unread;

        const lastObj =
          typeof c.last_message === "object" && c.last_message !== null
            ? c.last_message
            : null;
        const lastText = String(
          lastObj?.content ??
            lastObj?.message ??
            (typeof c.last_message === "string" ? c.last_message : "") ??
            ""
        ).trim();

        const senderName =
          c.other_user?.full_name ||
          c.other_user_name ||
          c.title ||
          "Nuevo mensaje";

        const propTitle =
          c.property?.listing_title || c.property_title || "";

        const prevUnread = prevUnreadByChatRef.current.get(cid) ?? 0;
        const prevText = prevLastMsgByChatRef.current.get(cid) ?? "";

        if (
          initializedRef.current &&
          (unread > prevUnread || (lastText && lastText !== prevText && unread > 0))
        ) {
          showToast(
            senderName,
            lastText || "Tienes un mensaje nuevo en Inmobi",
            cid,
            propTitle
          );
        }

        prevUnreadByChatRef.current.set(cid, unread);
        prevLastMsgByChatRef.current.set(cid, lastText);
      }

      initializedRef.current = true;
      setUnreadByChat(nextUnreadObj);
      setTotalUnread(unreadSum);
    } catch {
      // Silencioso en polling de fondo
    }
  }, [user?.token, showToast]);

  useEffect(() => {
    pollChats();
    if (!user?.token) return;
    const interval = setInterval(pollChats, 4000);
    return () => clearInterval(interval);
  }, [user?.token, pollChats]);

  return (
    <ChatNotificationContext.Provider
      value={{
        totalUnread,
        unreadByChat,
        toast,
        dismissToast,
        refreshUnreadNow: pollChats,
      }}
    >
      {children}
      {toast && (
        <div
          className="live-msg-toast"
          role="status"
          onClick={() => {
            dismissToast();
            if (window.location.pathname !== "/mensajes") {
              window.location.href = "/mensajes";
            }
          }}
        >
          <div className="live-msg-toast-top">
            <strong>💬 {toast.sender}</strong>
            <button
              type="button"
              className="live-msg-close"
              onClick={(e) => {
                e.stopPropagation();
                dismissToast();
              }}
              aria-label="Cerrar notificación"
            >
              ×
            </button>
          </div>
          {toast.propertyTitle && (
            <small className="live-msg-prop">{toast.propertyTitle}</small>
          )}
          <span>{toast.text}</span>
        </div>
      )}
    </ChatNotificationContext.Provider>
  );
}