package com.camdesk.camera

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.core.content.ContextCompat
import com.camdesk.camera.protocol.PairingTarget
import com.camdesk.camera.protocol.PairingUrlParser
import com.camdesk.camera.ui.screens.LiveCameraScreen
import com.camdesk.camera.ui.screens.PairScreen
import com.camdesk.camera.ui.screens.QrScannerScreen
import com.camdesk.camera.ui.theme.CamDeskTheme

private enum class AppRoute {
    PAIR,
    QR_SCANNER,
}

class MainActivity : ComponentActivity() {

    private val streamController by lazy { (application as CamDeskApp).streamController }
    private val pendingTargetState = mutableStateOf<PairingTarget?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
        )

        handleIncomingIntent(intent)

        setContent {
            CamDeskTheme {
                val uiState by streamController.uiState.collectAsState()
                var route by remember { mutableStateOf(AppRoute.PAIR) }
                var pendingAction by remember { mutableStateOf<(() -> Unit)?>(null) }
                var pendingTarget by pendingTargetState

                val permissionLauncher = rememberLauncherForActivityResult(
                    ActivityResultContracts.RequestMultiplePermissions(),
                ) { grants ->
                    val camGranted = grants[Manifest.permission.CAMERA] == true || hasCameraPermission()
                    val action = pendingAction
                    pendingAction = null
                    if (camGranted) {
                        action?.invoke()
                    }
                }

                fun ensurePermissionsThen(block: () -> Unit) {
                    val missing = buildList {
                        if (!hasCameraPermission()) add(Manifest.permission.CAMERA)
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                            ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.POST_NOTIFICATIONS)
                            != PackageManager.PERMISSION_GRANTED
                        ) {
                            add(Manifest.permission.POST_NOTIFICATIONS)
                        }
                    }
                    if (hasCameraPermission() && missing.all { it == Manifest.permission.POST_NOTIFICATIONS }) {
                        block()
                    } else if (missing.isEmpty()) {
                        block()
                    } else {
                        pendingAction = block
                        permissionLauncher.launch(missing.toTypedArray())
                    }
                }

                LaunchedEffect(uiState.isSessionActive, uiState.keepScreenOn) {
                    if (uiState.isSessionActive && uiState.keepScreenOn) {
                        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    } else {
                        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                    }
                }

                LaunchedEffect(pendingTarget) {
                    val target = pendingTarget ?: return@LaunchedEffect
                    pendingTarget = null
                    ensurePermissionsThen {
                        route = AppRoute.PAIR
                        streamController.startSession(target)
                    }
                }

                when {
                    uiState.isSessionActive -> {
                        LiveCameraScreen(
                            uiState = uiState,
                            controller = streamController,
                        )
                    }
                    route == AppRoute.QR_SCANNER -> {
                        QrScannerScreen(
                            onScanned = { target ->
                                route = AppRoute.PAIR
                                ensurePermissionsThen { streamController.startSession(target) }
                            },
                            onCancel = { route = AppRoute.PAIR },
                        )
                    }
                    else -> {
                        PairScreen(
                            uiState = uiState,
                            onScanQrClick = {
                                ensurePermissionsThen { route = AppRoute.QR_SCANNER }
                            },
                            onConnectTarget = { target ->
                                ensurePermissionsThen { streamController.startSession(target) }
                            },
                            onDismissError = { streamController.clearError() },
                            onForgetRecent = { streamController.forgetLastTarget() },
                        )
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingIntent(intent)
    }

    private fun handleIncomingIntent(intent: Intent?) {
        val data = intent?.dataString ?: return
        val parsed = PairingUrlParser.parse(data) ?: return
        pendingTargetState.value = parsed
    }

    private fun hasCameraPermission(): Boolean {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) ==
            PackageManager.PERMISSION_GRANTED
    }
}
