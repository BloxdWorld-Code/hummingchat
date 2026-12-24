import React, { useState, useEffect, useRef } from "react";
import {
  createClient,
  MatrixClient,
  Room,
  MatrixEvent,
  ClientEvent,
  RoomEvent,
  MsgType,
} from "matrix-js-sdk";

interface ChatMessage {
  id: string;
  sender: string;
  body: string;
  timestamp: number;
}

interface StoredSession {
  baseUrl: string;
  accessToken: string;
  userId: string;
  deviceId?: string;
}

const SESSION_KEY = "hummingchat_session";
const PENDING_HS_KEY = "hummingchat_pending_hs";

export default function App() {
  const [homeserver, setHomeserver] = useState("https://matrix.org");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [client, setClient] = useState<MatrixClient | null>(null);
  const [userId, setUserId] = useState("");
  const [syncState, setSyncState] = useState("Connecting...");
  const [rooms, setRooms] = useState<Room[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [roomToJoin, setRoomToJoin] = useState("");

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const initStartedRef = useRef(false);

  const extractMessages = (room: Room): ChatMessage[] => {
    const timeline = room.getLiveTimeline().getEvents();
    const parsed: ChatMessage[] = [];

    for (const ev of timeline) {
      if (ev.getType() === "m.room.message") {
        const content = ev.getContent();
        if (content?.body) {
          parsed.push({
            id: ev.getId() || `${ev.getTs()}-${Math.random()}`,
            sender: ev.getSender() || "Unknown",
            body: String(content.body),
            timestamp: ev.getTs(),
          });
        }
      } else if (ev.getType() === "m.room.encrypted") {
        parsed.push({
          id: ev.getId() || `${ev.getTs()}-${Math.random()}`,
          sender: ev.getSender() || "Unknown",
          body: "[Encrypted message — join an unencrypted room to read plaintext]",
          timestamp: ev.getTs(),
        });
      }
    }
    return parsed;
  };

  const refreshRooms = (mx: MatrixClient) => {
    const joined = mx
      .getRooms()
      .filter((r) => r.getMyMembership() === "join")
      .sort((a, b) => a.name.localeCompare(b.name));
    setRooms([...joined]);
  };

  const startMatrixSession = async (session: StoredSession) => {
    const mx = createClient({
      baseUrl: session.baseUrl,
      accessToken: session.accessToken,
      userId: session.userId,
      deviceId: session.deviceId,
    });

    mx.on(ClientEvent.Sync, (state) => {
      setSyncState(
        state === "PREPARED" || state === "SYNCING" ? "Connected" : state
      );
      if (state === "PREPARED" || state === "SYNCING") {
        refreshRooms(mx);
      }
    });

    mx.on(RoomEvent.Timeline, (_event: MatrixEvent, room?: Room) => {
      refreshRooms(mx);
      if (room) {
        setActiveRoomId((currentId) => {
          if (room.roomId === currentId) {
            setMessages(extractMessages(room));
          }
          return currentId;
        });
      }
    });

    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    await mx.startClient({ initialSyncLimit: 30 });
    setClient(mx);
    setUserId(session.userId);
  };

  useEffect(() => {
    if (initStartedRef.current) return;
    initStartedRef.current = true;

    const boot = async () => {
      const params = new URLSearchParams(window.location.search);
      const loginToken = params.get("loginToken");

      if (loginToken) {
        setLoading(true);
        const cleanUrl = window.location.origin + window.location.pathname;
        window.history.replaceState({}, document.title, cleanUrl);

        const savedHs =
          localStorage.getItem(PENDING_HS_KEY) || "https://account.matrix.org";
        localStorage.removeItem(PENDING_HS_KEY);

        try {
          const tempClient = createClient({ baseUrl: savedHs });
          const loginRes = await tempClient.login("m.login.token", {
            token: loginToken,
          });

          await startMatrixSession({
            baseUrl: savedHs,
            accessToken: loginRes.access_token,
            userId: loginRes.user_id,
            deviceId: loginRes.device_id,
          });
        } catch (err: any) {
          setError(
            err?.message ||
              "Official Matrix sign-in redirect failed. Please try again."
          );
        } finally {
          setLoading(false);
        }
        return;
      }

      const rawSession = localStorage.getItem(SESSION_KEY);
      if (rawSession) {
        setLoading(true);
        try {
          const parsed: StoredSession = JSON.parse(rawSession);
          await startMatrixSession(parsed);
        } catch {
          localStorage.removeItem(SESSION_KEY);
        } finally {
          setLoading(false);
        }
      }
    };

    boot();
  }, []);
  const handleSsoRedirect = (action: "login" | "register") => {
    const cleanHs = homeserver.trim().replace(/\/+$/, "");
    if (!cleanHs) {
      setError("Please enter a valid Homeserver URL first.");
      return;
    }

    localStorage.setItem(PENDING_HS_KEY, cleanHs);
    const returnUrl = window.location.origin + window.location.pathname;
    const ssoUrl =
      `${cleanHs}/_matrix/client/v3/login/sso/redirect` +
      `?redirectUrl=${encodeURIComponent(returnUrl)}` +
      `&action=${action}`;

    window.location.href = ssoUrl;
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const cleanUrl = homeserver.trim().replace(/\/+$/, "");
      const tempClient = createClient({ baseUrl: cleanUrl });
      const loginRes = await tempClient.loginWithPassword(
        username.trim(),
        password
      );

      await startMatrixSession({
        baseUrl: cleanUrl,
        accessToken: loginRes.access_token,
        userId: loginRes.user_id,
        deviceId: loginRes.device_id,
      });
    } catch (err: any) {
      setError(
        err?.message ||
          "Password sign-in failed. If you use Google/GitHub/Apple or created a newer matrix.org account, use the SSO buttons above."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!client || !activeRoomId) return;
    const room = client.getRoom(activeRoomId);
    if (room) {
      setMessages(extractMessages(room));
    }
  }, [client, activeRoomId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client || !activeRoomId || !draft.trim()) return;
    const text = draft.trim();
    setDraft("");

    try {
      await client.sendMessage(activeRoomId, {
        msgtype: MsgType.Text,
        body: text,
      });
    } catch (err: any) {
      alert("Failed to send message: " + (err?.message || "Unknown error"));
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client || !roomToJoin.trim()) return;

    let target = roomToJoin.trim();

    // Auto-format plain names like "matrix" -> "#matrix:matrix.org"
    if (!target.startsWith("#") && !target.startsWith("!")) {
      target = `#${target}`;
    }
    if (!target.includes(":")) {
      const serverName = homeserver.replace(/^https?:\/\//, "").replace(/\/+$/, "");
      target = `${target}:${serverName}`;
    }

    try {
      let roomIdToJoin = target;

     
      if (target.startsWith("#")) {
        const resolved = await client.getRoomIdForAlias(target);
        roomIdToJoin = resolved.room_id;
      }

      const joined = await client.joinRoom(roomIdToJoin);
      setRoomToJoin("");
      refreshRooms(client);
      setActiveRoomId(joined.roomId);
    } catch (err: any) {
      alert(
        "Could not join room: " +
          (err?.data?.error || err?.message || "Make sure the room exists and is public.")
      );
    }
  };


  const handleLogout = async () => {
    localStorage.removeItem(SESSION_KEY);
    if (client) {
      client.stopClient();
      try {
        await client.logout();
      } catch {
        // Ignore server logout error on token cleanup
      }
    }
    setClient(null);
    setRooms([]);
    setActiveRoomId("");
    setMessages([]);
  };

  if (!client) {
    return (
      <div className="login-wrapper">
        <div className="login-card">
          <h1>HummingChat</h1>
          <p>Powered by the open Matrix network</p>

          {error && <div className="error-box">{error}</div>}

          <div className="field">
            <label>Homeserver URL</label>
            <input
              type="url"
              value={homeserver}
              onChange={(e) => setHomeserver(e.target.value)}
              required
            />
          </div>

          <div className="sso-group">
            <button
              type="button"
              className="btn btn-primary"
              disabled={loading}
              onClick={() => handleSsoRedirect("register")}
            >
              {loading ? "Connecting..." : "Create Official Matrix Account"}
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              disabled={loading}
              onClick={() => handleSsoRedirect("login")}
            >
              Continue with Matrix SSO (Google / GitHub / Apple)
            </button>
          </div>

          <div className="divider">
            <span>or sign in with legacy password</span>
          </div>

          <form onSubmit={handlePasswordLogin}>
            <div className="field">
              <label>Username (e.g. alice)</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label>Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <button className="btn btn-outline" type="submit" disabled={loading}>
              {loading ? "Signing in..." : "Sign In with Password"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const activeRoom = rooms.find((r) => r.roomId === activeRoomId);

  return (
    <div className="chat-layout">
      <aside className="sidebar">
        <div className="sidebar-header">
          <h2>HummingChat</h2>
          <button className="logout-btn" onClick={handleLogout}>
            Logout
          </button>
        </div>

        <form className="join-box" onSubmit={handleJoinRoom}>
          <input
            type="text"
            placeholder="#room:matrix.org"
            value={roomToJoin}
            onChange={(e) => setRoomToJoin(e.target.value)}
          />
          <button type="submit">Join</button>
        </form>

        <div className="room-list">
          {rooms.map((room) => (
            <button
              key={room.roomId}
              className={`room-item ${room.roomId === activeRoomId ? "active" : ""}`}
              onClick={() => setActiveRoomId(room.roomId)}
            >
              {room.name || room.roomId}
            </button>
          ))}
        </div>
      </aside>

      <main className="chat-main">
        <header className="chat-header">
          <h3>{activeRoom ? activeRoom.name : "Select or join a room"}</h3>
          <span className="status-badge">
            {userId} • {syncState}
          </span>
        </header>

        <div className="messages">
          {!activeRoom ? (
            <div className="empty-state">
              Pick a room on the left or join one like <strong>#matrix:matrix.org</strong>
            </div>
          ) : messages.length === 0 ? (
            <div className="empty-state">No recent text messages in this room.</div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`msg ${m.sender === userId ? "mine" : ""}`}
              >
                <div className="msg-sender">{m.sender}</div>
                <div>{m.body}</div>
              </div>
            ))
          )}
          <div ref={messagesEndRef} />
        </div>

        {activeRoom && (
          <form className="composer" onSubmit={handleSend}>
            <input
              type="text"
              placeholder="Write a message..."
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button type="submit">Send</button>
          </form>
        )}
      </main>
    </div>
  );
}
