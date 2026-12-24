/**
 * WebSocket transport for the Java backend server.
 */
export class WebSocketTransport {
  constructor({ url, onRoomState, onState, onError, onStatus }) {
    this.url = url;
    this.onRoomState = onRoomState;
    this.onState = onState;
    this.onError = onError;
    this.onStatus = onStatus;
    this.ws = null;
    this.yourId = null;
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.onStatus('Connecting...', 'warn');
      const ws = new WebSocket(this.url);
      this.ws = ws;
      ws.onopen = () => {
        this.onStatus('Java Server', 'ok');
        resolve();
      };
      ws.onerror = () => {
        this.onStatus('Offline', 'muted');
        reject(new Error('Could not connect to Java server at ' + this.url));
      };
      ws.onclose = () => this.onStatus('Disconnected', 'muted');
      ws.onmessage = (evt) => {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'room_state') {
          this.yourId = msg.yourId;
          this.onRoomState(msg);
        } else if (msg.type === 'game_state') {
          this.yourId = msg.yourId;
          this.onState({
            state: msg.state,
            yourId: msg.yourId,
            isHost: msg.hostId === msg.yourId,
            passAndPlay: false,
            eventMessage: msg.eventMessage,
          });
        } else if (msg.type === 'error') {
          this.onError(msg.message);
        }
      };
    });
  }

  createRoom(gameId, playerName) {
    this._send({ type: 'create_room', gameId, playerName });
  }

  joinRoom(roomCode, playerName) {
    this._send({ type: 'join_room', roomCode, playerName });
  }

  startGame() {
    this._send({ type: 'start_game' });
  }

  sendAction(action) {
    this._send({ type: 'game_action', action });
  }

  restartGame() {
    this._send({ type: 'restart_game' });
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  _send(obj) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }
}

