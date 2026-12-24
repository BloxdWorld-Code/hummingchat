import React, { useState, useRef } from "react";
import { Room, MatrixClient } from "matrix-js-sdk";
import { MatrixAvatar } from "./App";
import "./NavDrawer.css";

interface NavDrawerProps {
  client: MatrixClient | null;
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  myAvatarUrl: string | null;
  uploadingAvatar: boolean;
  onAvatarFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onLogout: () => void;
  roomToJoin: string;
  setRoomToJoin: (val: string) => void;
  onJoinRoom: (e: React.FormEvent) => Promise<void> | void;
  showCreateRoom: boolean;
  setShowCreateRoom: React.Dispatch<React.SetStateAction<boolean>>;
  newRoomName: string;
  setNewRoomName: (val: string) => void;
  newRoomAlias: string;
  setNewRoomAlias: (val: string) => void;
  isPublicRoom: boolean;
  setIsPublicRoom: (val: boolean) => void;
  creatingRoom: boolean;
  onCreateRoom: (e: React.FormEvent) => Promise<void> | void;
  rooms: Room[];
  activeRoomId: string;
  onSelectRoom: (roomId: string) => void;
}

export function HamburgerButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      className="drawer-hamburger"
      aria-label="Open navigation menu"
      onClick={onClick}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <line x1="3" y1="6" x2="21" y2="6" />
        <line x1="3" y1="12" x2="21" y2="12" />
        <line x1="3" y1="18" x2="21" y2="18" />
      </svg>
    </button>
  );
}

export default function NavDrawer({
  client,
  isOpen,
  onClose,
  userId,
  myAvatarUrl,
  uploadingAvatar,
  onAvatarFileSelect,
  onLogout,
  roomToJoin,
  setRoomToJoin,
  onJoinRoom,
  showCreateRoom,
  setShowCreateRoom,
  newRoomName,
  setNewRoomName,
  newRoomAlias,
  setNewRoomAlias,
  isPublicRoom,
  setIsPublicRoom,
  creatingRoom,
  onCreateRoom,
  rooms,
  activeRoomId,
  onSelectRoom,
}: NavDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [joining, setJoining] = useState(false);

  const handleJoinSubmit = async (e: React.FormEvent) => {
    setJoining(true);
    try {
      await onJoinRoom(e);
      onClose();
    } finally {
      setJoining(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    await onCreateRoom(e);
    onClose();
  };

  return (
    <>
      <div
        className={`drawer-backdrop ${isOpen ? "open" : ""}`}
        onClick={onClose}
      />

      <aside className={`nav-sidebar ${isOpen ? "open" : ""}`}>
        <div className="sidebar-header">
          <div className="brand-row">
            <svg
              width="28"
              height="28"
              viewBox="0 0 64 64"
              fill="none"
              xmlns="http://w3.org"
              style={{ flexShrink: 0 }}
            >
              <rect
                width="64"
                height="64"
                rx="16"
                fill="#0d1915"
                stroke="#26453b"
                strokeWidth="2"
              />
              <path
                d="M 48 16 A 20 20 0 1 0 48 48"
                stroke="#86efac"
                strokeWidth="6.5"
                strokeLinecap="round"
              />
              <path d="M 38 30 L 23 32 L 38 33.5 Z" fill="#fda4af" />
              <path
                d="M 37 29 C 39 26, 44 26, 45 30 C 46 35, 43 41, 38 45 L 41 37 C 37 36, 36 32, 37 29 Z"
                fill="#f43f5e"
              />
              <path d="M 43 31 L 55 21 L 47 34 Z" fill="#fb7185" />
              <path d="M 42 33 L 52 28 L 45 36 Z" fill="#fda4af" />
              <circle cx="39.5" cy="29.5" r="1.1" fill="#0d1915" />
            </svg>
            <h2>HummingChat</h2>
          </div>

          <div className="nav-sidebar-actions">
            <button className="logout-btn btn-with-icon" onClick={onLogout}>
              <svg
                className="icon-xs"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span>Logout</span>
            </button>

            <button
              type="button"
              className="drawer-close-btn"
              aria-label="Close navigation menu"
              onClick={onClose}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>
        <div className="profile-bar">
          <button
            type="button"
            className="avatar-btn"
            title="Click to change global Matrix profile picture"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingAvatar}
          >
            <MatrixAvatar
              mxcUrl={myAvatarUrl}
              client={client}
              alt="My Avatar"
              fallbackText={userId.replace("@", "").charAt(0).toUpperCase()}
              className="avatar-img"
            />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={onAvatarFileSelect}
          />
          <div className="profile-meta">
            <div className="profile-id" title={userId}>
              {userId}
            </div>
            <button
              type="button"
              className="change-avatar-link btn-with-icon"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
            >
              <svg
                className="icon-xs"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                <circle cx="12" cy="13" r="4" />
              </svg>
              <span>
                {uploadingAvatar ? "Uploading..." : "Change Profile Pic"}
              </span>
            </button>
          </div>
        </div>

        <form className="join-box" onSubmit={handleJoinSubmit}>
          <input
            type="text"
            placeholder="#room:matrix.org"
            value={roomToJoin}
            onChange={(e) => setRoomToJoin(e.target.value)}
          />
          <button type="submit" className="btn-with-icon" disabled={joining}>
            <svg
              className="icon-xs"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10" />
              <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
            </svg>
            <span>Join</span>
          </button>
        </form>

        <div className="create-room-section">
          <button
            type="button"
            className="toggle-create-btn btn-with-icon"
            onClick={() => setShowCreateRoom((prev) => !prev)}
          >
            <svg
              className="icon-xs"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span>{showCreateRoom ? "Cancel" : "Create New Room"}</span>
          </button>

          {showCreateRoom && (
            <form className="create-room-form" onSubmit={handleCreateSubmit}>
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

              <button
                type="submit"
                className="btn-with-icon"
                disabled={creatingRoom}
              >
                <svg
                  className="icon-sm"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3z" />
                </svg>
                <span>{creatingRoom ? "Creating..." : "Create Room"}</span>
              </button>
            </form>
          )}
        </div>

        <div className="nav-section-label">Your Rooms ({rooms.length})</div>

        <div className="room-list">
          {rooms.map((room) => (
            <button
              key={room.roomId}
              className={`room-item ${
                room.roomId === activeRoomId ? "active" : ""
              }`}
              onClick={() => {
                onSelectRoom(room.roomId);
                onClose();
              }}
            >
              <span className="room-item-inner">
                <svg
                  className="icon-xs"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="4" y1="9" x2="20" y2="9" />
                  <line x1="4" y1="15" x2="20" y2="15" />
                  <line x1="10" y1="3" x2="8" y2="21" />
                  <line x1="16" y1="3" x2="14" y2="21" />
                </svg>
                <span className="room-item-name">
                  {room.name || room.roomId}
                </span>
              </span>
            </button>
          ))}
        </div>
      </aside>
    </>
  );
}
