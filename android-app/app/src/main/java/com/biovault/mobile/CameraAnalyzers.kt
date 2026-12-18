package com.biovault.mobile

import android.annotation.SuppressLint
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.face.FaceDetection
import com.google.mlkit.vision.face.FaceDetectorOptions
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.sqrt

data class FaceFrameState(
    val detected: Boolean,
    val yaw: Float,
    val pitch: Float,
    val blinkClosed: Boolean,
    val sharpness: Double,
    val embedding: List<Double>
)

data class FingerDistanceState(
    val offset: Double,
    val displayText: String,
    val lockedGreen: Boolean,
    val tooClose: Boolean,
    val tooFar: Boolean,
    val noHand: Boolean,
    val blurry: Boolean,
    val slotAligned: List<Boolean>,
    val embedding: List<Double>
)

private data class NormSlot(val x: Double, val y: Double, val w: Double, val h: Double)

private data class RegionMetrics(
    val embedding: List<Double>,
    val sharpness: Double,
    val roiCoverage: Double,
    val outerCoverage: Double,
    val slotAligned: List<Boolean>,
    val avgSlotFill: Double
)

private fun mapPortraitToSensor(
    nx: Double,
    ny: Double,
    rotationDegrees: Int
): Pair<Double, Double> {
    return when (((rotationDegrees % 360) + 360) % 360) {
        90 -> Pair(ny, 1.0 - nx)
        180 -> Pair(1.0 - nx, 1.0 - ny)
        270 -> Pair(1.0 - ny, nx)
        else -> Pair(nx, ny)
    }
}

private fun analyzeYuvForBiometrics(
    image: ImageProxy,
    slots: List<NormSlot>,
    isLeft: Boolean = false
): RegionMetrics {
    val planes = image.planes
    val yPlane = planes[0]
    val uPlane = planes.getOrNull(1)
    val vPlane = planes.getOrNull(2)

    val yBuf = yPlane.buffer
    val yRowStride = yPlane.rowStride
    val yPixStride = yPlane.pixelStride

    val uBuf = uPlane?.buffer
    val vBuf = vPlane?.buffer
    val uRowStride = uPlane?.rowStride ?: 0
    val uPixStride = uPlane?.pixelStride ?: 1
    val vRowStride = vPlane?.rowStride ?: 0
    val vPixStride = vPlane?.pixelStride ?: 1

    val width = image.width
    val height = image.height
    val rot = image.imageInfo.rotationDegrees

    fun readY(px: Int, py: Int): Int {
        val idx = py * yRowStride + px * yPixStride
        return if (idx in 0 until yBuf.limit()) (yBuf.get(idx).toInt() and 0xFF) else 0
    }

    fun readCb(px: Int, py: Int): Int {
        if (uBuf == null) return 128
        val idx = (py / 2) * uRowStride + (px / 2) * uPixStride
        return if (idx in 0 until uBuf.limit()) (uBuf.get(idx).toInt() and 0xFF) else 128
    }

    fun readCr(px: Int, py: Int): Int {
        if (vBuf == null) return 128
        val idx = (py / 2) * vRowStride + (px / 2) * vPixStride
        return if (idx in 0 until vBuf.limit()) (vBuf.get(idx).toInt() and 0xFF) else 128
    }

    fun sampleSensorCoords(nxPortrait: Double, nyPortrait: Double): Pair<Int, Int> {
        val (sxNorm, syNorm) = mapPortraitToSensor(
            nxPortrait.coerceIn(0.0, 0.999),
            nyPortrait.coerceIn(0.0, 0.999),
            rot
        )
        val px = (sxNorm * (width - 1)).toInt().coerceIn(0, width - 1)
        val py = (syNorm * (height - 1)).toInt().coerceIn(0, height - 1)
        return Pair(px, py)
    }

    // Estimate border ambient luminance to handle bright LED torch reflection cleanly
    var borderSum = 0.0
    var borderCnt = 0
    val stepBorder = max(8, width / 24)
    for (x in 0 until width step stepBorder) {
        borderSum += readY(x, 4)
        borderSum += readY(x, height - 5)
        borderCnt += 2
    }
    val borderLuma = if (borderCnt > 0) borderSum / borderCnt else 90.0

    fun isForeground(px: Int, py: Int): Boolean {
        val y = readY(px, py)
        val cb = readCb(px, py)
        val cr = readCr(px, py)
        val ycbcrSkin = y > 42 && cr in 131..182 && cb in 74..132
        val flashLit = y > max(155.0, borderLuma + 28.0) && cr >= cb - 6
        return ycbcrSkin || flashLit
    }

    // 1. Measure outer frame foreground ratio (captures "too close" overflow)
    var outerFg = 0
    var outerSamples = 0
    val outerStepX = max(4, width / 45)
    val outerStepY = max(4, height / 36)
    for (y in (height * 0.05).toInt() until (height * 0.95).toInt() step outerStepY) {
        for (x in (width * 0.05).toInt() until (width * 0.95).toInt() step outerStepX) {
            if (isForeground(x, y)) outerFg += 1
            outerSamples += 1
        }
    }
    val outerCoverage = outerFg.toDouble() / outerSamples.coerceAtLeast(1)

    // 2. Measure center ROI texture (8x8 portrait luma grid), sharpness & foreground ratio
    val grid = DoubleArray(64)
    val counts = IntArray(64)
    var edgeSum = 0.0
    var roiSamples = 0
    var roiFg = 0

    for (gy in 0 until 24) {
        val ny = 0.12 + (gy.toDouble() / 24.0) * 0.76
        val cellY = (gy * 8) / 24
        for (gx in 0 until 24) {
            val nx = 0.16 + (gx.toDouble() / 24.0) * 0.68
            val cellX = (gx * 8) / 24
            val (px, py) = sampleSensorCoords(nx, ny)
            val (pxNext, pyNext) = sampleSensorCoords(nx + 0.025, ny)
            val luma = readY(px, py).toDouble()
            val nextLuma = readY(pxNext, pyNext).toDouble()
            val cell = cellY * 8 + cellX
            grid[cell] += luma
            counts[cell] += 1
            edgeSum += abs(luma - nextLuma)
            if (isForeground(px, py)) roiFg += 1
            roiSamples += 1
        }
    }

    val means = DoubleArray(64) { i -> if (counts[i] > 0) grid[i] / counts[i] else 0.0 }
    val avg = means.average()
    var sumSq = 0.0
    for (i in 0 until 64) {
        means[i] -= avg
        sumSq += means[i] * means[i]
    }
    val mag = sqrt(sumSq).takeIf { it > 0.0 } ?: 1.0
    val normalized = means.map { it / mag }
    val sharpness = ((edgeSum / roiSamples.coerceAtLeast(1)) / 22.0).coerceIn(0.0, 1.0)
    val roiCoverage = roiFg.toDouble() / roiSamples.coerceAtLeast(1)

    // 3. Measure per-finger slot coverage in portrait display space matching Easypaisa-style capsules
    val slotFills = slots.map { rawSlot ->
        val slotX = if (isLeft) (1.0 - rawSlot.x - rawSlot.w) else rawSlot.x
        var hits = 0
        var total = 0
        for (syStep in 0 until 6) {
            val ny = rawSlot.y + ((syStep + 0.5) / 6.0) * rawSlot.h
            for (sxStep in 0 until 5) {
                val nx = slotX + ((sxStep + 0.5) / 5.0) * rawSlot.w
                val (px, py) = sampleSensorCoords(nx, ny)
                if (isForeground(px, py)) hits += 1
                total += 1
            }
        }
        hits.toDouble() / total.coerceAtLeast(1)
    }

    val slotAligned = slotFills.map { it >= 0.34 }
    val avgSlotFill = if (slotFills.isNotEmpty()) slotFills.average() else roiCoverage

    return RegionMetrics(
        embedding = normalized,
        sharpness = sharpness,
        roiCoverage = roiCoverage,
        outerCoverage = outerCoverage,
        slotAligned = slotAligned,
        avgSlotFill = avgSlotFill
    )
}

class FaceLivenessAnalyzer(
    private val onResult: (FaceFrameState) -> Unit
) : ImageAnalysis.Analyzer {

    private val detector = FaceDetection.getClient(
        FaceDetectorOptions.Builder()
            .setPerformanceMode(FaceDetectorOptions.PERFORMANCE_MODE_FAST)
            .setClassificationMode(FaceDetectorOptions.CLASSIFICATION_MODE_ALL)
            .build()
    )

    @SuppressLint("UnsafeOptInUsageError")
    override fun analyze(imageProxy: ImageProxy) {
        val mediaImage = imageProxy.image ?: run {
            imageProxy.close()
            return
        }
        val metrics = analyzeYuvForBiometrics(imageProxy, emptyList())
        val input = InputImage.fromMediaImage(mediaImage, imageProxy.imageInfo.rotationDegrees)
        detector.process(input)
            .addOnSuccessListener { faces ->
                val f = faces.firstOrNull()
                if (f == null) {
                    onResult(FaceFrameState(false, 0f, 0f, false, 0.0, emptyList()))
                } else {
                    val leftOpen = f.leftEyeOpenProbability ?: 1f
                    val rightOpen = f.rightEyeOpenProbability ?: 1f
                    val blinkClosed = leftOpen < 0.35f && rightOpen < 0.35f
                    onResult(
                        FaceFrameState(
                            detected = true,
                            yaw = f.headEulerAngleY,
                            pitch = f.headEulerAngleX,
                            blinkClosed = blinkClosed,
                            sharpness = metrics.sharpness,
                            embedding = metrics.embedding
                        )
                    )
                }
            }
            .addOnCompleteListener {
                imageProxy.close()
            }
    }
}

class FingerDistanceAnalyzer(
    private val isThumb: Boolean,
    private val isLeft: Boolean = false,
    private val onResult: (FingerDistanceState) -> Unit
) : ImageAnalysis.Analyzer {

    private val fingerSlots = if (isThumb) {
        listOf(NormSlot(0.37, 0.22, 0.26, 0.56))
    } else {
        listOf(
            NormSlot(0.22, 0.22, 0.11, 0.46),
            NormSlot(0.36, 0.13, 0.115, 0.55),
            NormSlot(0.50, 0.16, 0.115, 0.52),
            NormSlot(0.64, 0.26, 0.105, 0.42)
        )
    }

    override fun analyze(imageProxy: ImageProxy) {
        val m = analyzeYuvForBiometrics(imageProxy, fingerSlots, isLeft = isLeft)
        val alignedCount = m.slotAligned.count { it }
        val combinedSpan = if (alignedCount == 0 && m.outerCoverage < 0.14) {
            0.0
        } else {
            m.roiCoverage * 0.45 + m.avgSlotFill * 0.35 + m.outerCoverage * 0.25
        }

        val targetSpan = if (isThumb) 0.52 else 0.55

        if (combinedSpan <= 0.12) {
            onResult(
                FingerDistanceState(
                    offset = 0.0,
                    displayText = "--",
                    lockedGreen = false,
                    tooClose = false,
                    tooFar = false,
                    noHand = true,
                    blurry = false,
                    slotAligned = m.slotAligned,
                    embedding = m.embedding
                )
            )
            imageProxy.close()
            return
        }

        val rawOffset = (combinedSpan - targetSpan) / targetSpan
        val clamped = rawOffset.coerceIn(-1.0, 1.0)
        val inCenterBand = abs(clamped) <= 0.11
        val blurry = inCenterBand && m.sharpness < 0.18
        val locked = inCenterBand && !blurry
        val tooClose = clamped > 0.11
        val tooFar = clamped < -0.11

        val display = when {
            locked -> "0.00"
            clamped >= 0 -> String.format("+%.2f", clamped)
            else -> String.format("%.2f", clamped)
        }

        onResult(
            FingerDistanceState(
                offset = clamped,
                displayText = display,
                lockedGreen = locked,
                tooClose = tooClose,
                tooFar = tooFar,
                noHand = false,
                blurry = blurry,
                slotAligned = m.slotAligned,
                embedding = m.embedding
            )
        )
        imageProxy.close()
    }
}
