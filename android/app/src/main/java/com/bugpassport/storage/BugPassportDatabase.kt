package com.bugpassport.storage

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [
        InvestigationEntity::class,
        TimelineEventEntity::class,
        CrashEvidenceEntity::class,
        AnnotationEntity::class,
        BoundedLogEntity::class
    ],
    version = 1,
    exportSchema = false
)
abstract class BugPassportDatabase : RoomDatabase() {
    abstract fun dao(): BugPassportDao

    companion object {
        @Volatile
        private var INSTANCE: BugPassportDatabase? = null

        fun getInstance(context: Context): BugPassportDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    BugPassportDatabase::class.java,
                    "bug_passport.db"
                ).fallbackToDestructiveMigration(dropAllTables = true).build().also {
                    INSTANCE = it
                }
            }
        }
    }
}
