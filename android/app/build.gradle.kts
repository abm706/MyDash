plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.mydash"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.mydash"
        minSdk = 24          // Android 7.0
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
    }

    // مفتاح توقيع ثابت: كل نسخة تبنيها تقدر تثبتها فوق القديمة بدون حذف
    signingConfigs {
        create("mydash") {
            storeFile = file("../keystore/mydash.jks")
            storePassword = "mydash123"
            keyAlias = "mydash"
            keyPassword = "mydash123"
        }
    }

    buildTypes {
        getByName("debug") {
            signingConfig = signingConfigs.getByName("mydash")
        }
        getByName("release") {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("mydash")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}
