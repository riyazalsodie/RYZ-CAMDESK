package com.camdesk.camera.camera

import android.graphics.ImageFormat
import android.graphics.Rect
import android.graphics.YuvImage
import android.media.Image
import com.camdesk.camera.protocol.CameraSettings
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer

/**
 * Reusable zero-overhead JNI wrapper for libcamdesk_native.so.
 * Thread-safe when each worker thread uses its own [ReusableJpegEncoder] instance.
 */
object NativeYuvProcessor {

    init {
        System.loadLibrary("camdesk_native")
    }

    const val FILTER_NONE = 0
    const val FILTER_NATURAL = 1
    const val FILTER_WARM = 2
    const val FILTER_COOL = 3
    const val FILTER_MONO = 4
    const val FILTER_VIVID = 5
    const val FILTER_CINEMATIC = 6

    fun filterId(filterName: String): Int = when (filterName) {
        "natural" -> FILTER_NATURAL
        "warm" -> FILTER_WARM
        "cool" -> FILTER_COOL
        "mono" -> FILTER_MONO
        "vivid" -> FILTER_VIVID
        "cinematic" -> FILTER_CINEMATIC
        else -> FILTER_NONE
    }

    @JvmStatic
    external fun yuv420ToNv21(
        yBuffer: ByteBuffer, yOffset: Int, yRowStride: Int,
        uBuffer: ByteBuffer, uOffset: Int, uRowStride: Int, uPixelStride: Int,
        vBuffer: ByteBuffer, vOffset: Int, vRowStride: Int, vPixelStride: Int,
        srcW: Int, srcH: Int,
        rotationDegrees: Int,
        mirror: Boolean,
        zoom: Float,
        maxOutW: Int, maxOutH: Int,
        crop16x9: Boolean,
        filterId: Int,
        brightness: Float,
        contrast: Float,
        saturation: Float,
        outNv21: ByteArray,
    ): Long
}

class EncodedFrame(
    val jpegBytes: ByteArray,
    val width: Int,
    val height: Int,
)

/**
 * Snapshot copy of a Camera2 YUV_420_888 [Image] so the hardware ImageReader buffer can be
 * released immediately back to the sensor pipeline while worker threads encode in parallel.
 */
class RawYuvFrame(
    val yBuf: ByteBuffer,
    val yRowStride: Int,
    val uBuf: ByteBuffer,
    val uRowStride: Int,
    val uPixelStride: Int,
    val vBuf: ByteBuffer,
    val vRowStride: Int,
    val vPixelStride: Int,
    val width: Int,
    val height: Int,
    val rotationDegrees: Int,
    val sequence: Long,
) {
    companion object {
        fun copyFrom(image: Image, rotationDegrees: Int, sequence: Long): RawYuvFrame? {
            if (image.format != ImageFormat.YUV_420_888 || image.planes.size < 3) return null
            val yp = image.planes[0]
            val up = image.planes[1]
            val vp = image.planes[2]

            val yCopy = cloneDirect(yp.buffer)
            val uCopy = cloneDirect(up.buffer)
            val vCopy = cloneDirect(vp.buffer)
            return RawYuvFrame(
                yBuf = yCopy,
                yRowStride = yp.rowStride,
                uBuf = uCopy,
                uRowStride = up.rowStride,
                uPixelStride = up.pixelStride,
                vBuf = vCopy,
                vRowStride = vp.rowStride,
                vPixelStride = vp.pixelStride,
                width = image.width,
                height = image.height,
                rotationDegrees = rotationDegrees,
                sequence = sequence,
            )
        }

        private fun cloneDirect(src: ByteBuffer): ByteBuffer {
            val dup = src.duplicate()
            val len = dup.remaining()
            val dst = ByteBuffer.allocateDirect(len)
            dst.put(dup)
            dst.flip()
            return dst
        }
    }
}

class ReusableJpegEncoder {
    private var nv21Buffer = ByteArray(1920 * 1080 * 3 / 2)
    private val jpegStream = ByteArrayOutputStream(384_000)

    fun encodeRaw(frame: RawYuvFrame, settings: CameraSettings): EncodedFrame? {
        return encodeInternal(
            frame.yBuf, frame.yBuf.position(), frame.yRowStride,
            frame.uBuf, frame.uBuf.position(), frame.uRowStride, frame.uPixelStride,
            frame.vBuf, frame.vBuf.position(), frame.vRowStride, frame.vPixelStride,
            frame.width, frame.height,
            frame.rotationDegrees,
            settings,
        )
    }

    fun encodeDirect(image: Image, rotationDegrees: Int, settings: CameraSettings): EncodedFrame? {
        if (image.format != ImageFormat.YUV_420_888 || image.planes.size < 3) return null
        val yp = image.planes[0]
        val up = image.planes[1]
        val vp = image.planes[2]
        val yb = yp.buffer
        val ub = up.buffer
        val vb = vp.buffer
        if (!yb.isDirect || !ub.isDirect || !vb.isDirect) return null
        return encodeInternal(
            yb, yb.position(), yp.rowStride,
            ub, ub.position(), up.rowStride, up.pixelStride,
            vb, vb.position(), vp.rowStride, vp.pixelStride,
            image.width, image.height,
            rotationDegrees,
            settings,
        )
    }

    private fun encodeInternal(
        yBuf: ByteBuffer, yOff: Int, yRowStride: Int,
        uBuf: ByteBuffer, uOff: Int, uRowStride: Int, uPixelStride: Int,
        vBuf: ByteBuffer, vOff: Int, vRowStride: Int, vPixelStride: Int,
        srcW: Int, srcH: Int,
        rotationDegrees: Int,
        settings: CameraSettings,
    ): EncodedFrame? {
        val maxW = settings.width
        val maxH = settings.height
        val crop16x9 = settings.isCrop16x9
        val filterId = NativeYuvProcessor.filterId(settings.filter)

        var packed = NativeYuvProcessor.yuv420ToNv21(
            yBuf, yOff, yRowStride,
            uBuf, uOff, uRowStride, uPixelStride,
            vBuf, vOff, vRowStride, vPixelStride,
            srcW, srcH,
            rotationDegrees,
            settings.mirror,
            settings.zoom,
            maxW, maxH,
            crop16x9,
            filterId,
            settings.brightness,
            settings.contrast,
            settings.saturation,
            nv21Buffer,
        )

        if (packed < 0L) {
            val required = (-packed).toInt()
            if (required <= 0 || required > 48_000_000) return null
            nv21Buffer = ByteArray(required)
            packed = NativeYuvProcessor.yuv420ToNv21(
                yBuf, yOff, yRowStride,
                uBuf, uOff, uRowStride, uPixelStride,
                vBuf, vOff, vRowStride, vPixelStride,
                srcW, srcH,
                rotationDegrees,
                settings.mirror,
                settings.zoom,
                maxW, maxH,
                crop16x9,
                filterId,
                settings.brightness,
                settings.contrast,
                settings.saturation,
                nv21Buffer,
            )
        }

        if (packed <= 0L) return null
        val outW = (packed ushr 32).toInt()
        val outH = (packed and 0xFFFFFFFFL).toInt()
        if (outW < 2 || outH < 2) return null

        val quality = (settings.jpegQuality * 100f).toInt().coerceIn(55, 96)
        jpegStream.reset()
        val yuvImage = YuvImage(nv21Buffer, ImageFormat.NV21, outW, outH, null)
        val ok = yuvImage.compressToJpeg(Rect(0, 0, outW, outH), quality, jpegStream)
        if (!ok || jpegStream.size() <= 0) return null

        return EncodedFrame(
            jpegBytes = jpegStream.toByteArray(),
            width = outW,
            height = outH,
        )
    }
}
