import com.github.cargo.CargoExtension
import com.github.cargo.CargoTask
import org.gradle.api.tasks.compile.CompileOptions

android {
    defaultConfig {
        manifestPlaceholders["usesCleartextTraffic"] = "false"
    }
}

android {
    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            isDebuggable = true
            isJniDebuggable = true
            isMinifyEnabled = false
            packaging {
                jniLibs {
                    keepDebugSymbols.add("*/arm64-v8a/*.so")
                    keepDebugSymbols.add("*/armeabi-v7a/*.so")
                    keepDebugSymbols.add("*/x86/*.so")
                    keepDebugSymbols.add("*/x86_64/*.so")
                }
            }
        }
    }
}

tasks.withType(CargoTask).configureEach {
    val target = project.findProperty("cargoTarget") as String? ?: "aarch64-linux-android"
    args = listOf("--target", target)
}

tasks.withType(org.jetbrains.kotlin.gradle.tasks.KotlinCompile).configureEach {
    kotlinOptions {
        jvmTarget = "1.8"
    }
}
