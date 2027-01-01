package com.camdesk.camera.ui.screens

import android.graphics.Matrix
import android.graphics.SurfaceTexture
import android.view.TextureView
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AspectRatio
import androidx.compose.material.icons.rounded.Brightness2
import androidx.compose.material.icons.rounded.CallEnd
import androidx.compose.material.icons.rounded.Cameraswitch
import androidx.compose.material.icons.rounded.Crop169
import androidx.compose.material.icons.rounded.FlashlightOff
import androidx.compose.material.icons.rounded.FlashlightOn
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.Usb
import androidx.compose.material.icons.rounded.Wifi
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.camdesk.camera.camera.StreamController
import com.camdesk.camera.camera.StreamUiState
import com.camdesk.camera.protocol.ConnectionPhase
import com.camdesk.camera.ui.theme.CamDeskColors
import java.util.Locale

@Composable
fun LiveCameraScreen(
    uiState: StreamUiState,
    controller: StreamController,
) {
    val context = LocalContext.current
    var dimMode by remember { mutableStateOf(false) }

    val settings = uiState.settings
    val telemetry = uiState.telemetry
    val isLive = uiState.phase == ConnectionPhase.CONNECTED && !settings.paused
    val isRaw = !settings.isCrop16x9

    val textureView = remember {
        TextureView(context).apply {
            isOpaque = false
        }
    }

    DisposableEffect(controller, textureView) {
        val listener = object : TextureView.SurfaceTextureListener {
            override fun onSurfaceTextureAvailable(surface: SurfaceTexture, width: Int, height: Int) {
                controller.attachPreviewTexture(surface)
                applyPreviewTransform(textureView, uiState)
            }

            override fun onSurfaceTextureSizeChanged(surface: SurfaceTexture, width: Int, height: Int) {
                applyPreviewTransform(textureView, uiState)
            }

            override fun onSurfaceTextureDestroyed(surface: SurfaceTexture): Boolean {
                controller.detachPreviewTexture(surface)
                return true
            }

            override fun onSurfaceTextureUpdated(surface: SurfaceTexture) = Unit
        }
        textureView.surfaceTextureListener = listener
        if (textureView.isAvailable) {
            controller.attachPreviewTexture(textureView.surfaceTexture)
            applyPreviewTransform(textureView, uiState)
        }
        onDispose {
            controller.detachPreviewTexture(textureView.surfaceTexture)
        }
    }

    val pulseTransition = rememberInfiniteTransition(label = "livePulse")
    val pulseAlpha by pulseTransition.animateFloat(
        initialValue = 1f,
        targetValue = 0.25f,
        animationSpec = infiniteRepeatable(tween(900), RepeatMode.Reverse),
        label = "pulseAlpha",
    )

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black),
    ) {
        // Full-screen edge-to-edge viewfinder
        AndroidView(
            factory = { textureView },
            update = { tv -> applyPreviewTransform(tv, uiState) },
            modifier = Modifier.fillMaxSize(),
        )

        // Rule-of-thirds grid overlay when enabled from PC
        if (settings.grid) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val c = Color.White.copy(alpha = 0.28f)
                drawLine(c, Offset(size.width / 3f, 0f), Offset(size.width / 3f, size.height), 1.dp.toPx())
                drawLine(c, Offset(size.width * 2f / 3f, 0f), Offset(size.width * 2f / 3f, size.height), 1.dp.toPx())
                drawLine(c, Offset(0f, size.height / 3f), Offset(size.width, size.height / 3f), 1.dp.toPx())
                drawLine(c, Offset(0f, size.height * 2f / 3f), Offset(size.width, size.height * 2f / 3f), 1.dp.toPx())
            }
        }

        // Top & bottom soft gradient scrims so text stays effortlessly readable
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(140.dp)
                .align(Alignment.TopCenter)
                .background(Brush.verticalGradient(listOf(Color.Black.copy(alpha = 0.72f), Color.Transparent))),
        )
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(210.dp)
                .align(Alignment.BottomCenter)
                .background(Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.86f)))),
        )

        // TOP BAR: Simple status + quality readout
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .padding(horizontal = 16.dp, vertical = 14.dp)
                .align(Alignment.TopCenter),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val badgeBg = when {
                settings.paused -> CamDeskColors.Amber
                uiState.phase == ConnectionPhase.CONNECTED -> CamDeskColors.Green
                else -> CamDeskColors.Amber
            }
            val badgeText = when {
                settings.paused -> "PAUSED"
                uiState.phase == ConnectionPhase.CONNECTED -> "LIVE"
                uiState.phase == ConnectionPhase.RECONNECTING -> "RETRY"
                else -> "LINKING"
            }

            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .background(badgeBg)
                    .padding(horizontal = 11.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(7.dp)
                        .alpha(if (isLive) pulseAlpha else 1f)
                        .clip(CircleShape)
                        .background(CamDeskColors.GreenInk),
                )
                Text(
                    text = badgeText,
                    color = CamDeskColors.GreenInk,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.ExtraBold,
                    letterSpacing = 1.sp,
                )
            }

            val outW = telemetry.actualWidth.takeIf { it > 0 } ?: telemetry.captureWidth
            val outH = telemetry.actualHeight.takeIf { it > 0 } ?: telemetry.captureHeight
            val resLabel = if (outW > 0 && outH > 0) "${outW}×${outH}" else settings.resolutionDisplayName
            val liveFps = if (telemetry.fps > 0.5f) "${telemetry.fps.toInt()} fps" else "${settings.fps} fps"

            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .background(Color.Black.copy(alpha = 0.58f))
                    .border(1.dp, Color.White.copy(alpha = 0.16f), RoundedCornerShape(999.dp))
                    .padding(horizontal = 12.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(7.dp),
            ) {
                Icon(
                    imageVector = if (uiState.transport == "usb") Icons.Rounded.Usb else Icons.Rounded.Wifi,
                    contentDescription = null,
                    tint = CamDeskColors.Green,
                    modifier = Modifier.size(14.dp),
                )
                Text(
                    text = "$resLabel · $liveFps",
                    color = Color.White,
                    fontSize = 11.5.sp,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.SemiBold,
                )
            }
        }

        // Paused banner
        if (settings.paused) {
            Row(
                modifier = Modifier
                    .align(Alignment.Center)
                    .clip(RoundedCornerShape(999.dp))
                    .background(Color(0xE0070A08))
                    .border(1.dp, CamDeskColors.Amber.copy(alpha = 0.45f), RoundedCornerShape(999.dp))
                    .padding(horizontal = 20.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(Icons.Rounded.Pause, contentDescription = null, tint = CamDeskColors.Amber, modifier = Modifier.size(18.dp))
                Text("Paused from PC", color = CamDeskColors.Amber, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            }
        }

        // BOTTOM DOCK: Simple 3-number summary + labeled icon buttons
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(horizontal = 16.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            // Helpful 1-line note only when actual fps falls short of requested high-fps target
            if (isLive && settings.fps >= 60 && telemetry.fps > 1f && telemetry.fps < settings.fps - 10f) {
                val aeText = telemetry.appliedAeRange.takeIf { it.isNotBlank() }?.let { " · AE $it" } ?: ""
                Text(
                    text = "Cam ${telemetry.sensorFps.toInt()} fps → Out ${telemetry.fps.toInt()} fps$aeText · Enc ${String.format(Locale.US, "%.0f", telemetry.encodeMs)} ms",
                    color = CamDeskColors.Amber.copy(alpha = 0.9f),
                    fontSize = 10.5.sp,
                    fontFamily = FontFamily.Monospace,
                    modifier = Modifier
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color.Black.copy(alpha = 0.62f))
                        .border(1.dp, CamDeskColors.Amber.copy(alpha = 0.3f), RoundedCornerShape(999.dp))
                        .padding(horizontal = 11.dp, vertical = 4.dp),
                )
            }

            // Friendly status line
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .background(Color.Black.copy(alpha = 0.56f))
                    .border(1.dp, Color.White.copy(alpha = 0.12f), RoundedCornerShape(999.dp))
                    .padding(horizontal = 14.dp, vertical = 7.dp),
                horizontalArrangement = Arrangement.spacedBy(14.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                MiniStat(
                    label = "Speed",
                    value = if (telemetry.mbps > 0.05f) String.format(Locale.US, "%.1f Mb/s", telemetry.mbps) else "—",
                )
                DotDivider()
                MiniStat(
                    label = "Delay",
                    value = if (telemetry.latencyMs > 0) "${telemetry.latencyMs} ms" else "—",
                )
                DotDivider()
                MiniStat(
                    label = "Battery",
                    value = telemetry.batteryPercent?.let { "$it%" } ?: "—",
                )
            }

            // Clear labeled action buttons
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(24.dp))
                    .background(Color(0xD80A0F0C))
                    .border(1.dp, Color.White.copy(alpha = 0.11f), RoundedCornerShape(24.dp))
                    .padding(horizontal = 10.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.SpaceEvenly,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                DockAction(
                    icon = Icons.Rounded.Cameraswitch,
                    label = if (settings.facing == "back") "Back" else "Front",
                    active = false,
                    onClick = { controller.toggleFacing() },
                )
                DockAction(
                    icon = if (isRaw) Icons.Rounded.AspectRatio else Icons.Rounded.Crop169,
                    label = if (isRaw) "Raw" else "16:9",
                    active = isRaw,
                    onClick = { controller.toggleAspectMode() },
                )
                DockAction(
                    icon = if (settings.torch && uiState.torchAvailable) Icons.Rounded.FlashlightOn else Icons.Rounded.FlashlightOff,
                    label = "Flash",
                    active = settings.torch && uiState.torchAvailable,
                    enabled = uiState.torchAvailable,
                    activeColor = CamDeskColors.Lime,
                    onClick = { controller.toggleTorch() },
                )
                DockAction(
                    icon = Icons.Rounded.Brightness2,
                    label = "Dim",
                    active = false,
                    onClick = { dimMode = true },
                )
                DockAction(
                    icon = Icons.Rounded.CallEnd,
                    label = "Stop",
                    active = true,
                    activeColor = CamDeskColors.Red,
                    onClick = { controller.stopSession() },
                )
            }
        }

        // OLED Dim / Battery-Saver Overlay
        if (dimMode) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0xFA000000))
                    .clickable(
                        indication = null,
                        interactionSource = remember { MutableInteractionSource() },
                    ) { dimMode = false },
                contentAlignment = Alignment.Center,
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = if (isLive) "CAMERA IS LIVE" else "PAUSED",
                        color = CamDeskColors.Green.copy(alpha = 0.55f),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        letterSpacing = 2.sp,
                    )
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = "${telemetry.fps.toInt()} fps · ${telemetry.latencyMs} ms",
                        color = Color.White.copy(alpha = 0.35f),
                        fontSize = 13.sp,
                        fontFamily = FontFamily.Monospace,
                    )
                    Spacer(Modifier.height(14.dp))
                    Text(
                        text = "Tap anywhere to wake screen",
                        color = Color.White.copy(alpha = 0.25f),
                        fontSize = 12.sp,
                    )
                }
            }
        }
    }
}

@Composable
private fun DockAction(
    icon: ImageVector,
    label: String,
    active: Boolean,
    enabled: Boolean = true,
    activeColor: Color = CamDeskColors.Green,
    onClick: () -> Unit,
) {
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = Modifier
            .alpha(if (enabled) 1f else 0.32f)
            .clip(RoundedCornerShape(14.dp))
            .clickable(enabled = enabled, onClick = onClick)
            .padding(horizontal = 6.dp, vertical = 2.dp),
    ) {
        Box(
            modifier = Modifier
                .size(46.dp)
                .clip(CircleShape)
                .background(if (active) activeColor.copy(alpha = 0.2f) else Color.White.copy(alpha = 0.08f))
                .border(
                    width = 1.dp,
                    color = if (active) activeColor.copy(alpha = 0.55f) else Color.White.copy(alpha = 0.1f),
                    shape = CircleShape,
                ),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = if (active) activeColor else Color.White,
                modifier = Modifier.size(21.dp),
            )
        }
        Spacer(Modifier.height(5.dp))
        Text(
            text = label,
            color = if (active) activeColor else CamDeskColors.TextSecondary,
            fontSize = 11.sp,
            fontWeight = FontWeight.Medium,
        )
    }
}

@Composable
private fun MiniStat(label: String, value: String) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(5.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, color = CamDeskColors.TextMuted, fontSize = 10.5.sp)
        Text(
            value,
            color = Color.White,
            fontSize = 11.sp,
            fontFamily = FontFamily.Monospace,
            fontWeight = FontWeight.SemiBold,
        )
    }
}

@Composable
private fun DotDivider() {
    Box(
        modifier = Modifier
            .size(3.dp)
            .clip(CircleShape)
            .background(Color.White.copy(alpha = 0.22f)),
    )
}

/**
 * Scales and rotates the TextureView cleanly to show the entire Raw frame (fit)
 * or filled 16:9 preview (cover) across portrait and landscape orientations.
 */
private fun applyPreviewTransform(view: TextureView, uiState: StreamUiState) {
    val vw = view.width.toFloat()
    val vh = view.height.toFloat()
    if (vw <= 0f || vh <= 0f) return

    val bufW = uiState.previewWidth.toFloat().coerceAtLeast(1f)
    val bufH = uiState.previewHeight.toFloat().coerceAtLeast(1f)
    val rotation = view.display?.rotation ?: android.view.Surface.ROTATION_0
    val isLandscapeUi = rotation == android.view.Surface.ROTATION_90 || rotation == android.view.Surface.ROTATION_270

    val dispW = if (isLandscapeUi) bufW else bufH
    val dispH = if (isLandscapeUi) bufH else bufW

    val matrix = Matrix()
    val viewRect = android.graphics.RectF(0f, 0f, vw, vh)
    val centerX = viewRect.centerX()
    val centerY = viewRect.centerY()

    if (isLandscapeUi) {
        val bufRect = android.graphics.RectF(0f, 0f, bufH, bufW)
        bufRect.offset(centerX - bufRect.centerX(), centerY - bufRect.centerY())
        matrix.setRectToRect(viewRect, bufRect, Matrix.ScaleToFit.FILL)
        val scale = if (uiState.settings.isCrop16x9) {
            maxOf(vh / bufH, vw / bufW)
        } else {
            minOf(vh / bufH, vw / bufW)
        }
        matrix.postScale(scale, scale, centerX, centerY)
        matrix.postRotate((90 * (rotation - 2)).toFloat(), centerX, centerY)
    } else {
        val scale = if (uiState.settings.isCrop16x9) {
            maxOf(vw / dispW, vh / dispH)
        } else {
            minOf(vw / dispW, vh / dispH)
        }
        val sx = (dispW * scale) / vw
        val sy = (dispH * scale) / vh
        matrix.setScale(sx, sy, centerX, centerY)
        if (rotation == android.view.Surface.ROTATION_180) {
            matrix.postRotate(180f, centerX, centerY)
        }
    }

    view.setTransform(matrix)
}
