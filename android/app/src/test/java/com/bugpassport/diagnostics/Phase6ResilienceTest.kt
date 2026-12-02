package com.bugpassport.diagnostics

import android.content.ServiceConnection
import android.content.pm.PackageManager
import com.bugpassport.logcollector.LogLineSource
import com.bugpassport.logcollector.LogParser
import com.bugpassport.logcollector.LogRingBuffer
import com.bugpassport.logcollector.LogcatCollector
import com.bugpassport.shizuku.ShizukuGateway
import com.bugpassport.shizuku.ShizukuManager
import com.bugpassport.storage.InMemorySessionStore
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

private class ToggleableShizukuGateway(
    var running: Boolean = true,
    var granted: Boolean = true
) : ShizukuGateway {
    override fun isShizukuAppInstalled(): Boolean = true
    override fun pingBinder(): Boolean = running
    override fun isPreV11(): Boolean = false
    override fun checkSelfPermission(): Int =
        if (granted) PackageManager.PERMISSION_GRANTED else PackageManager.PERMISSION_DENIED
    override fun shouldShowRequestPermissionRationale(): Boolean = false
    override fun requestPermission(requestCode: Int) {}
    override fun getUid(): Int = 2000
    override fun getVersion(): Int = 13
    override fun bindUserService(connection: ServiceConnection) {}
    override fun unbindUserService(connection: ServiceConnection) {}
}

class Phase6ResilienceTest {

    @Test
    fun `ring buffer bounds 10000 noisy lines and tolerates malformed entries`() {
        val buffer = LogRingBuffer(capacity = 5000)
        val parsed = (1..10000).mapNotNull { idx ->
            val raw = if (idx % 100 == 0) {
                "corrupted line without threadtime header #$idx"
            } else {
                val sec = String.format("%02d", idx % 60)
                val ms = String.format("%03d", idx % 1000)
                "11-30 12:${String.format("%02d", (idx / 60) % 60)}:$sec.$ms 400 401 D StressTag: msg $idx"
            }
            LogParser.parseLine(raw, buffer = "main", year = 2026, sequence = idx.toLong())
        }
        buffer.appendAll(parsed)
        assertEquals(5000, buffer.size())
    }

    @Test
    fun `records collection warning when source returns permission denial`() = runBlocking {
        val store = InMemorySessionStore()
        val gateway = ToggleableShizukuGateway(running = false, granted = false)
        val shizuku = ShizukuManager(gateway, registerStaticListeners = false)
        val failingSource = object : LogLineSource {
            override suspend fun fetchRecentLines(useSystemBuffers: Boolean): Result<List<Pair<String, String>>> {
                return Result.failure(SecurityException("Permission denied by test"))
            }
        }
        val collector = LogcatCollector(failingSource, LogRingBuffer(100), pollIntervalMs = 30L)
        val manager = SessionManager(store, shizuku, collector, { JSONObject() })

        val started = manager.startSession("""{"title":"Denied Test","selectedSources":["OWN_LOGS"]}""")
        val sid = started.getString("id")
        delay(100L)
        val stopped = manager.stopSession(sid)
        val warnings = stopped.getJSONArray("collectionWarnings")
        assertTrue(warnings.length() >= 1)
        assertTrue(warnings.toString().contains("Permission denied"))
    }
}
