package com.bugpassport.shizuku

import org.json.JSONObject

enum class ShizukuConnectionState {
    NOT_INSTALLED,
    NOT_RUNNING,
    PERMISSION_REQUIRED,
    PERMISSION_DENIED,
    AUTHORIZED
}

enum class PrivilegeLevel {
    NONE,
    ADB_SHELL,
    ROOT
}

data class ShizukuStatusSnapshot(
    val installed: Boolean,
    val running: Boolean,
    val permissionGranted: Boolean,
    val connectionState: ShizukuConnectionState,
    val privilegeLevel: PrivilegeLevel,
    val uid: Int?,
    val shizukuVersion: Int?,
    val serviceBound: Boolean,
    val lastCheckedAt: Long,
    val statusDetail: String
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("installed", installed)
        put("running", running)
        put("permissionGranted", permissionGranted)
        put("connectionState", connectionState.name)
        put("privilegeLevel", privilegeLevel.name)
        if (uid != null) put("uid", uid) else put("uid", JSONObject.NULL)
        if (shizukuVersion != null) put("shizukuVersion", shizukuVersion) else put("shizukuVersion", JSONObject.NULL)
        put("serviceBound", serviceBound)
        put("lastCheckedAt", lastCheckedAt)
        put("statusDetail", statusDetail)
    }
}
