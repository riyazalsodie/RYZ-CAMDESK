package com.camdesk.camera.protocol

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CamDeskProtocolTest {

    @Test
    fun parsesHttpsQrCodeToLowLatencyHttpWsPort() {
        val target = PairingUrlParser.parse("https://192.168.1.42:4748/connect?t=ab3cd9")
        assertNotNull(target)
        assertEquals("192.168.1.42", target!!.host)
        assertEquals(4747, target.port)
        assertEquals("AB3CD9", target.token)
        assertEquals("ws://192.168.1.42:4747/ws/phone?t=AB3CD9", target.webSocketUrl())
        assertEquals("http://192.168.1.42:4747/health", target.healthUrl())
        assertFalse(target.isUsbLoopback)
    }

    @Test
    fun parsesHttpAndCustomSchemeDeepLinks() {
        val httpTarget = PairingUrlParser.parse("http://127.0.0.1:4747/connect?t=USB123")
        assertNotNull(httpTarget)
        assertTrue(httpTarget!!.isUsbLoopback)
        assertEquals(4747, httpTarget.port)
        assertEquals("USB", httpTarget.transportLabel)

        val deepLink = PairingUrlParser.parse("camdesk://pair?host=10.0.0.8&port=4749&token=xyz789")
        assertNotNull(deepLink)
        assertEquals("10.0.0.8", deepLink!!.host)
        assertEquals(4749, deepLink.port)
        assertEquals("XYZ789", deepLink.token)
    }

    @Test
    fun parsesManualEntryAndFullUrlPaste() {
        val manual = PairingUrlParser.fromManual("192.168.0.15", "4747", "k9m2p4")
        assertNotNull(manual)
        assertEquals("192.168.0.15", manual!!.host)
        assertEquals(4747, manual.port)
        assertEquals("K9M2P4", manual.token)

        val withPort = PairingUrlParser.fromManual("192.168.0.15:4751", "", "abc234")
        assertNotNull(withPort)
        assertEquals(4751, withPort!!.port)

        val pasted = PairingUrlParser.fromManual("https://192.168.0.15:4748/connect?t=QWERTY", "4747", "")
        assertNotNull(pasted)
        assertEquals("192.168.0.15", pasted!!.host)
        assertEquals(4747, pasted.port)
        assertEquals("QWERTY", pasted.token)

        assertNull(PairingUrlParser.parse("https://example.com/no-token"))
        assertNull(PairingUrlParser.fromManual("", "4747", "ABC123"))
        assertNull(PairingUrlParser.fromManual("192.168.0.15", "4747", ""))
    }

    @Test
    fun parsesWelcomeSettingsAndPingFromDesktopServer() {
        val welcomeRaw = """
            {
              "type": "welcome",
              "transport": "wifi",
              "width": 1280,
              "height": 720,
              "settings": {
                "facing": "back",
                "resolution": "720p",
                "fps": 60,
                "mirror": false,
                "zoom": 1.5,
                "filter": "vivid",
                "brightness": 1.1,
                "contrast": 1.05,
                "saturation": 1.2,
                "jpegQuality": 0.8,
                "torch": true,
                "grid": true,
                "paused": false,
                "presetId": "creator"
              }
            }
        """.trimIndent()

        val msg = CamDeskJson.parseServerMessage(welcomeRaw, CameraSettings())
        assertTrue(msg is ServerMessage.Welcome)
        val welcome = msg as ServerMessage.Welcome
        assertEquals("wifi", welcome.transport)
        assertEquals("back", welcome.settings.facing)
        assertEquals(1280, welcome.settings.width)
        assertEquals(720, welcome.settings.height)
        assertEquals(60, welcome.settings.fps)
        assertEquals("raw", welcome.settings.aspectMode)
        assertFalse(welcome.settings.mirror)
        assertEquals(1.5f, welcome.settings.zoom, 0.001f)
        assertEquals("vivid", welcome.settings.filter)
        assertTrue(welcome.settings.torch)
        assertTrue(welcome.settings.grid)

        val ping = CamDeskJson.parseServerMessage("""{"type":"ping","t":123456789}""", CameraSettings())
        assertEquals(ServerMessage.Ping(123456789L), ping)

        val disconnect = CamDeskJson.parseServerMessage("""{"type":"disconnect"}""", CameraSettings())
        assertEquals(ServerMessage.Disconnect, disconnect)
    }

    @Test
    fun sanitizesOutOfRangeSettings() {
        val dirty = CameraSettings(
            facing = "front",
            resolution = "8k",
            fps = 144,
            zoom = 9.0f,
            filter = "unknown",
            brightness = 5.0f,
            contrast = 0.1f,
            saturation = 3.0f,
            jpegQuality = 0.1f,
            torch = true,
        ).sanitized()

        assertEquals("front", dirty.facing)
        assertEquals("1080p", dirty.resolution)
        assertEquals(30, dirty.fps)
        assertEquals(3.0f, dirty.zoom, 0.001f)
        assertEquals("none", dirty.filter)
        assertEquals(1.3f, dirty.brightness, 0.001f)
        assertEquals(0.75f, dirty.contrast, 0.001f)
        assertEquals(1.5f, dirty.saturation, 0.001f)
        assertEquals(0.55f, dirty.jpegQuality, 0.001f)
        assertFalse(dirty.torch) // torch disabled on front lens
    }

    @Test
    fun serializesHelloAndControlMessages() {
        val hello = CamDeskJson.hello(
            deviceName = "Pixel 9",
            battery = 88,
            facing = "back",
            lenses = listOf(LensInfo("0", "Back camera", "back")),
            capabilities = DeviceCapabilities(
                torch = true,
                maxWidth = 4032,
                maxHeight = 3024,
                maxFps = 120,
                supportedResolutions = listOf("720p", "1080p", "1440p", "4k", "max"),
                supportedFps = listOf(24, 30, 60, 120),
                rawWidth = 4032,
                rawHeight = 3024,
            ),
            actualWidth = 3840,
            actualHeight = 2160,
            actualFps = 60,
        )
        assertTrue(hello.contains(""""type":"hello""""))
        assertTrue(hello.contains(""""platform":"android""""))
        assertTrue(hello.contains(""""battery":88"""))
        assertTrue(hello.contains(""""torch":true"""))
        assertTrue(hello.contains(""""supportedResolutions":["720p","1080p","1440p","4k","max"]"""))
        assertTrue(hello.contains(""""rawWidth":4032"""))
        assertTrue(hello.contains(""""supportedFps":[24,30,60,120]"""))

        assertEquals(
            """{"type":"control","action":"facing","value":"back"}""",
            CamDeskJson.controlFacing("back"),
        )
        assertEquals(
            """{"type":"control","action":"aspectMode","value":"16:9"}""",
            CamDeskJson.controlAspectMode("16:9"),
        )
        assertEquals(
            """{"type":"control","action":"torch","value":true}""",
            CamDeskJson.controlTorch(true),
        )
        assertEquals(
            """{"type":"pong","t":42}""",
            CamDeskJson.pong(42L),
        )
    }
}

