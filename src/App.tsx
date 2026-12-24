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
  senderName: string;
  avatarUrl: string | null;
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
  const [myAvatarUrl, setMyAvatarUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [syncState, setSyncState] = useState("Connecting...");
  const [rooms, setRooms] = useState<Room[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string>("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [roomToJoin, setRoomToJoin] = useState("");

  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomAlias, setNewRoomAlias] = useState("");
  const [isPublicRoom, setIsPublicRoom] = useState(true);
  const [creatingRoom, setCreatingRoom] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const initStartedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const mxcToHttp = (mx: MatrixClient, mxc?: string | null): string | null => {
    if (!mxc || !mxc.startsWith("mxc://")) return null;
    return mx.mxcUrlToHttp(mxc, 96, 96, "crop", false, true, true) || null;
  };

  const loadMyProfile = async (mx: MatrixClient, uid: string) => {
    try {
      const profile = await mx.getProfileInfo(uid);
      setMyAvatarUrl(mxcToHttp(mx, profile.avatar_url));
    } catch {
      // Ignore if profile has no avatar set
    }
  };
  const extractMessages = (mx: MatrixClient, room: Room): ChatMessage[] => {
    const timeline = room.getLiveTimeline().getEvents();
    const parsed: ChatMessage[] = [];

    for (const ev of timeline) {
      const senderId = ev.getSender() || "Unknown";
      const member = room.getMember(senderId);
      const senderName = member?.name || senderId;
      const mxcAvatar = member?.getMxcAvatarUrl();
      const avatarUrl = mxcToHttp(mx, mxcAvatar);

      if (ev.getType() === "m.room.message") {
        const content = ev.getContent();
        if (content?.body) {
          parsed.push({
            id: ev.getId() || `${ev.getTs()}-${Math.random()}`,
            sender: senderId,
            senderName,
            avatarUrl,
            body: String(content.body),
            timestamp: ev.getTs(),
          });
        }
      } else if (ev.getType() === "m.room.encrypted") {
        parsed.push({
          id: ev.getId() || `${ev.getTs()}-${Math.random()}`,
          sender: senderId,
          senderName,
          avatarUrl,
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
        loadMyProfile(mx, session.userId);
      }
    });

    mx.on(RoomEvent.Timeline, (_event: MatrixEvent, room?: Room) => {
      refreshRooms(mx);
      if (room) {
        setActiveRoomId((currentId) => {
          if (room.roomId === currentId) {
            setMessages(extractMessages(mx, room));
          }
          return currentId;
        });
      }
    });

    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    await mx.startClient({ initialSyncLimit: 30 });
    setClient(mx);
    setUserId(session.userId);
    loadMyProfile(mx, session.userId);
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
  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !client) return;

    setUploadingAvatar(true);
    try {
      const uploadRes = await client.uploadContent(file, {
        name: file.name,
        type: file.type,
      });
      await client.setAvatarUrl(uploadRes.content_uri);
      setMyAvatarUrl(mxcToHttp(client, uploadRes.content_uri));
    } catch (err: any) {
      const msg = err?.data?.error || err?.message || "Upload failed";
      if (homeserver.includes("matrix.org")) {
        alert(
          `Matrix.org restricts changing avatars from third-party apps (${msg}). You can change your global Matrix.org profile picture at https://matrix.org and it will sync here automatically!`
        );
      } else {
        alert("Failed to update profile picture: " + msg);
      }
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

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
      setMessages(extractMessages(client, room));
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
    if (!target.startsWith("#") && !target.startsWith("!")) {
      target = `#${target}`;
    }
    if (!target.includes(":")) {
      const serverName = homeserver
        .replace(/^https?:\/\//, "")
        .replace(/\/+$/, "");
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
          (err?.data?.error ||
            err?.message ||
            "Make sure the room exists and is public.")
      );
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client || !newRoomName.trim()) return;

    setCreatingRoom(true);
    try {
      const cleanAlias = newRoomAlias
        .trim()
        .toLowerCase()
        .replace(/^#/, "")
        .split(":")[0]
        .replace(/[^a-z0-9._=-]/g, "");

      const created = await client.createRoom({
        name: newRoomName.trim(),
        visibility: isPublicRoom ? ("public" as any) : ("private" as any),
        preset: isPublicRoom
          ? ("public_chat" as any)
          : ("private_chat" as any),
        room_alias_name: isPublicRoom && cleanAlias ? cleanAlias : undefined,
      });

      setNewRoomName("");
      setNewRoomAlias("");
      setShowCreateRoom(false);
      refreshRooms(client);
      setActiveRoomId(created.room_id);
    } catch (err: any) {
      alert(
        "Could not create room: " +
          (err?.data?.error ||
            err?.message ||
            "Try a different room address.")
      );
    } finally {
      setCreatingRoom(false);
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
    setMyAvatarUrl(null);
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

        <div className="profile-bar">
          <button
            type="button"
            className="avatar-btn"
            title="Click to change global Matrix profile picture"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingAvatar}
          >
            {myAvatarUrl ? (
              <img src={myAvatarUrl} alt="My Avatar" className="avatar-img" />
            ) : (
              <span className="avatar-fallback">
                {userId.replace("@", "").charAt(0).toUpperCase()}
              </span>
            )}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleAvatarChange}
          />
          <div className="profile-meta">
            <div className="profile-id" title={userId}>
              {userId}
            </div>
            <button
              type="button"
              className="change-avatar-link"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
            >
              {uploadingAvatar ? "Uploading..." : "Change Profile Pic"}
            </button>
          </div>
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

        <div className="create-room-section">
          <button
            type="button"
            className="toggle-create-btn"
            onClick={() => setShowCreateRoom((prev) => !prev)}
          >
            {showCreateRoom ? "Cancel" : "+ Create New Room"}
          </button>

          {showCreateRoom && (
            <form className="create-room-form" onSubmit={handleCreateRoom}>
              <input
                type="text"
                placeholder="Room Name (e.g. Humming Lounge)"
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                required
              />

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={isPublicRoom}
                  onChange={(e) => setIsPublicRoom(e.target.checked)}
                />
                <span>Public room (joinable from Element)</span>
              </label>

              {isPublicRoom && (
                <input
                  type="text"
                  placeholder="Address (e.g. humminglounge)"
                  value={newRoomAlias}
                  onChange={(e) => setNewRoomAlias(e.target.value)}
                />
              )}

              <button type="submit" disabled={creatingRoom}>
                {creatingRoom ? "Creating..." : "Create Room"}
              </button>
            </form>
          )}
        </div>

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
          <span className="status-badge">{syncState}</span>
        </header>

        <div className="messages">
          {!activeRoom ? (
            <div className="empty-state">
              Pick a room on the left or join one like{" "}
              <strong>#matrix:matrix.org</strong>
            </div>
          ) : messages.length === 0 ? (
            <div className="empty-state">No recent text messages in this room.</div>
          ) : (
            messages.map((m) => {
              const isMine = m.sender === userId;
              return (
                <div
                  key={m.id}
                  className={`msg-row ${isMine ? "mine" : ""}`}
                >
                  {!isMine && (
                    <div className="msg-avatar">
                      {m.avatarUrl ? (
                        <img src={m.avatarUrl} alt={m.senderName} />
                      ) : (
                        <span>
                          {m.senderName.replace("@", "").charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>
                  )}
                  <div className={`msg ${isMine ? "mine" : ""}`}>
                    <div className="msg-sender">{m.senderName}</div>
                    <div>{m.body}</div>
                  </div>
                </div>
              );
            })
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
