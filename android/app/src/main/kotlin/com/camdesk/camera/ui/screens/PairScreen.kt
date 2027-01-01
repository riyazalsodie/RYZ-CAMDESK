package com.camdesk.camera.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.QrCodeScanner
import androidx.compose.material.icons.rounded.Usb
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.camdesk.camera.camera.StreamUiState
import com.camdesk.camera.protocol.PairingTarget
import com.camdesk.camera.protocol.PairingUrlParser
import com.camdesk.camera.ui.components.CamDeskLogo
import com.camdesk.camera.ui.theme.CamDeskColors

@Composable
fun PairScreen(
    uiState: StreamUiState,
    onScanQrClick: () -> Unit,
    onConnectTarget: (PairingTarget) -> Unit,
    onDismissError: () -> Unit,
    onForgetRecent: () -> Unit,
) {
    val last = uiState.lastTarget
    var showManual by remember { mutableStateOf(false) }
    var host by remember(last?.host) { mutableStateOf(last?.host ?: "") }
    var port by remember(last?.port) { mutableStateOf((last?.port ?: PairingUrlParser.DEFAULT_HTTP_PORT).toString()) }
    var token by remember(last?.token) { mutableStateOf(last?.token ?: "") }
    var localError by remember { mutableStateOf<String?>(null) }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.radialGradient(
                    colors = listOf(Color(0x284ED676), Color(0x0D142018), CamDeskColors.Background),
                    radius = 950f,
                ),
            ),
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp, vertical = 20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            // Top Brand
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                CamDeskLogo(size = 36.dp)
                Text(
                    text = "CamDesk",
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = (-0.4).sp,
                    color = CamDeskColors.TextPrimary,
                )
            }

            Spacer(Modifier.height(52.dp))

            // Simple, friendly Hero
            Box(
                modifier = Modifier
                    .size(86.dp)
                    .clip(RoundedCornerShape(26.dp))
                    .background(CamDeskColors.GreenDim)
                    .border(1.dp, CamDeskColors.GreenBorder, RoundedCornerShape(26.dp)),
                contentAlignment = Alignment.Center,
            ) {
                CamDeskLogo(size = 54.dp, showContainer = false)
            }

            Spacer(Modifier.height(22.dp))

            Text(
                text = "Use your phone as a\nPC webcam",
                fontSize = 30.sp,
                lineHeight = 36.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = (-0.9).sp,
                color = CamDeskColors.TextPrimary,
                textAlign = TextAlign.Center,
            )

            Spacer(Modifier.height(10.dp))

            Text(
                text = "Open CamDesk on your PC, click Pair phone,\nand scan the QR code on your screen.",
                fontSize = 14.5.sp,
                lineHeight = 22.sp,
                color = CamDeskColors.TextSecondary,
                textAlign = TextAlign.Center,
            )

            Spacer(Modifier.height(26.dp))

            // Error notice
            val displayError = uiState.errorMessage ?: localError
            if (!displayError.isNullOrBlank()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 14.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(CamDeskColors.RedDim)
                        .border(1.dp, CamDeskColors.Red.copy(alpha = 0.35f), RoundedCornerShape(16.dp))
                        .padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Text(
                        text = displayError,
                        color = Color(0xFFFECDD3),
                        fontSize = 13.sp,
                        lineHeight = 18.sp,
                        modifier = Modifier.weight(1f),
                    )
                    Icon(
                        imageVector = Icons.Rounded.Close,
                        contentDescription = "Dismiss",
                        tint = CamDeskColors.Red,
                        modifier = Modifier
                            .size(18.dp)
                            .clickable {
                                localError = null
                                onDismissError()
                            },
                    )
                }
            }

            // Primary CTA
            Button(
                onClick = {
                    localError = null
                    onDismissError()
                    onScanQrClick()
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(58.dp),
                shape = RoundedCornerShape(18.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = CamDeskColors.Green,
                    contentColor = CamDeskColors.GreenInk,
                ),
                contentPadding = PaddingValues(horizontal = 20.dp),
            ) {
                Icon(Icons.Rounded.QrCodeScanner, contentDescription = null, modifier = Modifier.size(22.dp))
                Spacer(Modifier.width(10.dp))
                Text("Scan QR Code", fontSize = 16.5.sp, fontWeight = FontWeight.Bold)
            }

            // 1-tap reconnect card
            if (last != null) {
                Spacer(Modifier.height(12.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(18.dp))
                        .background(CamDeskColors.Panel)
                        .border(1.dp, CamDeskColors.BorderStrong, RoundedCornerShape(18.dp))
                        .clickable {
                            localError = null
                            onConnectTarget(last)
                        }
                        .padding(horizontal = 14.dp, vertical = 13.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(38.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(CamDeskColors.GreenDim),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(Icons.Rounded.History, contentDescription = null, tint = CamDeskColors.Green, modifier = Modifier.size(20.dp))
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Reconnect to last PC",
                            color = CamDeskColors.TextPrimary,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Text(
                            text = "${last.host} · Code ${last.token}",
                            color = CamDeskColors.TextMuted,
                            fontSize = 12.sp,
                            fontFamily = FontFamily.Monospace,
                        )
                    }
                    Text(
                        text = "Remove",
                        color = CamDeskColors.TextMuted,
                        fontSize = 12.sp,
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .clickable { onForgetRecent() }
                            .padding(horizontal = 8.dp, vertical = 6.dp),
                    )
                }
            }

            Spacer(Modifier.height(18.dp))

            // Collapsible manual connection
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(999.dp))
                    .clickable { showManual = !showManual }
                    .padding(horizontal = 14.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text(
                    text = "Connect manually instead",
                    color = CamDeskColors.TextSecondary,
                    fontSize = 13.5.sp,
                    fontWeight = FontWeight.Medium,
                )
                Icon(
                    imageVector = if (showManual) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                    contentDescription = null,
                    tint = CamDeskColors.TextMuted,
                    modifier = Modifier.size(18.dp),
                )
            }

            AnimatedVisibility(visible = showManual) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 10.dp)
                        .clip(RoundedCornerShape(22.dp))
                        .background(CamDeskColors.Panel)
                        .border(1.dp, CamDeskColors.Border, RoundedCornerShape(22.dp))
                        .padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        OutlinedTextField(
                            value = host,
                            onValueChange = { host = it },
                            label = { Text("PC IP address", fontSize = 12.sp) },
                            placeholder = { Text("192.168.1.10", fontSize = 13.sp, color = CamDeskColors.TextMuted) },
                            singleLine = true,
                            modifier = Modifier.weight(1.75f),
                            shape = RoundedCornerShape(14.dp),
                            colors = textFieldColors(),
                        )
                        OutlinedTextField(
                            value = port,
                            onValueChange = { port = it.filter { ch -> ch.isDigit() }.take(5) },
                            label = { Text("Port", fontSize = 12.sp) },
                            placeholder = { Text("4747", fontSize = 13.sp) },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            modifier = Modifier.weight(0.85f),
                            shape = RoundedCornerShape(14.dp),
                            colors = textFieldColors(),
                        )
                    }

                    OutlinedTextField(
                        value = token,
                        onValueChange = { token = it.uppercase().take(12) },
                        label = { Text("Pairing code (6 letters)", fontSize = 12.sp) },
                        placeholder = { Text("ABCDEF", fontSize = 13.sp, color = CamDeskColors.TextMuted) },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        colors = textFieldColors(),
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        OutlinedButton(
                            onClick = {
                                host = "127.0.0.1"
                                port = "4747"
                            },
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.dp, CamDeskColors.BorderStrong),
                            modifier = Modifier.height(48.dp),
                        ) {
                            Icon(Icons.Rounded.Usb, contentDescription = null, tint = CamDeskColors.Lime, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(5.dp))
                            Text("USB", color = CamDeskColors.TextPrimary, fontSize = 13.5.sp)
                        }

                        Button(
                            onClick = {
                                val parsed = PairingUrlParser.fromManual(host, port, token)
                                if (parsed == null) {
                                    localError = "Enter your PC's IP address and the 6-character code from CamDesk."
                                } else {
                                    localError = null
                                    onDismissError()
                                    onConnectTarget(parsed)
                                }
                            },
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp),
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color(0xFF16241B),
                                contentColor = CamDeskColors.Green,
                            ),
                            border = BorderStroke(1.dp, CamDeskColors.GreenBorder),
                        ) {
                            Text("Connect", fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }

            Spacer(Modifier.height(28.dp))

            Text(
                text = "Same Wi-Fi or USB · No account · No cloud",
                color = CamDeskColors.TextMuted,
                fontSize = 12.sp,
                textAlign = TextAlign.Center,
            )
        }
    }
}

@Composable
private fun textFieldColors() = OutlinedTextFieldDefaults.colors(
    focusedBorderColor = CamDeskColors.Green,
    unfocusedBorderColor = CamDeskColors.BorderStrong,
    focusedLabelColor = CamDeskColors.Green,
    unfocusedLabelColor = CamDeskColors.TextMuted,
    focusedTextColor = CamDeskColors.TextPrimary,
    unfocusedTextColor = CamDeskColors.TextPrimary,
    cursorColor = CamDeskColors.Green,
    focusedContainerColor = Color(0xFF060A08),
    unfocusedContainerColor = Color(0xFF060A08),
)
