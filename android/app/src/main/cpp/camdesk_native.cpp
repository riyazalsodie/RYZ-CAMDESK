#include <jni.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>

namespace {

// Filter IDs must stay in sync with NativeYuvProcessor.kt
constexpr int FILTER_NONE = 0;
constexpr int FILTER_NATURAL = 1;
constexpr int FILTER_WARM = 2;
constexpr int FILTER_COOL = 3;
constexpr int FILTER_MONO = 4;
constexpr int FILTER_VIVID = 5;
constexpr int FILTER_CINEMATIC = 6;

constexpr float kPi = 3.14159265358979323846f;

struct Mat4x4 {
    // Row-major 4x4 affine matrix acting on normalized [r, g, b, 1]^T
    float m[4][4];

    static Mat4x4 identity() {
        Mat4x4 r{};
        r.m[0][0] = 1.0f;
        r.m[1][1] = 1.0f;
        r.m[2][2] = 1.0f;
        r.m[3][3] = 1.0f;
        return r;
    }

    static Mat4x4 mul(const Mat4x4& a, const Mat4x4& b) {
        Mat4x4 out{};
        for (int i = 0; i < 4; ++i) {
            for (int j = 0; j < 4; ++j) {
                float sum = 0.0f;
                for (int k = 0; k < 4; ++k) {
                    sum += a.m[i][k] * b.m[k][j];
                }
                out.m[i][j] = sum;
            }
        }
        return out;
    }
};

inline Mat4x4 matBrightness(float b) {
    Mat4x4 m = Mat4x4::identity();
    m.m[0][0] = b;
    m.m[1][1] = b;
    m.m[2][2] = b;
    return m;
}

inline Mat4x4 matContrast(float c) {
    Mat4x4 m = Mat4x4::identity();
    float off = 0.5f * (1.0f - c);
    m.m[0][0] = c; m.m[0][3] = off;
    m.m[1][1] = c; m.m[1][3] = off;
    m.m[2][2] = c; m.m[2][3] = off;
    return m;
}

inline Mat4x4 matSaturate(float s) {
    // W3C Filter Effects Level 1 saturate matrix
    Mat4x4 m = Mat4x4::identity();
    m.m[0][0] = 0.213f + 0.787f * s; m.m[0][1] = 0.715f - 0.715f * s; m.m[0][2] = 0.072f - 0.072f * s;
    m.m[1][0] = 0.213f - 0.213f * s; m.m[1][1] = 0.715f + 0.285f * s; m.m[1][2] = 0.072f - 0.072f * s;
    m.m[2][0] = 0.213f - 0.213f * s; m.m[2][1] = 0.715f - 0.715f * s; m.m[2][2] = 0.072f + 0.928f * s;
    return m;
}

inline Mat4x4 matSepia(float t) {
    float inv = 1.0f - t;
    Mat4x4 m = Mat4x4::identity();
    m.m[0][0] = 0.393f + 0.607f * inv; m.m[0][1] = 0.769f - 0.769f * inv; m.m[0][2] = 0.189f - 0.189f * inv;
    m.m[1][0] = 0.349f - 0.349f * inv; m.m[1][1] = 0.686f + 0.314f * inv; m.m[1][2] = 0.168f - 0.168f * inv;
    m.m[2][0] = 0.272f - 0.272f * inv; m.m[2][1] = 0.534f - 0.534f * inv; m.m[2][2] = 0.131f + 0.869f * inv;
    return m;
}

inline Mat4x4 matGrayscale(float t) {
    return matSaturate(1.0f - t);
}

inline Mat4x4 matHueRotate(float deg) {
    float rad = deg * (kPi / 180.0f);
    float c = std::cos(rad);
    float s = std::sin(rad);
    Mat4x4 m = Mat4x4::identity();
    m.m[0][0] = 0.213f + c * 0.787f - s * 0.213f;
    m.m[0][1] = 0.715f - c * 0.715f - s * 0.715f;
    m.m[0][2] = 0.072f - c * 0.072f + s * 0.928f;

    m.m[1][0] = 0.213f - c * 0.213f + s * 0.143f;
    m.m[1][1] = 0.715f + c * 0.285f + s * 0.140f;
    m.m[1][2] = 0.072f - c * 0.072f - s * 0.283f;

    m.m[2][0] = 0.213f - c * 0.213f - s * 0.787f;
    m.m[2][1] = 0.715f - c * 0.715f + s * 0.715f;
    m.m[2][2] = 0.072f + c * 0.928f + s * 0.072f;
    return m;
}

struct YuvFilterMatrix {
    // Fixed-point (scale = 1024) matrix operating on [Y, U-128, V-128, 255]
    int32_t m00, m01, m02, m03;
    int32_t m10, m11, m12, m13;
    int32_t m20, m21, m22, m23;
};

YuvFilterMatrix buildYuvFilterMatrix(
    int filterId,
    float brightness,
    float contrast,
    float saturation
) {
    // Compose look filters identically to src-tauri/assets/phone/index.html LOOK_FILTERS
    // Note: CSS applies filter list left-to-right, so the rightmost matrix acts first on input
    // or equivalently M = M_last * ... * M_first.
    Mat4x4 rgb = Mat4x4::identity();
    auto apply = [&rgb](const Mat4x4& op) {
        rgb = Mat4x4::mul(op, rgb);
    };

    switch (filterId) {
        case FILTER_NATURAL:
            apply(matContrast(1.04f));
            apply(matSaturate(1.07f));
            break;
        case FILTER_WARM:
            apply(matSepia(0.18f));
            apply(matSaturate(1.14f));
            apply(matContrast(1.03f));
            break;
        case FILTER_COOL:
            apply(matHueRotate(-8.0f));
            apply(matSaturate(0.96f));
            break;
        case FILTER_MONO:
            apply(matGrayscale(1.0f));
            apply(matContrast(1.10f));
            break;
        case FILTER_VIVID:
            apply(matSaturate(1.32f));
            apply(matContrast(1.06f));
            break;
        case FILTER_CINEMATIC:
            apply(matContrast(1.14f));
            apply(matSaturate(0.84f));
            apply(matSepia(0.12f));
            break;
        default:
            break;
    }

    if (std::fabs(brightness - 1.0f) > 0.001f) apply(matBrightness(brightness));
    if (std::fabs(contrast - 1.0f) > 0.001f) apply(matContrast(contrast));
    if (std::fabs(saturation - 1.0f) > 0.001f) apply(matSaturate(saturation));

    // BT.601 full-range (JPEG standard) YUV <-> RGB matrices
    Mat4x4 yuvToRgb = Mat4x4::identity();
    yuvToRgb.m[0][0] = 1.0f; yuvToRgb.m[0][1] =  0.0f;       yuvToRgb.m[0][2] =  1.402f;
    yuvToRgb.m[1][0] = 1.0f; yuvToRgb.m[1][1] = -0.344136f;  yuvToRgb.m[1][2] = -0.714136f;
    yuvToRgb.m[2][0] = 1.0f; yuvToRgb.m[2][1] =  1.772f;     yuvToRgb.m[2][2] =  0.0f;

    Mat4x4 rgbToYuv = Mat4x4::identity();
    rgbToYuv.m[0][0] =  0.299f;    rgbToYuv.m[0][1] =  0.587f;    rgbToYuv.m[0][2] =  0.114f;
    rgbToYuv.m[1][0] = -0.168736f; rgbToYuv.m[1][1] = -0.331264f; rgbToYuv.m[1][2] =  0.5f;
    rgbToYuv.m[2][0] =  0.5f;      rgbToYuv.m[2][1] = -0.418688f; rgbToYuv.m[2][2] = -0.081312f;

    Mat4x4 total = Mat4x4::mul(rgbToYuv, Mat4x4::mul(rgb, yuvToRgb));
    constexpr float kScale = 1024.0f;

    return YuvFilterMatrix{
        static_cast<int32_t>(std::lrintf(total.m[0][0] * kScale)),
        static_cast<int32_t>(std::lrintf(total.m[0][1] * kScale)),
        static_cast<int32_t>(std::lrintf(total.m[0][2] * kScale)),
        static_cast<int32_t>(std::lrintf(total.m[0][3] * 255.0f * kScale)),
        static_cast<int32_t>(std::lrintf(total.m[1][0] * kScale)),
        static_cast<int32_t>(std::lrintf(total.m[1][1] * kScale)),
        static_cast<int32_t>(std::lrintf(total.m[1][2] * kScale)),
        static_cast<int32_t>(std::lrintf(total.m[1][3] * 255.0f * kScale)),
        static_cast<int32_t>(std::lrintf(total.m[2][0] * kScale)),
        static_cast<int32_t>(std::lrintf(total.m[2][1] * kScale)),
        static_cast<int32_t>(std::lrintf(total.m[2][2] * kScale)),
        static_cast<int32_t>(std::lrintf(total.m[2][3] * 255.0f * kScale)),
    };
}

inline uint8_t clampU8(int32_t v) {
    if (v < 0) return 0;
    if (v > 255) return 255;
    return static_cast<uint8_t>(v);
}

inline int32_t clampIdx(int32_t v, int32_t maxInclusive) {
    if (v < 0) return 0;
    if (v > maxInclusive) return maxInclusive;
    return v;
}

inline void mapUprightToSource(
    int32_t rx,
    int32_t ry,
    int32_t srcW,
    int32_t srcH,
    int32_t rot,
    int32_t& sx,
    int32_t& sy
) {
    switch (rot) {
        case 90:
            sx = ry;
            sy = srcH - 1 - rx;
            break;
        case 180:
            sx = srcW - 1 - rx;
            sy = srcH - 1 - ry;
            break;
        case 270:
            sx = srcW - 1 - ry;
            sy = rx;
            break;
        default:
            sx = rx;
            sy = ry;
            break;
    }
}

inline void computeOutputGeometry(
    int32_t srcW,
    int32_t srcH,
    int32_t rot,
    int32_t maxOutW,
    int32_t maxOutH,
    float zoom,
    bool forceLandscape,
    int32_t& cropX,
    int32_t& cropY,
    int32_t& cropW,
    int32_t& cropH,
    int32_t& dstW,
    int32_t& dstH
) {
    const int32_t uprightW = (rot == 90 || rot == 270) ? srcH : srcW;
    const int32_t uprightH = (rot == 90 || rot == 270) ? srcW : srcH;

    // Optional 16:9 widescreen crop (works in both upright portrait and 4:3 landscape sensor orientations).
    // When forceLandscape == false ("raw" mode), keep 100% of the full uncropped sensor frame.
    int32_t baseW = uprightW;
    int32_t baseH = uprightH;
    if (forceLandscape) {
        const double targetRatio = 16.0 / 9.0;
        const double currentRatio = static_cast<double>(uprightW) / static_cast<double>(uprightH);
        if (currentRatio > targetRatio + 0.01) {
            baseW = std::min(uprightW, static_cast<int32_t>(std::lround(uprightH * targetRatio)));
        } else if (currentRatio < targetRatio - 0.01) {
            baseH = std::min(uprightH, static_cast<int32_t>(std::lround(uprightW / targetRatio)));
        }
    }

    const float clampedZoom = std::clamp(zoom, 1.0f, 3.0f);
    cropW = std::max(2, static_cast<int32_t>(std::lround(baseW / clampedZoom)));
    cropH = std::max(2, static_cast<int32_t>(std::lround(baseH / clampedZoom)));
    cropW &= ~1;
    cropH &= ~1;
    cropX = ((uprightW - cropW) / 2) & ~1;
    cropY = ((uprightH - cropH) / 2) & ~1;

    // Fit destination size within requested bounding box (without upscaling).
    // When portrait Auto mode is active, swap max bounds so 1080p portrait fits 1080x1920.
    int32_t limitW = std::max(2, maxOutW);
    int32_t limitH = std::max(2, maxOutH);
    if (cropH > cropW && limitW > limitH) {
        std::swap(limitW, limitH);
    }

    double scale = 1.0;
    if (cropW > limitW) scale = std::min(scale, static_cast<double>(limitW) / cropW);
    if (cropH > limitH) scale = std::min(scale, static_cast<double>(limitH) / cropH);

    // For zoom > 1, avoid blowing up crop back up to original size only if caller requested smaller.
    // Otherwise keep crop size capped by limitW/limitH.
    dstW = std::max(2, static_cast<int32_t>(std::lround(cropW * scale)) & ~1);
    dstH = std::max(2, static_cast<int32_t>(std::lround(cropH * scale)) & ~1);
}

void packFastUnfiltered(
    const uint8_t* ySrc, int32_t yLen, int32_t yRowStride,
    const uint8_t* uSrc, int32_t uLen, int32_t uRowStride, int32_t uPixelStride,
    const uint8_t* vSrc, int32_t vLen, int32_t vRowStride, int32_t vPixelStride,
    int32_t srcW, int32_t srcH,
    int32_t rot, bool mirror,
    int32_t cropX, int32_t cropY, int32_t cropW, int32_t cropH,
    int32_t dstW, int32_t dstH,
    uint8_t* dstNv21
) {
    const int32_t uvOffset = dstW * dstH;
    uint8_t* dstY = dstNv21;
    uint8_t* dstUV = dstNv21 + uvOffset;

    // Ultra-fast direct memcpy path for unrotated, unmirrored, unzoomed, 1:1 frames.
    if (rot == 0 && !mirror && cropX == 0 && cropY == 0 &&
        dstW == srcW && dstH == srcH && cropW == srcW && cropH == srcH) {
        if (yRowStride == srcW && srcW * srcH <= yLen) {
            std::memcpy(dstY, ySrc, static_cast<size_t>(srcW) * srcH);
        } else {
            for (int32_t y = 0; y < srcH; ++y) {
                int32_t rowStart = y * yRowStride;
                if (rowStart + srcW <= yLen) {
                    std::memcpy(dstY + y * srcW, ySrc + rowStart, static_cast<size_t>(srcW));
                }
            }
        }

        const int32_t chromaW = srcW / 2;
        const int32_t chromaH = srcH / 2;
        // Direct NV21 plane copy when HAL already provides interleaved VU with pixelStride == 2
        if (vPixelStride == 2 && uPixelStride == 2 && vSrc + 1 == uSrc && vRowStride == srcW) {
            const int32_t need = chromaH * srcW;
            if (need <= vLen) {
                std::memcpy(dstUV, vSrc, static_cast<size_t>(need));
                return;
            }
        }

        for (int32_t cy = 0; cy < chromaH; ++cy) {
            uint8_t* outRow = dstUV + cy * srcW;
            int32_t uRow = cy * uRowStride;
            int32_t vRow = cy * vRowStride;
            for (int32_t cx = 0; cx < chromaW; ++cx) {
                int32_t vi = vRow + cx * vPixelStride;
                int32_t ui = uRow + cx * uPixelStride;
                outRow[cx * 2] = (vi < vLen) ? vSrc[vi] : 128;
                outRow[cx * 2 + 1] = (ui < uLen) ? uSrc[ui] : 128;
            }
        }
        return;
    }

    const int32_t maxSrcX = srcW - 1;
    const int32_t maxSrcY = srcH - 1;
    const int32_t maxChromaX = (srcW / 2) - 1;
    const int32_t maxChromaY = (srcH / 2) - 1;

    // 16.16 fixed-point mapping from output pixel index to upright source coordinate.
    const int64_t stepX = (static_cast<int64_t>(cropW) << 16) / dstW;
    const int64_t stepY = (static_cast<int64_t>(cropH) << 16) / dstH;
    const int64_t startXBase = (static_cast<int64_t>(cropX) << 16) + (stepX >> 1);
    const int64_t startYBase = (static_cast<int64_t>(cropY) << 16) + (stepY >> 1);

    int64_t ryFp = startYBase;
    for (int32_t dy = 0; dy < dstH; ++dy, ryFp += stepY) {
        const int32_t ry = static_cast<int32_t>(ryFp >> 16);
        uint8_t* yOutRow = dstY + dy * dstW;
        const bool emitChroma = ((dy & 1) == 0);
        uint8_t* uvOutRow = emitChroma ? (dstUV + (dy >> 1) * dstW) : nullptr;

        int64_t rxFp = mirror
            ? (startXBase + static_cast<int64_t>(dstW - 1) * stepX)
            : startXBase;
        const int64_t rxDelta = mirror ? -stepX : stepX;

        for (int32_t dx = 0; dx < dstW; ++dx, rxFp += rxDelta) {
            const int32_t rx = static_cast<int32_t>(rxFp >> 16);
            int32_t sx = 0, sy = 0;
            mapUprightToSource(rx, ry, srcW, srcH, rot, sx, sy);
            sx = clampIdx(sx, maxSrcX);
            sy = clampIdx(sy, maxSrcY);

            const int32_t yi = sy * yRowStride + sx;
            yOutRow[dx] = (yi < yLen) ? ySrc[yi] : 0;

            if (emitChroma && ((dx & 1) == 0)) {
                const int32_t cx = clampIdx(sx >> 1, maxChromaX);
                const int32_t cy = clampIdx(sy >> 1, maxChromaY);
                const int32_t vi = cy * vRowStride + cx * vPixelStride;
                const int32_t ui = cy * uRowStride + cx * uPixelStride;
                uvOutRow[dx] = (vi < vLen) ? vSrc[vi] : 128;
                uvOutRow[dx + 1] = (ui < uLen) ? uSrc[ui] : 128;
            }
        }
    }
}

void packFiltered(
    const uint8_t* ySrc, int32_t yLen, int32_t yRowStride,
    const uint8_t* uSrc, int32_t uLen, int32_t uRowStride, int32_t uPixelStride,
    const uint8_t* vSrc, int32_t vLen, int32_t vRowStride, int32_t vPixelStride,
    int32_t srcW, int32_t srcH,
    int32_t rot, bool mirror,
    int32_t cropX, int32_t cropY, int32_t cropW, int32_t cropH,
    int32_t dstW, int32_t dstH,
    int filterId, float brightness, float contrast, float saturation,
    uint8_t* dstNv21
) {
    const bool isMono = (filterId == FILTER_MONO) || (saturation <= 0.001f);
    const YuvFilterMatrix m = buildYuvFilterMatrix(filterId, brightness, contrast, saturation);

    uint8_t* dstY = dstNv21;
    uint8_t* dstUV = dstNv21 + dstW * dstH;

    // Fast LUT path for monochrome (U=128, V=128; Y depends solely on input Y)
    uint8_t monoLut[256];
    if (isMono) {
        for (int i = 0; i < 256; ++i) {
            monoLut[i] = clampU8((m.m00 * i + m.m03 + 512) >> 10);
        }
    }

    const int32_t maxSrcX = srcW - 1;
    const int32_t maxSrcY = srcH - 1;
    const int32_t maxChromaX = (srcW / 2) - 1;
    const int32_t maxChromaY = (srcH / 2) - 1;

    const int64_t stepX = (static_cast<int64_t>(cropW) << 16) / dstW;
    const int64_t stepY = (static_cast<int64_t>(cropH) << 16) / dstH;
    const int64_t startXBase = (static_cast<int64_t>(cropX) << 16) + (stepX >> 1);
    const int64_t startYBase = (static_cast<int64_t>(cropY) << 16) + (stepY >> 1);

    int64_t ryFp = startYBase;
    for (int32_t dy = 0; dy < dstH; ++dy, ryFp += stepY) {
        const int32_t ry = static_cast<int32_t>(ryFp >> 16);
        uint8_t* yOutRow = dstY + dy * dstW;
        const bool emitChroma = ((dy & 1) == 0);
        uint8_t* uvOutRow = emitChroma ? (dstUV + (dy >> 1) * dstW) : nullptr;

        int64_t rxFp = mirror
            ? (startXBase + static_cast<int64_t>(dstW - 1) * stepX)
            : startXBase;
        const int64_t rxDelta = mirror ? -stepX : stepX;

        if (isMono) {
            for (int32_t dx = 0; dx < dstW; ++dx, rxFp += rxDelta) {
                const int32_t rx = static_cast<int32_t>(rxFp >> 16);
                int32_t sx = 0, sy = 0;
                mapUprightToSource(rx, ry, srcW, srcH, rot, sx, sy);
                sx = clampIdx(sx, maxSrcX);
                sy = clampIdx(sy, maxSrcY);
                const int32_t yi = sy * yRowStride + sx;
                const uint8_t yVal = (yi < yLen) ? ySrc[yi] : 0;
                yOutRow[dx] = monoLut[yVal];
            }
            if (emitChroma) {
                std::memset(uvOutRow, 128, static_cast<size_t>(dstW));
            }
        } else {
            for (int32_t dx = 0; dx < dstW; ++dx, rxFp += rxDelta) {
                const int32_t rx = static_cast<int32_t>(rxFp >> 16);
                int32_t sx = 0, sy = 0;
                mapUprightToSource(rx, ry, srcW, srcH, rot, sx, sy);
                sx = clampIdx(sx, maxSrcX);
                sy = clampIdx(sy, maxSrcY);

                const int32_t yi = sy * yRowStride + sx;
                const int32_t cx = clampIdx(sx >> 1, maxChromaX);
                const int32_t cy = clampIdx(sy >> 1, maxChromaY);
                const int32_t vi = cy * vRowStride + cx * vPixelStride;
                const int32_t ui = cy * uRowStride + cx * uPixelStride;

                const int32_t yVal = (yi < yLen) ? static_cast<int32_t>(ySrc[yi]) : 0;
                const int32_t uVal = ((ui < uLen) ? static_cast<int32_t>(uSrc[ui]) : 128) - 128;
                const int32_t vVal = ((vi < vLen) ? static_cast<int32_t>(vSrc[vi]) : 128) - 128;

                const int32_t ny = (m.m00 * yVal + m.m01 * uVal + m.m02 * vVal + m.m03 + 512) >> 10;
                yOutRow[dx] = clampU8(ny);

                if (emitChroma && ((dx & 1) == 0)) {
                    const int32_t nu = ((m.m10 * yVal + m.m11 * uVal + m.m12 * vVal + m.m13 + 512) >> 10) + 128;
                    const int32_t nv = ((m.m20 * yVal + m.m21 * uVal + m.m22 * vVal + m.m23 + 512) >> 10) + 128;
                    uvOutRow[dx] = clampU8(nv);
                    uvOutRow[dx + 1] = clampU8(nu);
                }
            }
        }
    }
}

} // namespace

extern "C" JNIEXPORT jlong JNICALL
Java_com_camdesk_camera_camera_NativeYuvProcessor_yuv420ToNv21(
    JNIEnv* env,
    jclass /*clazz*/,
    jobject yBuffer, jint yOffset, jint yRowStride,
    jobject uBuffer, jint uOffset, jint uRowStride, jint uPixelStride,
    jobject vBuffer, jint vOffset, jint vRowStride, jint vPixelStride,
    jint srcW, jint srcH,
    jint rotationDegrees,
    jboolean mirror,
    jfloat zoom,
    jint maxOutW, jint maxOutH,
    jboolean forceLandscape,
    jint filterId,
    jfloat brightness,
    jfloat contrast,
    jfloat saturation,
    jbyteArray outNv21Array
) {
    if (srcW < 2 || srcH < 2 || outNv21Array == nullptr || yBuffer == nullptr || uBuffer == nullptr || vBuffer == nullptr) {
        return 0L;
    }

    auto* yBase = static_cast<const uint8_t*>(env->GetDirectBufferAddress(yBuffer));
    auto* uBase = static_cast<const uint8_t*>(env->GetDirectBufferAddress(uBuffer));
    auto* vBase = static_cast<const uint8_t*>(env->GetDirectBufferAddress(vBuffer));
    if (!yBase || !uBase || !vBase) {
        return 0L;
    }

    const int32_t yCap = static_cast<int32_t>(env->GetDirectBufferCapacity(yBuffer));
    const int32_t uCap = static_cast<int32_t>(env->GetDirectBufferCapacity(uBuffer));
    const int32_t vCap = static_cast<int32_t>(env->GetDirectBufferCapacity(vBuffer));
    if (yOffset < 0 || uOffset < 0 || vOffset < 0 ||
        yOffset >= yCap || uOffset >= uCap || vOffset >= vCap) {
        return 0L;
    }

    const uint8_t* yPtr = yBase + yOffset;
    const uint8_t* uPtr = uBase + uOffset;
    const uint8_t* vPtr = vBase + vOffset;
    const int32_t yLen = yCap - yOffset;
    const int32_t uLen = uCap - uOffset;
    const int32_t vLen = vCap - vOffset;
    const int32_t outCap = static_cast<int32_t>(env->GetArrayLength(outNv21Array));

    int32_t rot = ((rotationDegrees % 360) + 360) % 360;
    if (rot != 90 && rot != 180 && rot != 270) rot = 0;

    int32_t cropX = 0, cropY = 0, cropW = 0, cropH = 0, dstW = 0, dstH = 0;
    computeOutputGeometry(
        srcW, srcH, rot, maxOutW, maxOutH, zoom, forceLandscape == JNI_TRUE,
        cropX, cropY, cropW, cropH, dstW, dstH
    );

    const int32_t neededBytes = (dstW * dstH * 3) / 2;
    if (neededBytes <= 0 || neededBytes > outCap) {
        return -static_cast<jlong>(neededBytes);
    }

    auto* outPtr = static_cast<uint8_t*>(env->GetPrimitiveArrayCritical(outNv21Array, nullptr));
    if (!outPtr) {
        return 0L;
    }

    const bool hasFilter =
        (filterId != FILTER_NONE) ||
        (std::fabs(brightness - 1.0f) > 0.005f) ||
        (std::fabs(contrast - 1.0f) > 0.005f) ||
        (std::fabs(saturation - 1.0f) > 0.005f);

    if (hasFilter) {
        packFiltered(
            yPtr, yLen, yRowStride,
            uPtr, uLen, uRowStride, uPixelStride,
            vPtr, vLen, vRowStride, vPixelStride,
            srcW, srcH, rot, mirror == JNI_TRUE,
            cropX, cropY, cropW, cropH,
            dstW, dstH,
            filterId, brightness, contrast, saturation,
            outPtr
        );
    } else {
        packFastUnfiltered(
            yPtr, yLen, yRowStride,
            uPtr, uLen, uRowStride, uPixelStride,
            vPtr, vLen, vRowStride, vPixelStride,
            srcW, srcH, rot, mirror == JNI_TRUE,
            cropX, cropY, cropW, cropH,
            dstW, dstH,
            outPtr
        );
    }

    env->ReleasePrimitiveArrayCritical(outNv21Array, outPtr, 0);
    return (static_cast<jlong>(dstW) << 32) | (static_cast<jlong>(dstH) & 0xFFFFFFFFLL);
}
