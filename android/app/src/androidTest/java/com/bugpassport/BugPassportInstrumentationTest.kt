package com.bugpassport

import androidx.room.Room
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.bugpassport.diagnostics.CapabilityChecker
import com.bugpassport.diagnostics.DeviceInfoCollector
import com.bugpassport.security.PrivacySettingsStore
import com.bugpassport.security.RedactionConfig
import com.bugpassport.shizuku.AndroidShizukuGateway
import com.bugpassport.shizuku.ShizukuManager
import com.bugpassport.storage.BugPassportDatabase
import com.bugpassport.storage.InvestigationEntity
import com.bugpassport.storage.RoomSessionStore
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class BugPassportInstrumentationTest {

    @Test
    fun deviceInfoAndRoomPersistenceWorkOnAndroidRuntime() = runBlocking {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val deviceInfo = DeviceInfoCollector(context).collect()
        assertTrue(deviceInfo.apiLevel >= 24)
        assertTrue(deviceInfo.totalRamBytes > 0)

        val db = Room.inMemoryDatabaseBuilder(context, BugPassportDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        try {
            val store = RoomSessionStore(db.dao())
            store.upsertSession(
                InvestigationEntity(
                    id = "INST-1",
                    title = "Instrumentation Check",
                    problemDescription = "Verify Room",
                    reproductionSteps = "",
                    targetPackageName = null,
                    status = "COMPLETED",
                    startedAtMs = 1000L,
                    endedAtMs = 2000L,
                    selectedSourcesJson = """["DEVICE_INFO"]""",
                    shizukuStateAtStart = "NOT_INSTALLED",
                    privilegeAtStart = "NONE",
                    deviceInfoJson = deviceInfo.toJson().toString(),
                    logCount = 0,
                    errorCount = 0,
                    crashCount = 0,
                    annotationCount = 0,
                    collectionWarningsJson = "[]",
                    summary = "Ok"
                )
            )
            val loaded = store.getSessionById("INST-1")
            assertNotNull(loaded)
            assertEquals("Instrumentation Check", loaded!!.title)
        } finally {
            db.close()
        }
    }

    @Test
    fun keystorePrivacyStoreAndCapabilityProbeDoNotCrash() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val store = PrivacySettingsStore(context)
        val cfg = RedactionConfig(customTerms = listOf("MySecretCustom"))
        store.saveRedactionConfig(cfg)
        val loaded = store.loadRedactionConfig()
        assertTrue(loaded.customTerms.contains("MySecretCustom"))

        val shizuku = ShizukuManager(AndroidShizukuGateway(context), registerStaticListeners = false)
        val caps = CapabilityChecker(context).evaluate(shizuku.getStatusSnapshot())
        assertTrue(caps.isNotEmpty())
    }
}
