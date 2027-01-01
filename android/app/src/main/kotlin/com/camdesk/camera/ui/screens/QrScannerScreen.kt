package com.camdesk.camera.ui.screens

import android.graphics.ImageFormat
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.FlashlightOff
import androidx.compose.material.icons.rounded.FlashlightOn
import androidx.compose.material.icons.rounded.QrCodeScanner
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.camdesk.camera.protocol.PairingTarget
import com.camdesk.camera.protocol.PairingUrlParser
import com.camdesk.camera.ui.theme.CamDeskColors
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

@Composable
fun QrScannerScreen(
    onScanned: (PairingTarget) -> Unit,
    onCancel: () -> Unit,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val haptics = LocalHapticFeedback.current

    var torchOn by remember { mutableStateOf(false) }
    var hasTorch by remember { mutableStateOf(false) }
    var cameraRef by remember { mutableStateOf<Camera?>(null) }
    var hintMessage by remember { mutableStateOf("Point at the QR code in CamDesk Studio on your PC") }

    val decodedOnce = remember { AtomicBoolean(false) }
    val executor = remember { Executors.newSingleThreadExecutor() }
    val previewView = remember {
        PreviewView(context).apply {
            implementationMode = PreviewView.ImplementationMode.PERFORMANCE
            scaleType = PreviewView.ScaleType.FILL_CENTER
        }
    }

    val qrReader = remember {
        QRCodeReader()
    }
    val decodeHints = remember {
        mapOf(
            DecodeHintType.POSSIBLE_FORMATS to listOf(BarcodeFormat.QR_CODE),
            DecodeHintType.CHARACTER_SET to "UTF-8",
        )
    }

    DisposableEffect(lifecycleOwner) {
        val providerFuture = ProcessCameraProvider.getInstance(context)
        var provider: ProcessCameraProvider? = null

        providerFuture.addListener(
            {
                try {
                    val p = providerFuture.get()
                    provider = p

                    val preview = Preview.Builder().build().apply {
                        setSurfaceProvider(previewView.surfaceProvider)
                    }

                    val resSelector = ResolutionSelector.Builder()
                        .setResolutionStrategy(
                            ResolutionStrategy(
                                android.util.Size(1280, 720),
                                ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER,
                            ),
                        )
                        .build()

                    val analysis = ImageAnalysis.Builder()
                        .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                        .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_YUV_420_888)
                        .setResolutionSelector(resSelector)
                        .build()

                    analysis.setAnalyzer(executor) { image ->
                        try {
                            if (decodedOnce.get()) return@setAnalyzer
                            val text = decodeQrFromLuma(image, qrReader, decodeHints) ?: return@setAnalyzer
                            val target = PairingUrlParser.parse(text)
                            if (target != null) {
                                if (decodedOnce.compareAndSet(false, true)) {
                                    ContextCompat.getMainExecutor(context).execute {
                                        haptics.performHapticFeedback(HapticFeedbackType.LongPress)
                                        onScanned(target)
                                    }
                                }
                            } else {
                                ContextCompat.getMainExecutor(context).execute {
                                    hintMessage = "That QR isn't a CamDesk pairing code — scan the Studio QR."
                                }
                            }
                        } catch (_: Throwable) {
                        } finally {
                            image.close()
                        }
                    }

                    val selector = if (p.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA)) {
                        CameraSelector.DEFAULT_BACK_CAMERA
                    } else {
                        CameraSelector.DEFAULT_FRONT_CAMERA
                    }

                    p.unbindAll()
                    val cam = p.bindToLifecycle(lifecycleOwner, selector, preview, analysis)
                    cameraRef = cam
                    hasTorch = cam.cameraInfo.hasFlashUnit()
                } catch (_: Throwable) {
                    hintMessage = "Couldn't open camera for QR scanning."
                }
            },
            ContextCompat.getMainExecutor(context),
        )

        onDispose {
            try {
                cameraRef?.cameraControl?.enableTorch(false)
                provider?.unbindAll()
            } catch (_: Throwable) {
            }
            executor.shutdown()
        }
    }

    val infinite = rememberInfiniteTransition(label = "scanSweep")
    val sweepFraction by infinite.animateFloat(
        initialValue = 0.06f,
        targetValue = 0.94f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1900, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "sweepFraction",
    )

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black),
    ) {
        AndroidView(
            factory = { previewView },
            modifier = Modifier.fillMaxSize(),
        )

        // Dimmed overlay with transparent rounded square cutout & Aurora corner brackets
        Canvas(
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen),
        ) {
            drawRect(color = Color.Black.copy(alpha = 0.62f))
            val boxSize = (size.minDimension * 0.68f).coerceAtMost(290.dp.toPx())
            val left = (size.width - boxSize) / 2f
            val top = (size.height - boxSize) / 2f - 18.dp.toPx()
            val radius = 24.dp.toPx()

            drawRoundRect(
                color = Color.Transparent,
                topLeft = Offset(left, top),
                size = Size(boxSize, boxSize),
                cornerRadius = CornerRadius(radius, radius),
                blendMode = BlendMode.Clear,
            )

            // Scan sweep line inside reticle
            val sweepY = top + boxSize * sweepFraction
            drawRect(
                brush = Brush.horizontalGradient(
                    colors = listOf(Color.Transparent, CamDeskColors.Green, Color.Transparent),
                    startX = left + 18.dp.toPx(),
                    endX = left + boxSize - 18.dp.toPx(),
                ),
                topLeft = Offset(left + 18.dp.toPx(), sweepY),
                size = Size(boxSize - 36.dp.toPx(), 2.5.dp.toPx()),
            )

            // Corner brackets
            val stroke = 3.5.dp.toPx()
            val len = 34.dp.toPx()
            val c = CamDeskColors.Green
            // Top-left
            drawLine(c, Offset(left, top + len), Offset(left, top + radius * 0.45f), stroke, StrokeCap.Round)
            drawLine(c, Offset(left + radius * 0.45f, top), Offset(left + len, top), stroke, StrokeCap.Round)
            // Top-right
            drawLine(c, Offset(left + boxSize - len, top), Offset(left + boxSize - radius * 0.45f, top), stroke, StrokeCap.Round)
            drawLine(c, Offset(left + boxSize, top + radius * 0.45f), Offset(left + boxSize, top + len), stroke, StrokeCap.Round)
            // Bottom-left
            drawLine(c, Offset(left, top + boxSize - len), Offset(left, top + boxSize - radius * 0.45f), stroke, StrokeCap.Round)
            drawLine(c, Offset(left + radius * 0.45f, top + boxSize), Offset(left + len, top + boxSize), stroke, StrokeCap.Round)
            // Bottom-right
            drawLine(c, Offset(left + boxSize - len, top + boxSize), Offset(left + boxSize - radius * 0.45f, top + boxSize), stroke, StrokeCap.Round)
            drawLine(c, Offset(left + boxSize, top + boxSize - len), Offset(left + boxSize, top + boxSize - radius * 0.45f), stroke, StrokeCap.Round)
        }

        // Top controls
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .padding(horizontal = 16.dp, vertical = 14.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            IconButton(
                onClick = onCancel,
                modifier = Modifier
                    .size(44.dp)
                    .clip(CircleShape)
                    .background(Color.Black.copy(alpha = 0.55f))
                    .border(1.dp, CamDeskColors.BorderStrong, CircleShape),
            ) {
                Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back", tint = Color.White)
            }

            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .background(Color.Black.copy(alpha = 0.55f))
                    .border(1.dp, CamDeskColors.GreenBorder, RoundedCornerShape(999.dp))
                    .padding(horizontal = 14.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(7.dp),
            ) {
                Icon(Icons.Rounded.QrCodeScanner, contentDescription = null, tint = CamDeskColors.Green, modifier = Modifier.size(16.dp))
                Text("Scan Studio QR", color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            }

            if (hasTorch) {
                IconButton(
                    onClick = {
                        torchOn = !torchOn
                        try {
                            cameraRef?.cameraControl?.enableTorch(torchOn)
                        } catch (_: Throwable) {
                        }
                    },
                    modifier = Modifier
                        .size(44.dp)
                        .clip(CircleShape)
                        .background(if (torchOn) CamDeskColors.GreenDim else Color.Black.copy(alpha = 0.55f))
                        .border(1.dp, if (torchOn) CamDeskColors.GreenBorder else CamDeskColors.BorderStrong, CircleShape),
                ) {
                    Icon(
                        if (torchOn) Icons.Rounded.FlashlightOn else Icons.Rounded.FlashlightOff,
                        contentDescription = "Torch",
                        tint = if (torchOn) CamDeskColors.Lime else Color.White,
                    )
                }
            } else {
                Spacer(modifier = Modifier.size(44.dp))
            }
        }

        // Bottom hint
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(horizontal = 24.dp, vertical = 30.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(
                text = hintMessage,
                color = CamDeskColors.TextPrimary,
                fontSize = 14.sp,
                fontWeight = FontWeight.Medium,
                textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(6.dp))
            Text(
                text = "Connects straight over local ws:// (no browser delay)",
                color = CamDeskColors.Green.copy(alpha = 0.85f),
                fontSize = 12.sp,
                textAlign = TextAlign.Center,
            )
        }
    }
}

private fun decodeQrFromLuma(
    image: ImageProxy,
    reader: QRCodeReader,
    hints: Map<DecodeHintType, Any>,
): String? {
    if (image.format != ImageFormat.YUV_420_888 || image.planes.isEmpty()) return null
    val yPlane = image.planes[0]
    val buffer = yPlane.buffer
    val w = image.width
    val h = image.height
    val rowStride = yPlane.rowStride

    val data = ByteArray(w * h)
    buffer.rewind()
    if (rowStride == w) {
        buffer.get(data, 0, (w * h).coerceAtMost(buffer.remaining()))
    } else {
        val row = ByteArray(rowStride)
        for (y in 0 until h) {
            val remaining = buffer.remaining()
            if (remaining < w) break
            val take = rowStride.coerceAtMost(remaining)
            buffer.get(row, 0, take)
            System.arraycopy(row, 0, data, y * w, w)
        }
    }

    val source = PlanarYUVLuminanceSource(data, w, h, 0, 0, w, h, false)
    val bitmap = BinaryBitmap(HybridBinarizer(source))
    return try {
        reader.decode(bitmap, hints).text
    } catch (_: Throwable) {
        null
    } finally {
        reader.reset()
    }
}

