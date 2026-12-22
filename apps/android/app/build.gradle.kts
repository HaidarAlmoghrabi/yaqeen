plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "app.yaqeen.islamic"
    compileSdk = 34

    defaultConfig {
        applicationId = "app.yaqeen.islamic"
        minSdk = 24
        targetSdk = 34
        versionCode = 11
        versionName = "2.3.6"
    }

    signingConfigs {
        create("release") {
            val ksPath = System.getenv("YAQEEN_KEYSTORE_PATH") ?: "release.keystore"
            val ksFile = file(ksPath)
            if (ksFile.exists()) {
                storeFile = ksFile
                storePassword = System.getenv("YAQEEN_KEYSTORE_PASSWORD") ?: "yaqeen2026"
                keyAlias = System.getenv("YAQEEN_KEY_ALIAS") ?: "yaqeen"
                keyPassword = System.getenv("YAQEEN_KEY_PASSWORD") ?: "yaqeen2026"
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            val ksPath = System.getenv("YAQEEN_KEYSTORE_PATH") ?: "release.keystore"
            if (file(ksPath).exists()) {
                signingConfig = signingConfigs.getByName("release")
            }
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

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.activity:activity-ktx:1.9.2")
}
