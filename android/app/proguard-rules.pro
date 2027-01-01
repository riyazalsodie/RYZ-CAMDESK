# Keep JNI native method entry points
-keepclasseswithmembernames class * {
    native <methods>;
}
-keep class com.camdesk.camera.camera.NativeYuvProcessor { *; }
-keepattributes *Annotation*, Signature, InnerClasses, EnclosingMethod
-keepclassmembers class kotlinx.serialization.json.** { *; }
-dontnote okhttp3.**
-dontwarn okhttp3.**

