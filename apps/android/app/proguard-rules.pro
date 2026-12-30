# Retrofit & OkHttp
-dontwarn retrofit2.**
-keepattributes Signature,InnerClasses,EnclosingMethod
-keepattributes RuntimeVisibleAnnotations,RuntimeVisibleParameterAnnotations
-keepclassmembers,allowshrinking,allowobfuscation interface * {
    @retrofit2.http.* <methods>;
}
-dontwarn org.codehaus.mojo.animal_sniffer.IgnoreJRERequirement
-dontwarn javax.annotation.**

# Gson
-keep class com.google.gson.** { *; }
-keep class in.firststore.mobile.Tokens { *; }
-keep class in.firststore.mobile.SocketEvent { *; }
-keep class in.firststore.mobile.ApiErrorDetails { *; }

# Hilt / Dagger
-keep class dagger.hilt.** { *; }
-keep class javax.inject.** { *; }

# Firebase & Google Credential Manager
-keepattributes *Annotation*
-keep class com.google.firebase.** { *; }
-keep class com.google.android.gms.** { *; }
-keep class androidx.credentials.** { *; }
-keep class com.google.android.libraries.identity.googleid.** { *; }

# Socket.IO
-keep class io.socket.** { *; }
-dontwarn io.socket.**

# osmdroid
-keep class org.osmdroid.** { *; }
-dontwarn org.osmdroid.**
