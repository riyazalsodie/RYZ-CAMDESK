package com.camdesk.camera.network

import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString
import okio.ByteString.Companion.toByteString
import java.net.InetAddress
import java.net.Socket
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong
import javax.net.SocketFactory

/**
 * Custom SocketFactory forcing TCP_NODELAY, IPTOS_LOWDELAY, and a 2 MB send buffer
 * so both small 720p frames and large 4K/MAX JPEG bursts transmit immediately without stalling.
 */
private class LowLatencySocketFactory : SocketFactory() {
    private val delegate = getDefault()

    private fun tune(socket: Socket): Socket {
        try {
            socket.tcpNoDelay = true
            socket.trafficClass = 0x10 // IPTOS_LOWDELAY
            socket.sendBufferSize = 2 * 1024 * 1024 // 2 MB for 4K60 bursts
            socket.receiveBufferSize = 128 * 1024
        } catch (_: Throwable) {
        }
        return socket
    }

    override fun createSocket(): Socket = tune(delegate.createSocket())
    override fun createSocket(host: String, port: Int): Socket = tune(delegate.createSocket(host, port))
    override fun createSocket(host: String, port: Int, localHost: InetAddress, localPort: Int): Socket =
        tune(delegate.createSocket(host, port, localHost, localPort))
    override fun createSocket(host: InetAddress, port: Int): Socket = tune(delegate.createSocket(host, port))
    override fun createSocket(address: InetAddress, port: Int, localAddress: InetAddress, localPort: Int): Socket =
        tune(delegate.createSocket(address, port, localAddress, localPort))
}

interface LowLatencySocketCallbacks {
    fun onOpen()
    fun onTextMessage(text: String)
    fun onClosed(code: Int, reason: String)
    fun onFailure(error: String, isAuthError: Boolean)
}

/**
 * Adaptive zero-backlog WebSocket client for realtime LAN camera streaming.
 * Dynamically scales its queue budget to match the real frame size so 4K/MAX JPEGs
 * (500 KB–2 MB) are never dropped while still preventing latency drift on slow links.
 */
class LowLatencyWebSocketClient(
    private val callbacks: LowLatencySocketCallbacks,
) {
    private val client: OkHttpClient = OkHttpClient.Builder()
        .socketFactory(LowLatencySocketFactory())
        .connectTimeout(4, TimeUnit.SECONDS)
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .writeTimeout(5, TimeUnit.SECONDS)
        .pingInterval(5, TimeUnit.SECONDS)
        .retryOnConnectionFailure(false)
        .build()

    @Volatile
    private var socket: WebSocket? = null

    @Volatile
    private var connected: Boolean = false

    private val lastFrameBytes = AtomicLong(220_000L)

    val isConnected: Boolean get() = connected

    fun connect(wsUrl: String) {
        disconnect(1000, "reconnecting")
        val request = Request.Builder()
            .url(wsUrl)
            .header("Cache-Control", "no-cache")
            .build()

        socket = client.newWebSocket(
            request,
            object : WebSocketListener() {
                override fun onOpen(webSocket: WebSocket, response: Response) {
                    if (socket !== webSocket) return
                    connected = true
                    callbacks.onOpen()
                }

                override fun onMessage(webSocket: WebSocket, text: String) {
                    if (socket !== webSocket) return
                    callbacks.onTextMessage(text)
                }

                override fun onMessage(webSocket: WebSocket, bytes: ByteString) = Unit

                override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                    if (socket !== webSocket) return
                    webSocket.close(code, reason)
                }

                override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                    if (socket !== webSocket) return
                    connected = false
                    socket = null
                    callbacks.onClosed(code, reason)
                }

                override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                    if (socket !== webSocket) return
                    connected = false
                    socket = null
                    val code = response?.code
                    val isAuth = code == 401 || code == 403
                    val msg = when {
                        isAuth -> "Pairing code expired. Scan the new QR code on your PC."
                        !t.message.isNullOrBlank() -> t.message!!
                        else -> "Could not reach CamDesk on your PC."
                    }
                    callbacks.onFailure(msg, isAuth)
                }
            },
        )
    }

    /**
     * Allows up to ~2 frames in flight scaled to actual frame size (up to 6 MB for 4K/MAX).
     * Never silently rejects large 4K/raw frames.
     */
    fun canAcceptFrame(): Boolean {
        val ws = socket ?: return false
        if (!connected) return false
        val budget = (lastFrameBytes.get() * 3L).coerceIn(768_000L, 6_000_000L)
        return ws.queueSize() <= budget
    }

    fun sendFrame(jpegBytes: ByteArray): Boolean {
        val ws = socket ?: return false
        if (!connected || jpegBytes.isEmpty()) return false
        val maxQueue = (jpegBytes.size.toLong() * 4L).coerceIn(3_000_000L, 10_000_000L)
        if (ws.queueSize() > maxQueue) {
            return false
        }
        lastFrameBytes.set(jpegBytes.size.toLong())
        return ws.send(jpegBytes.toByteString(0, jpegBytes.size))
    }

    fun sendText(json: String): Boolean {
        val ws = socket ?: return false
        if (!connected) return false
        return ws.send(json)
    }

    fun disconnect(code: Int = 1000, reason: String = "stopped") {
        connected = false
        val ws = socket
        socket = null
        try {
            ws?.close(code, reason)
        } catch (_: Throwable) {
            try {
                ws?.cancel()
            } catch (_: Throwable) {
            }
        }
    }
}
