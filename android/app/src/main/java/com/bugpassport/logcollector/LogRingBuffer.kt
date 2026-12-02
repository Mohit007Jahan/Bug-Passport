package com.bugpassport.logcollector

/**
 * Thread-safe bounded ring buffer for diagnostic log entries.
 * Prevents unbounded memory growth during high-volume logcat streaming.
 */
class LogRingBuffer(private val capacity: Int = 5000) {

    init {
        require(capacity > 0) { "Ring buffer capacity must be positive" }
    }

    private val deque = ArrayDeque<ParsedLogEntry>(minOf(capacity, 512))
    private val seenIds = LinkedHashSet<String>()

    @Synchronized
    fun appendAll(entries: List<ParsedLogEntry>): List<ParsedLogEntry> {
        val newlyAdded = mutableListOf<ParsedLogEntry>()
        for (entry in entries) {
            if (!seenIds.add(entry.id)) continue
            if (deque.size >= capacity) {
                val evicted = deque.removeFirst()
                seenIds.remove(evicted.id)
            }
            deque.addLast(entry)
            newlyAdded.add(entry)
        }
        return newlyAdded
    }

    @Synchronized
    fun snapshot(): List<ParsedLogEntry> = deque.toList()

    @Synchronized
    fun size(): Int = deque.size

    @Synchronized
    fun clear() {
        deque.clear()
        seenIds.clear()
    }
}
