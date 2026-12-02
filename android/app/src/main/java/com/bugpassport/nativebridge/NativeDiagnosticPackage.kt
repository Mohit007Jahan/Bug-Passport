package com.bugpassport.nativebridge

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

class NativeDiagnosticPackage : BaseReactPackage() {

    override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? {
        return if (name == NativeDiagnosticModule.NAME) {
            NativeDiagnosticModule(reactContext)
        } else {
            null
        }
    }

    override fun getReactModuleInfoProvider(): ReactModuleInfoProvider {
        return ReactModuleInfoProvider {
            mapOf(
                NativeDiagnosticModule.NAME to ReactModuleInfo(
                    NativeDiagnosticModule.NAME,
                    NativeDiagnosticModule::class.java.name,
                    false,
                    false,
                    false,
                    true
                )
            )
        }
    }
}
