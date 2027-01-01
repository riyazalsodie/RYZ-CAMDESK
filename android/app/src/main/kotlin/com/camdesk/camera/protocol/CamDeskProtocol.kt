package com.camdesk.camera.protocol

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.floatOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import java.net.URI
import java.net.URLDecoder
import java.net.URLEncoder
import java.nio.charset.StandardCharsets

private val protocolJson = Json { ignoreUnknownKeys = true }

data class CameraSettings(
    val facing: String = "front",
    val resolution: String = "1080p",
    val fps: Int = 30,
    val aspectMode: String = "raw",
    val mirror: Boolean = true,
    val zoom: Float = 1.0f,
    val filter: String = "none",
    val brightness: Float = 1.0f,
    val contrast: Float = 1.0f,
    val saturation: Float = 1.0f,
    val jpegQuality: Float = 0.84f,
    val torch: Boolean = false,
    val grid: Boolean = false,
    val paused: Boolean = false,
    val presetId: String? = "quickcall",
) {
    val isCrop16x9: Boolean get() = aspectMode == "16:9"

    val width: Int
        get() = when (resolution) {
            "720p" -> 1280
            "1440p" -> 2560
            "4k" -> 3840
            "max" -> 7680
            else -> 1920
        }

    val height: Int
        get() = when (resolution) {
            "720p" -> 720
            "1440p" -> 1440
            "4k" -> 2160
            "max" -> 4320
            else -> 1080
        }

    val filterDisplayName: String
        get() = when (filter) {
            "natural" -> "Natural"
            "warm" -> "Golden"
            "cool" -> "Arctic"
            "mono" -> "Mono"
            "vivid" -> "Vivid"
            "cinematic" -> "Cinema"
            else -> "Original"
        }

    val resolutionDisplayName: String
        get() = when (resolution) {
            "720p" -> "720p"
            "1080p" -> "1080p"
            "1440p" -> "2K"
            "4k" -> "4K"
            "max" -> "MAX"
            else -> "1080p"
        }

    fun sanitized(): CameraSettings {
        val safeFacing = if (facing == "back") "back" else "front"
        val safeRes = if (resolution in VALID_RESOLUTIONS) resolution else "1080p"
        val safeFps = if (fps in VALID_FPS) fps else 30
        val safeAspect = if (aspectMode == "16:9") "16:9" else "raw"
        val safeFilter = if (filter in VALID_FILTERS) filter else "none"
        return copy(
            facing = safeFacing,
            resolution = safeRes,
            fps = safeFps,
            aspectMode = safeAspect,
            zoom = zoom.coerceIn(1.0f, 3.0f),
            filter = safeFilter,
            brightness = brightness.coerceIn(0.7f, 1.3f),
            contrast = contrast.coerceIn(0.75f, 1.3f),
            saturation = saturation.coerceIn(0.5f, 1.5f),
            jpegQuality = jpegQuality.coerceIn(0.55f, 0.96f),
            torch = if (safeFacing == "back") torch else false,
        )
    }

    companion object {
        private val VALID_RESOLUTIONS = setOf("720p", "1080p", "1440p", "4k", "max")
        private val VALID_FPS = setOf(24, 30, 60, 120)
        private val VALID_FILTERS = setOf("none", "natural", "warm", "cool", "mono", "vivid", "cinematic")

        fun fromJson(obj: JsonObject, fallback: CameraSettings = CameraSettings()): CameraSettings {
            val src = (obj["settings"] as? JsonObject) ?: obj
            return CameraSettings(
                facing = src.str("facing") ?: obj.str("facing") ?: fallback.facing,
                resolution = src.str("resolution") ?: fallback.resolution,
                fps = src.int("fps") ?: fallback.fps,
                aspectMode = src.str("aspectMode") ?: fallback.aspectMode,
                mirror = src.bool("mirror") ?: fallback.mirror,
                zoom = src.float("zoom") ?: fallback.zoom,
                filter = src.str("filter") ?: fallback.filter,
                brightness = src.float("brightness") ?: fallback.brightness,
                contrast = src.float("contrast") ?: fallback.contrast,
                saturation = src.float("saturation") ?: fallback.saturation,
                jpegQuality = src.float("jpegQuality") ?: fallback.jpegQuality,
                torch = src.bool("torch") ?: fallback.torch,
                grid = src.bool("grid") ?: fallback.grid,
                paused = src.bool("paused") ?: fallback.paused,
                presetId = src.strOrNull("presetId"),
            ).sanitized()
        }
    }
}

data class LensInfo(
    val id: String,
    val label: String,
    val facing: String,
)

data class DeviceCapabilities(
    val torch: Boolean = false,
    val zoomMin: Float = 1.0f,
    val zoomMax: Float = 3.0f,
    val maxWidth: Int = 1920,
    val maxHeight: Int = 1080,
    val maxFps: Int = 60,
    val facingModes: List<String> = listOf("user", "environment"),
    val supportedResolutions: List<String> = emptyList(),
    val supportedFps: List<Int> = emptyList(),
    val rawWidth: Int = 0,
    val rawHeight: Int = 0,
)

data class PairingTarget(
    val host: String,
    val port: Int,
    val token: String,
    val label: String = "",
) {
    val isUsbLoopback: Boolean
        get() = host == "127.0.0.1" || host.equals("localhost", ignoreCase = true) || host == "::1"

    val transportLabel: String
        get() = if (isUsbLoopback) "USB" else "Wi-Fi"

    fun webSocketUrl(): String {
        val encodedToken = URLEncoder.encode(token.trim(), StandardCharsets.UTF_8.name())
        val formattedHost = if (host.contains(":") && !host.startsWith("[")) "[$host]" else host
        return "ws://$formattedHost:$port/ws/phone?t=$encodedToken"
    }

    fun healthUrl(): String {
        val formattedHost = if (host.contains(":") && !host.startsWith("[")) "[$host]" else host
        return "http://$formattedHost:$port/health"
    }

    fun displayAddress(): String = "$host:$port"
}

enum class ConnectionPhase {
    DISCONNECTED,
    CONNECTING,
    CONNECTED,
    RECONNECTING,
}

data class StreamTelemetry(
    val fps: Float = 0f,
    val sensorFps: Float = 0f,
    val appliedAeRange: String = "",
    val mbps: Float = 0f,
    val latencyMs: Int = 0,
    val encodeMs: Float = 0f,
    val framesSent: Long = 0L,
    val framesDropped: Long = 0L,
    val actualWidth: Int = 0,
    val actualHeight: Int = 0,
    val captureWidth: Int = 0,
    val captureHeight: Int = 0,
    val batteryPercent: Int? = null,
)

sealed class ServerMessage {
    data class Welcome(val transport: String, val settings: CameraSettings) : ServerMessage()
    data class Settings(val settings: CameraSettings) : ServerMessage()
    data class Ping(val timestampMs: Long) : ServerMessage()
    data object Disconnect : ServerMessage()
    data object Unknown : ServerMessage()
}

object CamDeskJson {

    fun parseServerMessage(raw: String, currentSettings: CameraSettings): ServerMessage {
        return try {
            val root = protocolJson.parseToJsonElement(raw).jsonObject
            when (root.str("type")) {
                "welcome" -> {
                    val transport = if (root.str("transport") == "usb") "usb" else "wifi"
                    ServerMessage.Welcome(
                        transport = transport,
                        settings = CameraSettings.fromJson(root, currentSettings),
                    )
                }
                "settings" -> ServerMessage.Settings(
                    settings = CameraSettings.fromJson(root, currentSettings),
                )
                "ping" -> {
                    val ts = root["t"]?.jsonPrimitive?.longOrNull ?: System.currentTimeMillis()
                    ServerMessage.Ping(ts)
                }
                "disconnect" -> ServerMessage.Disconnect
                else -> ServerMessage.Unknown
            }
        } catch (_: Throwable) {
            ServerMessage.Unknown
        }
    }

    fun hello(
        deviceName: String,
        battery: Int?,
        facing: String,
        lenses: List<LensInfo>,
        capabilities: DeviceCapabilities,
        actualWidth: Int,
        actualHeight: Int,
        actualFps: Int,
    ): String = buildJsonObject {
        put("type", "hello")
        put("name", deviceName.take(48))
        put("platform", "android")
        if (battery != null) put("battery", battery.coerceIn(0, 100)) else put("battery", JsonNull)
        put("facing", facing)
        put("lenses", encodeLenses(lenses))
        put("capabilities", encodeCapabilities(capabilities))
        put("actualWidth", actualWidth)
        put("actualHeight", actualHeight)
        put("actualFps", actualFps)
    }.toString()

    fun status(
        battery: Int?,
        facing: String,
        lenses: List<LensInfo>,
        capabilities: DeviceCapabilities,
        actualWidth: Int,
        actualHeight: Int,
        actualFps: Int,
    ): String = buildJsonObject {
        put("type", "status")
        if (battery != null) put("battery", battery.coerceIn(0, 100))
        put("facing", facing)
        put("lenses", encodeLenses(lenses))
        put("capabilities", encodeCapabilities(capabilities))
        put("actualWidth", actualWidth)
        put("actualHeight", actualHeight)
        put("actualFps", actualFps)
    }.toString()

    fun controlFacing(facing: String): String = buildJsonObject {
        put("type", "control")
        put("action", "facing")
        put("value", if (facing == "back") "back" else "front")
    }.toString()

    fun controlTorch(enabled: Boolean): String = buildJsonObject {
        put("type", "control")
        put("action", "torch")
        put("value", enabled)
    }.toString()

    fun controlAspectMode(mode: String): String = buildJsonObject {
        put("type", "control")
        put("action", "aspectMode")
        put("value", if (mode == "16:9") "16:9" else "raw")
    }.toString()

    fun pong(timestampMs: Long): String = buildJsonObject {
        put("type", "pong")
        put("t", timestampMs)
    }.toString()

    private fun encodeLenses(lenses: List<LensInfo>): JsonArray = buildJsonArray {
        lenses.take(8).forEach { lens ->
            add(
                buildJsonObject {
                    put("id", lens.id)
                    put("label", lens.label.take(40))
                    put("facing", if (lens.facing == "back") "back" else "front")
                },
            )
        }
    }

    private fun encodeCapabilities(caps: DeviceCapabilities): JsonObject = buildJsonObject {
        put("torch", caps.torch)
        put("zoomMin", caps.zoomMin)
        put("zoomMax", caps.zoomMax)
        put("maxWidth", caps.maxWidth)
        put("maxHeight", caps.maxHeight)
        put("maxFps", caps.maxFps)
        put("facingModes", buildJsonArray { caps.facingModes.forEach { add(JsonPrimitive(it)) } })
        put("supportedResolutions", buildJsonArray { caps.supportedResolutions.forEach { add(JsonPrimitive(it)) } })
        put("supportedFps", buildJsonArray { caps.supportedFps.forEach { add(JsonPrimitive(it)) } })
        put("rawWidth", caps.rawWidth)
        put("rawHeight", caps.rawHeight)
    }
}

object PairingUrlParser {
    const val DEFAULT_HTTP_PORT = 4747

    fun parse(rawInput: String): PairingTarget? {
        val text = rawInput.trim()
        if (text.isEmpty()) return null

        val uri = try {
            URI(text)
        } catch (_: Throwable) {
            return null
        }

        val scheme = uri.scheme?.lowercase() ?: return null
        val params = parseQuery(uri.rawQuery)

        if (scheme == "camdesk") {
            val host = (params["host"] ?: params["ip"] ?: "").trim()
            val token = (params["t"] ?: params["token"] ?: params["code"] ?: "").trim().uppercase()
            val port = params["port"]?.toIntOrNull()?.takeIf { it in 1..65535 } ?: DEFAULT_HTTP_PORT
            if (host.isEmpty() || token.isEmpty()) return null
            return PairingTarget(host = host, port = port, token = token)
        }

        if (scheme == "https" || scheme == "http" || scheme == "ws" || scheme == "wss") {
            val host = uri.host?.trim().orEmpty()
            val token = (params["t"] ?: params["token"] ?: "").trim().uppercase()
            if (host.isEmpty() || token.isEmpty()) return null

            val explicitPort = uri.port
            val httpPort = when {
                scheme == "https" || scheme == "wss" -> {
                    val explicitHttp = params["http"]?.toIntOrNull()?.takeIf { it in 1..65535 }
                    explicitHttp ?: when {
                        explicitPort in 2..65535 -> explicitPort - 1
                        else -> DEFAULT_HTTP_PORT
                    }
                }
                explicitPort in 1..65535 -> explicitPort
                else -> DEFAULT_HTTP_PORT
            }
            return PairingTarget(host = host, port = httpPort, token = token)
        }

        return null
    }

    fun fromManual(hostInput: String, portInput: String, tokenInput: String): PairingTarget? {
        var host = hostInput.trim()
        if (host.isEmpty()) return null

        if (host.contains("://")) {
            val parsed = parse(host)
            if (parsed != null) return parsed
            host = host.substringAfter("://").substringBefore("/")
        }

        var port = portInput.trim().toIntOrNull() ?: DEFAULT_HTTP_PORT
        if (host.contains(":") && !host.startsWith("[")) {
            val hostPart = host.substringBeforeLast(":").trim()
            val portPart = host.substringAfterLast(":").trim().toIntOrNull()
            if (hostPart.isNotEmpty() && portPart != null && portPart in 1..65535) {
                host = hostPart
                port = portPart
            }
        }
        val cleanHost = host.removePrefix("[").removeSuffix("]").trim()
        val token = tokenInput.trim().uppercase()
        if (cleanHost.isEmpty() || token.isEmpty() || port !in 1..65535) return null
        return PairingTarget(host = cleanHost, port = port, token = token)
    }

    private fun parseQuery(rawQuery: String?): Map<String, String> {
        if (rawQuery.isNullOrBlank()) return emptyMap()
        val out = LinkedHashMap<String, String>()
        for (pair in rawQuery.split('&')) {
            val idx = pair.indexOf('=')
            if (idx <= 0) continue
            val key = URLDecoder.decode(pair.substring(0, idx), StandardCharsets.UTF_8.name()).lowercase()
            val value = URLDecoder.decode(pair.substring(idx + 1), StandardCharsets.UTF_8.name())
            out[key] = value
        }
        return out
    }
}

private fun JsonObject.str(key: String): String? =
    this[key]?.takeUnless { it is JsonNull }?.jsonPrimitive?.contentOrNull

private fun JsonObject.strOrNull(key: String): String? {
    val el: JsonElement = this[key] ?: return null
    if (el is JsonNull) return null
    return el.jsonPrimitive.contentOrNull
}

private fun JsonObject.int(key: String): Int? =
    this[key]?.takeUnless { it is JsonNull }?.jsonPrimitive?.intOrNull

private fun JsonObject.float(key: String): Float? =
    this[key]?.takeUnless { it is JsonNull }?.jsonPrimitive?.floatOrNull

private fun JsonObject.bool(key: String): Boolean? =
    this[key]?.takeUnless { it is JsonNull }?.jsonPrimitive?.booleanOrNull
