package com.bugpassport.logcollector

import org.junit.Assert.assertEquals
import org.junit.Test

class LogRingBufferTest {

    @Test
    fun `evicts oldest entries when capacity exceeded and deduplicates identical IDs`() {
        val buffer = LogRingBuffer(capacity = 3)
        val entries = (1..5).mapNotNull { idx ->
            LogParser.parseLine("11-30 12:00:0$idx.000 100 100 I Tag: msg $idx", year = 2026)
        }
        val added1 = buffer.appendAll(entries)
        assertEquals(5, added1.size)
        assertEquals(3, buffer.size())
        assertEquals("msg 3", buffer.snapshot().first().message)
        assertEquals("msg 5", buffer.snapshot().last().message)

        // Re-appending the last 3 identical entries should deduplicate
        val added2 = buffer.appendAll(entries.takeLast(3))
        assertEquals(0, added2.size)
        assertEquals(3, buffer.size())
    }
}
