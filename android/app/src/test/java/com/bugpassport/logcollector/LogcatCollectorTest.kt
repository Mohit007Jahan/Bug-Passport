package com.bugpassport.logcollector

import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LogcatCollectorTest {

    @Test
    fun `collects batched logs and stops cleanly when cancelled`() = runBlocking {
        var polls = 0
        val fakeSource = object : LogLineSource {
            override suspend fun fetchRecentLines(useSystemBuffers: Boolean): Result<List<Pair<String, String>>> {
                polls += 1
                return Result.success(
                    listOf("main" to "11-30 12:00:0$polls.000 100 100 I Poll: tick $polls")
                )
            }
        }
        val collector = LogcatCollector(fakeSource, LogRingBuffer(100), pollIntervalMs = 40L)
        val batches = mutableListOf<List<ParsedLogEntry>>()
        collector.addBatchListener { batches.add(it) }

        collector.start(useSystemBuffers = false)
        assertTrue(collector.isRunning())
        delay(120L)
        collector.stop()
        assertFalse(collector.isRunning())
        assertTrue(batches.isNotEmpty())
        val countAtStop = polls
        delay(100L)
        assertTrue("Collector must stop polling after stop()", polls <= countAtStop + 1)
    }
}
