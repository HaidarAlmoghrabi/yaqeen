plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.google.gms.google-services")
}

android {
    namespace = "app.yaqeen.islamic"
    compileSdk = 34

    defaultConfig {
        applicationId = "app.yaqeen.islamic"
        minSdk = 24
        targetSdk = 34
        versionCode = 18
        versionName = "2.3.13"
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
    implementation(platform("com.google.firebase:firebase-bom:33.5.1"))
    implementation("com.google.firebase:firebase-messaging-ktx")
}
