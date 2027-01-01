package com.camdesk.camera.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

object CamDeskColors {
    val Background = Color(0xFF030504)
    val Panel = Color(0xFF0A0F0C)
    val PanelElevated = Color(0xFF0E1511)
    val SurfaceCard = Color(0xFF080D0A)
    val Border = Color(0x14FFFFFF) // ~8% white
    val BorderStrong = Color(0x24FFFFFF) // ~14% white
    val TextPrimary = Color(0xFFF1F7F2)
    val TextSecondary = Color(0x99FFFFFF) // ~60% white
    val TextMuted = Color(0x66FFFFFF) // ~40% white
    val Green = Color(0xFF6EF28A)
    val GreenDim = Color(0x246EF28A)
    val GreenBorder = Color(0x476EF28A)
    val Lime = Color(0xFFB8F35A)
    val GreenInk = Color(0xFF04130A)
    val Amber = Color(0xFFFCD34D)
    val AmberDim = Color(0x1FFCD34D)
    val Red = Color(0xFFFB7185)
    val RedDim = Color(0x1FFB7185)
}

private val CamDeskDarkScheme = darkColorScheme(
    primary = CamDeskColors.Green,
    onPrimary = CamDeskColors.GreenInk,
    secondary = CamDeskColors.Lime,
    onSecondary = CamDeskColors.GreenInk,
    background = CamDeskColors.Background,
    onBackground = CamDeskColors.TextPrimary,
    surface = CamDeskColors.Panel,
    onSurface = CamDeskColors.TextPrimary,
    surfaceVariant = CamDeskColors.PanelElevated,
    onSurfaceVariant = CamDeskColors.TextSecondary,
    error = CamDeskColors.Red,
    onError = Color.White,
    outline = CamDeskColors.BorderStrong,
)

private val CamDeskTypography = Typography(
    displaySmall = TextStyle(
        fontWeight = FontWeight.SemiBold,
        fontSize = 32.sp,
        lineHeight = 36.sp,
        letterSpacing = (-1.1).sp,
        color = CamDeskColors.TextPrimary,
    ),
    headlineSmall = TextStyle(
        fontWeight = FontWeight.SemiBold,
        fontSize = 21.sp,
        lineHeight = 26.sp,
        letterSpacing = (-0.5).sp,
        color = CamDeskColors.TextPrimary,
    ),
    titleMedium = TextStyle(
        fontWeight = FontWeight.SemiBold,
        fontSize = 15.sp,
        lineHeight = 20.sp,
        letterSpacing = (-0.2).sp,
        color = CamDeskColors.TextPrimary,
    ),
    bodyMedium = TextStyle(
        fontWeight = FontWeight.Normal,
        fontSize = 13.5.sp,
        lineHeight = 20.sp,
        color = CamDeskColors.TextSecondary,
    ),
    labelMedium = TextStyle(
        fontWeight = FontWeight.SemiBold,
        fontSize = 11.sp,
        lineHeight = 14.sp,
        letterSpacing = 0.6.sp,
        color = CamDeskColors.TextMuted,
    ),
    labelSmall = TextStyle(
        fontFamily = FontFamily.Monospace,
        fontWeight = FontWeight.Medium,
        fontSize = 10.sp,
        lineHeight = 13.sp,
        color = CamDeskColors.TextSecondary,
    ),
)

@Composable
fun CamDeskTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = CamDeskDarkScheme,
        typography = CamDeskTypography,
        content = content,
    )
}

