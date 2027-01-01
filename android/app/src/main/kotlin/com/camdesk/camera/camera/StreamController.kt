package com.camdesk.camera.camera

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.ImageFormat
import android.graphics.SurfaceTexture
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CameraMetadata
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.TotalCaptureResult
import android.hardware.camera2.params.OutputConfiguration
import android.hardware.camera2.params.SessionConfiguration
import android.hardware.camera2.params.StreamConfigurationMap
import android.media.ImageReader
import android.os.BatteryManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.Process
import android.util.Log
import android.util.Range
import android.util.Size
import android.view.OrientationEventListener
import android.view.Surface
import java.util.concurrent.Executor
import androidx.lifecycle.LifecycleOwner
import com.camdesk.camera.data.PairingStore
import com.camdesk.camera.network.LowLatencySocketCallbacks
import com.camdesk.camera.network.LowLatencyWebSocketClient
import com.camdesk.camera.protocol.CamDeskJson
import com.camdesk.camera.protocol.CameraSettings
import com.camdesk.camera.protocol.ConnectionPhase
import com.camdesk.camera.protocol.DeviceCapabilities
import com.camdesk.camera.protocol.LensInfo
import com.camdesk.camera.protocol.PairingTarget
import com.camdesk.camera.protocol.ServerMessage
import com.camdesk.camera.protocol.StreamTelemetry
import com.camdesk.camera.service.CameraStreamService
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.locks.ReentrantReadWriteLock
import kotlin.concurrent.read
import kotlin.concurrent.write
import kotlin.math.abs
import kotlin.math.roundToInt

data class StreamUiState(
    val phase: ConnectionPhase = ConnectionPhase.DISCONNECTED,
    val target: PairingTarget? = null,
    val lastTarget: PairingTarget? = null,
    val settings: CameraSettings = CameraSettings(),
    val telemetry: StreamTelemetry = StreamTelemetry(),
    val capabilities: DeviceCapabilities = DeviceCapabilities(),
    val torchAvailable: Boolean = false,
    val keepScreenOn: Boolean = true,
    val errorMessage: String? = null,
    val statusNote: String? = null,
    val isSessionActive: Boolean = false,
    val transport: String = "wifi",
    val deviceName: String = "",
    val previewWidth: Int = 1280,
    val previewHeight: Int = 720,
    val displayRotationDegrees: Int = 0,
)

/**
 * Direct Camera2 streaming controller designed for real 4K/MAX sensor capture,
 * real 60/120 fps pacing, full uncropped Raw vs 16:9 switching, and multi-threaded
 * native YUV->JPEG encoding with zero-backlog WebSocket delivery.
 */
class StreamController(
    private val context: Context,
    private val pairingStore: PairingStore,
) {
    private val appContext = context.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val cameraManager = appContext.getSystemService(Context.CAMERA_SERVICE) as CameraManager

    private val cameraThread = HandlerThread("camdesk-camera2", Process.THREAD_PRIORITY_DISPLAY).apply { start() }
    private val cameraHandler = Handler(cameraThread.looper)
    private val cameraExecutor = Executor { command -> cameraHandler.post(command) }

    // 3 parallel native encoder workers so 4K/60 keeps real-time throughput.
    private val encoderWorkers = Executors.newFixedThreadPool(ENCODER_THREADS) { runnable ->
        Thread({
            try {
                Process.setThreadPriority(Process.THREAD_PRIORITY_DISPLAY)
            } catch (_: Throwable) {
            }
            runnable.run()
        }, "camdesk-enc").apply { isDaemon = true }
    }
    private val threadEncoder = ThreadLocal.withInitial { ReusableJpegEncoder() }
    private val inFlightEncoders = AtomicInteger(0)
    private val imageReaderLock = ReentrantReadWriteLock()

    private val _uiState = MutableStateFlow(
        StreamUiState(
            lastTarget = pairingStore.loadLastTarget(),
            keepScreenOn = pairingStore.keepScreenOn,
            deviceName = friendlyDeviceName(),
        ),
    )
    val uiState: StateFlow<StreamUiState> = _uiState.asStateFlow()

    @Volatile
    private var activeSettings = CameraSettings()

    @Volatile
    private var currentTarget: PairingTarget? = null

    @Volatile
    private var intentionalStop = false

    @Volatile
    private var deviceOrientationDeg = 0

    @Volatile
    private var sensorOrientationDeg = 90

    @Volatile
    private var activeCameraFacing = CameraCharacteristics.LENS_FACING_FRONT

    @Volatile
    private var activeCameraId: String? = null

    @Volatile
    private var previewSurfaceTexture: SurfaceTexture? = null

    @Volatile
    private var previewSurface: Surface? = null

    private var cameraDevice: CameraDevice? = null
    private var captureSession: CameraCaptureSession? = null
    private var imageReader: ImageReader? = null
    private var requestBuilder: CaptureRequest.Builder? = null
    private var captureSize: Size = Size(1920, 1080)
    private var previewSize: Size = Size(1280, 720)
    private var cachedLenses: List<LensInfo> = emptyList()
    private var cachedCaps: DeviceCapabilities = DeviceCapabilities()
    private var orientationListener: OrientationEventListener? = null
    private var serviceLifecycleOwner: LifecycleOwner? = null
    private var openGeneration = AtomicLong(0L)
    private var activeReaderGen = AtomicLong(0L)

    private var reconnectJob: Job? = null
    private var telemetryJob: Job? = null
    private var statusJob: Job? = null
    private var reconnectAttempts = 0

    // Frame sequencing & telemetry counters
    private val frameSeqGen = AtomicLong(0L)
    private val lastSentSeq = AtomicLong(0L)
    private val sensorFramesWindow = AtomicInteger(0)
    private val framesSentWindow = AtomicInteger(0)
    private val bytesSentWindow = AtomicLong(0L)
    private val framesSentTotal = AtomicLong(0L)
    private val framesDroppedTotal = AtomicLong(0L)
    private val encodeUsSumWindow = AtomicLong(0L)
    private val encodeCountWindow = AtomicInteger(0)
    private val lastOutWidth = AtomicInteger(0)
    private val lastOutHeight = AtomicInteger(0)
    private val lastFrameSubmitNs = AtomicLong(0L)
    private val lastRttMs = AtomicInteger(0)

    @Volatile
    private var appliedAeRangeText: String = ""

    private val wsClient: LowLatencyWebSocketClient = LowLatencyWebSocketClient(
        object : LowLatencySocketCallbacks {
            override fun onOpen() {
                scope.launch {
                    reconnectAttempts = 0
                    reconnectJob?.cancel()
                }
            }

            override fun onTextMessage(text: String) {
                val msg = CamDeskJson.parseServerMessage(text, activeSettings)
                when (msg) {
                    is ServerMessage.Ping -> {
                        wsClient.sendText(CamDeskJson.pong(msg.timestampMs))
                    }
                    is ServerMessage.Welcome -> {
                        scope.launch { handleWelcome(msg.transport, msg.settings) }
                    }
                    is ServerMessage.Settings -> {
                        scope.launch { handleRemoteSettings(msg.settings) }
                    }
                    ServerMessage.Disconnect -> {
                        scope.launch { stopSession("Disconnected from PC.") }
                    }
                    ServerMessage.Unknown -> Unit
                }
            }

            override fun onClosed(code: Int, reason: String) {
                scope.launch {
                    if (!intentionalStop && _uiState.value.isSessionActive) {
                        scheduleReconnect("Reconnecting…")
                    }
                }
            }

            override fun onFailure(error: String, isAuthError: Boolean) {
                scope.launch {
                    if (intentionalStop || !_uiState.value.isSessionActive) return@launch
                    if (isAuthError) {
                        stopSession(error)
                    } else {
                        scheduleReconnect(error)
                    }
                }
            }
        },
    )

    fun startSession(target: PairingTarget) {
        intentionalStop = false
        reconnectAttempts = 0
        currentTarget = target
        pairingStore.saveLastTarget(target)

        resetCounters()
        _uiState.update {
            it.copy(
                phase = ConnectionPhase.CONNECTING,
                target = target,
                lastTarget = target,
                isSessionActive = true,
                errorMessage = null,
                statusNote = "Connecting…",
                transport = if (target.isUsbLoopback) "usb" else "wifi",
            )
        }

        CameraStreamService.start(appContext)
        startOrientationTracking()
        startTelemetryLoop()
        startStatusLoop()
        wsClient.connect(target.webSocketUrl())
    }

    fun stopSession(errorMessage: String? = null) {
        intentionalStop = true
        reconnectJob?.cancel()
        reconnectJob = null
        telemetryJob?.cancel()
        telemetryJob = null
        statusJob?.cancel()
        statusJob = null
        stopOrientationTracking()

        wsClient.disconnect(1000, "user-stopped")
        cameraHandler.post { closeCameraLocked() }
        CameraStreamService.stop(appContext)

        _uiState.update {
            it.copy(
                phase = ConnectionPhase.DISCONNECTED,
                isSessionActive = false,
                errorMessage = errorMessage,
                statusNote = null,
                telemetry = StreamTelemetry(batteryPercent = readBatteryPercent()),
            )
        }
    }

    fun attachServiceLifecycle(owner: LifecycleOwner) {
        serviceLifecycleOwner = owner
        if (_uiState.value.isSessionActive) {
            reopenCamera()
        }
    }

    fun detachServiceLifecycle(owner: LifecycleOwner) {
        if (serviceLifecycleOwner === owner) {
            cameraHandler.post { closeCameraLocked() }
            serviceLifecycleOwner = null
        }
    }

    fun attachPreviewTexture(texture: SurfaceTexture?) {
        if (previewSurfaceTexture === texture) return
        previewSurfaceTexture = texture
        if (texture != null && _uiState.value.isSessionActive && cameraDevice != null) {
            reopenCamera()
        }
    }

    fun detachPreviewTexture(texture: SurfaceTexture?) {
        if (previewSurfaceTexture === texture) {
            previewSurfaceTexture = null
            if (_uiState.value.isSessionActive && cameraDevice != null) {
                cameraHandler.post {
                    try {
                        captureSession?.stopRepeating()
                        captureSession?.close()
                        captureSession = null
                        previewSurface?.release()
                        previewSurface = null
                        val dev = cameraDevice ?: return@post
                        val reader = imageReader ?: return@post
                        createCaptureSession(dev, reader, openGeneration.get())
                    } catch (_: Throwable) {
                    }
                }
            }
        }
    }

    fun toggleFacing() {
        val nextFacing = if (activeSettings.facing == "back") "front" else "back"
        setFacing(nextFacing)
    }

    fun setFacing(facing: String) {
        val safe = if (facing == "back") "back" else "front"
        if (activeSettings.facing == safe) return
        val next = activeSettings.copy(
            facing = safe,
            torch = if (safe == "front") false else activeSettings.torch,
        ).sanitized()
        activeSettings = next
        _uiState.update { it.copy(settings = next) }
        wsClient.sendText(CamDeskJson.controlFacing(safe))
        if (_uiState.value.isSessionActive) {
            reopenCamera()
        }
    }

    fun toggleAspectMode() {
        val nextMode = if (activeSettings.aspectMode == "16:9") "raw" else "16:9"
        val next = activeSettings.copy(aspectMode = nextMode).sanitized()
        activeSettings = next
        _uiState.update { it.copy(settings = next) }
        wsClient.sendText(CamDeskJson.controlAspectMode(nextMode))
        if (_uiState.value.isSessionActive) {
            reopenCamera()
        }
    }

    fun toggleTorch() {
        if (activeSettings.facing != "back" || !cachedCaps.torch) return
        val nextTorch = !activeSettings.torch
        val next = activeSettings.copy(torch = nextTorch).sanitized()
        activeSettings = next
        _uiState.update { it.copy(settings = next) }
        applyTorchLive(nextTorch)
        wsClient.sendText(CamDeskJson.controlTorch(nextTorch))
    }

    fun toggleKeepScreenOn() {
        val next = !pairingStore.keepScreenOn
        pairingStore.keepScreenOn = next
        _uiState.update { it.copy(keepScreenOn = next) }
    }

    fun clearError() {
        _uiState.update { it.copy(errorMessage = null) }
    }

    fun forgetLastTarget() {
        pairingStore.clearLastTarget()
        _uiState.update { it.copy(lastTarget = null) }
    }

    private fun handleWelcome(transport: String, settings: CameraSettings) {
        val prev = activeSettings
        activeSettings = settings
        _uiState.update {
            it.copy(
                phase = ConnectionPhase.CONNECTED,
                settings = settings,
                transport = transport,
                errorMessage = null,
                statusNote = null,
                target = currentTarget,
            )
        }
        val needsReopen = cameraDevice == null ||
            prev.facing != settings.facing ||
            prev.resolution != settings.resolution ||
            prev.fps != settings.fps ||
            prev.aspectMode != settings.aspectMode
        if (needsReopen) {
            reopenCamera()
        } else {
            applyTorchLive(settings.torch)
            sendHello()
            sendStatus()
        }
    }

    private fun handleRemoteSettings(next: CameraSettings) {
        val prev = activeSettings
        activeSettings = next
        _uiState.update { it.copy(settings = next) }

        val needsReopen = prev.facing != next.facing ||
            prev.resolution != next.resolution ||
            prev.fps != next.fps ||
            prev.aspectMode != next.aspectMode
        if (needsReopen && _uiState.value.isSessionActive) {
            reopenCamera()
        } else {
            applyTorchLive(next.torch)
            sendStatus()
        }
    }

    private fun scheduleReconnect(reason: String) {
        if (intentionalStop || reconnectJob?.isActive == true) return
        val target = currentTarget ?: return
        reconnectAttempts += 1
        if (reconnectAttempts > 8) {
            stopSession("Lost connection to PC. Check Wi-Fi and make sure CamDesk is open.")
            return
        }
        val delayMs = (600L * reconnectAttempts).coerceAtMost(2_500L)
        _uiState.update {
            it.copy(
                phase = ConnectionPhase.RECONNECTING,
                statusNote = "Reconnecting ($reconnectAttempts/8)…",
            )
        }
        reconnectJob = scope.launch {
            delay(delayMs)
            if (!intentionalStop && _uiState.value.isSessionActive) {
                wsClient.connect(target.webSocketUrl())
            }
        }
    }

    private fun reopenCamera() {
        val gen = openGeneration.incrementAndGet()
        cameraHandler.post { openCameraLocked(gen) }
    }

    @SuppressLint("MissingPermission")
    private fun openCameraLocked(gen: Long) {
        if (intentionalStop || gen != openGeneration.get()) return
        closeCameraLocked()

        val settings = activeSettings
        val wantedFacing = if (settings.facing == "back") {
            CameraCharacteristics.LENS_FACING_BACK
        } else {
            CameraCharacteristics.LENS_FACING_FRONT
        }

        val camId = pickCameraId(wantedFacing, settings.fps)
        if (camId == null) {
            scope.launch { stopSession("No usable camera found on this phone.") }
            return
        }

        val chars = try {
            cameraManager.getCameraCharacteristics(camId)
        } catch (e: Throwable) {
            scope.launch { stopSession("Could not read camera details: ${e.message}") }
            return
        }

        val map = chars.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP)
        if (map == null) {
            scope.launch { stopSession("Camera stream configuration unavailable.") }
            return
        }

        activeCameraId = camId
        activeCameraFacing = chars.get(CameraCharacteristics.LENS_FACING) ?: wantedFacing
        sensorOrientationDeg = chars.get(CameraCharacteristics.SENSOR_ORIENTATION) ?: 90
        refreshCapabilitiesFromCharacteristics(chars, map)

        val chosenCapture = pickCaptureSize(map, settings.resolution, settings.isCrop16x9, settings.fps)
        captureSize = chosenCapture
        previewSize = pickPreviewSize(map, chosenCapture)

        val reader = ImageReader.newInstance(
            chosenCapture.width,
            chosenCapture.height,
            ImageFormat.YUV_420_888,
            IMAGE_READER_MAX_IMAGES,
        )
        activeReaderGen.set(gen)
        reader.setOnImageAvailableListener({ r -> onFrameAvailable(r, gen) }, cameraHandler)
        imageReader = reader

        _uiState.update {
            it.copy(
                previewWidth = previewSize.width,
                previewHeight = previewSize.height,
                displayRotationDegrees = computePreviewRotation(),
                telemetry = it.telemetry.copy(
                    captureWidth = chosenCapture.width,
                    captureHeight = chosenCapture.height,
                ),
            )
        }

        try {
            cameraManager.openCamera(
                camId,
                object : CameraDevice.StateCallback() {
                    override fun onOpened(device: CameraDevice) {
                        if (intentionalStop || gen != openGeneration.get()) {
                            try {
                                device.close()
                            } catch (_: Throwable) {
                            }
                            return
                        }
                        cameraDevice = device
                        createCaptureSession(device, reader, gen)
                    }

                    override fun onDisconnected(device: CameraDevice) {
                        try {
                            device.close()
                        } catch (_: Throwable) {
                        }
                        if (cameraDevice === device) cameraDevice = null
                    }

                    override fun onError(device: CameraDevice, error: Int) {
                        try {
                            device.close()
                        } catch (_: Throwable) {
                        }
                        if (cameraDevice === device) cameraDevice = null
                        if (!intentionalStop && gen == openGeneration.get()) {
                            scope.launch {
                                stopSession("Camera error ($error). Close other camera apps and try again.")
                            }
                        }
                    }
                },
                cameraHandler,
            )
        } catch (e: Throwable) {
            scope.launch { stopSession("Couldn't open camera: ${e.message ?: "permission denied"}") }
        }
    }

    private fun createCaptureSession(device: CameraDevice, reader: ImageReader, gen: Long) {
        val surfaces = mutableListOf<Surface>(reader.surface)
        val st = previewSurfaceTexture
        var pSurface: Surface? = null
        if (st != null) {
            try {
                st.setDefaultBufferSize(previewSize.width, previewSize.height)
                pSurface = Surface(st)
                surfaces.add(pSurface)
                previewSurface?.release()
                previewSurface = pSurface
            } catch (_: Throwable) {
                pSurface = null
            }
        }

        val chars = activeCameraId?.let { runCatching { cameraManager.getCameraCharacteristics(it) }.getOrNull() }
        val aeRanges = chars?.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES)?.toList().orEmpty()
        val bestFpsRange = pickBestFpsRange(aeRanges, activeSettings.fps)
        appliedAeRangeText = bestFpsRange?.let { "${it.lower}-${it.upper}" } ?: ""
        Log.i(
            TAG,
            "Opening cam=$activeCameraId size=${captureSize.width}x${captureSize.height} " +
                "targetFps=${activeSettings.fps} chosenAE=$appliedAeRangeText availableAE=$aeRanges",
        )

        val captureCallback = object : CameraCaptureSession.CaptureCallback() {
            override fun onCaptureCompleted(
                session: CameraCaptureSession,
                request: CaptureRequest,
                result: TotalCaptureResult,
            ) {
                sensorFramesWindow.incrementAndGet()
                val actualRange = result.get(TotalCaptureResult.CONTROL_AE_TARGET_FPS_RANGE)
                if (actualRange != null) {
                    appliedAeRangeText = "${actualRange.lower}-${actualRange.upper}"
                }
            }
        }

        try {
            val builder = device.createCaptureRequest(CameraDevice.TEMPLATE_RECORD).apply {
                addTarget(reader.surface)
                if (pSurface != null) addTarget(pSurface)

                set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO)
                set(CaptureRequest.CONTROL_CAPTURE_INTENT, CaptureRequest.CONTROL_CAPTURE_INTENT_VIDEO_RECORD)
                set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_VIDEO)
                set(CaptureRequest.NOISE_REDUCTION_MODE, CaptureRequest.NOISE_REDUCTION_MODE_FAST)
                set(CaptureRequest.EDGE_MODE, CaptureRequest.EDGE_MODE_FAST)
                // Disable EIS/OIS cropping & buffering delay so raw FOV and 60fps flow cleanly.
                set(CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE, CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE_OFF)
                set(CaptureRequest.LENS_OPTICAL_STABILIZATION_MODE, CaptureRequest.LENS_OPTICAL_STABILIZATION_MODE_OFF)
                // Prevent 50Hz/60Hz antibanding from capping indoor exposure at 1/25s or 1/30s.
                set(
                    CaptureRequest.CONTROL_AE_ANTIBANDING_MODE,
                    if (activeSettings.fps >= 60) {
                        CaptureRequest.CONTROL_AE_ANTIBANDING_MODE_OFF
                    } else {
                        CaptureRequest.CONTROL_AE_ANTIBANDING_MODE_AUTO
                    },
                )
                if (bestFpsRange != null) {
                    set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, bestFpsRange)
                }
                if (activeSettings.fps >= 60) {
                    // Hint minimum frame duration for HALs that read it alongside AE FPS range.
                    runCatching {
                        set(CaptureRequest.SENSOR_FRAME_DURATION, 1_000_000_000L / activeSettings.fps)
                    }
                }

                val torchOn = activeSettings.facing == "back" && activeSettings.torch && cachedCaps.torch
                set(
                    CaptureRequest.FLASH_MODE,
                    if (torchOn) CaptureRequest.FLASH_MODE_TORCH else CaptureRequest.FLASH_MODE_OFF,
                )
            }
            requestBuilder = builder

            val stateCallback = object : CameraCaptureSession.StateCallback() {
                override fun onConfigured(session: CameraCaptureSession) {
                    if (intentionalStop || gen != openGeneration.get()) {
                        try {
                            session.close()
                        } catch (_: Throwable) {
                        }
                        return
                    }
                    captureSession = session
                    try {
                        session.setRepeatingRequest(builder.build(), captureCallback, cameraHandler)
                        if (wsClient.isConnected) {
                            sendHello()
                            sendStatus()
                        }
                    } catch (e: Throwable) {
                        scope.launch { stopSession("Could not start video stream: ${e.message}") }
                    }
                }

                override fun onConfigureFailed(session: CameraCaptureSession) {
                    if (!intentionalStop && gen == openGeneration.get()) {
                        if (pSurface != null) {
                            previewSurface?.release()
                            previewSurface = null
                            createReaderOnlyFallback(device, reader, builder, captureCallback, gen)
                        } else {
                            scope.launch { stopSession("Camera rejected ${captureSize.width}×${captureSize.height} mode.") }
                        }
                    }
                }
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val useVideoCase = supportsVideoRecordUseCase(chars)
                val outputs = surfaces.map { surface ->
                    OutputConfiguration(surface).apply {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && useVideoCase) {
                            runCatching {
                                streamUseCase = CameraMetadata.SCALER_AVAILABLE_STREAM_USE_CASES_VIDEO_RECORD.toLong()
                            }
                        }
                    }
                }
                val sessionConfig = SessionConfiguration(
                    SessionConfiguration.SESSION_REGULAR,
                    outputs,
                    cameraExecutor,
                    stateCallback,
                ).apply {
                    // Critical on Android 9+: Samsung/Xiaomi/Pixel/OnePlus/MediaTek HALs only
                    // allocate a 60fps ISP graph when CONTROL_AE_TARGET_FPS_RANGE is passed here!
                    sessionParameters = builder.build()
                }
                device.createCaptureSession(sessionConfig)
            } else {
                @Suppress("DEPRECATION")
                device.createCaptureSession(surfaces, stateCallback, cameraHandler)
            }
        } catch (e: Throwable) {
            scope.launch { stopSession("Camera setup failed: ${e.message}") }
        }
    }

    private fun supportsVideoRecordUseCase(chars: CameraCharacteristics?): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || chars == null) return false
        return runCatching {
            val cases = chars.get(CameraCharacteristics.SCALER_AVAILABLE_STREAM_USE_CASES) ?: return false
            cases.any { it == CameraMetadata.SCALER_AVAILABLE_STREAM_USE_CASES_VIDEO_RECORD.toLong() }
        }.getOrDefault(false)
    }

    private fun createReaderOnlyFallback(
        device: CameraDevice,
        reader: ImageReader,
        builder: CaptureRequest.Builder,
        captureCallback: CameraCaptureSession.CaptureCallback,
        gen: Long,
    ) {
        try {
            val clean = device.createCaptureRequest(CameraDevice.TEMPLATE_RECORD).apply {
                addTarget(reader.surface)
                set(CaptureRequest.CONTROL_MODE, CaptureRequest.CONTROL_MODE_AUTO)
                set(CaptureRequest.CONTROL_CAPTURE_INTENT, CaptureRequest.CONTROL_CAPTURE_INTENT_VIDEO_RECORD)
                set(CaptureRequest.CONTROL_AF_MODE, CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_VIDEO)
                set(CaptureRequest.NOISE_REDUCTION_MODE, CaptureRequest.NOISE_REDUCTION_MODE_FAST)
                set(CaptureRequest.EDGE_MODE, CaptureRequest.EDGE_MODE_FAST)
                set(CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE, CaptureRequest.CONTROL_VIDEO_STABILIZATION_MODE_OFF)
                set(CaptureRequest.CONTROL_AE_ANTIBANDING_MODE, CaptureRequest.CONTROL_AE_ANTIBANDING_MODE_OFF)
                builder.get(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE)?.let {
                    set(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, it)
                }
            }
            requestBuilder = clean
            val cb = object : CameraCaptureSession.StateCallback() {
                override fun onConfigured(session: CameraCaptureSession) {
                    if (intentionalStop || gen != openGeneration.get()) return
                    captureSession = session
                    runCatching { session.setRepeatingRequest(clean.build(), captureCallback, cameraHandler) }
                    if (wsClient.isConnected) {
                        sendHello()
                        sendStatus()
                    }
                }

                override fun onConfigureFailed(session: CameraCaptureSession) {
                    if (!intentionalStop && gen == openGeneration.get()) {
                        scope.launch { stopSession("Camera could not open ${captureSize.width}×${captureSize.height}.") }
                    }
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val cfg = SessionConfiguration(
                    SessionConfiguration.SESSION_REGULAR,
                    listOf(OutputConfiguration(reader.surface)),
                    cameraExecutor,
                    cb,
                ).apply { sessionParameters = clean.build() }
                device.createCaptureSession(cfg)
            } else {
                @Suppress("DEPRECATION")
                device.createCaptureSession(listOf(reader.surface), cb, cameraHandler)
            }
        } catch (_: Throwable) {
        }
    }

    private fun onFrameAvailable(reader: ImageReader, gen: Long) {
        if (gen != activeReaderGen.get() || intentionalStop) return
        val image = try {
            reader.acquireLatestImage()
        } catch (_: Throwable) {
            null
        } ?: return

        val settings = activeSettings
        if (settings.paused || !wsClient.isConnected) {
            image.close()
            return
        }

        val nowNs = System.nanoTime()
        val targetFps = settings.fps.coerceIn(15, 120)
        // Use a wide 0.72x pacing window so normal Camera2 jitter (~2-4 ms) never drops
        // alternating frames and cuts 60 fps in half to 30 fps!
        val minIntervalNs = ((1_000_000_000L / targetFps) * 0.72).toLong()
        val prevNs = lastFrameSubmitNs.get()
        if (prevNs > 0L && (nowNs - prevNs) < minIntervalNs) {
            image.close()
            return
        }

        if (inFlightEncoders.get() >= ENCODER_THREADS || !wsClient.canAcceptFrame()) {
            framesDroppedTotal.incrementAndGet()
            image.close()
            return
        }

        lastFrameSubmitNs.set(nowNs)
        inFlightEncoders.incrementAndGet()
        val seq = frameSeqGen.incrementAndGet()
        val rotDeg = computeOutputRotation()

        encoderWorkers.execute {
            val encStartNs = System.nanoTime()
            try {
                val encoded = imageReaderLock.read {
                    if (gen != activeReaderGen.get() || intentionalStop) {
                        null
                    } else {
                        try {
                            threadEncoder.get()!!.encodeDirect(image, rotDeg, settings)
                        } finally {
                            try {
                                image.close()
                            } catch (_: Throwable) {
                            }
                        }
                    }
                } ?: return@execute

                val encodeUs = (System.nanoTime() - encStartNs) / 1_000L
                encodeUsSumWindow.addAndGet(encodeUs)
                encodeCountWindow.incrementAndGet()

                // Strictly monotonic latest-frame-wins ordering across parallel workers.
                while (true) {
                    val prevSeq = lastSentSeq.get()
                    if (seq <= prevSeq) {
                        framesDroppedTotal.incrementAndGet()
                        return@execute
                    }
                    if (lastSentSeq.compareAndSet(prevSeq, seq)) {
                        break
                    }
                }

                if (wsClient.sendFrame(encoded.jpegBytes)) {
                    framesSentWindow.incrementAndGet()
                    bytesSentWindow.addAndGet(encoded.jpegBytes.size.toLong())
                    framesSentTotal.incrementAndGet()
                    lastOutWidth.set(encoded.width)
                    lastOutHeight.set(encoded.height)
                } else {
                    framesDroppedTotal.incrementAndGet()
                }
            } catch (_: Throwable) {
                framesDroppedTotal.incrementAndGet()
                try {
                    image.close()
                } catch (_: Throwable) {
                }
            } finally {
                inFlightEncoders.decrementAndGet()
            }
        }
    }

    private fun closeCameraLocked() {
        activeReaderGen.set(-1L)
        try {
            captureSession?.stopRepeating()
        } catch (_: Throwable) {
        }
        try {
            captureSession?.close()
        } catch (_: Throwable) {
        }
        captureSession = null
        requestBuilder = null

        imageReaderLock.write {
            try {
                imageReader?.close()
            } catch (_: Throwable) {
            }
            imageReader = null
        }

        try {
            cameraDevice?.close()
        } catch (_: Throwable) {
        }
        cameraDevice = null

        try {
            previewSurface?.release()
        } catch (_: Throwable) {
        }
        previewSurface = null
    }

    private fun applyTorchLive(enabled: Boolean) {
        cameraHandler.post {
            val session = captureSession ?: return@post
            val builder = requestBuilder ?: return@post
            val on = activeSettings.facing == "back" && enabled && cachedCaps.torch
            try {
                builder.set(
                    CaptureRequest.FLASH_MODE,
                    if (on) CaptureRequest.FLASH_MODE_TORCH else CaptureRequest.FLASH_MODE_OFF,
                )
                session.setRepeatingRequest(builder.build(), null, cameraHandler)
            } catch (_: Throwable) {
            }
        }
    }

    private fun pickCameraId(wantedFacing: Int, targetFps: Int): String? {
        return try {
            val matching = cameraManager.cameraIdList.filter { id ->
                cameraManager.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING) == wantedFacing
            }
            if (matching.isEmpty()) return cameraManager.cameraIdList.firstOrNull()
            // Prefer the lens ID that actually advertises the highest AE FPS (and fixed [60,60] if available).
            matching.maxByOrNull { id ->
                val chars = cameraManager.getCameraCharacteristics(id)
                val ranges = chars.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES)?.toList().orEmpty()
                val hasExact = ranges.any { it.lower == targetFps && it.upper == targetFps }
                val maxUpper = ranges.maxOfOrNull { it.upper } ?: 30
                val exactBonus = if (hasExact) 100 else 0
                val idxBonus = if (id == matching.first()) 1 else 0
                exactBonus + maxUpper + idxBonus
            }
        } catch (_: Throwable) {
            null
        }
    }

    private fun refreshCapabilitiesFromCharacteristics(
        chars: CameraCharacteristics,
        map: StreamConfigurationMap,
    ) {
        val lenses = mutableListOf<LensInfo>()
        var hasFront = false
        var hasBack = false
        try {
            for (id in cameraManager.cameraIdList) {
                val c = cameraManager.getCameraCharacteristics(id)
                val f = c.get(CameraCharacteristics.LENS_FACING) ?: continue
                if (f == CameraCharacteristics.LENS_FACING_BACK) {
                    hasBack = true
                    lenses.add(LensInfo(id, "Back camera", "back"))
                } else if (f == CameraCharacteristics.LENS_FACING_FRONT) {
                    hasFront = true
                    lenses.add(LensInfo(id, "Front camera", "front"))
                }
            }
        } catch (_: Throwable) {
        }

        val yuvSizes = usableYuvSizes(map)
        val largest = yuvSizes.maxByOrNull { it.width.toLong() * it.height.toLong() } ?: Size(1920, 1080)
        val supportedRes = buildList {
            if (yuvSizes.any { it.width >= 1200 && it.height >= 700 }) add("720p")
            if (yuvSizes.any { it.width >= 1900 && it.height >= 1000 }) add("1080p")
            if (yuvSizes.any { it.width >= 2500 && it.height >= 1400 }) add("1440p")
            if (yuvSizes.any { it.width >= 3800 && it.height >= 2100 }) add("4k")
            add("max")
        }

        val aeRanges = chars.get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES)?.toList().orEmpty()
        val maxAeFps = aeRanges.maxOfOrNull { it.upper } ?: 30
        val maxDurFps = yuvSizes
            .filter { it.width >= 1280 }
            .maxOfOrNull { size ->
                val minNs = runCatching { map.getOutputMinFrameDuration(ImageFormat.YUV_420_888, size) }.getOrDefault(0L)
                if (minNs > 0L) (1_000_000_000.0 / minNs).roundToInt() else 30
            } ?: 30
        val realMaxFps = maxOf(maxAeFps, maxDurFps).coerceIn(24, 120)

        val supportedFps = buildList {
            add(24)
            add(30)
            if (realMaxFps >= 55) add(60)
            if (realMaxFps >= 110) add(120)
        }

        val hasFlash = chars.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
        cachedLenses = lenses.ifEmpty {
            listOf(LensInfo(activeCameraId ?: "0", "Camera", activeSettings.facing))
        }
        cachedCaps = DeviceCapabilities(
            torch = hasFlash,
            zoomMin = 1.0f,
            zoomMax = 3.0f,
            maxWidth = largest.width,
            maxHeight = largest.height,
            maxFps = realMaxFps,
            facingModes = buildList {
                if (hasFront) add("user")
                if (hasBack) add("environment")
            }.ifEmpty { listOf("user", "environment") },
            supportedResolutions = supportedRes,
            supportedFps = supportedFps,
            rawWidth = largest.width,
            rawHeight = largest.height,
        )

        _uiState.update {
            it.copy(
                capabilities = cachedCaps,
                torchAvailable = hasFlash && activeSettings.facing == "back",
            )
        }
    }

    private fun usableYuvSizes(map: StreamConfigurationMap): List<Size> {
        val raw = map.getOutputSizes(ImageFormat.YUV_420_888)?.toList().orEmpty()
        // Cap at 16 MP (<= 64 MB RGBA) so frames fit CamDesk Virtual Camera's 66 MB shared buffer.
        return raw.filter { size ->
            val pixels = size.width.toLong() * size.height.toLong()
            size.width >= 640 && size.height >= 480 &&
                size.width % 2 == 0 && size.height % 2 == 0 &&
                pixels <= 16_000_000L
        }
    }

    private fun pickCaptureSize(
        map: StreamConfigurationMap,
        resolution: String,
        crop16x9: Boolean,
        targetFps: Int,
    ): Size {
        val all = usableYuvSizes(map)
        if (all.isEmpty()) return Size(1920, 1080)

        val fastEnough = all.filter { size ->
            val minNs = runCatching { map.getOutputMinFrameDuration(ImageFormat.YUV_420_888, size) }.getOrDefault(0L)
            if (minNs <= 0L) true else (1_000_000_000.0 / minNs) >= (targetFps - 2)
        }
        val pool = if (fastEnough.isNotEmpty() && resolution != "max") fastEnough else all

        if (resolution == "max") {
            return pool.maxByOrNull { it.width.toLong() * it.height.toLong() } ?: all.first()
        }

        val (targetW, targetH) = when (resolution) {
            "720p" -> 1280 to 720
            "1440p" -> 2560 to 1440
            "4k" -> 3840 to 2160
            else -> 1920 to 1080
        }

        val wantedRatio = if (crop16x9) 16.0 / 9.0 else 4.0 / 3.0
        val exact = pool.firstOrNull { it.width == targetW && it.height == targetH }
        if (exact != null && (crop16x9 || resolution == "4k")) return exact

        return pool.minByOrNull { size ->
            val ratio = size.width.toDouble() / size.height.toDouble()
            val widthPenalty = abs(size.width - targetW)
            val heightPenalty = abs(size.height - targetH)
            val ratioPenalty = abs(ratio - wantedRatio) * 1800.0
            val underTargetPenalty = if (size.width < targetW) 500 else 0
            widthPenalty + heightPenalty + ratioPenalty + underTargetPenalty
        } ?: Size(1920, 1080)
    }

    private fun pickPreviewSize(map: StreamConfigurationMap, capture: Size): Size {
        val sizes = map.getOutputSizes(SurfaceTexture::class.java)?.toList().orEmpty()
        if (sizes.isEmpty()) return Size(1280, 720)
        val capRatio = capture.width.toDouble() / capture.height.toDouble()
        // Keep phone preview <= 1280px wide so ISP bandwidth stays dedicated to 4K/60 capture!
        val candidates = sizes.filter { it.width <= 1280 && it.height <= 960 }
            .ifEmpty { sizes }
        return candidates.minByOrNull { size ->
            val r = size.width.toDouble() / size.height.toDouble()
            abs(r - capRatio) * 2000.0 + abs(size.width - 960)
        } ?: candidates.first()
    }

    private fun computeOutputRotation(): Int {
        return if (activeCameraFacing == CameraCharacteristics.LENS_FACING_FRONT) {
            (sensorOrientationDeg + deviceOrientationDeg) % 360
        } else {
            (sensorOrientationDeg - deviceOrientationDeg + 360) % 360
        }
    }

    private fun computePreviewRotation(): Int {
        // TextureView naturally faces portrait display (rotation 0).
        return computeOutputRotation()
    }

    private fun startOrientationTracking() {
        stopOrientationTracking()
        val listener = object : OrientationEventListener(appContext) {
            override fun onOrientationChanged(orientation: Int) {
                if (orientation == ORIENTATION_UNKNOWN) return
                val snapped = ((orientation + 45) / 90 * 90) % 360
                if (snapped != deviceOrientationDeg) {
                    deviceOrientationDeg = snapped
                    _uiState.update { it.copy(displayRotationDegrees = computePreviewRotation()) }
                }
            }
        }
        if (listener.canDetectOrientation()) {
            listener.enable()
            orientationListener = listener
        }
    }

    private fun stopOrientationTracking() {
        try {
            orientationListener?.disable()
        } catch (_: Throwable) {
        }
        orientationListener = null
    }

    private fun startTelemetryLoop() {
        telemetryJob?.cancel()
        telemetryJob = scope.launch {
            var windowStartNs = System.nanoTime()
            while (isActive) {
                delay(750L)
                val nowNs = System.nanoTime()
                val elapsedSec = ((nowNs - windowStartNs) / 1_000_000_000.0).coerceAtLeast(0.1)
                windowStartNs = nowNs

                val sensorFrames = sensorFramesWindow.getAndSet(0)
                val frames = framesSentWindow.getAndSet(0)
                val bytes = bytesSentWindow.getAndSet(0L)
                val encUs = encodeUsSumWindow.getAndSet(0L)
                val encCount = encodeCountWindow.getAndSet(0)

                val sensorFps = (sensorFrames / elapsedSec).toFloat()
                val fps = (frames / elapsedSec).toFloat()
                val mbps = ((bytes * 8.0) / 1_000_000.0 / elapsedSec).toFloat()
                val avgEncodeMs = if (encCount > 0) (encUs / encCount) / 1000f else 0f

                _uiState.update { state ->
                    state.copy(
                        telemetry = StreamTelemetry(
                            fps = fps,
                            sensorFps = sensorFps,
                            appliedAeRange = appliedAeRangeText,
                            mbps = mbps,
                            latencyMs = lastRttMs.get(),
                            encodeMs = avgEncodeMs,
                            framesSent = framesSentTotal.get(),
                            framesDropped = framesDroppedTotal.get(),
                            actualWidth = lastOutWidth.get(),
                            actualHeight = lastOutHeight.get(),
                            captureWidth = captureSize.width,
                            captureHeight = captureSize.height,
                            batteryPercent = readBatteryPercent(),
                        ),
                    )
                }
            }
        }
    }

    private fun startStatusLoop() {
        statusJob?.cancel()
        statusJob = scope.launch {
            while (isActive) {
                val target = currentTarget
                if (target != null && wsClient.isConnected) {
                    measureHealthRtt(target)
                }
                delay(3_000L)
                if (wsClient.isConnected) {
                    sendStatus()
                }
            }
        }
    }

    private fun measureHealthRtt(target: PairingTarget) {
        scope.launch(Dispatchers.IO) {
            try {
                val startNs = System.nanoTime()
                val conn = (URL(target.healthUrl()).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 1_500
                    readTimeout = 1_500
                    useCaches = false
                    requestMethod = "GET"
                }
                try {
                    if (conn.responseCode in 200..299) {
                        conn.inputStream.close()
                        val rtt = ((System.nanoTime() - startNs) / 1_000_000L).coerceIn(1L, 999L).toInt()
                        lastRttMs.set(rtt)
                    }
                } finally {
                    conn.disconnect()
                }
            } catch (_: Throwable) {
            }
        }
    }

    private fun sendHello() {
        val w = lastOutWidth.get().takeIf { it > 0 } ?: captureSize.width
        val h = lastOutHeight.get().takeIf { it > 0 } ?: captureSize.height
        wsClient.sendText(
            CamDeskJson.hello(
                deviceName = friendlyDeviceName(),
                battery = readBatteryPercent(),
                facing = activeSettings.facing,
                lenses = cachedLenses,
                capabilities = cachedCaps,
                actualWidth = w,
                actualHeight = h,
                actualFps = activeSettings.fps,
            ),
        )
    }

    private fun sendStatus() {
        val w = lastOutWidth.get().takeIf { it > 0 } ?: captureSize.width
        val h = lastOutHeight.get().takeIf { it > 0 } ?: captureSize.height
        val measuredFps = _uiState.value.telemetry.fps.toInt().takeIf { it > 0 } ?: activeSettings.fps
        wsClient.sendText(
            CamDeskJson.status(
                battery = readBatteryPercent(),
                facing = activeSettings.facing,
                lenses = cachedLenses,
                capabilities = cachedCaps,
                actualWidth = w,
                actualHeight = h,
                actualFps = measuredFps,
            ),
        )
    }

    private fun resetCounters() {
        frameSeqGen.set(0L)
        lastSentSeq.set(0L)
        sensorFramesWindow.set(0)
        framesSentWindow.set(0)
        bytesSentWindow.set(0L)
        framesSentTotal.set(0L)
        framesDroppedTotal.set(0L)
        encodeUsSumWindow.set(0L)
        encodeCountWindow.set(0)
        lastOutWidth.set(0)
        lastOutHeight.set(0)
        lastFrameSubmitNs.set(0L)
        lastRttMs.set(0)
        appliedAeRangeText = ""
    }

    private fun readBatteryPercent(): Int? {
        return try {
            val bm = appContext.getSystemService(Context.BATTERY_SERVICE) as? BatteryManager ?: return null
            bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY).takeIf { it in 0..100 }
        } catch (_: Throwable) {
            null
        }
    }

    private fun friendlyDeviceName(): String {
        val mfr = Build.MANUFACTURER.orEmpty().trim()
        val model = Build.MODEL.orEmpty().trim()
        return when {
            model.isEmpty() -> "Android Phone"
            model.startsWith(mfr, ignoreCase = true) -> model
            mfr.isNotEmpty() -> "${mfr.replaceFirstChar { it.uppercase() }} $model"
            else -> model
        }.take(48)
    }

    companion object {
        private const val TAG = "CamDeskCam2"
        private const val ENCODER_THREADS = 4
        private const val IMAGE_READER_MAX_IMAGES = 6

        fun pickBestFpsRange(ranges: List<Range<Int>>, targetFps: Int): Range<Int>? {
            if (ranges.isEmpty()) return null
            val exact = ranges.firstOrNull { it.lower == targetFps && it.upper == targetFps }
            if (exact != null) return exact

            val fixed = ranges.filter { it.lower == it.upper }
            if (fixed.isNotEmpty()) {
                val atOrAbove = fixed.filter { it.upper >= targetFps }.minByOrNull { it.upper }
                if (atOrAbove != null && atOrAbove.upper <= targetFps + 5) return atOrAbove
                val closestFixed = fixed.minByOrNull { abs(it.upper - targetFps) }
                if (closestFixed != null && abs(closestFixed.upper - targetFps) <= 6) return closestFixed
            }

            return ranges
                .filter { it.upper >= targetFps }
                .maxWithOrNull(compareBy<Range<Int>> { it.lower }.thenBy { -abs(it.upper - targetFps) })
                ?: ranges.maxWithOrNull(compareBy<Range<Int>> { it.upper }.thenBy { it.lower })
        }
    }
}
