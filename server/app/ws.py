import asyncio
import json
import logging
from datetime import UTC, datetime
from typing import Any

from fastapi import WebSocket, WebSocketDisconnect
from fastapi.encoders import jsonable_encoder

log = logging.getLogger(__name__)

QUEUE_SIZE = 1000


class ConnectionManager:
    def __init__(self) -> None:
        self._clients: dict[WebSocket, asyncio.Queue[str]] = {}

    @property
    def client_count(self) -> int:
        return len(self._clients)

    async def serve(self, ws: WebSocket) -> None:
        await ws.accept()
        queue: asyncio.Queue[str] = asyncio.Queue(maxsize=QUEUE_SIZE)
        self._clients[ws] = queue
        sender = asyncio.create_task(self._sender(ws, queue))
        log.info("websocket connected (%d clients)", self.client_count)
        try:
            queue.put_nowait(self._encode("hello", {"clients": self.client_count}))
            while True:
                text = await ws.receive_text()
                if text == "ping":
                    self._offer(queue, self._encode("pong", {}))
        except WebSocketDisconnect:
            pass
        except Exception:
            log.debug("websocket receive error", exc_info=True)
        finally:
            self._clients.pop(ws, None)
            sender.cancel()
            log.info("websocket disconnected (%d clients)", self.client_count)

    async def _sender(self, ws: WebSocket, queue: asyncio.Queue[str]) -> None:
        try:
            while True:
                await ws.send_text(await queue.get())
        except asyncio.CancelledError:
            raise
        except Exception:
            log.debug("websocket send error", exc_info=True)
            try:
                await ws.close()
            except Exception:
                pass

    @staticmethod
    def _encode(event_type: str, data: Any) -> str:
        return json.dumps(
            {"type": event_type, "data": jsonable_encoder(data), "ts": datetime.now(UTC).isoformat()}
        )

    @staticmethod
    def _offer(queue: asyncio.Queue[str], text: str) -> None:
        try:
            queue.put_nowait(text)
        except asyncio.QueueFull:
            pass

    def broadcast(self, event_type: str, data: Any) -> None:
        if not self._clients:
            return
        text = self._encode(event_type, data)
        for queue in list(self._clients.values()):
            self._offer(queue, text)


manager = ConnectionManager()
