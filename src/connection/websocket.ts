import { EventEmitter } from "node:events";
import WebSocket from "ws";

// Client for the VALORANT local websocket. @tqman/valorant-api-client
// shipped this until v2 dropped it; this keeps only what the app uses.

const MESSAGE_TYPE = { Subscribe: 5, Event: 8 } as const;

export type ValorantWebsocketOptions = {
  port: string;
  password: string;
  username?: string;
};

export type ValorantWebsocketPayload<T = unknown> = {
  data: T;
  eventType: string;
  uri: string;
};

type BasicEvent = "open" | "close" | "error";
const BASIC_EVENTS: BasicEvent[] = ["open", "close", "error"];

export class ValorantWebsocketClient {
  #socket!: WebSocket;
  #events = new EventEmitter();
  #subscriptions = new Set<string>();

  constructor(options: ValorantWebsocketOptions) {
    this.#connect(options);
  }

  reconnect(options: ValorantWebsocketOptions) {
    this.disconnect();
    this.#connect(options);
  }

  disconnect() {
    // Detach first so closing the old socket does not fire the app's "close"
    // handler (which would start another reconnect).
    this.#socket.removeAllListeners();
    this.#socket.on("error", () => {});
    this.#socket.terminate();
  }

  subscribe(event: string) {
    if (this.#subscriptions.has(event)) {
      return;
    }
    this.#subscriptions.add(event);
    if (this.#socket.readyState === WebSocket.OPEN) {
      this.#send(MESSAGE_TYPE.Subscribe, event);
    }
  }

  on<T = unknown>(event: BasicEvent, callback: (payload: T) => void): void;
  on<T = unknown>(
    event: string,
    callback: (payload: ValorantWebsocketPayload<T>) => void,
  ): void;
  on(event: string, callback: (...args: any[]) => void) {
    this.#events.on(event, callback);
  }

  #connect({ port, password, username = "riot" }: ValorantWebsocketOptions) {
    const socket = new WebSocket(
      `wss://${username}:${password}@127.0.0.1:${port}`,
      { rejectUnauthorized: false },
    );

    socket.once("open", () => {
      this.#subscriptions.forEach(e => this.#send(MESSAGE_TYPE.Subscribe, e));
    });

    socket.on("message", raw => {
      const message = raw.toString();
      if (!message) {
        return;
      }
      const [type, event, payload] = JSON.parse(message);
      if (type === MESSAGE_TYPE.Event) {
        this.#events.emit(event, payload);
      }
    });

    for (const event of BASIC_EVENTS) {
      socket.on(event, (...args: unknown[]) =>
        this.#events.emit(event, ...args),
      );
    }

    this.#socket = socket;
  }

  #send(type: number, event: string) {
    this.#socket.send(JSON.stringify([type, event]));
  }
}
