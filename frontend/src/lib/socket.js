import { io } from "socket.io-client";
import { BACKEND_URL } from "@/lib/api";

let socket;

export function getSocket() {
  if (!socket) {
    socket = io(BACKEND_URL, {
      path: "/api/socket.io",
      transports: ["websocket", "polling"],
      auth: (cb) => cb({ token: localStorage.getItem("rb_token") }),
    });
  }
  return socket;
}

export function reconnectSocket() {
  const s = getSocket();
  s.disconnect();
  s.connect();
}

export function adminSocket(token) {
  return io(BACKEND_URL, { path: "/api/socket.io", transports: ["websocket", "polling"], auth: { token }, forceNew: true });
}
