package com.bugpassport.diagnostics

import org.junit.Assert.assertEquals
import org.junit.Test

class TimelineGeneratorTest {

    @Test
    fun `orders timeline events chronologically by timestampMs`() {
        val events = listOf(
            TimelineEventRecord("e3", "S1", 3000L, TimelineCategory.SESSION_STOPPED, "Stop", "", TimelineSeverity.INFO),
            TimelineEventRecord("e1", "S1", 1000L, TimelineCategory.SESSION_STARTED, "Start", "", TimelineSeverity.INFO),
            TimelineEventRecord("e2", "S1", 2000L, TimelineCategory.CRASH_DETECTED, "Crash", "", TimelineSeverity.CRITICAL)
        )
        val ordered = TimelineGenerator.orderChronologically(events)
        assertEquals(listOf("e1", "e2", "e3"), ordered.map { it.id })
    }
}
