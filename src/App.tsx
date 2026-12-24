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

  const handleLogin = async (e: React.FormEvent) => {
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

      const mx = createClient({
        baseUrl: cleanUrl,
        accessToken: loginRes.access_token,
        userId: loginRes.user_id,
        deviceId: loginRes.device_id,
      });

      mx.on(ClientEvent.Sync, (state) => {
        setSyncState(state === "PREPARED" || state === "SYNCING" ? "Connected" : state);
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

      await mx.startClient({ initialSyncLimit: 30 });
      setClient(mx);
      setUserId(loginRes.user_id);
    } catch (err: any) {
      setError(
        err?.message ||
          "Login failed. Make sure you already registered a Matrix account with a password."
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
    try {
      const joined = await client.joinRoom(roomToJoin.trim());
      setRoomToJoin("");
      refreshRooms(client);
      setActiveRoomId(joined.roomId);
    } catch (err: any) {
      alert("Could not join room: " + (err?.message || "Check room alias/ID"));
    }
  };

  const handleLogout = async () => {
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
        <form className="login-card" onSubmit={handleLogin}>
          <h1>HummingChat</h1>
          <p>Sign in with an existing Matrix account</p>

          <div className="info-note">
            <strong>New to Matrix?</strong> HummingChat does not create new
            accounts. Create a free Matrix account first at{" "}
            <a
              href="https://element.io"
              target="_blank"
              rel="noreferrer"
            >
              app.element.io
            </a>{" "}
            using a username and password, then sign in here.
          </div>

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

          <div className="field">
            <label>Username (e.g. alice or @alice:matrix.org)</label>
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

          <button className="btn" type="submit" disabled={loading}>
            {loading ? "Signing in..." : "Sign In to HummingChat"}
          </button>
        </form>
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
