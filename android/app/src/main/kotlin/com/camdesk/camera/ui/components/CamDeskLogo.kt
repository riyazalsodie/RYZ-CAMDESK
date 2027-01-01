package com.camdesk.camera.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.camdesk.camera.ui.theme.CamDeskColors

@Composable
fun CamDeskLogo(
    size: Dp = 36.dp,
    showContainer: Boolean = true,
    modifier: Modifier = Modifier,
) {
    Canvas(modifier = modifier.size(size)) {
        val w = this.size.width
        val h = this.size.height
        val s = w / 36f

        if (showContainer) {
            drawRoundRect(
                brush = Brush.linearGradient(
                    colors = listOf(Color(0xFF15241A), Color(0xFF07100A)),
                    start = Offset(4f * s, 2f * s),
                    end = Offset(32f * s, 34f * s),
                ),
                topLeft = Offset(1.25f * s, 1.25f * s),
                size = Size(33.5f * s, 33.5f * s),
                cornerRadius = CornerRadius(10.5f * s, 10.5f * s),
            )
            drawRoundRect(
                brush = Brush.linearGradient(
                    colors = listOf(
                        CamDeskColors.Lime.copy(alpha = 0.55f),
                        CamDeskColors.Green.copy(alpha = 0.45f),
                        Color(0xFF18B866).copy(alpha = 0.45f),
                    ),
                ),
                topLeft = Offset(1.75f * s, 1.75f * s),
                size = Size(32.5f * s, 32.5f * s),
                cornerRadius = CornerRadius(10f * s, 10f * s),
                style = Stroke(width = 1.0f * s),
            )
        }

        // 'C' aperture arc
        drawArc(
            brush = Brush.linearGradient(
                colors = listOf(Color(0xFFD7FF9E), CamDeskColors.Green, Color(0xFF1FD17B)),
                start = Offset(9f * s, 8f * s),
                end = Offset(27f * s, 28f * s),
            ),
            startAngle = 44f,
            sweepAngle = 272f,
            useCenter = false,
            topLeft = Offset(7.2f * s, 7.6f * s),
            size = Size(19.6f * s, 19.0f * s),
            style = Stroke(width = 3.3f * s, cap = StrokeCap.Round),
        )

        // Center lens dot
        drawCircle(
            color = CamDeskColors.Green,
            radius = 3.15f * s,
            center = Offset(17.1f * s, 17.1f * s),
        )

        // Lime status dot
        drawCircle(
            color = CamDeskColors.Lime,
            radius = 1.85f * s,
            center = Offset(24.6f * s, 17.1f * s),
        )
    }
}

