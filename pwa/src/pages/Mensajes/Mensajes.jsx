import {
  useState,
  useEffect,
  useContext,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "./Mensajes.css";
import NavBar from "../../components/NavBar.jsx";
import { DEFAULT_PROPERTY_IMAGE } from "../../config/apiConfig";
import {
  getChatsApi,
  createOrGetChatApi,
  getChatDetailApi,
  sendChatMessageApi,
  getOwnedPropertyIdsApi,
} from "../../services/chatService";
import {
  getPropertyByIdApi,
  getAllPropertiesApi,
  extractPropertyImages,
  formatPropertyLocation,
} from "../../services/propertyService";
import { UserContext } from "../../context/UserContext.jsx";
import { ChatNotificationContext } from "../../context/ChatNotificationContext.jsx";

const formatTimeLabel = (isoOrTime) => {
  if (!isoOrTime) return "";
  if (
    typeof isoOrTime === "string" &&
    isoOrTime.length <= 8 &&
    isoOrTime.includes(":")
  ) {
    return isoOrTime;
  }
  const dateObj = new Date(isoOrTime);
  if (Number.isNaN(dateObj.getTime())) return String(isoOrTime);
  return dateObj.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
};

const getInitials = (name = "") => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "IN";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const normalizeMessageItem = (msg, idx = 0, currentUserId = null) => {
  const senderId =
    msg.sender_id ??
    msg.user_id ??
    msg.author_id ??
    msg.sender?.user_id ??
    msg.sender?.id ??
    null;

  let esMio = false;
  if (typeof msg.is_mine === "boolean") {
    esMio = msg.is_mine;
  } else if (typeof msg.from_me === "boolean") {
    esMio = msg.from_me;
  } else if (msg.remitente === "mio") {
    esMio = true;
  } else if (currentUserId != null && senderId != null) {
    esMio = String(senderId) === String(currentUserId);
  }

  return {
    id: msg.message_id ?? msg.id ?? `msg-${idx}`,
    remitente: esMio ? "mio" : "otro",
    texto: msg.content ?? msg.message ?? msg.body ?? msg.text ?? "",
    hora: formatTimeLabel(
      msg.created_at ?? msg.sent_at ?? msg.timestamp ?? msg.hora ?? ""
    ),
  };
};

const extractLastMessageText = (raw, normalizedMessages = []) => {
  const lastMsgObj =
    typeof raw.last_message === "object" && raw.last_message !== null
      ? raw.last_message
      : typeof raw.latest_message === "object" && raw.latest_message !== null
        ? raw.latest_message
        : null;

  const candidate =
    lastMsgObj?.content ??
    lastMsgObj?.message ??
    lastMsgObj?.body ??
    lastMsgObj?.text ??
    (typeof raw.last_message === "string" ? raw.last_message : null) ??
    (typeof raw.latest_message === "string" ? raw.latest_message : null) ??
    raw.last_message_content ??
    raw.last_message_text ??
    raw.last_msg ??
    raw.preview ??
    null;

  if (candidate && String(candidate).trim()) {
    return String(candidate).trim();
  }

  if (normalizedMessages.length > 0) {
    return normalizedMessages[normalizedMessages.length - 1].texto;
  }

  return "Sin mensajes aún";
};

const normalizePropertyContext = (raw, enrichedProp = null) => {
  const prop =
    enrichedProp ||
    raw.property ||
    raw.property_info ||
    raw.property_data ||
    raw.listing ||
    null;

  const hasAnyPropertyField = Boolean(
    prop || raw.property_id || raw.property_title || raw.listing_title
  );

  if (!hasAnyPropertyField) return null;

  const baseSrc = raw.property || raw;
  const fullSrc = enrichedProp || prop || raw;

  const imagenes = extractPropertyImages(fullSrc);
  const ubicacion = formatPropertyLocation(fullSrc);

  const ownerUserId =
    fullSrc?.owner_user_id ??
    fullSrc?.user_id ??
    fullSrc?.owner?.user_id ??
    fullSrc?.owner?.id ??
    baseSrc?.owner_user_id ??
    raw?.owner_user_id ??
    null;

  const ownerEmail = String(
    fullSrc?.owner_email ??
      fullSrc?.owner?.email ??
      raw?.owner_email ??
      ""
  )
    .trim()
    .toLowerCase();

  const rawOp = String(
    fullSrc?.operation_name ??
      fullSrc?.operation_type ??
      baseSrc?.operation_name ??
      baseSrc?.operation_type ??
      raw?.operation_type ??
      ""
  ).toLowerCase();

  const operationType =
    rawOp.includes("rent") || rawOp.includes("arrend") ? "rent" : "sale";

  return {
    id:
      fullSrc?.property_id ??
      fullSrc?.id ??
      baseSrc?.property_id ??
      raw?.property_id ??
      null,
    ownerUserId,
    ownerEmail,
    operationType,
    titulo:
      fullSrc?.listing_title ||
      fullSrc?.title ||
      baseSrc?.listing_title ||
      raw?.property_title ||
      "Propiedad vinculada",
    ubicacion,
    precio: fullSrc?.price ? `$${Number(fullSrc.price).toLocaleString("es-MX")} ${fullSrc.currency || "MXN"}` : "",
    imagen: imagenes[0] || DEFAULT_PROPERTY_IMAGE,
    imagenes,
  };
};

const normalizeChatItem = (
  raw,
  idx = 0,
  currentUserId = null,
  propertyByIdMap = new Map()
) => {
  const id = raw.chat_id ?? raw.id ?? `chat-${idx}`;

  const participants = Array.isArray(raw.participants)
    ? raw.participants
    : Array.isArray(raw.users)
      ? raw.users
      : [];

  const otherParticipant =
    raw.other_user ||
    raw.recipient ||
    raw.owner ||
    participants.find(
      (p) =>
        currentUserId == null ||
        String(p.user_id ?? p.id) !== String(currentUserId)
    ) ||
    participants[0] ||
    null;

  const nombre =
    raw.other_user_name ||
    raw.recipient_name ||
    raw.owner_name ||
    otherParticipant?.full_name ||
    otherParticipant?.name ||
    otherParticipant?.email ||
    raw.title ||
    `Conversación #${id}`;

  const rol =
    raw.other_user_role ||
    raw.role ||
    otherParticipant?.role ||
    "Usuario Inmobi";

  const rawPropId =
    raw.property?.property_id ?? raw.property?.id ?? raw.property_id ?? null;
  const enrichedProp =
    rawPropId != null ? propertyByIdMap.get(String(rawPropId)) || null : null;

  const property = normalizePropertyContext(raw, enrichedProp);
  const opSource = property?.operationType || raw.operation_type || "";
  const rawOp = String(opSource).toLowerCase();

  let categoria = "general";
  if (rawOp.includes("rent") || rawOp.includes("arrend")) {
    categoria = "rentas";
  } else if (
    rawOp.includes("sale") ||
    rawOp.includes("vent") ||
    rawOp.includes("comp")
  ) {
    categoria = "compradores";
  } else if (String(rol).toLowerCase().includes("legal")) {
    categoria = "legal";
  }

  const rawMessages = Array.isArray(raw.messages) ? raw.messages : [];
  const mensajes = rawMessages.map((m, mIdx) =>
    normalizeMessageItem(m, mIdx, currentUserId)
  );

  const lastMsgObj =
    typeof raw.last_message === "object" && raw.last_message !== null
      ? raw.last_message
      : null;

  const tiempo = formatTimeLabel(
    lastMsgObj?.created_at ??
      raw.last_message_at ??
      raw.updated_at ??
      raw.created_at ??
      (mensajes.length > 0 ? mensajes[mensajes.length - 1].hora : "")
  );

  return {
    id,
    nombre,
    rol,
    avatar: getInitials(nombre),
    enLinea: raw.online_status || "Disponible en Inmobi",
    ultimoMensaje: extractLastMessageText(raw, mensajes),
    tiempo,
    noLeidos: Number(raw.unread_count ?? raw.noLeidos ?? 0) || 0,
    categoria,
    operationType:
      rawOp.includes("rent") || rawOp.includes("arrend") ? "rent" : "sale",
    property,
    mensajes,
  };
};

export default function Mensajes() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useContext(UserContext);
  const { totalUnread, refreshUnreadNow } = useContext(ChatNotificationContext);

  const currentUserId = user?.user_id ?? user?.id ?? null;
  const currentUserEmail = String(user?.email ?? "").trim().toLowerCase();

  const [conversaciones, setConversaciones] = useState([]);
  const [chatActivoId, setChatActivoId] = useState(null);
  const [mensajesChat, setMensajesChat] = useState([]);
  const [filtroTab, setFiltroTab] = useState("todas");
  const [nuevoMensaje, setNuevoMensaje] = useState("");
  const [busquedaChat, setBusquedaChat] = useState("");
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

  const [myPropertyIds, setMyPropertyIds] = useState(() => new Set());
  const [myPropertyTitles, setMyPropertyTitles] = useState(() => new Set());

  const [loadingChats, setLoadingChats] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const messagesEndRef = useRef(null);
  const handledNavigationStateRef = useRef(false);
  const propertyCacheRef = useRef(new Map());

  useEffect(() => {
    setActivePhotoIdx(0);
  }, [chatActivoId]);

  const ensurePropertiesLoaded = useCallback(
    async (propertyIds = []) => {
      if (!user?.token) return propertyCacheRef.current;

      const missingIds = propertyIds
        .filter((id) => id != null && !propertyCacheRef.current.has(String(id)))
        .map((id) => String(id));

      if (missingIds.length === 0) return propertyCacheRef.current;

      const [allProps, ownedProps] = await Promise.all([
        getAllPropertiesApi(user.token),
        getOwnedPropertyIdsApi(user.token),
      ]);

      [...allProps, ...ownedProps].forEach((p) => {
        const pid = p?.property_id ?? p?.id;
        if (pid != null) {
          propertyCacheRef.current.set(String(pid), p);
        }
      });

      const stillMissing = missingIds.filter(
        (id) => !propertyCacheRef.current.has(id)
      );

      if (stillMissing.length > 0) {
        const fetchedDetails = await Promise.all(
          stillMissing.map((id) => getPropertyByIdApi(id, user.token))
        );
        fetchedDetails.forEach((detail) => {
          const pid = detail?.property_id ?? detail?.id;
          if (pid != null) {
            propertyCacheRef.current.set(String(pid), detail);
          }
        });
      }

      return propertyCacheRef.current;
    },
    [user?.token]
  );

  useEffect(() => {
    if (!user?.token) return;
    (async () => {
      const list = await getOwnedPropertyIdsApi(user.token);
      const ids = new Set();
      const titles = new Set();
      list.forEach((p) => {
        const pid = p.property_id ?? p.id ?? null;
        if (pid != null) {
          ids.add(String(pid));
          propertyCacheRef.current.set(String(pid), p);
        }
        const title = String(p.listing_title ?? p.title ?? "")
          .trim()
          .toLowerCase();
        if (title) titles.add(title);
      });
      setMyPropertyIds(ids);
      setMyPropertyTitles(titles);
    })();
  }, [user?.token]);

  const fetchChatDetail = useCallback(
    async (chatId, showLoader = true) => {
      if (!chatId || !user?.token) return;
      if (showLoader) setLoadingMessages(true);
      setErrorMsg("");

      try {
        const data = await getChatDetailApi(chatId, user.token);
        const propId =
          data?.property?.property_id ??
          data?.property?.id ??
          data?.property_id ??
          null;
        const propMap = await ensurePropertiesLoaded(
          propId != null ? [propId] : []
        );

        const normalizedChat = normalizeChatItem(
          data,
          0,
          currentUserId,
          propMap
        );
        const lastMsgFromDetail =
          normalizedChat.mensajes.length > 0
            ? normalizedChat.mensajes[normalizedChat.mensajes.length - 1].texto
            : null;
        const lastTimeFromDetail =
          normalizedChat.mensajes.length > 0
            ? normalizedChat.mensajes[normalizedChat.mensajes.length - 1].hora
            : null;

        setConversaciones((prev) =>
          prev.map((c) => {
            if (String(c.id) !== String(chatId)) return c;
            const mergedProperty = normalizedChat.property || c.property;
            return {
              ...c,
              ...normalizedChat,
              operationType:
                mergedProperty?.operationType || normalizedChat.operationType,
              property: mergedProperty,
              ultimoMensaje:
                lastMsgFromDetail ||
                (normalizedChat.ultimoMensaje !== "Sin mensajes aún"
                  ? normalizedChat.ultimoMensaje
                  : c.ultimoMensaje),
              tiempo: lastTimeFromDetail || normalizedChat.tiempo || c.tiempo,
              noLeidos: 0,
            };
          })
        );
        setMensajesChat(normalizedChat.mensajes);
        refreshUnreadNow();
      } catch (err) {
        setErrorMsg(err.message || "Error al obtener los mensajes del chat.");
      } finally {
        if (showLoader) setLoadingMessages(false);
      }
    },
    [user?.token, currentUserId, ensurePropertiesLoaded, refreshUnreadNow]
  );

  const syncChatsAutomatically = useCallback(
    async (
      preferredChatId = null,
      navFallback = null,
      showInitialLoader = false
    ) => {
      if (!user?.token) {
        setLoadingChats(false);
        return;
      }

      if (showInitialLoader) setLoadingChats(true);
      setErrorMsg("");

      try {
        const rawList = await getChatsApi(user.token);
        const propIds = rawList
          .map(
            (item) =>
              item?.property?.property_id ??
              item?.property?.id ??
              item?.property_id ??
              null
          )
          .filter((id) => id != null);

        if (navFallback?.propertyId != null) {
          propIds.push(navFallback.propertyId);
        }

        const propMap = await ensurePropertiesLoaded(propIds);

        const normalizedList = rawList.map((item, idx) => {
          const base = normalizeChatItem(item, idx, currentUserId, propMap);
          const matchesNavProp =
            navFallback?.propertyId &&
            String(base.property?.id) === String(navFallback.propertyId);

          if (!matchesNavProp) return base;

          const resolvedOp = navFallback.operationType || base.operationType;
          return {
            ...base,
            operationType: resolvedOp,
            categoria: resolvedOp === "rent" ? "rentas" : "compradores",
            property: {
              ...(base.property || {}),
              id: navFallback.propertyId,
              ownerUserId:
                base.property?.ownerUserId ?? navFallback.ownerUserId ?? null,
              operationType: resolvedOp,
              titulo:
                base.property?.titulo &&
                base.property.titulo !== "Propiedad vinculada"
                  ? base.property.titulo
                  : navFallback.propertyTitle || "Propiedad vinculada",
              ubicacion:
                base.property?.ubicacion &&
                base.property.ubicacion !== "León, Guanajuato"
                  ? base.property.ubicacion
                  : navFallback.location || "León, Guanajuato",
              imagen:
                base.property?.imagen &&
                base.property.imagen !== DEFAULT_PROPERTY_IMAGE
                  ? base.property.imagen
                  : navFallback.image || DEFAULT_PROPERTY_IMAGE,
              imagenes:
                base.property?.imagenes?.length > 0
                  ? base.property.imagenes
                  : [navFallback.image || DEFAULT_PROPERTY_IMAGE],
            },
          };
        });

        setConversaciones(normalizedList);

        const targetId =
          preferredChatId ??
          chatActivoId ??
          (normalizedList.length > 0 ? normalizedList[0].id : null);

        if (targetId != null && showInitialLoader) {
          setChatActivoId(targetId);
          await fetchChatDetail(targetId, true);
        } else if (
          targetId != null &&
          !chatActivoId &&
          normalizedList.length > 0
        ) {
          setChatActivoId(targetId);
          await fetchChatDetail(targetId, false);
        } else if (normalizedList.length === 0) {
          setChatActivoId(null);
          setMensajesChat([]);
        }
      } catch (err) {
        setErrorMsg(err.message || "Error al consultar las conversaciones.");
      } finally {
        if (showInitialLoader) setLoadingChats(false);
      }
    },
    [
      user?.token,
      currentUserId,
      chatActivoId,
      ensurePropertiesLoaded,
      fetchChatDetail,
    ]
  );

  useEffect(() => {
    const navState = location.state;
    if (
      navState &&
      (navState.propertyId || navState.ownerUserId) &&
      user?.token &&
      !handledNavigationStateRef.current
    ) {
      handledNavigationStateRef.current = true;

      (async () => {
        setLoadingChats(true);
        setErrorMsg("");
        try {
          const payload = {};
          if (navState.propertyId != null)
            payload.property_id = navState.propertyId;
          if (navState.ownerUserId != null) {
            payload.recipient_id = navState.ownerUserId;
            payload.owner_user_id = navState.ownerUserId;
          }

          const createdOrExisting = await createOrGetChatApi(
            payload,
            user.token
          );
          const createdId =
            createdOrExisting?.chat_id ?? createdOrExisting?.id ?? null;
          await syncChatsAutomatically(createdId, navState, true);
          return;
        } catch {
          // Si falla creación directa, sincronizar lista
        }

        await syncChatsAutomatically(null, navState, true);
      })();
      return;
    }

    syncChatsAutomatically(null, null, true);
  }, [location.state, user?.token, syncChatsAutomatically]);

  useEffect(() => {
    if (!user?.token) return;
    const interval = setInterval(() => {
      syncChatsAutomatically(null, null, false);
      if (chatActivoId) {
        fetchChatDetail(chatActivoId, false);
      }
    }, 3500);
    return () => clearInterval(interval);
  }, [user?.token, chatActivoId, syncChatsAutomatically, fetchChatDetail]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensajesChat]);

  const chatActivo = useMemo(() => {
    if (!chatActivoId) return null;
    return (
      conversaciones.find((c) => String(c.id) === String(chatActivoId)) || null
    );
  }, [conversaciones, chatActivoId]);

  const handleSelectChat = async (conv) => {
    setChatActivoId(conv.id);
    setConversaciones((prev) =>
      prev.map((c) =>
        String(c.id) === String(conv.id) ? { ...c, noLeidos: 0 } : c
      )
    );
    await fetchChatDetail(conv.id, true);
  };

  const handleEnviar = async (e) => {
    e.preventDefault();
    const cleanText = nuevoMensaje.trim();
    if (!cleanText || !chatActivoId || sendingMessage || !user?.token) return;

    setSendingMessage(true);
    setErrorMsg("");
    setNuevoMensaje("");

    try {
      const createdMsgRaw = await sendChatMessageApi(
        chatActivoId,
        cleanText,
        user.token
      );

      const createdMsg = createdMsgRaw
        ? normalizeMessageItem(
            { ...createdMsgRaw, remitente: "mio" },
            mensajesChat.length,
            currentUserId
          )
        : {
            id: `local-${Date.now()}`,
            remitente: "mio",
            texto: cleanText,
            hora: new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
          };

      const finalMsg = {
        ...createdMsg,
        remitente: "mio",
        texto: createdMsg.texto || cleanText,
        hora:
          createdMsg.hora ||
          new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
      };

      setMensajesChat((prev) => [...prev, finalMsg]);
      setConversaciones((prev) =>
        prev.map((c) =>
          String(c.id) === String(chatActivoId)
            ? {
                ...c,
                ultimoMensaje: finalMsg.texto,
                tiempo: finalMsg.hora,
              }
            : c
        )
      );
    } catch (err) {
      setNuevoMensaje(cleanText);
      setErrorMsg(err.message || "Error al enviar el mensaje.");
    } finally {
      setSendingMessage(false);
    }
  };

  const conversFiltradas = useMemo(() => {
    return conversaciones.filter((c) => {
      const term = busquedaChat.trim().toLowerCase();
      const matchBusqueda =
        !term ||
        c.nombre.toLowerCase().includes(term) ||
        c.ultimoMensaje.toLowerCase().includes(term) ||
        (c.property?.titulo || "").toLowerCase().includes(term);

      if (filtroTab === "todas") return matchBusqueda;
      return matchBusqueda && c.categoria === filtroTab;
    });
  }, [conversaciones, busquedaChat, filtroTab]);

  const activeProperty = chatActivo?.property || null;
  const activePhotos =
    activeProperty?.imagenes?.length > 0
      ? activeProperty.imagenes
      : [activeProperty?.imagen || DEFAULT_PROPERTY_IMAGE];

  const isCurrentUserOwner = useMemo(() => {
    if (!activeProperty) return false;

    const propIdStr =
      activeProperty.id != null ? String(activeProperty.id) : null;
    const propTitleNorm = String(activeProperty.titulo || "")
      .trim()
      .toLowerCase();

    if (propIdStr && myPropertyIds.has(propIdStr)) return true;
    if (
      propTitleNorm &&
      propTitleNorm !== "propiedad vinculada" &&
      myPropertyTitles.has(propTitleNorm)
    ) {
      return true;
    }

    const ownerId = activeProperty.ownerUserId;
    const ownerEmail = String(activeProperty.ownerEmail || "")
      .trim()
      .toLowerCase();

    if (
      currentUserId != null &&
      ownerId != null &&
      String(ownerId) === String(currentUserId)
    ) {
      return true;
    }

    if (currentUserEmail && ownerEmail && ownerEmail === currentUserEmail) {
      return true;
    }

    return false;
  }, [
    activeProperty,
    myPropertyIds,
    myPropertyTitles,
    currentUserId,
    currentUserEmail,
  ]);

  const handleVerFicha = () => {
    if (!activeProperty || isCurrentUserOwner) return;
    const op =
      activeProperty.operationType || chatActivo?.operationType || "sale";
    const targetRoute = op === "rent" ? "/renta" : "/compra";
    navigate(targetRoute, {
      state: { highlightPropertyId: activeProperty.id },
    });
  };

  return (
    <div className="mensajes-page">
      <NavBar />

      {errorMsg && <div className="mensajes-error-banner">{errorMsg}</div>}

      {/* Contenedor Principal de Mensajes */}
      <main className="mensajes-app-container">
        {/* Panel Izquierdo: Lista de Chats */}
        <aside className="chats-sidebar">
          <div className="sidebar-header-box">
            <div className="sidebar-title-row">
              <h2>Mensajes</h2>
              {totalUnread > 0 && (
                <span className="sidebar-unread-total">
                  {totalUnread} nuevo{totalUnread > 1 ? "s" : ""}
                </span>
              )}
            </div>
            <div className="search-chat-wrapper">
              <span className="search-icon">🔍</span>
              <input
                type="text"
                placeholder="Buscar conversación..."
                value={busquedaChat}
                onChange={(e) => setBusquedaChat(e.target.value)}
              />
            </div>

            <div className="chat-tabs-row">
              <button
                type="button"
                className={`chat-tab ${
                  filtroTab === "todas" ? "active-chat-tab" : ""
                }`}
                onClick={() => setFiltroTab("todas")}
              >
                Todas
              </button>
              <button
                type="button"
                className={`chat-tab ${
                  filtroTab === "compradores" ? "active-chat-tab" : ""
                }`}
                onClick={() => setFiltroTab("compradores")}
              >
                Compras
              </button>
              <button
                type="button"
                className={`chat-tab ${
                  filtroTab === "rentas" ? "active-chat-tab" : ""
                }`}
                onClick={() => setFiltroTab("rentas")}
              >
                Rentas
              </button>
              <button
                type="button"
                className={`chat-tab ${
                  filtroTab === "legal" ? "active-chat-tab" : ""
                }`}
                onClick={() => setFiltroTab("legal")}
              >
                Legal
              </button>
            </div>
          </div>

          <div className="chats-list-scroll">
            {loadingChats ? (
              <div className="mensajes-state-box">
                Cargando conversaciones...
              </div>
            ) : conversFiltradas.length === 0 ? (
              <div className="mensajes-state-box">
                No tienes conversaciones registradas todavía.
              </div>
            ) : (
              conversFiltradas.map((conv) => (
                <div
                  key={conv.id}
                  className={`chat-item-card ${
                    chatActivo?.id === conv.id ? "active-chat-card" : ""
                  } ${conv.noLeidos > 0 ? "has-unread-chat" : ""}`}
                  onClick={() => handleSelectChat(conv)}
                >
                  <div className="chat-avatar-box">{conv.avatar}</div>
                  <div className="chat-item-info">
                    <div className="chat-item-top">
                      <h4>{conv.nombre}</h4>
                      <span className="chat-time">{conv.tiempo}</span>
                    </div>
                    <p className="chat-preview-text">{conv.ultimoMensaje}</p>
                    {conv.property?.titulo && (
                      <span className="chat-prop-tag">
                        {conv.property.titulo}
                      </span>
                    )}
                  </div>
                  {conv.noLeidos > 0 && (
                    <span className="unread-badge">{conv.noLeidos}</span>
                  )}
                </div>
              ))
            )}
          </div>
        </aside>

        {/* Panel Derecho: Área de Conversación Activa */}
        <section className="chat-conversation-area">
          {chatActivo ? (
            <>
              <div className="conversation-header">
                <div className="conv-user-info">
                  <div className="chat-avatar-box">{chatActivo.avatar}</div>
                  <div>
                    <h3>
                      {chatActivo.nombre}{" "}
                      <span className="user-role-pill">{chatActivo.rol}</span>
                    </h3>
                    <span className="conv-status">{chatActivo.enLinea}</span>
                  </div>
                </div>
              </div>

              <div className="conversation-messages-scroll">
                <div className="date-divider">
                  <span>Historial de conversación</span>
                </div>

                {loadingMessages ? (
                  <p className="mensajes-inline-hint">Cargando mensajes...</p>
                ) : mensajesChat.length === 0 ? (
                  <p className="mensajes-inline-hint">
                    Aún no hay mensajes en este chat. Escribe el primero abajo.
                  </p>
                ) : (
                  mensajesChat.map((m) => (
                    <div
                      key={m.id}
                      className={`message-bubble-row ${
                        m.remitente === "mio" ? "my-message" : "other-message"
                      }`}
                    >
                      <div className="bubble-content">
                        <p>{m.texto}</p>
                        {m.hora && <span className="msg-time">{m.hora}</span>}
                      </div>
                    </div>
                  ))
                )}
                <div ref={messagesEndRef} />
              </div>

              {activeProperty && (
                <div className="property-context-card">
                  <div className="context-media-box">
                    <img
                      src={
                        activePhotos[activePhotoIdx] || DEFAULT_PROPERTY_IMAGE
                      }
                      alt={activeProperty.titulo}
                      onError={(e) => {
                        e.currentTarget.src = DEFAULT_PROPERTY_IMAGE;
                      }}
                    />
                    {activePhotos.length > 1 && (
                      <div className="context-photo-dots">
                        {activePhotos.map((_, i) => (
                          <button
                            key={i}
                            type="button"
                            className={`photo-dot ${
                              i === activePhotoIdx ? "active" : ""
                            }`}
                            onClick={() => setActivePhotoIdx(i)}
                            aria-label={`Ver foto ${i + 1}`}
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="context-info">
                    <span className="context-title">
                      {activeProperty.titulo}
                    </span>
                    <span className="context-loc">
                      📍 {activeProperty.ubicacion}
                    </span>
                    {activeProperty.precio && (
                      <span className="context-price">
                        {activeProperty.precio}
                      </span>
                    )}
                  </div>

                  {!isCurrentUserOwner && (
                    <button
                      type="button"
                      className="btn-ver-ficha"
                      onClick={handleVerFicha}
                    >
                      Ver ficha
                    </button>
                  )}
                </div>
              )}

              <form onSubmit={handleEnviar} className="chat-input-bar">
                <input
                  type="text"
                  placeholder="Escribe un mensaje..."
                  value={nuevoMensaje}
                  onChange={(e) => setNuevoMensaje(e.target.value)}
                  disabled={sendingMessage}
                />
                <button
                  type="submit"
                  className="btn-send-msg"
                  disabled={sendingMessage || !nuevoMensaje.trim()}
                >
                  {sendingMessage ? "Enviando..." : "➤ Enviar"}
                </button>
              </form>
            </>
          ) : (
            <div className="no-chat-selected">
              <p>
                {loadingChats
                  ? "Cargando bandeja de mensajes..."
                  : 'Aún no tienes chats activos. Entra a Comprar o Rentar y haz clic en "Contactar al propietario" para iniciar una conversación.'}
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}