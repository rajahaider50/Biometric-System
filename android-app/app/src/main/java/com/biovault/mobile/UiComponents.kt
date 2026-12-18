package com.biovault.mobile

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

val BrandTeal = Color(0xFF0E5A6E)
val BrandDeep = Color(0xFF082631)
val BrandCyan = Color(0xFF22B3BF)
val BrandCyanSoft = Color(0xFFE6F6F8)
val BrandOrange = Color(0xFFF47B4C)
val SurfaceCanvas = Color(0xFFF2F6F8)
val SurfaceField = Color(0xFFF5F8FA)
val BorderHairline = Color(0xFFDCE5EA)
val InkPrimary = Color(0xFF0B2E3A)
val InkMuted = Color(0xFF5B7280)
val SignalGreen = Color(0xFF1E9E6A)
val SignalAmber = Color(0xFFD98E04)
val SignalRed = Color(0xFFD93F3F)

@Composable
fun BioVaultLogoBadge(size: Dp = 36.dp) {
    Image(
        painter = painterResource(id = R.drawable.ic_biovault_logo),
        contentDescription = "BioVault Logo",
        modifier = Modifier
            .size(size)
            .clip(RoundedCornerShape(10.dp))
            .border(1.dp, BrandTeal.copy(alpha = 0.25f), RoundedCornerShape(10.dp))
    )
}

@Composable
fun BioCard(
    modifier: Modifier = Modifier,
    content: @Composable ColumnScope.() -> Unit
) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(20.dp),
        color = Color.White,
        tonalElevation = 0.dp,
        shadowElevation = 2.dp,
        border = androidx.compose.foundation.BorderStroke(1.dp, BorderHairline)
    ) {
        Column(
            modifier = Modifier.padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
            content = content
        )
    }
}

@Composable
fun BioField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    leadingIcon: ImageVector,
    modifier: Modifier = Modifier,
    required: Boolean = false,
    isPassword: Boolean = false,
    keyboardType: KeyboardType = KeyboardType.Text,
    mono: Boolean = false
) {
    var focused by remember { mutableStateOf(false) }
    var reveal by remember { mutableStateOf(false) }

    val borderColor by animateColorAsState(
        targetValue = if (focused) BrandCyan else BorderHairline,
        animationSpec = tween(160),
        label = "field_border"
    )
    val bgColor by animateColorAsState(
        targetValue = if (focused) Color.White else SurfaceField,
        animationSpec = tween(160),
        label = "field_bg"
    )

    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                text = label,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = InkPrimary
            )
            if (required) {
                Text(" *", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = BrandOrange)
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(52.dp)
                .clip(RoundedCornerShape(14.dp))
                .background(bgColor)
                .border(if (focused) 1.8.dp else 1.2.dp, borderColor, RoundedCornerShape(14.dp))
                .padding(horizontal = 14.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                imageVector = leadingIcon,
                contentDescription = null,
                tint = if (focused) BrandTeal else InkMuted,
                modifier = Modifier.size(18.dp)
            )
            Spacer(Modifier.width(10.dp))

            Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                if (value.isEmpty()) {
                    Text(
                        text = placeholder,
                        fontSize = 14.sp,
                        color = Color(0xFF94A5B0),
                        fontFamily = if (mono) FontFamily.Monospace else FontFamily.Default
                    )
                }
                BasicTextField(
                    value = value,
                    onValueChange = onValueChange,
                    singleLine = true,
                    textStyle = TextStyle(
                        fontSize = 14.sp,
                        color = InkPrimary,
                        fontWeight = FontWeight.Medium,
                        fontFamily = if (mono) FontFamily.Monospace else FontFamily.Default
                    ),
                    keyboardOptions = KeyboardOptions(keyboardType = keyboardType),
                    visualTransformation = if (isPassword && !reveal) {
                        PasswordVisualTransformation()
                    } else {
                        VisualTransformation.None
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .onFocusChanged { focused = it.isFocused }
                )
            }

            if (isPassword) {
                IconButton(
                    onClick = { reveal = !reveal },
                    modifier = Modifier.size(32.dp)
                ) {
                    Icon(
                        imageVector = if (reveal) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                        contentDescription = if (reveal) "Hide" else "Show",
                        tint = InkMuted,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }
        }
    }
}

@Composable
fun BioPinCells(
    label: String,
    pin: String,
    onPinChange: (String) -> Unit,
    required: Boolean = true
) {
    var reveal by remember { mutableStateOf(false) }
    var focused by remember { mutableStateOf(false) }

    Column(modifier = Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row {
                Text(label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = InkPrimary)
                if (required) Text(" *", fontSize = 12.sp, fontWeight = FontWeight.Bold, color = BrandOrange)
            }
            Text(
                text = if (reveal) "Hide PIN" else "Show PIN",
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                color = BrandTeal,
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .clickable { reveal = !reveal }
                    .padding(horizontal = 6.dp, vertical = 2.dp)
            )
        }

        Box(modifier = Modifier.fillMaxWidth()) {
            BasicTextField(
                value = pin,
                onValueChange = { raw ->
                    onPinChange(raw.filter(Char::isDigit).take(6))
                },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                textStyle = TextStyle(color = Color.Transparent, fontSize = 1.sp),
                decorationBox = {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        for (i in 0 until 6) {
                            val ch = pin.getOrNull(i)
                            val isActiveCell = focused && (pin.length == i || (pin.length == 6 && i == 5))
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .height(52.dp)
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(
                                        when {
                                            ch != null -> BrandCyanSoft.copy(alpha = 0.72f)
                                            isActiveCell -> Color.White
                                            else -> SurfaceField
                                        }
                                    )
                                    .border(
                                        width = if (isActiveCell) 2.dp else 1.2.dp,
                                        color = when {
                                            isActiveCell -> BrandCyan
                                            ch != null -> BrandTeal.copy(alpha = 0.55f)
                                            else -> BorderHairline
                                        },
                                        shape = RoundedCornerShape(14.dp)
                                    ),
                                contentAlignment = Alignment.Center
                            ) {
                                if (ch != null) {
                                    if (reveal) {
                                        Text(
                                            text = ch.toString(),
                                            fontSize = 18.sp,
                                            fontWeight = FontWeight.Bold,
                                            fontFamily = FontFamily.Monospace,
                                            color = InkPrimary
                                        )
                                    } else {
                                        Box(
                                            modifier = Modifier
                                                .size(10.dp)
                                                .clip(CircleShape)
                                                .background(InkPrimary)
                                        )
                                    }
                                }
                            }
                        }
                    }
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .onFocusChanged { focused = it.isFocused }
            )
        }
    }
}

@Composable
fun BioPrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    containerColor: Color = BrandOrange,
    enabled: Boolean = true
) {
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier
            .fillMaxWidth()
            .height(52.dp),
        shape = RoundedCornerShape(14.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = containerColor,
            contentColor = Color.White,
            disabledContainerColor = containerColor.copy(alpha = 0.5f)
        ),
        elevation = ButtonDefaults.buttonElevation(defaultElevation = 2.dp, pressedElevation = 0.dp)
    ) {
        Text(text, fontSize = 14.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
fun FaceOvalOverlay(
    detected: Boolean,
    completed: Boolean,
    modifier: Modifier = Modifier
) {
    val inf = rememberInfiniteTransition(label = "face_scan")
    val sweep by inf.animateFloat(
        initialValue = 0.2f,
        targetValue = 0.8f,
        animationSpec = infiniteRepeatable(
            animation = tween(1900, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "face_sweep"
    )

    Canvas(
        modifier = modifier.graphicsLayer(compositingStrategy = CompositingStrategy.Offscreen)
    ) {
        drawRect(color = Color(0x88061A22))
        val ovalW = size.width * 0.52f
        val ovalH = size.height * 0.72f
        val left = (size.width - ovalW) / 2f
        val top = (size.height - ovalH) / 2f

        drawOval(
            color = Color.Transparent,
            topLeft = Offset(left, top),
            size = Size(ovalW, ovalH),
            blendMode = BlendMode.Clear
        )

        val ringColor = when {
            completed -> SignalGreen
            detected -> BrandCyan
            else -> BrandOrange
        }

        drawOval(
            color = ringColor,
            topLeft = Offset(left, top),
            size = Size(ovalW, ovalH),
            style = Stroke(width = 6f)
        )

        if (!completed) {
            val y = size.height * sweep
            drawLine(
                color = BrandCyan.copy(alpha = 0.85f),
                start = Offset(left + 14f, y),
                end = Offset(left + ovalW - 14f, y),
                strokeWidth = 4f,
                cap = StrokeCap.Round
            )
        }
    }
}

/**
 * Easypaisa-style anatomical 4-Finger arched stencil / tilted Thumb guide overlay
 * with per-finger capsule illumination, corner brackets, and animated scan sweep.
 */
@Composable
fun EasypaisaFingerOverlay(
    slotName: String,
    slotAligned: List<Boolean>,
    lockedGreen: Boolean,
    modifier: Modifier = Modifier
) {
    val isThumb = slotName.contains("Thumb", ignoreCase = true)
    val isLeft = slotName.contains("left", ignoreCase = true)
    val inf = rememberInfiniteTransition(label = "finger_scan")
    val sweep by inf.animateFloat(
        initialValue = 0.16f,
        targetValue = 0.84f,
        animationSpec = infiniteRepeatable(
            animation = tween(1750, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "finger_sweep"
    )

    Canvas(modifier = modifier) {
        drawRect(color = Color(0x6E061A22))
        val w = size.width
        val h = size.height

        // Corner L-brackets
        val bracketColor = if (lockedGreen) SignalGreen else BrandCyan
        val pad = w * 0.08f
        val bLen = w * 0.08f
        val bStroke = 7f
        // Top-Left
        drawLine(bracketColor, Offset(pad, pad), Offset(pad + bLen, pad), bStroke, StrokeCap.Round)
        drawLine(bracketColor, Offset(pad, pad), Offset(pad, pad + bLen), bStroke, StrokeCap.Round)
        // Top-Right
        drawLine(bracketColor, Offset(w - pad, pad), Offset(w - pad - bLen, pad), bStroke, StrokeCap.Round)
        drawLine(bracketColor, Offset(w - pad, pad), Offset(w - pad, pad + bLen), bStroke, StrokeCap.Round)
        // Bottom-Left
        drawLine(bracketColor, Offset(pad, h - pad), Offset(pad + bLen, h - pad), bStroke, StrokeCap.Round)
        drawLine(bracketColor, Offset(pad, h - pad), Offset(pad, h - pad - bLen), bStroke, StrokeCap.Round)
        // Bottom-Right
        drawLine(bracketColor, Offset(w - pad, h - pad), Offset(w - pad - bLen, h - pad), bStroke, StrokeCap.Round)
        drawLine(bracketColor, Offset(w - pad, h - pad), Offset(w - pad, h - pad - bLen), bStroke, StrokeCap.Round)

        if (isThumb) {
            val active = lockedGreen || slotAligned.firstOrNull() == true
            val strokeCol = if (active) SignalGreen else Color.White
            val angle = if (isLeft) -14f else 14f
            val tw = w * 0.27f
            val th = h * 0.60f
            val tl = (w - tw) / 2f
            val tt = h * 0.20f

            rotate(degrees = angle, pivot = Offset(w / 2f, h / 2f)) {
                drawRoundRect(
                    color = if (active) SignalGreen.copy(alpha = 0.20f) else Color.White.copy(alpha = 0.08f),
                    topLeft = Offset(tl, tt),
                    size = Size(tw, th),
                    cornerRadius = CornerRadius(tw / 2f, tw / 2f)
                )
                drawRoundRect(
                    color = strokeCol,
                    topLeft = Offset(tl, tt),
                    size = Size(tw, th),
                    cornerRadius = CornerRadius(tw / 2f, tw / 2f),
                    style = Stroke(width = 6f)
                )
                // Fingertip whorl ridge arc
                drawArc(
                    color = if (active) SignalGreen else BrandCyan,
                    startAngle = 200f,
                    sweepAngle = 140f,
                    useCenter = false,
                    topLeft = Offset(tl + tw * 0.22f, tt + th * 0.12f),
                    size = Size(tw * 0.56f, th * 0.22f),
                    style = Stroke(width = 4f, cap = StrokeCap.Round)
                )
            }
        } else {
            // Mirror horizontally when Left Hand 4 fingers are scanned
            val mirrorScaleX = if (isLeft) -1f else 1f
            scale(scaleX = mirrorScaleX, scaleY = 1f, pivot = Offset(w / 2f, h / 2f)) {
                val capsules = listOf(
                    listOf(0.22f, 0.22f, 0.11f, 0.46f), // Little/Index staggered
                    listOf(0.36f, 0.13f, 0.115f, 0.55f),
                    listOf(0.50f, 0.16f, 0.115f, 0.52f),
                    listOf(0.64f, 0.26f, 0.105f, 0.42f)
                )
                capsules.forEachIndexed { idx, c ->
                    val fx = w * c[0]
                    val fy = h * c[1]
                    val fw = w * c[2]
                    val fh = h * c[3]
                    val active = lockedGreen || slotAligned.getOrElse(idx) { false }
                    val strokeCol = if (active) SignalGreen else Color.White

                    drawRoundRect(
                        color = if (active) SignalGreen.copy(alpha = 0.22f) else Color.White.copy(alpha = 0.08f),
                        topLeft = Offset(fx, fy),
                        size = Size(fw, fh),
                        cornerRadius = CornerRadius(fw / 2f, fw / 2f)
                    )
                    drawRoundRect(
                        color = strokeCol,
                        topLeft = Offset(fx, fy),
                        size = Size(fw, fh),
                        cornerRadius = CornerRadius(fw / 2f, fw / 2f),
                        style = Stroke(width = 5f)
                    )
                    // Fingertip curve ridge
                    drawArc(
                        color = if (active) SignalGreen else BrandCyan,
                        startAngle = 200f,
                        sweepAngle = 140f,
                        useCenter = false,
                        topLeft = Offset(fx + fw * 0.2f, fy + fh * 0.08f),
                        size = Size(fw * 0.6f, fh * 0.16f),
                        style = Stroke(width = 3.5f, cap = StrokeCap.Round)
                    )
                    // Knuckle crease guide
                    drawLine(
                        color = Color.White.copy(alpha = 0.35f),
                        start = Offset(fx + fw * 0.2f, fy + fh * 0.54f),
                        end = Offset(fx + fw * 0.8f, fy + fh * 0.54f),
                        strokeWidth = 2.5f
                    )
                }

                // Curved Palm Arch under 4 fingers
                val palmPath = Path().apply {
                    moveTo(w * 0.22f, h * 0.74f)
                    quadraticBezierTo(w * 0.50f, h * 0.66f, w * 0.74f, h * 0.75f)
                    lineTo(w * 0.70f, h * 0.90f)
                    quadraticBezierTo(w * 0.50f, h * 0.94f, w * 0.26f, h * 0.90f)
                    close()
                }
                drawPath(
                    path = palmPath,
                    color = Color.White.copy(alpha = 0.06f)
                )
                drawPath(
                    path = palmPath,
                    color = if (lockedGreen) SignalGreen else Color.White.copy(alpha = 0.65f),
                    style = Stroke(width = 4f)
                )
            }
        }

        // Laser Scan Beam
        val ly = h * sweep
        drawLine(
            brush = Brush.horizontalGradient(
                colors = listOf(Color.Transparent, bracketColor, Color.Transparent),
                startX = w * 0.12f,
                endX = w * 0.88f
            ),
            start = Offset(w * 0.12f, ly),
            end = Offset(w * 0.88f, ly),
            strokeWidth = 5f,
            cap = StrokeCap.Round
        )
    }
}

@Composable
fun VerticalCalibrationGauge(
    offset: Double,
    displayText: String,
    lockedGreen: Boolean,
    tooClose: Boolean,
    modifier: Modifier = Modifier
) {
    // offset -1.0 (bottom, - FAR) .. 0.0 (center green lock) .. +1.0 (top, + CLOSE)
    val normFrac = ((offset + 1.0) / 2.0).toFloat().coerceIn(0.05f, 0.95f)
    val animatedFrac by animateFloatAsState(targetValue = normFrac, animationSpec = tween(140), label = "gauge")

    Column(
        modifier = modifier
            .width(86.dp)
            .clip(RoundedCornerShape(18.dp))
            .background(Color.White)
            .border(1.dp, BorderHairline, RoundedCornerShape(18.dp))
            .padding(vertical = 12.dp, horizontal = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Text("+ CLOSE", color = SignalRed, fontWeight = FontWeight.Bold, fontSize = 10.sp)

        Box(
            modifier = Modifier
                .width(24.dp)
                .height(176.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(Color(0xFFE4ECF0)),
            contentAlignment = Alignment.Center
        ) {
            // Center Green Sweet-Spot Target Band
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(30.dp)
                    .background(SignalGreen.copy(alpha = 0.25f))
                    .border(1.dp, SignalGreen)
            )
            // Moving Bead
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(vertical = 6.dp)
            ) {
                Box(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .offset(y = (-(animatedFrac * 144f)).dp)
                        .size(18.dp)
                        .clip(CircleShape)
                        .background(
                            when {
                                lockedGreen -> SignalGreen
                                tooClose -> SignalRed
                                else -> BrandOrange
                            }
                        )
                        .border(2.dp, Color.White, CircleShape)
                )
            }
        }

        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text("- FAR", color = SignalAmber, fontWeight = FontWeight.Bold, fontSize = 10.sp)
            Spacer(Modifier.height(6.dp))
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (lockedGreen) Color(0xFFE8F8F0) else SurfaceField)
                    .border(
                        1.dp,
                        if (lockedGreen) SignalGreen.copy(alpha = 0.45f) else BorderHairline,
                        RoundedCornerShape(10.dp)
                    )
                    .padding(horizontal = 8.dp, vertical = 4.dp)
            ) {
                Text(
                    text = displayText,
                    color = if (lockedGreen) SignalGreen else InkPrimary,
                    fontWeight = FontWeight.Bold,
                    fontFamily = FontFamily.Monospace,
                    fontSize = 14.sp
                )
            }
        }
    }
}
