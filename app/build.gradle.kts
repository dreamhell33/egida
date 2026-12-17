import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// La clave de firma vive fuera del código (5 ARCHIVO\EGIDA_FIRMA_OFICIAL). Sin ella, el release queda sin firmar.
val signDir = file(System.getenv("EGIDA_SIGN_DIR") ?: "D:/DREAMHELL PROJECT/5 ARCHIVO/EGIDA_FIRMA_OFICIAL")
val signProps = Properties().apply { signDir.resolve("keystore.properties").takeIf { it.isFile }?.inputStream()?.use { load(it) } }

android {
    namespace = "com.dreamhell.egida"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.dreamhell.egida"
        minSdk = 26
        // 34: evita el borde a borde forzado de Android 15 sobre el WebView.
        targetSdk = 34
        versionCode = 10
        versionName = "1.9"
        // El lector OCR trae librerías nativas: solo teléfonos reales (ARM) y el emulador (x86_64).
        // -Pabis=arm64-v8a genera un APK liviano solo para teléfonos de 64 bits (para enviar por chat).
        ndk { abiFilters += ((project.findProperty("abis") as String?)?.split(",") ?: listOf("arm64-v8a", "armeabi-v7a", "x86_64")) }
    }
    signingConfigs {
        if (signProps.getProperty("storeFile") != null) create("release") {
            storeFile = signDir.resolve(signProps.getProperty("storeFile"))
            storePassword = signProps.getProperty("storePassword")
            keyAlias = signProps.getProperty("keyAlias")
            keyPassword = signProps.getProperty("keyPassword")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
        }
    }
    // Igual que LEVIATHAN: Cliente necesita licencia; Técnico es completo, genera licencias y NUNCA se entrega.
    flavorDimensions += "edition"
    productFlavors {
        create("cliente") {
            dimension = "edition"
            buildConfigField("boolean", "IS_TECHNICIAN", "false")
        }
        create("tecnico") {
            dimension = "edition"
            applicationIdSuffix = ".tecnico"
            versionNameSuffix = "-tecnico"
            buildConfigField("boolean", "IS_TECHNICIAN", "true")
        }
    }
    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    // OCR sin conexión: el modelo de texto latino va dentro del APK.
    implementation("com.google.mlkit:text-recognition:16.0.1")
    implementation("com.google.zxing:core:3.4.1")
}
