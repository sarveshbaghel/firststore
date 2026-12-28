import java.nio.file.Files
import java.nio.file.StandardCopyOption.REPLACE_EXISTING

plugins {
    id("com.android.application") version "8.13.2"
    id("org.jetbrains.kotlin.android") version "2.2.21"
    id("org.jetbrains.kotlin.plugin.compose") version "2.2.21"
    id("org.jetbrains.kotlin.kapt") version "2.2.21"
    id("com.google.dagger.hilt.android") version "2.57.2"
    id("com.google.gms.google-services") version "4.4.3" apply false
}

if (file("google-services.json").exists()) apply(plugin = "com.google.gms.google-services")
val origin = providers.gradleProperty("firstStoreOrigin").orElse("https://firststore.cv").get().trimEnd('/')
require(origin.matches(Regex("https://[a-zA-Z0-9.:-]+")))

android {
    namespace = "in.firststore.mobile"
    compileSdk = 36
    defaultConfig {
        applicationId = "in.firststore.mobile"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "ORIGIN", "\"$origin\"")
    }
    buildFeatures { compose = true; buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.compose.material3:material3:1.3.2")
    implementation("androidx.compose.material:material-icons-extended:1.7.8")
    implementation("androidx.security:security-crypto:1.1.0")
    implementation("com.google.dagger:hilt-android:2.57.2")
    kapt("com.google.dagger:hilt-compiler:2.57.2")
    implementation("com.squareup.retrofit2:converter-gson:2.11.0")
    implementation("io.coil-kt:coil-compose:2.7.0")
    implementation("com.google.firebase:firebase-auth:23.2.1")
    implementation("androidx.credentials:credentials:1.5.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.10.2")
    implementation("io.socket:socket.io-client:2.1.2") { exclude(group = "org.json") }
    implementation("org.osmdroid:osmdroid-android:6.1.20")
}

// Publish the unified debug APK under a stable name in the repository root.
androidComponents.onVariants(androidComponents.selector().withBuildType("debug")) { variant ->
    val name = "firststore-debug.apk"
    val source = layout.buildDirectory.file("outputs/apk/debug/app-debug.apk")
    val destination = rootProject.projectDir.parentFile.parentFile.resolve(name)
    val assembleTask = "assemble" + variant.name.replaceFirstChar { it.uppercase() }
    tasks.matching { it.name == assembleTask }.configureEach {
        doLast {
            Files.move(source.get().asFile.toPath(), destination.toPath(), REPLACE_EXISTING)
        }
    }
}
