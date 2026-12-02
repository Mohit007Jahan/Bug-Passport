package com.bugpassport.diagnostics

import android.content.ServiceConnection
import android.content.pm.PackageManager
import com.bugpassport.logcollector.LogLineSource
import com.bugpassport.logcollector.LogRingBuffer
import com.bugpassport.logcollector.LogcatCollector
import com.bugpassport.shizuku.ShizukuGateway
import com.bugpassport.shizuku.ShizukuManager
import com.bugpassport.storage.InMemorySessionStore
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private class StubGateway(var running: Boolean = false) : ShizukuGateway {
    override fun isShizukuAppInstalled(): Boolean = running
    override fun pingBinder(): Boolean = running
    override fun isPreV11(): Boolean = false
    override fun checkSelfPermission(): Int =
        if (running) PackageManager.PERMISSION_GRANTED else PackageManager.PERMISSION_DENIED
    override fun shouldShowRequestPermissionRationale(): Boolean = false
    override fun requestPermission(requestCode: Int) {}
    override fun getUid(): Int = 2000
    override fun getVersion(): Int = 13
    override fun bindUserService(connection: ServiceConnection) {}
    override fun unbindUserService(connection: ServiceConnection) {}
}

class SessionManagerTest {

    @Test
    fun `creates, persists, stops, recovers, and deletes investigation session`() = runBlocking {
        val store = InMemorySessionStore()
        val shizuku = ShizukuManager(StubGateway(running = false), registerStaticListeners = false)
        val fakeLogSource = object : LogLineSource {
            override suspend fun fetchRecentLines(useSystemBuffers: Boolean): Result<List<Pair<String, String>>> {
                return Result.success(
                    listOf(
                        "own" to "11-30 10:00:01.000 55 55 E AndroidRuntime: FATAL EXCEPTION: main",
                        "own" to "11-30 10:00:01.001 55 55 E AndroidRuntime: Process: com.example.demo, PID: 55",
                        "own" to "11-30 10:00:01.002 55 55 E AndroidRuntime: java.lang.RuntimeException: boom"
                    )
                )
            }
        }
        val collector = LogcatCollector(fakeLogSource, LogRingBuffer(500), pollIntervalMs = 40L)
        val manager = SessionManager(
            store = store,
            shizukuManager = shizuku,
            collector = collector,
            deviceInfoProvider = { JSONObject().put("model", "UnitTestDevice") }
        )

        val started = manager.startSession(
            """{"title":"Demo Crash","problemDescription":"Crashes on tap","selectedSources":["OWN_LOGS","SYSTEM_LOGCAT"]}"""
        )
        val sid = started.getString("id")
        assertEquals("ACTIVE", started.getString("status"))
        // Should warn that Shizuku was unavailable
        assertTrue(started.getJSONArray("collectionWarnings").length() > 0)

        delay(120L)

        // Simulate recovery after activity recreation
        val recovered = manager.recoverActiveSessionIfAny()
        assertNotNull(recovered)
        assertEquals(sid, recovered!!.getString("id"))

        val stopped = manager.stopSession(sid)
        assertEquals("COMPLETED", stopped.getString("status"))
        assertTrue(stopped.getInt("crashCount") >= 1)
        assertTrue(stopped.getInt("logCount") >= 3)

        val timeline = manager.getTimelineForSessionJson(sid)
        assertTrue(timeline.length() >= 2)

        manager.deleteInvestigation(sid)
        assertNull(manager.getSessionByIdJson(sid))
    }
}
