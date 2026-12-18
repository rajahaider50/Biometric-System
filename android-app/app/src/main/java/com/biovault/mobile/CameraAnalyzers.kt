package com.biovault.mobile

import android.annotation.SuppressLint
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.face.FaceDetection
import com.google.mlkit.vision.face.FaceDetectorOptions
import kotlin.math.abs
import kotlin.math.sqrt

data class FaceFrameState(
    val detected: Boolean,
    val yaw: Float,
    val pitch: Float,
    val blinkClosed: Boolean,
    val embedding: List<Double>
)

data class FingerDistanceState(
    val offset: Double,
    val displayText: String,
    val lockedGreen: Boolean,
    val tooClose: Boolean,
    val tooFar: Boolean,
    val embedding: List<Double>
)

fun extractNormalizedGridEmbedding(image: ImageProxy): Pair<List<Double>, Double> {
    val plane = image.planes[0]
    val buffer = plane.buffer
    val width = image.width
    val height = image.height
    val rowStride = plane.rowStride

    val startX = (width * 0.25).toInt()
    val endX = (width * 0.75).toInt()
    val startY = (height * 0.2).toInt()
    val endY = (height * 0.8).toInt()

    val grid = DoubleArray(64)
    val counts = IntArray(64)
    var edgeSum = 0.0
    var samples = 0

    for (y in startY until endY step 4) {
        val gy = (((y - startY).toDouble() / (endY - startY)) * 8).toInt().coerceIn(0, 7)
        for (x in startX until endX step 4) {
            val gx = (((x - startX).toDouble() / (endX - startX)) * 8).toInt().coerceIn(0, 7)
            val idx = y * rowStride + x
            if (idx + 1 >= buffer.limit()) continue
            val luma = (buffer.get(idx).toInt() and 0xFF).toDouble()
            val nextLuma = (buffer.get(idx + 1).toInt() and 0xFF).toDouble()
            val cell = gy * 8 + gx
            grid[cell] += luma
            counts[cell] += 1
            edgeSum += abs(luma - nextLuma)
            samples += 1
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
    val sharpness = (edgeSum / samples.coerceAtLeast(1)) / 24.0
    return normalized to sharpness.coerceIn(0.0, 1.0)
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
        val (embedding, _) = extractNormalizedGridEmbedding(imageProxy)
        val input = InputImage.fromMediaImage(mediaImage, imageProxy.imageInfo.rotationDegrees)
        detector.process(input)
            .addOnSuccessListener { faces ->
                val f = faces.firstOrNull()
                if (f == null) {
                    onResult(FaceFrameState(false, 0f, 0f, false, emptyList()))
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
                            embedding = embedding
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
    private val onResult: (FingerDistanceState) -> Unit
) : ImageAnalysis.Analyzer {

    override fun analyze(imageProxy: ImageProxy) {
        val (embedding, sharpness) = extractNormalizedGridEmbedding(imageProxy)
        val targetSharpness = if (isThumb) 0.38 else 0.42

        // Estimate focus & proximity deviation from central ridge contrast & sharpness
        val energy = embedding.take(16).sumOf { abs(it) } / 16.0
        val currentSpan = (energy * 2.2).coerceIn(0.05, 0.85)
        val offset = ((currentSpan - targetSharpness) / targetSharpness).coerceIn(-1.0, 1.0)

        val locked = abs(offset) <= 0.08 && sharpness >= 0.25
        val display = when {
            locked -> "0.00"
            offset > 0 -> String.format("+%.2f", offset)
            else -> String.format("%.2f", offset)
        }

        onResult(
            FingerDistanceState(
                offset = offset,
                displayText = display,
                lockedGreen = locked,
                tooClose = offset > 0.08,
                tooFar = offset < -0.08,
                embedding = embedding
            )
        )
        imageProxy.close()
    }
}
