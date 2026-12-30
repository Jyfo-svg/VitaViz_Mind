package org.example.vitaviz.showcase

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

internal val ALLOWED_DEMO_NAMESPACES = setOf("diet", "manual", "reports")
internal const val MAX_DEMO_PAYLOAD_BYTES = 4 * 1024 * 1024

internal fun isAllowedDemoNamespace(ns: String): Boolean = ns in ALLOWED_DEMO_NAMESPACES

// Local records only. Never retain feedback or conversation history.
internal class DemoLocalDb(context: Context) :
    SQLiteOpenHelper(context, DB_NAME, null, DB_VERSION) {

    companion object {
        private const val DB_NAME = "vitaviz_demo_local.db"
        private const val DB_VERSION = 2
        private const val TABLE = "demo_store"
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS $TABLE (
                namespace TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            )
            """.trimIndent(),
        )
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        onCreate(db)
        db.delete(TABLE, "namespace IN (?,?)", arrayOf("feedback", "ai_history"))
    }

    @Synchronized
    fun readNamespace(namespace: String): String {
        if (!isAllowedDemoNamespace(namespace)) return ""
        return runCatching {
            readableDatabase.query(
                TABLE,
                arrayOf("payload"),
                "namespace = ?",
                arrayOf(namespace),
                null,
                null,
                null,
            ).use { cursor ->
                if (cursor.moveToFirst()) cursor.getString(0) else ""
            }
        }.getOrDefault("")
    }

    @Synchronized
    fun writeNamespace(namespace: String, payload: String): Boolean {
        if (!isAllowedDemoNamespace(namespace)) return false
        if (payload.toByteArray(Charsets.UTF_8).size > MAX_DEMO_PAYLOAD_BYTES) return false
        return runCatching {
            val cv = ContentValues().apply {
                put("namespace", namespace)
                put("payload", payload)
                put("updated_at", System.currentTimeMillis())
            }
            writableDatabase.insertWithOnConflict(TABLE, null, cv, SQLiteDatabase.CONFLICT_REPLACE) >= 0L
        }.getOrDefault(false)
    }

    @Synchronized
    fun resetAll(): Boolean = runCatching {
        val db = writableDatabase
        db.beginTransaction()
        try {
            db.delete(TABLE, null, null)
            db.rawQuery("SELECT COUNT(*) FROM " + TABLE, null).use {
                check(it.moveToFirst() && it.getLong(0) == 0L)
            }
            db.setTransactionSuccessful()
            true
        } finally {
            db.endTransaction()
        }
    }.getOrDefault(false)
}
