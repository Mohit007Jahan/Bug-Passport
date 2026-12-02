package com.bugpassport.logcollector

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class LogParserTest {

    @Test
    fun `parses standard threadtime error line`() {
        val line = "11-30 14:22:01.123  4120  4155 E AndroidRuntime: FATAL EXCEPTION: main"
        val parsed = LogParser.parseLine(line, buffer = "crash", year = 2026)
        assertNotNull(parsed)
        assertEquals(LogPriority.E, parsed!!.priority)
        assertEquals(4120, parsed.pid)
        assertEquals(4155, parsed.tid)
        assertEquals("AndroidRuntime", parsed.tag)
        assertEquals("FATAL EXCEPTION: main", parsed.message)
        assertEquals("14:22:01.123", parsed.formattedTime)
        assertEquals("crash", parsed.buffer)
    }

    @Test
    fun `skips blank lines and logcat beginning markers`() {
        assertNull(LogParser.parseLine("   "))
        assertNull(LogParser.parseLine("--------- beginning of main"))
    }

    @Test
    fun `handles malformed lines without timestamp gracefully`() {
        val parsed = LogParser.parseLine("at com.example.App.main(App.kt:12)", fallbackTimeMs = 1700000000000L)
        assertNotNull(parsed)
        assertEquals("Unparsed", parsed!!.tag)
        assertEquals(1700000000000L, parsed.timestampMs)
        assertEquals("at com.example.App.main(App.kt:12)", parsed.message)
    }

    @Test
    fun `parseBatch produces stable IDs for repeated polls with unstructured lines`() {
        val pairs = listOf(
            "main" to "11-30 14:22:01.123  4120  4155 E AndroidRuntime: FATAL EXCEPTION: main",
            "main" to "  at com.example.App.main(App.kt:12)"
        )
        val first = LogParser.parseBatch(pairs, year = 2026, fallbackTimeMs = 1700000001000L)
        val second = LogParser.parseBatch(pairs, year = 2026, fallbackTimeMs = 1700000005000L)
        assertEquals(2, first.size)
        assertEquals(first[0].id, second[0].id)
        assertEquals(first[1].id, second[1].id)
    }
}
