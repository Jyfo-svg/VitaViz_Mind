package org.example.vitaviz.showcase

import java.time.Instant
import java.time.ZoneId
import org.json.JSONObject

// Version 60802. Query window and receipt rules extracted for JVM tests only.
// Standalone timezone binding and reduced error type. No transport or device state.
private val shanghai = ZoneId.of("Asia/Shanghai")
internal class UploadFailure(val code: Int) : Exception()
internal data class Query(val days: Int, val end: Instant = Instant.now(),
    val start: Instant = end.atZone(shanghai).minusDays(days.toLong()).toInstant()) {
    init { require(days in listOf(1, 7, 30)) }
    init { require(start < end) }
}
internal const val DAY = 86_400_000L
internal const val OVERLAP = DAY / 2
internal class SyncStop(val note: String) : Exception()
internal fun window(now: Long, previous: Long?): Query {
    if (previous != null && previous >= now) throw SyncStop("系统时间未超过检查点，请稍后再试")
    val start = if (previous == null) now - DAY else previous - OVERLAP
    val end = minOf(now, start + DAY)
    return Query(1, Instant.ofEpochMilli(end), Instant.ofEpochMilli(start))
}
internal fun parseIsoInstant(value: String): Instant = java.time.OffsetDateTime.parse(value).toInstant()
internal fun validateReceipt(
    r: JSONObject,
    digest: String,
    expected: Int?,
    completeOnly: Boolean,
    mode: String,
) {
    val counts = listOf("inserted", "updated", "unchanged", "partialRows", "pending").map {
        (r.opt(it) as? Int)?.takeIf { v -> v >= 0 } ?: throw UploadFailure(460)
    }
    if (r.opt("ok") != true || r.opt("mode") != mode || r.opt("id") != digest ||
        r.opt("duplicate") !is Boolean || (completeOnly && counts[3] != 0) ||
        runCatching { parseIsoInstant(r.optString("at")) }.isFailure ||
        (expected != null && counts.take(4).sumOf { it.toLong() } != expected.toLong())
    ) {
        throw UploadFailure(460)
    }
}
