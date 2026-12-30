package org.example.vitaviz.showcase

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class SyncContractTest {
    @Test fun firstReadAndBacklogAreBounded() {
        val now = 5 * DAY
        assertEquals(4 * DAY, window(now, null).start.toEpochMilli())
        val next = window(now, DAY)
        assertEquals(DAY / 2, next.start.toEpochMilli())
        assertEquals(DAY + DAY / 2, next.end.toEpochMilli())
        assertEquals(now, window(now, now - 1).end.toEpochMilli())
    }

    @Test fun clockRollbackStopsCollection() {
        for (cursor in listOf(DAY, DAY + 1)) {
            assertThrows(SyncStop::class.java) { window(DAY, cursor) }
        }
    }

    private fun receipt() = JSONObject("""
        {"ok":true,"mode":"sample","id":"sample-batch","duplicate":false,
         "at":"2025-01-01T00:00:00Z","inserted":1,"updated":0,"unchanged":1,
         "partialRows":0,"pending":0}
    """)
    private fun verify(r: JSONObject) = validateReceipt(r, "sample-batch", 2, true, "sample")

    @Test fun replayStillRequiresAValidReceipt() {
        verify(receipt())
        verify(receipt().put("duplicate", true))
        assertThrows(UploadFailure::class.java) { verify(receipt().put("duplicate", true).put("id", "other")) }
    }

    @Test fun rejectPartialOrInconsistentReceipts() {
        for (bad in listOf(
            receipt().put("partialRows", 1).put("inserted", 0),
            receipt().put("updated", 1), receipt().put("pending", -1),
            receipt().put("at", "invalid"), receipt().put("mode", "other"),
            receipt().put("duplicate", "true"), receipt().put("ok", false)
        )) assertThrows(UploadFailure::class.java) { verify(bad) }
    }
}
